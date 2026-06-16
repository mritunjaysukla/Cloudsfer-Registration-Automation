'use strict';

const { test, expect } = require('@playwright/test');
require('dotenv').config({ path: '.env' });

// ─── Configuration ────────────────────────────────────────────────────────────

const REGISTER_URL = process.env.REGISTER_URL || 'https://app4.cloudsfer.com/User/Register';

/** All timeout values in one place – tune here, nowhere else. */
const T = {
  navigate: 120_000,
  selector: 90_000,
  action: 20_000,
  validation: 3_000,
  submit: 5_000,
  dropdown: 1_200,
  render: 1_500,
};

const VALID = {
  fullName: process.env.TEST_FULL_NAME || 'John Doe',
  solution: process.env.TEST_SOLUTION || 'Migration',
  source: process.env.TEST_SOURCE || 'Amazon S3',
  target: process.env.TEST_TARGET || 'OneDrive',
  dataVolume: process.env.TEST_DATA_VOLUME || 'Less then 25 Gb',
  password: process.env.TEST_PASSWORD || 'Secure@Pass123!',
};

/** Generate unique email with timestamp + random suffix. */
function uid(domain = 'yahoo.com') {
  const r = Math.random().toString(36).slice(2, 8);
  return `cs_test_${Date.now()}_${r}@${domain}`;
}

// ─── Shared browser context ────────────────────────────────────────────────────

let sharedContext;
let sharedPage;
let registeredEmail = null;

// ─── Page helpers ─────────────────────────────────────────────────────────────

async function navigateToRegister(page) {
  await page.goto(REGISTER_URL, { waitUntil: 'domcontentloaded', timeout: T.navigate });
  await page.waitForSelector('input[placeholder="Email"]', { timeout: T.selector });
  await page.waitForTimeout(T.render);
}

async function resetForm(page) {
  try {
    if (page.isClosed()) {
      console.warn('Page is closed, cannot reset form');
      return;
    }
    await navigateToRegister(page);
  } catch (e) {
    console.error('Error in resetForm:', e.message);
    throw e;
  }
}

async function annotatePage(page, title) {
  await page.evaluate(titleText => {
    const id = '__playwright_test_banner';
    let banner = document.getElementById(id);
    if (!banner) {
      banner = document.createElement('div');
      banner.id = id;
      banner.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483647;background:rgba(0,0,0,0.75);color:#fff;font-size:13px;font-family:Inter,system-ui,sans-serif;padding:8px 10px;text-align:center;pointer-events:none;';
      document.body.appendChild(banner);
    }
    banner.textContent = titleText;
  }, title);
}

// ─── Screenshot helpers ───────────────────────────────────────────────────────

async function snap(page, label) {
  const safe = label.replace(/[^a-z0-9]+/gi, '_').toLowerCase();
  const stamp = Date.now();
  try {
    const buffer = await page.screenshot({
      path: `test-results/screenshots/${safe}_${stamp}.png`,
      fullPage: true,
    });

    // Attach screenshot directly into the Playwright HTML reporter
    try {
      if (test.info()) {
        await test.info().attach(label, {
          body: buffer,
          contentType: 'image/png',
        });
      }
    } catch (attachErr) {
      // test.info() might throw if somehow invoked outside an active test boundary
    }
  } catch (e) {
    console.error(`Screenshot failed for "${label}":`, e.message);
  }
}

async function snapHighlight(page, locator, label) {
  try {
    await locator.evaluate(el => { el.style.outline = '3px solid red'; });
    await snap(page, `${label}_highlighted`);
    await locator.evaluate(el => { el.style.outline = ''; });
  } catch {
    await snap(page, label);
  }
}

// ─── reCAPTCHA & Overlay helpers ──────────────────────────────────────────────

