---
title: Security and accessibility testing
summary: Two areas testers are increasingly expected to cover - security checks a QA engineer can run (access control and IDOR, input handling, sessions, headers, dependency and DAST scans with OWASP ZAP) and accessibility testing against WCAG 2.2 (keyboard, screen readers, contrast, automated checks with axe in Playwright), plus how to fit both into CI.
level: intermediate
minutes: 16
---
Security bugs and accessibility barriers are among the most expensive defects a product can ship. One leaks data; the other locks out users and, in many countries, creates legal risk. Neither needs a specialist for the first line of defence. A tester who knows what to look for catches a large share of problems before release. QA and SDET interviews now often ask "how would you test this for security?" or "how do you check accessibility?" This lesson gives practical answers.

A rule before anything else: **only run security tests against systems you are authorised to test**, normally your own team's test environments. Scanning or probing other people's systems without permission can be illegal, even with good intentions.

## Part 1: security testing for testers

### Access control: the most common serious bug

Broken access control tops the OWASP Top 10 web risks. The classic form is an insecure direct object reference (IDOR): the app checks that you are logged in, but not that the record belongs to you.

Test it with two test accounts:

1. Log in as user A, open an order, and note its id or URL, for example `/api/orders/1042`.
2. Log in as user B and request the same id.
3. Expected: 403 or 404. A bug: B sees or changes A's order.

Repeat for every object type (invoices, files, messages) and every method (view, edit, delete, export). Also test role boundaries: can a normal user reach admin endpoints by calling them directly, even if the button is hidden?

```python
import requests

BASE = "https://staging.example.test/api"

def test_user_b_cannot_read_user_a_order(token_a, token_b):
    order = requests.post(f"{BASE}/orders", json={"item": "book"},
                          headers={"Authorization": f"Bearer {token_a}"}).json()
    r = requests.get(f"{BASE}/orders/{order['id']}",
                     headers={"Authorization": f"Bearer {token_b}"})
    assert r.status_code in (403, 404)
```

Automating these checks in your API suite is one of the highest-value security tests a team can have.

### Input handling

Try input that could be interpreted as code or commands, and check that it is treated as plain data:

- A single quote `'` or `' OR '1'='1` in search and login fields (possible SQL injection: watch for database errors or unexpected results).
- `<script>alert(1)</script>` or `<img src=x onerror=alert(1)>` in names, comments and profile fields, then view the page where it is shown (possible XSS).
- Very long strings, unusual encodings and file uploads with the wrong type or a double extension such as `photo.jpg.html`.
- URLs in fields where the server fetches them (possible server-side request forgery).

You are not trying to exploit anything; you are looking for signs that input is not handled safely, then reporting them for developers or security engineers to confirm.

### Authentication and sessions

- Lockout or rate limiting after repeated failed logins.
- Error messages that do not reveal whether an email is registered.
- Password reset links that expire, work once, and cannot be reused.
- Logout and password change actually end the session (an old token or cookie should stop working).
- Session cookies marked `Secure`, `HttpOnly` and with a suitable `SameSite` value.
- No tokens, passwords or personal data in URLs, logs or error pages.

### Headers, configuration and dependencies

