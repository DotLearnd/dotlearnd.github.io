---
title: Frontend security
summary: The security topics frontend interviews cover - XSS and how frameworks help, Content Security Policy, CSRF and SameSite cookies, where to store tokens, CORS, clickjacking, third-party scripts and dependencies, and safe handling of user content.
level: intermediate
minutes: 16
---
Frontend code runs on the user's device, inside a browser full of their cookies, sessions and personal data. A single injection bug can let an attacker act as the user. Interviewers for frontend and full-stack roles ask security questions to see whether you know the common attacks and the browser features that stop them. This lesson covers the topics that come up most, with the defences you should name.

## Cross-site scripting (XSS)

XSS happens when an attacker gets their script to run in your page, in your users' browsers. Once it runs, it can read anything the page can: tokens in storage, form values, and the page content. It can also make requests as the user.

There are three classic types:

- **Stored XSS:** malicious input is saved (for example in a comment) and shown to other users later.
- **Reflected XSS:** input from the URL or a form is echoed straight back into the page.
- **DOM-based XSS:** client-side JavaScript takes untrusted data (such as `location.hash`) and writes it into the page unsafely.

```javascript
// Dangerous: treats user input as HTML
commentEl.innerHTML = comment.text;

// Safe: treats user input as text
commentEl.textContent = comment.text;
```

Modern frameworks escape values by default. In React, `{comment.text}` inside JSX is rendered as text, not HTML. The risk returns when you opt out: React's `dangerouslySetInnerHTML`, Vue's `v-html`, Angular's bypass functions, or building HTML strings yourself. If you must render user-supplied HTML, such as rich text from an editor, sanitise it with a well-maintained sanitiser (DOMPurify is widely used) and keep the allowed tags small.

Other XSS sinks people forget:

- `href` and `src` attributes with `javascript:` URLs. Allow only `https:` (and perhaps `mailto:`) links from users.
- `eval`, `new Function` and `setTimeout` with string arguments.
- Inline event handler attributes built from data.

## Content Security Policy (CSP)

CSP is an HTTP response header that tells the browser which sources of script, style, images and connections the page may use. It is a second line of defence: even if an injection slips through, a strict CSP can stop the injected script from running.

```text
Content-Security-Policy: default-src 'self'; script-src 'self' 'nonce-r4nd0m'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'
```

Key ideas:

- Avoid `'unsafe-inline'` for scripts. Use nonces (a random value per response, added to each allowed script tag) or hashes instead.
- `object-src 'none'` blocks old plugin content.
- `frame-ancestors` controls who may embed your page in a frame, which helps against clickjacking.
- Roll out with `Content-Security-Policy-Report-Only` first, so you see what would break before enforcing.

## CSRF and SameSite cookies

Cross-site request forgery tricks a logged-in user's browser into sending a request to your site from another site. If your site relies on cookies for authentication, the browser attaches them automatically, so a hidden form on an attacker's page could, for example, change the user's email address.

Defences:

- **SameSite cookies:** `SameSite=Lax` (the default in modern browsers) stops cookies being sent on most cross-site sub-requests and form posts. `SameSite=Strict` is tighter.
- **CSRF tokens:** a random token tied to the session, included in forms or a header, and checked by the server.
- **Check the Origin header** on state-changing requests.
- **Never change state with GET requests.**

APIs that use a bearer token in an `Authorization` header, sent by your JavaScript, are not exposed to classic CSRF in the same way, because the browser does not add that header automatically. They are, however, exposed to XSS if the token is readable by scripts.

## Where should tokens live?

This is a favourite interview question, and the honest answer is a trade-off.

- **localStorage or sessionStorage:** easy to use, but any script on the page, including injected script, can read it.
- **HttpOnly, Secure, SameSite cookies:** scripts cannot read them, which limits the damage from XSS, but you must handle CSRF.
- **In memory only:** lost on reload; often combined with a refresh token in an HttpOnly cookie.

A common modern approach is a short-lived access token in memory plus a refresh token in an HttpOnly cookie, or a backend-for-frontend that keeps tokens on the server entirely. Whatever you choose, XSS prevention is still the most important defence, because a script running in your page can act as the user anyway.

## CORS is not a security wall for your server

Cross-Origin Resource Sharing controls whether a browser lets JavaScript on one origin read responses from another. It protects users' browsers; it does not stop someone calling your API with curl. Mistakes to avoid:

- Reflecting any `Origin` back in `Access-Control-Allow-Origin` while also allowing credentials.
- Using `*` with credentials (browsers reject it, so people "fix" it by reflecting the origin, which is worse).

Always enforce authentication and authorisation on the server, whatever CORS says.

## Clickjacking

An attacker loads your page inside an invisible frame and tricks the user into clicking buttons on it. Prevent framing with CSP `frame-ancestors 'none'` (or a list of trusted origins), or the older `X-Frame-Options: DENY` header.

## Third-party scripts and dependencies

Every analytics tag, chat widget and npm package runs with your page's privileges.

- Keep the number of third-party scripts small and review what each one does.
- Use Subresource Integrity (`integrity` attribute) for scripts from CDNs, so a modified file is rejected.
- Lock dependency versions, run `npm audit` or a similar scanner in CI, and update regularly.
- Be careful with packages that run install scripts.

## Other good habits

- Serve everything over HTTPS and set `Strict-Transport-Security`.
- Do not put secrets (API keys with real power) in frontend code; anything shipped to the browser is public.
- Validate input on the client for user experience, and again on the server for security.
- Use `rel="noopener noreferrer"` on links that open untrusted pages in a new tab (modern browsers apply `noopener` by default for `target="_blank"`, but it is still a good habit to know).
- Set `X-Content-Type-Options: nosniff` so browsers do not guess content types.

## Interview questions

1. **What is XSS and how do you prevent it?** Untrusted data runs as script in your page. Encode output by default (frameworks do this), avoid raw HTML sinks, sanitise any rich HTML, block `javascript:` URLs, and add a strict CSP.
2. **How does React protect against XSS, and how can you still introduce it?** JSX escapes values; you reintroduce risk with `dangerouslySetInnerHTML`, unsafe URLs in `href`, or direct DOM manipulation.
3. **What is CSP and how would you roll it out?** A header that restricts where scripts and other resources load from; start in report-only mode, use nonces or hashes, then enforce.
4. **Explain CSRF and two defences.** A cross-site page makes the browser send an authenticated request; defend with SameSite cookies, CSRF tokens and Origin checks.
5. **Where should a SPA store access tokens?** Discuss the trade-off: localStorage is exposed to XSS; HttpOnly cookies need CSRF protection; short-lived in-memory tokens plus a refresh cookie or a backend-for-frontend is common.
6. **Does CORS protect your API?** No. It controls browser reads across origins; the server must still authenticate and authorise every request.

## Further reading

- [MDN: Content Security Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP) - how CSP works with examples.
- [OWASP: Cross Site Scripting Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html) - output encoding rules by context.
- [OWASP: CSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html) - tokens, SameSite and Origin checks.
- [OWASP: Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) - cookie flags and session handling.