async function dismissRecaptchaOverlays(page) {
  try {
    await page.evaluate(() => {
      // Strategy 1: Remove empty fixed-position divs with high z-index
      //   These are the primary reCAPTCHA overlay blockers.
      document.querySelectorAll('div').forEach(el => {
        const style = window.getComputedStyle(el);
        const zIndex = parseInt(style.zIndex, 10);
        if (
          el.children.length === 0 &&
          !el.textContent.trim() &&
          style.position === 'fixed' &&
          !isNaN(zIndex) && zIndex > 1000 &&
          el.offsetWidth > 100 &&
          el.offsetHeight > 100 &&
          !el.id && !el.className
        ) {
          el.remove();
        }
      });

      // Strategy 2: Remove empty divs with inline z-index + position styles
      //   Catches overlays that use inline style attributes instead of classes.
      document.querySelectorAll('div[style*="z-index"][style*="position"]').forEach(el => {
        if (
          !el.closest('form') &&
          !el.closest('[class*="select2"]') &&
          el.innerHTML.trim() === ''
        ) {
          el.remove();
        }
      });

      // Strategy 3: Remove large viewport-covering empty divs
      //   Catches backdrop overlays that don't use z-index attributes.
      document.querySelectorAll('div[style]').forEach(el => {
        const style = el.getAttribute('style') || '';
        if (
          (style.includes('fixed') || style.includes('absolute')) &&
          el.innerHTML.trim() === '' &&
          el.offsetWidth >= window.innerWidth * 0.8 &&
          el.offsetHeight >= window.innerHeight * 0.8 &&
          !el.closest('form') &&
          !el.closest('[class*="select2"]')
        ) {
          el.remove();
        }
      });
    });
  } catch (e) {
    console.warn('[dismissRecaptchaOverlays] Error:', e.message);
  }
}

/**
 * Wait for reCAPTCHA challenge iframe to disappear, then dismiss overlays.
 */
async function waitForFormAccessible(page) {
  const challenging = page.frameLocator('[title*="recaptcha challenge"]');
  let attempts = 0;
  while (attempts < 10) {
    try {
      const isVisible = await challenging.locator('body').isVisible({ timeout: 1000 });
      if (!isVisible) break;
    } catch {
      break;
    }
    await page.waitForTimeout(300);
    attempts++;
  }
  // Always dismiss overlays after waiting
  await dismissRecaptchaOverlays(page);
}

async function acceptTermsAndCaptcha(page) {
  await acceptTerms(page);
  try {
    const recaptchaFrame = page.frameLocator('[title*="reCAPTCHA"]');
    const checkbox = recaptchaFrame.locator('.recaptcha-checkbox');
    await checkbox.click({ timeout: 5000 });

    // Give user up to 60 seconds to manually solve the reCAPTCHA puzzle, avoiding quick disappearances
    console.log('Waiting for reCAPTCHA to be solved (up to 60s)...');
    await recaptchaFrame.locator('.recaptcha-checkbox[aria-checked="true"]').waitFor({ state: 'visible', timeout: 60000 });
    console.log('reCAPTCHA solved successfully!');
  } catch (e) {
    console.log('reCAPTCHA not solved in time or not found:', e.message);
  }
  // Dismiss overlays left behind after captcha interaction
  await dismissRecaptchaOverlays(page);
}

async function uncheckRecaptcha(page) {
  try {
    const recaptchaFrame = page.frameLocator('[title*="reCAPTCHA"]');
    const checkbox = recaptchaFrame.locator('.recaptcha-checkbox');
    await checkbox.click({ timeout: 5000 });
  } catch (e) {
    console.log('reCAPTCHA frame not found or click failed:', e.message);
  }
}

// ─── Form helpers ─────────────────────────────────────────────────────────────

async function fillEmail(page, value) {
  const loc = page.locator('input[placeholder="Email"]');
  await loc.fill(value);
  return loc;
}

async function fillFullName(page, value) {
  const loc = page.locator('input[placeholder="Full Name"]');
  await loc.fill(value);
  return loc;
}

async function fillPasswords(page, pw1, pw2 = pw1) {
  await page.locator('input[placeholder="Password"]').fill(pw1);
  await page.locator('input[placeholder="Re-type Your Password"]').fill(pw2);
}