Check responses for security headers such as `Content-Security-Policy`, `Strict-Transport-Security` and `X-Content-Type-Options`, and that error pages do not show stack traces. Make sure dependency scanning (for example `npm audit`, or GitHub's Dependabot alerts) runs in CI and that someone reviews the results.

### Automated scanning with OWASP ZAP

ZAP is a free, open-source web application scanner. Its baseline scan crawls a site and reports passive findings (missing headers, insecure cookies) without attacking it, which makes it safe to run against your own staging environment on every build.

```bash
docker run -t ghcr.io/zaproxy/zaproxy:stable zap-baseline.py -t https://staging.example.test
```

Its full scan actively sends attack payloads and should run only against test environments you own, with the team's agreement. Scanners find common issues; they do not replace manual access-control tests or a proper security review.

### SAST, DAST and where testers fit

- **SAST (static analysis):** scans source code for risky patterns. Runs in CI, often owned by developers.
- **DAST (dynamic analysis):** tests the running application from outside, like ZAP.
- **Manual testing and threat modelling:** finds logic flaws such as IDOR that tools miss.

A tester's strongest contribution is usually the manual and API-level checks, plus making sure the automated tools run and their results are tracked.

## Part 2: accessibility testing

### WCAG in brief

The Web Content Accessibility Guidelines (WCAG), currently version 2.2, are organised under four principles, often remembered as POUR:

- **Perceivable:** text alternatives for images, captions for video, enough colour contrast.
- **Operable:** everything works with a keyboard, no keyboard traps, enough time, visible focus.
- **Understandable:** clear labels and instructions, predictable behaviour, helpful error messages.
- **Robust:** works with assistive technologies, using correct HTML semantics.

Success criteria have levels A, AA and AAA. Most organisations and laws target level AA. Two AA numbers worth knowing: normal text needs a contrast ratio of at least 4.5:1 with its background, and large text at least 3:1.

### Manual checks every tester can do

1. **Keyboard only:** unplug the mouse. Can you reach and use every control with Tab, Shift+Tab, Enter, Space and arrow keys? Is the focus always visible? Does focus move into dialogs and back out when they close?
2. **Screen reader pass:** use NVDA (Windows, free), VoiceOver (macOS and iOS) or TalkBack (Android) on key flows. Are buttons and fields announced with meaningful names? Are errors announced?
3. **Zoom and reflow:** zoom to 200% and 400%. Content should reflow without horizontal scrolling or overlapping text.
4. **Colour and contrast:** check text contrast, and make sure colour is not the only way information is shown (an error shown only in red fails for many users).
5. **Forms:** every field has a visible, associated label; errors say what is wrong and how to fix it.
6. **Media:** videos have captions; nothing flashes more than three times a second.

### Automated checks with axe and Playwright

Automated tools catch only part of the issues, such as missing labels, missing alt text and low contrast, but they catch them on every build. axe-core integrates with Playwright:

```typescript
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('home page has no detectable accessibility violations', async ({ page }) => {
  await page.goto('https://staging.example.test/');
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();
  expect(results.violations).toEqual([]);
});
```

Treat a clean automated report as a starting point, not proof of accessibility. Keyboard and screen reader testing on real flows are still needed.

## Fitting both into the process

- **Shift left:** include security and accessibility acceptance criteria in stories ("only the order owner can view it"; "the dialog is usable by keyboard").
- **Automate the repeatable parts:** access-control API tests, dependency scanning, a ZAP baseline scan and axe checks in CI.
- **Explore the rest:** a security-focused and an accessibility-focused exploratory session for each significant feature.
- **Report clearly:** for security issues, follow your team's private reporting process instead of posting details in public channels.

## Interview questions

1. **How would you test for IDOR?** Create a resource as user A, request it as user B by id, and expect 403 or 404; repeat for each object type and action.
2. **What is the difference between SAST and DAST?** SAST analyses source code; DAST tests the running application from outside.
3. **What does a ZAP baseline scan do, and where is it safe to run?** It crawls and reports passive findings without attacking; run it on environments you own, such as staging.
4. **What are the four WCAG principles?** Perceivable, operable, understandable and robust.
5. **What contrast ratio does WCAG AA require for normal text?** At least 4.5:1, and 3:1 for large text.
6. **Is passing axe enough to call a page accessible?** No. Automated tools catch only part of the issues; keyboard and screen reader testing are still needed.

## Further reading

- [OWASP ZAP documentation](https://www.zaproxy.org/docs/) - baseline and full scans, automation and CI use.
- [W3C: WCAG 2 overview](https://www.w3.org/WAI/standards-guidelines/wcag/) - the guidelines and what changed in 2.2.
- [OWASP: Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) - how access control should work, and what to test.
