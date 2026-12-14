---
title: Cloud and software supply chain security
summary: Securing what you run and what you build with - the shared responsibility model, IAM and least privilege, secrets management, public bucket and metadata mistakes, then the software supply chain - dependencies, CI/CD pipelines, signed artefacts, SBOMs and the SLSA levels.
level: advanced
minutes: 18
---
Two kinds of incident dominate recent breach reports. The first is cloud misconfiguration: a public storage bucket, an access key pushed to GitHub, a role that can do anything. The second is the software supply chain: a poisoned package, a compromised build server, a CI token that lets an attacker ship their own release. Both are about trust in things you did not write yourself. This lesson explains how each goes wrong and the controls that security and platform interviews expect you to know.

## The shared responsibility model

Cloud providers secure the **cloud itself**: data centres, hardware, the hypervisor, the managed service internals. You secure **what you put in the cloud**: identities and permissions, network rules, data, OS patches on your VMs, application code and configuration. The split moves with the service type:

| Service | Provider handles | You handle |
|---|---|---|
| IaaS (VMs) | Hardware, hypervisor | OS, patches, network rules, apps, data, IAM |
| PaaS / containers | Plus OS and runtime | App, config, data, IAM |
| SaaS / serverless | Almost everything | Data, access, configuration |

Almost every cloud breach falls on the customer side of this line.

## IAM and least privilege

**Identity and access management** decides who can do what to which resource. Principles:

- **Least privilege:** grant only the actions and resources needed. `s3:GetObject` on one bucket, not `s3:*` on `*`.
- **Roles over long-lived keys:** workloads assume roles and get short-lived credentials automatically. Humans sign in through SSO with MFA, not shared access keys.
- **Separate accounts or projects** for production, staging and experiments, so a mistake in one cannot touch another.
- **Guardrails:** organisation-level policies that forbid dangerous actions everywhere (for example, disabling audit logs or making buckets public).
- **Review and remove** unused permissions and identities regularly; cloud tools can report which permissions a role actually used.

A narrow policy looks like this:

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Action": ["s3:GetObject"],
    "Resource": "arn:aws:s3:::korkai-reports/*"
  }]
}
```

## Secrets management

Secrets (database passwords, API keys, signing keys) leak through Git history, Docker image layers, CI logs, chat messages and environment dumps in error pages. Rules:

- Never commit secrets. Run a secret scanner in pre-commit hooks and CI; enable push protection on the repository.
- Store them in a **secrets manager** (cloud secret stores or HashiCorp Vault), fetched at runtime with an identity, not baked into images.
- Prefer **short-lived, automatically rotated** credentials; dynamic database credentials are ideal.
- If a secret leaks, **rotate it first**, then clean up. Removing it from Git does not un-leak it; bots scan public commits within minutes.

## Classic cloud misconfigurations

- **Public storage buckets** holding backups or customer files. Block public access at the account level and allow exceptions deliberately.
- **Open management ports** and databases reachable from the internet.
- **Metadata endpoint abuse:** an SSRF bug lets an attacker ask the instance metadata service for the machine's credentials. Require token-based metadata access (for example IMDSv2 on AWS) and block metadata from containers that do not need it.
- **Disabled or unwatched audit logs:** without them you cannot tell what an attacker did.
- **Over-permissive Kubernetes:** pods running as root, privileged containers, service accounts bound to cluster-admin.

Cloud security posture tools scan accounts continuously for these, but the cheapest fix is infrastructure as code with policy checks in review, so the mistake never ships.

## The software supply chain

Your production system includes every dependency, base image, build tool and CI runner involved in making it. An attacker who compromises any of them reaches all of your users. Real patterns:

- **Malicious packages:** typosquatting (`reqeusts` instead of `requests`), or a hijacked maintainer account publishing a bad version.
- **Dependency confusion:** an internal package name is published on the public registry with a higher version, and builds pull the public one.
- **Compromised build systems:** the source is clean but the build server injects code into the artefact.
- **Leaked CI secrets:** a workflow triggered by an outside pull request runs with secrets, and the PR prints them.

```flow
title: Where the supply chain can be attacked
Source repo -> CI build: stolen maintainer account
Dependencies -> CI build: typosquat or hijacked package
CI build -> Artefact: tampered build step
Artefact -> Registry: unsigned image swapped
Registry -> Production: deployed without verification
```

## Defending the supply chain

**Dependencies**

- Pin versions with **lock files** and review dependency updates like code.
- Use automated update and vulnerability tools so known CVEs get patched quickly.
- Scope internal package names and point builds at a private registry to block dependency confusion.
- Prefer well-maintained packages; a tiny library with one maintainer is a risk worth weighing.

**CI/CD pipelines**

- Give each pipeline job the **least privilege** it needs; read-only tokens by default.
- Do not expose secrets to workflows triggered by forks or untrusted pull requests.
- Pin third-party CI actions to a full commit SHA, not a moving tag.
- Require reviews and branch protection on the main branch; nobody pushes straight to production.
- Use short-lived **OIDC** credentials from CI to the cloud instead of stored keys.

**Artefacts**

- **Sign** images and releases (for example with Sigstore's cosign) and verify signatures before deploy, using an admission policy in Kubernetes.
- Generate an **SBOM** (software bill of materials) for each build, listing every component and version, so when a new CVE drops you can answer "are we affected?" in minutes.
- Record **provenance**: signed metadata saying which source commit and which build system produced the artefact.

## SLSA in brief

**SLSA** (Supply-chain Levels for Software Artifacts) is a framework of increasing guarantees about builds. In plain terms, the build track asks:

- Is there **provenance** describing how the artefact was built?
- Is that provenance **generated and signed by the build platform**, not by a script a developer could edit?
- Is the build platform **hardened**, with builds isolated from each other so one cannot tamper with another?

Moving up the levels makes it progressively harder for anyone, including an insider, to ship an artefact that did not come from the reviewed source.

## Interview questions

**Q:** Explain the shared responsibility model.

The provider secures the underlying cloud (hardware, hypervisor, managed service internals); the customer secures identities, configuration, network rules, data and their own code. The split shifts with IaaS, PaaS and SaaS.

**Q:** An AWS access key was pushed to a public GitHub repo. What do you do?

Revoke and rotate it immediately, check audit logs for use of that key, assess and contain any damage, then remove it from history and add secret scanning so it does not recur.

**Q:** What is dependency confusion?

A build that checks both private and public registries pulls a public package with the same name as an internal one and a higher version. Fix with scoped names and a private registry as the only source.

**Q:** What is an SBOM and why does it help?

A machine-readable list of every component and version in a build. When a new vulnerability is announced, you can find affected services immediately.

**Q:** How do you stop a compromised CI pipeline from reaching production?

Least-privilege, short-lived credentials; no secrets for untrusted triggers; pinned actions; protected branches; signed artefacts with provenance; and deploy-time verification that rejects unsigned or unknown images.

## Further reading

- [SLSA framework](https://slsa.dev/) levels and requirements for trustworthy builds
- [OWASP Top 10 CI/CD Security Risks](https://owasp.org/www-project-top-10-ci-cd-security-risks/) the common ways pipelines are attacked
- [OWASP Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html) storing, rotating and auditing secrets