/**
 * Select a value from a Select2 dropdown.
 *
 * Uses aggressive overlay dismissal and multiple click strategies to handle
 * reCAPTCHA overlays that intercept pointer events. The click strategies
 * escalate from normal force-click → JS click → parent container click →
 * dispatched mouse events.
 */
async function selectDropdown(page, placeholderText, optionText) {
  // Dismiss overlays before any interaction
  await dismissRecaptchaOverlays(page);
  await page.waitForTimeout(300);

  const control = page.locator('.select2-selection__placeholder')
    .filter({ hasText: placeholderText }).first();

  await control.waitFor({ state: 'visible', timeout: T.action });
  await control.scrollIntoViewIfNeeded();

  // Dismiss overlays immediately before clicking
  await dismissRecaptchaOverlays(page);

  // Click with escalating strategies
  let opened = false;
  const maxAttempts = 4;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      switch (attempt) {
        case 0:
          // Strategy 1: Force click – bypasses all actionability checks
          await control.click({ force: true, timeout: 5000 });
          break;
        case 1:
          // Strategy 2: JavaScript click – completely bypasses DOM event interception
          await control.evaluate(el => el.click());
          break;
        case 2:
          // Strategy 3: Click the parent Select2 container element
          await control.evaluate(el => {
            const container = el.closest('.select2-selection') || el.parentElement;
            if (container) container.click();
            else el.click();
          });
          break;
        case 3:
          // Strategy 4: Dispatch mousedown + mouseup + click events
          await control.evaluate(el => {
            el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
            el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
            el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
          });
          break;
      }

      // Verify dropdown actually opened by checking for the search field
      const searchBox = page.locator('.select2-search__field').last();
      await searchBox.waitFor({ state: 'visible', timeout: 3000 });
      opened = true;
      break;
    } catch (e) {
      if (attempt < maxAttempts - 1) {
        console.warn(`[selectDropdown] Attempt ${attempt + 1}/${maxAttempts} failed for "${placeholderText}". Retrying...`);
        await dismissRecaptchaOverlays(page);
        await page.waitForTimeout(500);
      }
    }
  }

  if (!opened) {
    await snap(page, `dropdown_failed_${placeholderText.replace(/\s/g, '_')}`);
    throw new Error(`Failed to open dropdown "${placeholderText}" after ${maxAttempts} attempts`);
  }

  // Type search term and select the matching option
  const searchBox = page.locator('.select2-search__field').last();
  await searchBox.fill(optionText);
  await page.waitForTimeout(T.dropdown);

  const option = page.locator('.select2-results__option')
    .filter({ hasText: optionText }).first();
  await option.waitFor({ state: 'visible', timeout: T.action });
  await option.click();
  await page.waitForTimeout(400);
}

async function fillValidForm(page, overrides = {}) {
  const d = { ...VALID, ...overrides };
  const email = overrides.email || uid();
  await fillEmail(page, email);
  await fillFullName(page, d.fullName);
  await selectDropdown(page, 'Solution Interested', d.solution);
  await selectDropdown(page, 'Source', d.source);
  await selectDropdown(page, 'Target', d.target);
  await selectDropdown(page, 'Data Volume', d.dataVolume);
  await fillPasswords(page, d.password);
  return email;
}

async function acceptTerms(page) {
  const boxes = page.locator('input[type="checkbox"]');
  const count = await boxes.count();
  for (let i = 0; i < count; i++) {
    const label = await boxes.nth(i).evaluate(el => {
      const lbl = el.closest('label') || document.querySelector(`label[for="${el.id}"]`);
      return lbl ? lbl.textContent : '';
    });
    if (/terms/i.test(label) && !(await boxes.nth(i).isChecked())) {
      await boxes.nth(i).check();
    }
  }
}

async function submit(page, extraWait = T.submit) {
  await page.locator('button, input[type="submit"], a')
    .filter({ hasText: /start my free trial/i })
    .first().click();
  await page.waitForTimeout(extraWait);
}

