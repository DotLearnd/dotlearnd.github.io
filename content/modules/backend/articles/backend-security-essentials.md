---
title: Backend security essentials - validation, secrets, rate limits, CORS and safe uploads
summary: The security work every backend engineer does day to day - validating input at the boundary, parameterised queries, storing secrets, rate limiting and abuse protection, CORS done right, safe file uploads, logging without leaking data, and keeping dependencies patched.
level: intermediate
minutes: 16
---
Security is not only the security team's job. Most real breaches start with ordinary backend code: a query built with string concatenation, an API key committed to GitHub, an endpoint with no rate limit that lets someone try a million passwords, or an upload feature that accepts anything. The security course goes deep on attacks; this lesson is the practical checklist a backend engineer applies to every service. Interviewers ask "how would you secure this API?" in backend and system design rounds, and a calm, organised answer from this list scores well.

## 1. Validate input at the boundary

Treat everything from outside as untrusted: request bodies, query strings, headers, cookies, uploaded files, webhooks, even data from your own mobile app (users can call your API directly).

- **Validate with a schema** at the edge of the service: types, required fields, lengths, ranges, formats, allowed values. Libraries like Pydantic (FastAPI), Zod, Joi or Bean Validation make this declarative.
- **Reject unknown fields** where possible, so clients cannot sneak in `is_admin: true` (a **mass assignment** attack).
- **Validate meaning, not only shape:** quantity between 1 and 20, a date not in the past, an id that belongs to this user.

```python
from pydantic import BaseModel, Field, ConfigDict

class CreateOrder(BaseModel):
    model_config = ConfigDict(extra="forbid")        # unknown fields are an error
    restaurant_id: int = Field(gt=0)
    items: list[int] = Field(min_length=1, max_length=50)
    note: str = Field(default="", max_length=200)
```

## 2. Never build queries from strings

Use **parameterised queries** or an ORM, always. The database then treats values as data, never as SQL.

```python
# Dangerous: input becomes SQL
cur.execute(f"SELECT * FROM users WHERE email = '{email}'")
# Safe: the driver sends the value separately
cur.execute("SELECT * FROM users WHERE email = %s", (email,))
```

The same idea applies to shell commands (avoid passing user input to a shell), LDAP, XPath and NoSQL queries (for example, MongoDB operators like `$ne` inside JSON input).

## 3. Check authorisation on every request

Authentication says who the user is; **authorisation** says what they may do. The most common serious API bug is **broken object-level authorisation**: `GET /orders/1043` returns order 1043 to anyone logged in, not only its owner. Every handler that loads an object by id must check that the caller is allowed to see or change it, ideally in one shared place (a policy layer or database row-level security), not copied into each handler.

## 4. Keep secrets out of code

API keys, database passwords, signing keys and tokens must never be in the repository, in client-side code, or in logs.

- Load them from **environment variables** or a **secrets manager** (AWS Secrets Manager, GCP Secret Manager, Vault, or your platform's secret store).
- Give each service its **own** credentials with the least privilege it needs.
- **Rotate** secrets regularly and immediately if one leaks. Deleting a leaked key from a later commit is not enough; it stays in git history and bots scan public repositories within minutes. Revoke it.
- Turn on secret scanning in your repository host.

## 5. Rate limiting and abuse protection

Without limits, one client (malicious or buggy) can exhaust your service or your budget.

- Limit **per user, per API key and per IP** with algorithms like token bucket or sliding window, usually in an API gateway or a shared store like Redis.
- Tighter limits on sensitive endpoints: login, OTP sending, password reset, signup. OTP endpoints are a favourite target because each SMS costs money.
- Return **429 Too Many Requests** with a `Retry-After` header.
- Add **account lockout or increasing delays** after repeated failed logins, and CAPTCHA for suspicious patterns.
- Set **request size limits** and **timeouts** so huge bodies or slow clients cannot tie up workers.

## 6. CORS, explained correctly

**CORS (cross-origin resource sharing)** controls which websites' JavaScript may read responses from your API in a browser. It is **not** a server-side access control: tools like curl ignore it entirely.

- Allow only the origins you trust: `Access-Control-Allow-Origin: https://app.example.com`.
- Never combine `Access-Control-Allow-Origin: *` with credentials (cookies); browsers block it, and reflecting any origin back with credentials allowed is a real vulnerability.
- If you use cookies for auth, also protect state-changing requests against **CSRF** (SameSite cookies, CSRF tokens).

## 7. Safe file uploads

Uploads combine several risks: huge files, malware, files that are actually scripts, and path tricks in file names.

- Enforce a **maximum size** and check the **real type** from the file's content, not just the extension or the `Content-Type` header.
- **Rename** files with a random id; never use the user's file name as a path (`../../etc/passwd`).
- Store uploads in **object storage** (S3, GCS) outside the web root, and serve them from a separate domain or with `Content-Disposition: attachment`, so an uploaded HTML file cannot run as your site.
- Scan for malware where it matters, and re-encode images to strip hidden content.

## 8. Log safely

Logs are essential for investigating incidents, but they leak data easily.

- Log security events: logins, failed logins, permission denials, password changes, admin actions.
- **Never log** passwords, OTPs, full card numbers, tokens or session cookies; mask personal data such as phone numbers.
- Include request ids and user ids so you can trace what happened.

## 9. Errors and headers

- Return generic error messages to clients ("Something went wrong"), with details only in server logs. Stack traces in responses reveal internals.
- Use HTTPS everywhere and set security headers (HSTS, `X-Content-Type-Options: nosniff`, a Content-Security-Policy for web apps).

## 10. Dependencies and updates

Most code in your service is someone else's. Keep a lockfile, run dependency scanning (Dependabot, `npm audit`, `pip-audit`), update regularly, and remove packages you no longer use. Major incidents such as Log4Shell came from a single widely used library.

## A checklist for "how would you secure this API?"

1. HTTPS only, authentication on every endpoint that needs it.
2. Object-level authorisation checks in one shared layer.
3. Schema validation at the boundary, unknown fields rejected.
4. Parameterised queries everywhere.
5. Secrets in a secrets manager, least privilege, rotation.
6. Rate limits, with stricter ones on login and OTP endpoints.
7. Strict CORS, CSRF protection for cookie-based auth.
8. Safe uploads, safe logs, generic errors.
9. Dependency scanning and patching.

## Interview questions

**Q:** What is broken object-level authorisation?

When an API returns or changes an object by id without checking that the caller owns or may access it, so any logged-in user can read others' data by changing the id.

**Q:** A developer committed an API key to a public repo and then deleted it. Is it safe now?

No. It stays in git history and may already have been copied by bots. Revoke and rotate the key immediately, then check logs for misuse.

**Q:** Does CORS protect your API from attackers?

No. CORS only controls which web pages a browser lets read your responses. Non-browser clients ignore it, so the server must still authenticate and authorise every request.

**Q:** How do you protect an OTP-sending endpoint?

Rate limit per phone number, per IP and per account, add increasing delays and CAPTCHA for suspicious use, cap daily sends, and monitor cost, because each OTP costs money and the endpoint can be abused to spam people.

## Further reading

- [OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/) short, practical guides for every topic here
- [OWASP Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html) storing, rotating and auditing secrets
- [OWASP SQL Injection Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html) parameterised queries and other defences
