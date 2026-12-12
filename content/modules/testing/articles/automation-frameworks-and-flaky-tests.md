---
title: Designing an automation framework and fixing flaky tests
summary: How to structure a UI and API automation framework that a team can maintain - page objects, fixtures, test data, configuration, reporting and CI - and how to find, fix and prevent flaky tests, with the framework questions SDET interviews ask.
level: intermediate
minutes: 16
---
Writing one automated test is easy. Keeping five hundred of them fast, readable and trustworthy as the product changes every week is the real job of an SDET, and it is what "tell me about your framework" in an interview is really asking. This lesson covers how to structure a framework so tests stay maintainable, and how to deal with the biggest enemy of any test suite: **flaky tests**, which pass and fail on the same code. A suite people do not trust gets ignored, and then it catches nothing.

## What a framework is

A framework is the structure around your tests: where page or API helpers live, how tests get data and configuration, how they run in CI, and how results are reported. A typical layout for a Playwright or Selenium project:

```text
tests/
  checkout.spec.ts          # test files: what to check, in business language
  login.spec.ts
pages/
  LoginPage.ts              # page objects: how to interact with each page
  CartPage.ts
api/
  ordersClient.ts           # API helpers for setup and checks
fixtures/
  index.ts                  # shared setup: logged-in user, seeded cart
data/
  users.ts                  # test data builders
config/
  environments.ts           # base URLs and settings per environment
playwright.config.ts        # retries, reporters, browsers, parallelism
```

The guiding rule: **tests say what is being checked; helpers know how**. When the login button's selector changes, you fix one line in `LoginPage`, not forty tests.

## The page object model

A page object wraps one page or component and exposes actions in business terms:

```typescript
export class LoginPage {
  constructor(private page: Page) {}

  async open() {
    await this.page.goto('/login');
  }

  async signIn(email: string, password: string) {
    await this.page.getByLabel('Email').fill(email);
    await this.page.getByLabel('Password').fill(password);
    await this.page.getByRole('button', { name: 'Sign in' }).click();
  }
}

test('user sees their orders after signing in', async ({ page }) => {
  const login = new LoginPage(page);
  await login.open();
  await login.signIn('test-user@example.test', process.env.TEST_PASSWORD!);
  await expect(page.getByRole('heading', { name: 'Your orders' })).toBeVisible();
});
```

Good practices:

- Keep **assertions in tests**, not in page objects, so each test clearly states what it checks.
- Use **user-facing locators** (role, label, text) or dedicated `data-testid` attributes, not long CSS or XPath chains tied to layout.
- Make components reusable (a `Header` or `DatePicker` object used by several pages).
- Do not hide waits inside page objects with fixed sleeps; rely on auto-waiting.

## Test data and setup

Most slow and flaky UI suites do too much through the UI. Better:

- **Set up through the API or database**, test through the UI. Create the user and the cart with API calls, then test only the checkout screen.
- **Each test creates its own data** with unique values (a timestamp or random suffix), so tests do not collide when run in parallel.
- **Clean up** after the test, or use throwaway environments reset per run.
- **Never share mutable data** between tests ("test 7 depends on the order created in test 3"). Each test must pass alone and in any order.
- Keep secrets (passwords, tokens) in environment variables or CI secrets, never in the repository.

## Configuration, CI and reporting

- One config switch selects the environment (local, staging), browser and base URL.
- Run in **parallel** across workers; isolated data makes this safe.
- In CI, run a fast smoke set on every pull request and the full suite on merge or nightly.
- Save **traces, screenshots and videos on failure**, so a failure can be debugged without re-running it.
- Publish a readable report (HTML report, test management tool) and track pass rate and duration over time.

## Flaky tests

A flaky test is one that can both pass and fail on the same code. Google has written that a noticeable share of its tests showed some flakiness, which is why big teams treat it as an engineering problem, not bad luck.

**Common causes and fixes:**

| Cause | Example | Fix |
|---|---|---|
| Timing and waits | Clicking before the button is enabled; `sleep(2000)` that is sometimes too short | Use auto-waiting and web-first assertions such as `expect(locator).toBeVisible()`; never fixed sleeps |
| Shared or leftover data | Two tests edit the same user in parallel | Unique data per test; clean up |
| Test order dependence | A test only passes after another runs | Make every test independent |
| Unstable environment | Staging service slow or down | Mock or stub third-party services; health-check before running |
| Async UI updates | Assert a count before the list finishes loading | Assert on the final state with a retrying assertion |
| Time and randomness | Tests fail around midnight or with random input | Control the clock; seed random generators |
| Animations | Clicking an element that is still moving | Disable animations in test mode |
| Brittle locators | Selectors tied to layout break with styling changes | Role, label or test id locators |

**How to handle flakiness as a team:**

1. **Detect:** track each test's results over many runs; a test that fails then passes on retry with no code change is flaky.
2. **Quarantine** the flaky test into a separate, non-blocking run so it stops blocking everyone, with a ticket and an owner.
3. **Find the root cause** using traces, logs and by running it many times in a loop (`--repeat-each=50`).
4. **Fix and return** it to the main suite.

Retries help absorb rare infrastructure blips, but **a retry is not a fix**. If a test needs retries to pass, log it as flaky and fix the cause, or retries will hide real bugs, including race conditions in the product itself.

## Interview questions

**Q:** Explain the framework you built or would build.

Describe the layers: tests in business language, page objects for UI, API clients for setup, fixtures for shared setup, data builders, environment config, CI integration with parallel runs, and reports with traces on failure. Mention how it handles flakiness and secrets.

**Q:** What is the page object model and why use it?

A design pattern where each page or component is a class exposing user actions, hiding locators and interaction details. It removes duplication and means UI changes are fixed in one place.

**Q:** A test passes locally and fails in CI. How do you debug?

Compare environments (browser version, screen size, data, timing, parallelism), read the CI trace and screenshots, run it repeatedly in CI-like conditions, and check for shared data or fixed sleeps.

**Q:** Why are fixed sleeps bad?

They are either too short (flaky) or too long (slow), and usually both at different times. Waiting for a specific condition is faster and reliable.

**Q:** Should you just add retries to fix flaky tests?

No. Retries can absorb rare infrastructure issues, but each flaky test should be tracked, quarantined if needed, and fixed at its cause, because retries can also hide real product bugs.

## Further reading

- [Page object models (Playwright docs)](https://playwright.dev/docs/pom) the official example of page objects in Playwright
- [Eradicating non-determinism in tests (Martin Fowler)](https://martinfowler.com/articles/nonDeterminism.html) the causes of flaky tests and how to remove them
- [Flaky tests at Google and how we mitigate them](https://testing.googleblog.com/2016/05/flaky-tests-at-google-and-how-we.html) flakiness at very large scale