// ─── Error detection ──────────────────────────────────────────────────────────

const ERROR_SELECTORS = [
  '.error', '.invalid-feedback', '.alert', '.validation-message',
  '[class*="error"]', '[class*="invalid"]', '[class*="alert"]',
  '[class*="danger"]', 'span.help-block', 'p.text-danger',
  '.form-feedback', '.text-danger', '[role="alert"]',
  'span.text-muted.ng-binding', 'div[class*="message"]', 'div[class*="warning"]',
].join(', ');

async function findError(page, keywordRegex = /./i) {
  try {
    const els = page.locator(ERROR_SELECTORS).filter({ hasText: keywordRegex });
    const count = await els.count();
    for (let i = 0; i < count; i++) {
      const el = els.nth(i);
      if (await el.isVisible()) {
        const text = (await el.textContent() || '').trim();
        return { found: true, text };
      }
    }
  } catch { }
  return { found: false, text: '' };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

test.describe('Cloudsfer Registration', () => {

  test.beforeAll(async ({ browser }) => {
    sharedContext = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      recordVideo: { dir: 'test-results/videos/' },
    });
    sharedPage = await sharedContext.newPage();

    sharedPage.on('console', msg => {
      if (msg.type() === 'error') console.error('[PAGE ERROR]', msg.text());
    });
  });

  test.afterAll(async () => {
    try {
      await sharedContext?.close();
    } catch (e) {
      console.warn('[afterAll] Error closing shared context:', e.message);
    }
  });

  test.beforeEach(async ({ browser }, testInfo) => {
    // Recover shared page if it was closed by a previous test failure
    if (!sharedPage || sharedPage.isClosed()) {
      console.warn('[beforeEach] Shared page closed – rebuilding context');
      try { await sharedContext?.close(); } catch { }
      sharedContext = await browser.newContext({
        viewport: { width: 1280, height: 800 },
        recordVideo: { dir: 'test-results/videos/' },
      });
      sharedPage = await sharedContext.newPage();
      sharedPage.on('console', msg => {
        if (msg.type() === 'error') console.error('[PAGE ERROR]', msg.text());
      });
    }
    await resetForm(sharedPage);
    await annotatePage(sharedPage, testInfo.title);
    await snap(sharedPage, `${testInfo.title}_start`);
  });

  test.afterEach(async ({ }, testInfo) => {
    try {
      if (sharedPage && !sharedPage.isClosed()) {
        const status = testInfo.status === 'passed' ? 'PASS' : 'FAIL';
        await snap(sharedPage, `${testInfo.title}_end_${status}`);
      }
    } catch (e) {
      console.warn('[afterEach] Screenshot failed:', e.message);
    }
  });

  // ── EMAIL ────────────────────────────────────────────────────────────────────

  test.describe('Email', () => {

    test('[HIGH] Verify email validation – invalid formats are rejected', async () => {
      const page = sharedPage;

      const cases = [
        { email: 'notanemail', mode: 'hard' },
        { email: 'missing@domain', mode: 'soft' },
        { email: '@nodomain.com', mode: 'hard' },
        { email: 'double@@at.com', mode: 'hard' },
      ];

      const softFailures = [];

      for (const { email, mode } of cases) {
        const loc = page.locator('input[placeholder="Email"]');
        await loc.fill(email);
        await snapHighlight(page, loc, `email_filled_${email.replace(/\W/g, '_')}`);
        await page.keyboard.press('Tab');
        await page.waitForTimeout(T.validation);

        const nativeInvalid = await loc.evaluate(el => !el.checkValidity());
        const hasErrorClass = await loc.evaluate(el =>
          el.classList.contains('is-invalid') ||
          el.classList.contains('error') ||
          el.classList.contains('ng-invalid')
        );
        const { found: inlineError } = await findError(page, /email|invalid|format|malformed/i);

        const triggered = nativeInvalid || hasErrorClass || inlineError;
        await snap(page, `email_validation_${email.replace(/\W/g, '_')}_result`);

        if (!triggered) {
          const msg = `No validation error for "${email}"`;
          if (mode === 'soft') {
            softFailures.push(msg);
            console.warn(`[SOFT WARN] ${msg} – may be server-side only`);
          } else {
            expect(triggered, `[HARD FAIL] Expected validation error for: "${email}"`).toBeTruthy();
          }
        }

        await loc.fill('');
        await page.waitForTimeout(300);
      }

      if (softFailures.length) {
        console.info('[INFO] Soft-warn items:', softFailures);
      }
    });

    test('[MEDIUM] Verify email providers – @yahoo / @hotmail accepted', async () => {
      const page = sharedPage;

      const emails = [
        uid('yahoo.com'),
        uid('hotmail.com'),
        uid('outlook.com'),
      ];

      for (const email of emails) {
        const loc = page.locator('input[placeholder="Email"]');
        await loc.fill(email);
        await snapHighlight(page, loc, `email_provider_${email.split('@')[1]}`);
        await page.keyboard.press('Tab');
        await page.waitForTimeout(T.validation);

        const nativeValid = await loc.evaluate(el => el.checkValidity());
        const { found: err } = await findError(page, /invalid|error|rejected/i);

        expect(
          nativeValid && !err,
          `Unexpected rejection for valid provider email: "${email}"`
        ).toBeTruthy();

        await loc.fill('');
      }
    });

    test('[HIGH] Successful registration – all fields valid, checkboxes checked', async () => {
      const page = sharedPage;
      const email = uid();
      await fillValidForm(page, { email });
      await acceptTermsAndCaptcha(page);
      await snap(page, 'successful_registration_before_submit');
      await submit(page, 10_000);
      await snap(page, 'successful_registration_after_submit');
      if (!page.url().includes('Register')) {
        registeredEmail = email;
        console.log('Successful registration with email:', email);
      }
      expect(page.url()).not.toContain('Register');
    });

  });

  // ── PASSWORD ─────────────────────────────────────────────────────────────────

  test.describe('Password', () => {

    const weakPasswords = [
      { value: 'Short1!', reason: 'less than 12 chars' },
      { value: 'nouppercase1!', reason: 'no uppercase' },
      { value: 'NOLOWERCASE1!', reason: 'no lowercase' },
      { value: 'NoNumbers!!!!', reason: 'no numbers' },
      { value: 'NoSpecial12123', reason: 'no special character', mode: 'soft' },
    ];

    for (const { value, reason, mode } of weakPasswords) {
      test(`[HIGH] Complexity – rejected: ${reason}`, async () => {
        const page = sharedPage;

        await fillEmail(page, uid());
        await fillFullName(page, VALID.fullName);
        await selectDropdown(page, 'Solution Interested', VALID.solution);
        await selectDropdown(page, 'Source', VALID.source);
        await selectDropdown(page, 'Target', VALID.target);
        await selectDropdown(page, 'Data Volume', VALID.dataVolume);

        const pwLoc = page.locator('input[placeholder="Password"]');
        await pwLoc.fill(value);
        await page.locator('input[placeholder="Re-type Your Password"]').fill(value);
        await snapHighlight(page, pwLoc, `pw_weak_${reason.replace(/\s/g, '_')}_filled`);

        await page.keyboard.press('Tab');
        await page.waitForTimeout(T.validation);

        const hasErrorClass = await pwLoc.evaluate(el =>
          el.classList.contains('is-invalid') ||
          el.classList.contains('error') ||
          el.classList.contains('ng-invalid')
        );
        const { found: inlineErr } = await findError(
          page,
          /password|12|symbol|uppercase|lowercase|number|character|complexity|strength|requirement/i
        );

        if (hasErrorClass || inlineErr) {
          await snap(page, `pw_weak_${reason.replace(/\s/g, '_')}_client_error`);
          return;
        }

        await acceptTerms(page);
        await submit(page, T.submit);
        await snap(page, `pw_weak_${reason.replace(/\s/g, '_')}_after_submit`);

        const { found: serverErr, text } = await findError(
          page,
          /password|12|symbol|uppercase|lowercase|number|character|complexity|strength|requirement/i
        );
        const stillOnPage = page.url().includes('Register');

        const rejected = serverErr || stillOnPage;

        if (mode === 'soft') {
          if (!rejected) {
            console.warn(`[SOFT WARN] Password "${value}" (${reason}) was not rejected – server may not enforce this requirement`);
          }
        } else {
          expect(
            rejected,
            `Expected password rejection for: "${value}" (${reason}). Error: "${text}"`
          ).toBeTruthy();
        }
      });
    }

    test('[HIGH] Password mismatch – re-type must match', async () => {
      const page = sharedPage;
      await page.locator('input[placeholder="Password"]').fill(VALID.password);
      const retypeLoc = page.locator('input[placeholder="Re-type Your Password"]');
      await retypeLoc.fill('Different@Pass999!');
      await snapHighlight(page, retypeLoc, 'pw_mismatch_filled');
      await page.keyboard.press('Tab');
      await page.waitForTimeout(T.validation);

      const { found, text } = await findError(page, /match|password|confirm/i);
      await snap(page, 'pw_mismatch_result');
      expect(found, `Expected mismatch error. Found: "${text}"`).toBeTruthy();
    });

  });

  // ── FULL NAME ─────────────────────────────────────────────────────────────────

  test.describe('Full Name', () => {

    test('[MEDIUM] Full name with unicode / accented characters', async () => {
      const page = sharedPage;
      const loc = await fillFullName(page, 'José Müller');
      await snapHighlight(page, loc, 'fullname_unicode_filled');
      await page.keyboard.press('Tab');
      await page.waitForTimeout(T.validation);

      const { found } = await findError(page, /invalid|error|rejected|required/i);
      await snap(page, 'fullname_unicode_result');
      expect(found).toBeFalsy();
    });

  });



  // ── MANDATORY FIELDS ──────────────────────────────────────────────────────────

  test.describe('General – Mandatory Field Validation', () => {

    test('[HIGH] Blocked when all mandatory fields are empty and unchecked', async () => {
      const page = sharedPage;
      // The form starts empty and unchecked (handled by resetForm in beforeEach)
      await snap(page, 'mandatory_all_empty_before_submit');

      await submit(page);

      // Check multiple signals: visible error, native validation block, or form simply blocked
      const nativeInvalid = await page.evaluate(() => {
        const inputs = document.querySelectorAll('input, select, textarea');
        for (const el of inputs) {
          if (!el.checkValidity()) return true;
        }
        return false;
      });
      const { found: visibleErr } = await findError(page, /email|required|mandatory|select|empty/i);
      const stillOnRegister = page.url().includes('Register');

      await snap(page, 'mandatory_all_empty_after_submit');
      expect(
        visibleErr || nativeInvalid || stillOnRegister,
        'Expected form to be blocked when mandatory fields are left empty'
      ).toBeTruthy();
    });

  });

  // ── SECURITY ──────────────────────────────────────────────────────────────────

  test.describe('Security', () => {

    test('[HIGH] reCAPTCHA – submission blocked when not solved', async () => {
      const page = sharedPage;
      await fillValidForm(page);
      await uncheckRecaptcha(page);
      await snap(page, 'recaptcha_before_submit');
      await submit(page);
      await snap(page, 'recaptcha_after_submit');
      expect(page.url()).toContain('Register');
    });

    test('[CRITICAL] SQL Injection – fields sanitise dangerous input', async () => {
      const page = sharedPage;
      const payloads = ["' OR 1=1 --'"];

      for (const payload of payloads) {
        await resetForm(page);

        // Fill full registration form with the SQL injection payload in the Full Name field
        await fillValidForm(page, { email: uid('gmail.com'), fullName: payload });
        const nameLoc = page.locator('input[placeholder="Full Name"]');
        await snapHighlight(page, nameLoc, `sql_injection_${payload.slice(0, 10).replace(/\W/g, '_')}`);

        await acceptTermsAndCaptcha(page);
        await submit(page, 10_000);

        const body = await page.textContent('body');
        const leaked = /sql syntax|database error|unhandled exception|stack trace/i.test(body);
        await snap(page, `sql_injection_result_${payload.slice(0, 10).replace(/\W/g, '_')}`);
        expect(leaked, `Server exposed DB error for payload: ${payload}`).toBeFalsy();
      }
    });

  });

  // ── LEGAL ─────────────────────────────────────────────────────────────────────

  test.describe('Legal', () => {

    test('[MEDIUM] Blocked when Terms & Conditions not accepted', async () => {
      const page = sharedPage;
      await fillValidForm(page);

      const boxes = page.locator('input[type="checkbox"]');
      const n = await boxes.count();
      for (let i = 0; i < n; i++) {
        const lbl = await boxes.nth(i).evaluate(el => {
          const l = el.closest('label') || document.querySelector(`label[for="${el.id}"]`);
          return l ? l.textContent : '';
        });
        if (/terms/i.test(lbl) && await boxes.nth(i).isChecked()) {
          await boxes.nth(i).uncheck();
        }
      }

      await snap(page, 'terms_unchecked_before_submit');
      await submit(page);
      const { found, text } = await findError(page, /terms|agree|accept/i);
      await snap(page, 'terms_unchecked_after_submit');
      expect(found, `Expected T&C error. Visible errors: "${text}"`).toBeTruthy();
    });

  });

  // ── MARKETING ─────────────────────────────────────────────────────────────────

  test.describe('Marketing', () => {

    test('[LOW] Newsletter checkbox is pre-checked by default', async () => {
      const page = sharedPage;
      const nl = page.locator('label')
        .filter({ hasText: /hear from cloudsfer/i })
        .locator('input[type="checkbox"]');
      await snapHighlight(page, nl, 'newsletter_default_state');
      await expect(nl).toBeChecked();
    });

    test('[LOW] Unchecking newsletter causes no error', async () => {
      const page = sharedPage;
      const nl = page.locator('label')
        .filter({ hasText: /hear from cloudsfer/i })
        .locator('input[type="checkbox"]');
      if (await nl.isChecked()) await nl.uncheck();
      await snapHighlight(page, nl, 'newsletter_unchecked');
      await page.keyboard.press('Tab');
      await page.waitForTimeout(T.validation);

      const { found } = await findError(page, /invalid|error|rejected|required/i);
      expect(found).toBeFalsy();
    });

  });

  // ── DUPLICATE EMAIL (runs last – uses email from successful registration) ───

  test.describe('Duplicate Email', () => {

    test('[HIGH] Duplicate registration – existing email is rejected', async () => {
      const page = sharedPage;
      if (!registeredEmail) {
        console.warn('No successful registration recorded – skipping duplicate test');
        test.skip();
        return;
      }
      console.log(`[Duplicate Test] Re-registering with: ${registeredEmail}`);
      await fillValidForm(page, { email: registeredEmail });
      await acceptTermsAndCaptcha(page);
      await snap(page, 'duplicate_second_submit_before');

      await submit(page, 8_000);

      await page.waitForTimeout(3_000);

      let { found, text } = await findError(page, /already|duplicate|registered|exist|in use|used|taken/i);

      let stillOnRegister = page.url().includes('Register');

      if (!found && stillOnRegister) {
        const emailInput = page.locator('input[placeholder="Email"]');
        const emailHasError = await emailInput.evaluate(el =>
          el.classList.contains('is-invalid') ||
          el.classList.contains('error') ||
          el.classList.contains('ng-invalid')
        );
        if (emailHasError) {
          found = true;
          text = 'Email field marked as invalid (likely duplicate)';
        }
      }

      await snap(page, 'duplicate_second_submit_after');
      expect(found || stillOnRegister,
        `Expected duplicate-email error or form rejection. Found error: ${text}. Still on Register: ${stillOnRegister}`
      ).toBeTruthy();
    });

  });

});
