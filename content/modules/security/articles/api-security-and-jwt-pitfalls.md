---
title: API security and JWT pitfalls
summary: The ways real APIs get broken - broken object level authorisation (IDOR), mass assignment, missing rate limits, excessive data exposure - and the JWT mistakes that keep appearing in interviews and breaches, with fixes for each.
level: intermediate
minutes: 17
---
Most modern products are a frontend talking to JSON APIs, and attackers know it. They skip the UI and call the API directly with modified IDs, extra fields and stolen tokens. The OWASP API Security Top 10 exists because API flaws differ from classic web flaws: the most common one is not injection but simply asking for someone else's data. This lesson walks through the API risks that matter most, then the JSON Web Token (JWT) mistakes that interviewers love.

## Broken object level authorisation (BOLA / IDOR)

The number one API risk. The API checks that you are logged in, but not that the object you asked for is yours.

```http
GET /api/orders/10452
Authorization: Bearer <token for user 77>
```

If order 10452 belongs to user 91 and the server returns it anyway, that is BOLA, also called **IDOR** (insecure direct object reference). Attackers loop over IDs and download everyone's orders.

The fix is an ownership check on every object access, done on the server:

```python
@app.get("/api/orders/<int:order_id>")
@login_required
def get_order(order_id):
    order = Order.query.filter_by(id=order_id, user_id=current_user.id).first()
    if order is None:
        abort(404)          # same answer as "doesn't exist", so IDs can't be probed
    return order.to_json()
```

Random UUIDs make guessing harder but are **not** a fix; IDs leak through URLs, logs and shared links. Centralise the rule (a policy layer, or database row level security like Postgres RLS) so no endpoint forgets it.

**Broken function level authorisation** is the cousin: a normal user calls `DELETE /api/admin/users/5` because the admin endpoint only hid its button in the UI. Every endpoint checks the caller's role on the server.

## Mass assignment

Frameworks that bind JSON straight onto models invite this:

```http
PATCH /api/users/me
{"name": "Asha", "role": "admin", "credits": 99999}
```

If the handler does `user.update(**request.json)`, the user just made themselves an admin. Fix: accept an explicit allow-list of fields (a DTO or schema), and never bind request bodies directly to database models.

## Excessive data exposure

APIs often return the whole database row and let the frontend pick what to show. The hidden fields (email, phone, password hash, internal flags) are still in the response for anyone to read in dev tools. Return only what the client needs, through response schemas, and review responses as part of code review.

## Rate limiting and resource consumption

Without limits, attackers brute-force logins, scrape the whole catalogue, run up your SMS or AI bills, or knock the service over with expensive queries. Defences:

- Rate limits per user, API key and IP, stricter on login, signup, password reset and OTP endpoints.
- Pagination with a maximum page size.
- Limits on request body size, upload size and query depth (important for GraphQL).
- Timeouts on downstream calls.
- Return `429 Too Many Requests` with a `Retry-After` header.

## Other API risks worth naming

- **Broken authentication:** weak login flows, no MFA, tokens that never expire, credentials in URLs.
- **SSRF:** an endpoint that fetches a user-supplied URL can be pointed at internal services or the cloud metadata endpoint. Allow-list destinations and block private ranges.
- **Security misconfiguration:** verbose error messages with stack traces, permissive CORS (`Access-Control-Allow-Origin: *` with credentials), debug endpoints left on.
- **Improper inventory:** old `/v1` endpoints or staging APIs still running without the fixes applied to `/v2`.
- **Unsafe consumption of third-party APIs:** trusting data from a partner API without validating it.

## JWTs in one minute

A **JSON Web Token** is three base64url parts joined by dots: `header.payload.signature`.

```text
header:  {"alg": "RS256", "typ": "JWT", "kid": "2026-key-1"}
payload: {"sub": "user_77", "role": "member", "iss": "https://auth.example.com",
          "aud": "orders-api", "exp": 1765560000, "iat": 1765559100}
```

The signature proves the token was issued by whoever holds the key and has not been changed. It does **not** encrypt anything: anyone can base64-decode the payload, so never put secrets or personal data in it.

## The JWT mistakes that get exploited

1. **Not verifying the signature.** Some code calls `decode()` instead of `verify()` and trusts whatever payload arrives. An attacker edits `"role": "admin"` and walks in.
2. **Accepting `alg: none`.** Old libraries treated an unsigned token as valid. Pin the expected algorithm on the server; never let the token choose.
3. **Algorithm confusion.** A server expecting RS256 (public/private key) is tricked into HS256 (shared secret), and the attacker signs with the *public* key as the HMAC secret. Again, pin the algorithm per key.
4. **Weak HMAC secrets.** An HS256 secret like `secret123` can be brute-forced offline from one captured token. Use long random secrets, or asymmetric keys.
5. **Skipping claim checks.** Validate `exp` (expired), `nbf`, `iss` (who issued it) and `aud` (is it meant for this API). Without `aud`, a token for one service works on another.
6. **Long-lived tokens with no revocation.** A JWT is valid until it expires, even after logout or a password change. Keep access tokens short (5 to 15 minutes), use refresh tokens that can be revoked, and rotate on use.
7. **Storing tokens where scripts can read them.** A token in `localStorage` is stolen by any XSS. An `HttpOnly`, `Secure`, `SameSite` cookie is safer for browser apps, combined with CSRF protection.

Correct verification, in JavaScript with a well-known library:

```javascript
import { jwtVerify, createRemoteJWKSet } from "jose";

const jwks = createRemoteJWKSet(new URL("https://auth.example.com/.well-known/jwks.json"));

export async function verify(token) {
  const { payload } = await jwtVerify(token, jwks, {
    algorithms: ["RS256"],                 // pinned
    issuer: "https://auth.example.com",
    audience: "orders-api",
  });                                       // throws if expired, wrong issuer or audience, or bad signature
  return payload;
}
```

## Sessions or JWTs?

| | Server sessions | JWT access tokens |
|---|---|---|
| Where state lives | Server store (Redis, DB) | In the token |
| Revocation | Delete the session, instant | Hard; wait for expiry or keep a deny-list |
| Scaling | Needs a shared store | Any service can verify with the public key |
| Good fit | Classic web apps | Many services, mobile clients, third-party APIs |

A strong interview answer: neither is "more secure" by itself. JWTs trade easy revocation for stateless verification, so you compensate with short lifetimes and refresh tokens.

## Interview questions

**Q:** What is IDOR and how do you prevent it?

An API returns or changes an object without checking the caller owns it. Prevent it with a server-side ownership or permission check on every object access, ideally enforced centrally.

**Q:** Why isn't a random UUID enough to fix IDOR?

IDs leak through links, logs and responses, so unguessable IDs only slow attackers; authorisation must still be checked.

**Q:** What is the alg none attack?

A token with `"alg": "none"` and no signature is accepted by a library that lets the token pick its algorithm. Pin allowed algorithms on the server.

**Q:** Which claims should a server check on a JWT?

The signature with a pinned algorithm, then `exp`, `nbf`, `iss` and `aud`, plus any scope or role the endpoint needs.

**Q:** How do you log out a user who has a JWT?

Keep access tokens short-lived, revoke the refresh token on logout, and for urgent cases maintain a deny-list of token IDs (`jti`) until they expire.

## Further reading

- [OWASP API Security Top 10](https://api-security.owasp.org/) the list of API-specific risks with examples
- [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) patterns for getting access control right
