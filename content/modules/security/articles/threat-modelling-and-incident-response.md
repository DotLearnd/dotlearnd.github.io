---
title: Threat modelling, secure design and incident response
summary: Find design flaws early with STRIDE, keep secrets out of code, log what matters, handle vulnerability reports, understand firewalls and VPNs, and respond to incidents in a calm, structured way.
level: advanced
minutes: 18
---
Fixing a design flaw on a whiteboard costs minutes; fixing it after a breach costs months. This article is about security as an engineering process rather than individual bugs. After it you will be able to run a lightweight threat model with STRIDE, manage secrets and security logs properly, explain the network controls in front of your services, set up a vulnerability disclosure channel, and describe how a team should respond when something goes wrong.

## Threat modelling: thinking like an attacker, early

Threat modelling is a structured way to find what could go wrong with a system **before** you build it, or before you change it. It does not need special tools. It boils down to four questions, popularised by Adam Shostack:

1. **What are we working on?** Draw the system.
2. **What can go wrong?** Brainstorm threats systematically.
3. **What are we going to do about it?** Decide mitigations, or consciously accept risks.
4. **Did we do a good job?** Review, and revisit when the design changes.

### Step 1: draw the data flow and the trust boundaries

Take a feature: users of a photo sharing app upload profile pictures, which are resized and stored.

```flow
title: Profile picture upload, with trust boundaries
Browser -> API gateway: HTTPS upload (crosses internet boundary)
API gateway -> Upload service: authenticated request
Upload service -> Object storage: original file
Upload service -> Queue: resize job
Queue -> Resizer: job (image parsing happens here)
Resizer -> Object storage: thumbnails
Upload service -> Database: photo metadata
note: Trust boundaries sit where data moves between owners or privilege levels: internet to gateway, service to storage, and user-supplied bytes into the image parser.
```

A **trust boundary** is any place where data or control passes between areas with different levels of trust. Threats cluster there, so mark them clearly.

### Step 2: walk through STRIDE

**STRIDE**, created at Microsoft, is a checklist of six threat types. Each one breaks a security property.

| Threat | Property broken | Question to ask | Example in the upload feature | Typical mitigation |
|--------|-----------------|-----------------|-------------------------------|--------------------|
| **S**poofing | Authentication | Can someone pretend to be another user or service? | Upload a picture to someone else's profile | Authenticate every request; derive user ID from the token, not the form |
| **T**ampering | Integrity | Can data be changed in transit or at rest? | Swap another user's stored image | Authorisation on storage paths, TLS, signed upload URLs that expire |
| **R**epudiation | Non-repudiation | Can someone deny doing something? | "I never uploaded that offensive image" | Audit logs with user, time and request ID in a tamper-resistant store |
| **I**nformation disclosure | Confidentiality | Can data leak to the wrong people? | GPS location in photo metadata exposed publicly; guessable file URLs | Strip EXIF data, random object names, private bucket |
| **D**enial of service | Availability | Can someone exhaust resources? | Upload a 2 GB file or a "decompression bomb" image | Size limits, pixel limits, rate limits, timeouts in the resizer |
| **E**levation of privilege | Authorisation | Can someone gain rights they should not have? | Malicious image exploits a parser bug to run code in the resizer | Patched image library, sandboxed resizer with no network or credentials |

Go element by element and arrow by arrow through the diagram, asking each STRIDE question. Write down every threat, even ones you will accept.

### Step 3 and 4: decide, track and revisit

For each threat, choose to **mitigate**, **eliminate** (remove the feature or the data), **transfer**, or **accept**, using likelihood and impact to prioritise. Turn mitigations into tickets with owners, and add tests where possible (for example, "uploading a 50 MB file returns 413"). Revisit the model when the design changes; a threat model is a living document, not a one-time gate.

> **Tip:** In a system design interview, spend one or two minutes on "what could go wrong" using STRIDE on your own diagram. It is rare and it impresses.

## Secure design habits

Threat modelling is one part of a **secure software development lifecycle**. The others, in the order they appear:

