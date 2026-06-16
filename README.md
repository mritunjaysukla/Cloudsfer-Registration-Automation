# Registration Automation Test Suite

A comprehensive end-to-end (E2E) UI testing suite for the Cloudsfer registration flow using Playwright.

## 📋 Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Configuration](#configuration)
- [Running Tests](#running-tests)
- [Project Structure](#project-structure)
- [Available Scripts](#available-scripts)
- [Test Reports](#test-reports)
- [Security & Credentials](#security--credentials)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)

---

## 🎯 Overview

The **reg-automation** project is a robust, enterprise-grade automation testing suite for the Cloudsfer application registration page. It utilizes a single shared browser context pattern to ensure stability and state consistency across test runs.

**Test Target:** `https://app4.cloudsfer.com/User/Register`

---

## ✨ Features

✅ **Comprehensive Test Coverage**
- Email validation and format checks
- Full name validation
- Password complexity and security requirements
- Password matching validation
- Form field validation
- Checkbox state verification
- Dropdown selection handling
- Complete registration flow validation

✅ **Advanced Capabilities**
- Robust Select2 dropdown handling with escalating strategies
- reCAPTCHA overlay detection and dismissal
- Dynamic form reset between tests
- Centralized timeout configuration
- Single shared context pattern for state management

✅ **Professional Reporting**
- HTML test reports with visual snapshots
- JUnit XML reports for CI/CD integration
- Video recordings of test execution
- Detailed error context and traces

✅ **Security-First Approach**
- No hardcoded credentials
- Environment variable management
- Secure credential handling
- Git-safe configuration

---

## 📦 Prerequisites

- **Node.js**: v16.x or higher
- **npm**: v8.x or higher
- **Modern OS**: Windows, macOS, or Linux
- **Internet Access**: For downloading browsers and accessing the test URL

---

## 🚀 Installation

### 1. Clone the Repository
```bash
git clone <repository-url>
cd Reg\ automation
```

### 2. Install Dependencies
```bash
npm install
```
This will install:
- `@playwright/test` - Testing framework
- `allure-playwright` - Advanced reporting
- `dotenv` - Environment variable management

### 3. Install Playwright Browsers
```bash
npx playwright install --with-deps
```

---

## ⚙️ Configuration

### Environment Variables

All sensitive configuration is managed through environment variables.

#### Setup Steps:

1. **Copy the template:**
   ```bash
   cp .env.example .env
   ```

2. **Edit `.env` with your credentials:**
   ```
   TEST_PASSWORD=your_test_password
   TEST_FULL_NAME=Test User
   TEST_SOLUTION=Migration
   TEST_SOURCE=Amazon S3
   TEST_TARGET=OneDrive
   TEST_DATA_VOLUME=Less then 25 Gb
   REGISTER_URL=https://app4.cloudsfer.com/User/Register
   BASE_URL=https://app4.cloudsfer.com
   ```

3. **Verify `.env` is in `.gitignore`** (it should be automatically):
   ```bash
   cat .gitignore | grep "^\.env"
   ```

#### Available Environment Variables:

| Variable | Type | Default | Description |
|----------|------|---------|-------------|
| `TEST_PASSWORD` | string | `Secure@Pass123!` | Test user password |
| `TEST_FULL_NAME` | string | `John Doe` | Test user full name |
| `TEST_SOLUTION` | string | `Migration` | Solution selection |
| `TEST_SOURCE` | string | `Amazon S3` | Source system |
| `TEST_TARGET` | string | `OneDrive` | Target system |
| `TEST_DATA_VOLUME` | string | `Less then 25 Gb` | Data volume |
| `REGISTER_URL` | string | `https://app4.cloudsfer.com/User/Register` | Registration URL |
| `BASE_URL` | string | `https://app4.cloudsfer.com` | Application base URL |

### Playwright Configuration

Customize test behavior in `playwright.config.js`:

```javascript
// Test timeout (2 minutes per test)
timeout: 120_000

// Single worker for sequential execution
workers: 1

// No retries - each test runs once
retries: 0

// Browser headless mode
headless: false  // Set to true for CI/CD

// Screenshot and video capture
screenshot: 'on'
video: 'on'
trace: 'on'
```

---

## 🧪 Running Tests

### Run All Tests (Headless)
```bash
npm test
```

### Run All Tests (Headed - Visual Browser)
```bash
npm run test:headed
```

### Run Specific Test File
```bash
npx playwright test tests/registration/cloudsfer_registration.test.js
```

### Run Specific Test Case
```bash
npx playwright test -g "Email validation"
```

### Run Tests with Debug Mode
```bash
npx playwright test --debug
```

### Run Tests in UI Mode (Interactive)
```bash
npx playwright test --ui
```

---

## 📁 Project Structure

```
Reg automation/
├── tests/
│   └── registration/
│       └── cloudsfer_registration.test.js    # Main test suite
├── test-results/                            # Test outputs
│   ├── screenshots/                         # Test screenshots
│   ├── videos/                              # Test recordings
│   ├── junit.xml                            # JUnit report
│   └── [test-specific-folders]/
├── playwright-report/                       # HTML test reports
├── .env                                     # Credentials (not in git)
├── .env.example                             # Credentials template
├── .gitignore                               # Git ignore rules
├── playwright.config.js                     # Playwright configuration
├── package.json                             # Project dependencies
├── Architecture.md                          # Technical architecture
├── SECURITY.md                              # Security guidelines
├── CREDENTIAL_REMOVAL_AUDIT.md              # Audit report
├── azure-pipelines.yml                      # CI/CD pipeline
└── README.md                                # This file
```

---

## 📜 Available Scripts

| Script | Command | Purpose |
|--------|---------|---------|
| `test` | `npm test` | Run all tests headless |
| `test:headed` | `npm run test:headed` | Run tests with visible browser |
| `test:e2e` | `npm run test:e2e` | Run E2E tests |
| `report:open` | `npm run report:open` | Open HTML test report |

---

## 📊 Test Reports

### HTML Report
After running tests, view the detailed HTML report:
```bash
npm run report:open
```

The report includes:
- ✅/❌ Test status
- Test duration
- Screenshots and videos
- Error traces
- Detailed logs

### JUnit Report
Location: `test-results/junit.xml`
- Used for CI/CD integration
- Can be imported into Jenkins, Azure DevOps, etc.

### Test Artifacts
- **Screenshots**: `test-results/screenshots/`
- **Videos**: `test-results/videos/`
- **Traces**: `playwright-report/trace/`

---

## 🔐 Security & Credentials

### Important Guidelines

✅ **DO:**
- Keep `.env` file local and secure
- Use `.env.example` as a template
- Rotate test credentials regularly
- Review [SECURITY.md](./SECURITY.md) for best practices

❌ **DON'T:**
- Commit `.env` to version control
- Share credentials via email or chat
- Hardcode sensitive data in source files
- Use production credentials in tests

### Verifying No Credentials in Git

```bash
# Check git status
git status

# Verify .env is ignored
git check-ignore .env

# Confirm no sensitive data in commits
git log -p -S "password" -- '*.js'
```

See [SECURITY.md](./SECURITY.md) for comprehensive security guidelines.

---

## 🧬 Test Architecture

### Single Shared Context Pattern
- Single browser context reused across tests
- Dynamically recovers from browser crashes
- Maintains state consistency
- Form reset before each test

### Timing Management
Centralized timeout configuration in `T` object:
```javascript
const T = {
  navigate: 120_000,    // Page navigation
  selector: 90_000,     // Selector visibility
  action: 20_000,       // Form actions
  validation: 3_000,    // Validation messages
  submit: 5_000,        // Form submission
  dropdown: 1_200,      // Dropdown interactions
  render: 1_500,        // Rendering delays
};
```

### Advanced Handlers
- **Form Helpers**: `fillEmail()`, `fillFullName()`, `fillPasswords()`, `fillValidForm()`
- **Dropdown Handler**: Multi-strategy escalation for Select2 dropdowns
- **reCAPTCHA Resilience**: Automatic overlay detection and dismissal
- **Error Detection**: Smart error message locating with regex patterns

See [Architecture.md](./Architecture.md) for detailed technical architecture.

---

## 🔧 Troubleshooting

### Tests Timeout
**Problem**: Tests hang and timeout
**Solutions**:
1. Increase timeout in `playwright.config.js`
2. Check internet connectivity
3. Verify target URL is accessible
4. Check browser headless mode setting

### Credentials Not Loading
**Problem**: Tests fail with credential errors
**Solutions**:
```bash
# Verify .env file exists
ls -la .env

# Check dotenv is installed
npm list dotenv

# Clear Node modules cache
rm -rf node_modules
npm install
```

### reCAPTCHA Blocking Tests
**Problem**: reCAPTCHA overlay blocks interactions
**Solution**: Already handled by `dismissRecaptchaOverlays()` function
- Automatically detects and removes blocking overlays
- No additional configuration needed

### Browser Crash
**Problem**: Browser crashes during test
**Solutions**:
1. Check available system memory
2. Reduce worker count (already set to 1)
3. Increase timeouts
4. Run tests in headless mode

### Screenshot/Video Issues
**Problem**: Screenshots or videos not captured
**Solutions**:
```bash
# Ensure directories exist
mkdir -p test-results/screenshots
mkdir -p test-results/videos

# Verify write permissions
ls -la test-results/
```

---

## 📚 Additional Resources

- [Playwright Documentation](https://playwright.dev/)
- [Playwright Test API](https://playwright.dev/docs/test-intro)
- [Allure Reporting](https://docs.qameta.io/allure/)
- [Architecture.md](./Architecture.md) - Technical architecture details
- [SECURITY.md](./SECURITY.md) - Security best practices

---

## 🤝 Contributing

### Setting Up Local Development

1. **Clone and install** (see Installation section)
2. **Create feature branch**:
   ```bash
   git checkout -b feature/my-new-tests
   ```
3. **Make changes** and test locally:
   ```bash
   npm run test:headed
   ```
4. **Commit with clear messages**:
   ```bash
   git commit -m "feat: add new registration validations"
   ```
5. **Push and create pull request**:
   ```bash
   git push origin feature/my-new-tests
   ```

### Code Standards

- Use clear, descriptive test names
- Follow existing code style
- Add comments for complex logic
- Include before/after snapshots for visual tests
- Document new test cases

### Test Guidelines

- Each test should be independent
- Use meaningful assertions
- Avoid hardcoded waits (use proper locators)
- Clean up resources after tests
- Follow existing error handling patterns

---

## 📝 License

This project is licensed under the ISC License - see `package.json` for details.

---

## 📧 Support

For issues, questions, or suggestions:

1. **Check Troubleshooting** section above
2. **Review existing test documentation** in Architecture.md
3. **Check test output** in playwright-report/
4. **Review logs** in test-results/

---

## 🎓 Quick Start Checklist

- [ ] Node.js and npm installed
- [ ] Repository cloned
- [ ] Dependencies installed (`npm install`)
- [ ] Browsers installed (`npx playwright install --with-deps`)
- [ ] `.env` file created from `.env.example`
- [ ] Credentials updated in `.env`
- [ ] First test run successful (`npm test`)
- [ ] HTML report viewed (`npm run report:open`)

---

**Happy Testing! 🚀**

For detailed information about test architecture and security practices, refer to [Architecture.md](./Architecture.md) and [SECURITY.md](./SECURITY.md).