- **Requirements:** write security and abuse cases next to user stories ("a user must not be able to view another user's orders").
- **Design:** threat model, choose proven components (identity provider, framework's CSRF protection) over home-made ones.
- **Code:** secure coding guidelines, peer review that looks at authorisation and input handling.
- **Automated checks in CI:** **SAST** (static analysis of your code), **SCA** (scanning dependencies for known vulnerabilities), secret scanning, and infrastructure-as-code scanning.
- **Testing:** **DAST** (scanning the running app), plus penetration tests for high-risk systems.
- **Operations:** patching, monitoring, incident response.

Moving checks earlier ("shifting left") is cheaper but does not replace runtime defences.

## Secrets management

A **secret** is anything that grants access: database passwords, API keys, private keys, signing secrets, OAuth client secrets. Leaked secrets are among the most common causes of cloud breaches, often through a public Git repository.

Rules that prevent most incidents:

- **Never put secrets in source code**, container images, front-end bundles or logs. Anything shipped to a browser or mobile app is public.
- **Keep local `.env` files out of Git** with `.gitignore`, and use separate secrets per environment.
- **Store production secrets in a secrets manager** (HashiCorp Vault, AWS Secrets Manager, Google Secret Manager, Azure Key Vault) and fetch them at runtime with an identity that can read only what it needs.
- **Prefer short-lived credentials** to long-lived keys. A CI pipeline can exchange its own OIDC identity token for temporary cloud credentials, so no static key exists to leak.
- **Rotate** secrets regularly and immediately when people leave or exposure is suspected.
- **Scan** commits for secrets (GitHub secret scanning with push protection, gitleaks, trufflehog) so mistakes are caught before or right after they happen.

```yaml
permissions:
  id-token: write
  contents: read
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: aws-actions/configure-aws-credentials@v4
        with:
          role-to-assume: arn:aws:iam::123456789012:role/deploy-orders-service
          aws-region: ap-south-1
```

This GitHub Actions workflow obtains temporary AWS credentials for one narrowly scoped role, with no stored access key.

> **Common mistake:** Deleting a leaked key from the latest commit and moving on. It is still in Git history, forks and caches, and bots scan public repositories within minutes. **Revoke or rotate the secret first**, then clean history.

## Security logging

Logs are how you notice an attack and reconstruct it afterwards. Log the events that matter:

- logins (success and failure), logouts, MFA changes, password resets,
- authorisation failures,
- admin and privileged actions, permission and role changes,
- input validation failures that look like attacks,
- configuration changes and deployments.

Each entry needs enough context: a UTC timestamp, the user or service identity, source IP, action, target resource, outcome and a request ID to correlate across services. Structured (JSON) logs make searching and alerting far easier.

```json
{
  "ts": "2026-12-11T09:42:17Z",
  "event": "auth.login.failed",
  "user": "user-42",
  "ip": "203.0.113.25",
  "reason": "bad_password",
  "attempts_last_10m": 7,
  "request_id": "b7d0c1e4"
}
```

Equally important is what **not** to log: passwords, session IDs and tokens, API keys, full card numbers, and sensitive personal data such as Aadhaar or health information. Encode user-supplied values before logging so an attacker cannot inject fake lines. Ship logs to a central store that application hosts cannot modify or delete, keep them for a defined period, and turn the important patterns into **alerts** (many failed logins, an admin login from a new country, a sudden spike in 403s). A log nobody reads is an expensive diary.

## Network security basics

Application security sits on top of network controls. Know what each one does and does not do.

| Control | What it does | Limits |
|---------|--------------|--------|
| **Stateless packet filter** (for example cloud network ACLs) | Allows or denies packets by IP, port and protocol, one packet at a time | Must allow return traffic explicitly; no awareness of connections |
| **Stateful firewall** (for example cloud security groups) | Tracks connections, so replies to allowed outbound traffic are let back in | Does not understand application content |
| **Web application firewall (WAF)** | Inspects HTTP to block common attack patterns, bots and abusive rates | Can be bypassed; does not fix vulnerable code |
| **IDS / IPS** | Detects (IDS) or blocks (IPS) suspicious traffic using signatures and anomalies | False positives; limited visibility into encrypted traffic |
| **VPN** | Encrypted tunnel: site-to-site between networks, or remote access for staff (IPsec, WireGuard, TLS-based) | Traditionally grants broad network access once connected |
| **Zero trust network access** | Authenticates and authorises each user and device per application, from anywhere | Needs strong identity and device management |
| **DDoS protection** | Absorbs or filters floods at the edge, usually at a CDN or cloud provider | Application-level floods still need rate limits |

Design ideas that tie these together:

- **Segmentation:** put databases and internal services in private subnets with no inbound internet access, and allow only the specific flows the design needs (the app servers may reach the database on its port; nothing else may).
- **Session managers or bastion hosts** for admin access, never SSH open to the internet.
- **Default deny** inbound, and restricted outbound traffic, which also blunts SSRF and malware calling home.

## Vulnerability disclosure

Sooner or later someone outside your team will find a vulnerability. Make it easy for them to tell you instead of posting it publicly.

- Publish a **vulnerability disclosure policy**: how to report, what is in scope, how quickly you will respond, and a promise not to take legal action against good-faith research (safe harbour).
- Add a **security.txt** file (RFC 9116) at `/.well-known/security.txt` so researchers can find the contact.
- Acknowledge reports quickly, keep the reporter informed, fix, then credit them if they wish. Many organisations follow **coordinated disclosure**, often with a deadline around 90 days before details are published.
- For widely used software, fixed vulnerabilities get a **CVE** identifier, and severity is commonly expressed with a **CVSS** score. A **bug bounty** programme adds rewards and a platform for managing reports.

```text
Contact: mailto:security@korkai.example
Expires: 2027-12-31T23:59:59Z
Policy: https://korkai.example/security/disclosure
Preferred-Languages: en, hi
```

## Incident response

An **incident** is an event that actually or potentially compromises the confidentiality, integrity or availability of systems or data: a leaked key, ransomware, a data exposure, an account takeover wave. The widely taught lifecycle comes from NIST SP 800-61. (NIST revised the guide in 2025 to align with its Cybersecurity Framework 2.0, but the classic phases below are still what most interviewers expect.)

```flow
title: Incident response lifecycle
Preparation -> Detection and analysis: alerts, reports, triage
Detection and analysis -> Containment: stop the spread
Containment -> Eradication: remove the cause
Eradication -> Recovery: restore and watch closely
Recovery -> Post-incident review: blameless, with actions
Post-incident review -> Preparation: improve runbooks, controls, detection
```

1. **Preparation.** Before anything happens: an on-call rotation, an incident commander role, runbooks for likely incidents, contact lists (legal, communications, cloud provider), centralised logs, backups that are tested and kept separate from production, and practice through tabletop exercises.
2. **Detection and analysis.** Triage alerts and reports, confirm whether it is a real incident, assess scope and severity, and start a timeline. Preserve evidence: snapshot affected machines and keep logs before changing things.
3. **Containment.** Limit the damage quickly: revoke leaked credentials, disable compromised accounts, isolate affected hosts, block attacker IPs, take a feature offline if needed.
4. **Eradication.** Remove the root cause: patch the vulnerability, remove malware and backdoors, close the misconfiguration.
5. **Recovery.** Restore from clean backups or rebuild from known-good images, bring services back gradually, and monitor closely for the attacker returning.
6. **Post-incident review.** A **blameless** review of what happened, why, what went well and badly, with concrete, owned action items. The goal is to fix systems and processes, not to punish people, because blame makes people hide mistakes.

A worked example, a cloud access key found in a public GitHub repository:

- **Contain:** deactivate the key immediately, before anything else.
- **Analyse:** search cloud audit logs (for example CloudTrail) for every action made with that key since it was committed: new users, new keys, launched instances, data read from storage.
- **Eradicate:** delete anything the attacker created, rotate any other secrets they could have read, remove the key from Git history.
- **Recover:** replace the static key with short-lived credentials and enable secret scanning with push protection.
- **Review:** why was a long-lived key on a laptop, and why did no scanner catch it?

Incidents also have **legal duties**. In India, CERT-In directions issued in 2022 require many organisations to report specified cyber incidents within six hours of noticing them, and the Digital Personal Data Protection Act, 2023 adds duties around personal data breaches. Rules change, so involve your legal and compliance team early and check the current official requirements.

## Interview questions

**Q:** What is threat modelling and when should you do it?

It is a structured way to identify what can go wrong with a system and decide how to address it: model the system, find threats, choose mitigations and review. Do it during design, before significant changes, and revisit it when the architecture evolves, because design flaws are far cheaper to fix early.

**Q:** Explain STRIDE with an example for each letter.

Spoofing: logging in as someone else with a stolen token. Tampering: modifying an order total in transit. Repudiation: denying a transfer when there is no audit log. Information disclosure: an exposed storage bucket. Denial of service: flooding an expensive search endpoint. Elevation of privilege: a normal user calling an admin API that lacks an authorisation check.

**Q:** A developer accidentally pushed an API key to a public repository. What do you do?

Revoke or rotate the key immediately, because bots find public secrets within minutes. Then check audit logs for any use of the key, clean up anything created with it, remove it from history, and prevent recurrence with secret scanning, push protection and short-lived credentials.

**Q:** What should and should not go into security logs?

Log authentication events, authorisation failures, privileged actions, configuration changes and suspicious input, with timestamp, identity, source, action, outcome and request ID. Never log passwords, tokens, keys, full card numbers or sensitive personal data, and protect logs from tampering.

**Q:** What is the difference between a stateless and a stateful firewall?

A stateless filter judges each packet on its own by address, port and protocol, so return traffic needs explicit rules. A stateful firewall tracks connections and automatically allows replies to permitted traffic. Cloud network ACLs are typically stateless; security groups are stateful.

**Q:** How does zero trust differ from a traditional VPN model?

A traditional VPN treats anyone connected as inside the trusted network with broad access. Zero trust authenticates and authorises every request based on user identity, device posture and context, granting access per application regardless of network location.

**Q:** What are the phases of incident response?

Preparation, detection and analysis, containment, eradication, recovery, and post-incident review, following NIST's lifecycle. The cycle feeds lessons back into preparation.

## Further reading

- [OWASP Threat Modeling Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html)
- [OWASP Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)
- [OWASP Logging Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)
- [securitytxt.org, about RFC 9116](https://securitytxt.org/)
- [NIST SP 800-61, Incident Response Recommendations](https://csrc.nist.gov/pubs/sp/800/61/r3/final)
