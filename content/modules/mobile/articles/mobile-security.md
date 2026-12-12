---
title: Mobile app security
summary: What mobile interviews expect you to know about security - why the app binary is public, storing secrets with the Keychain and Android Keystore, HTTPS rules and certificate pinning, safe authentication tokens, deep links and intents, WebViews, logging, tampering and root detection, and the OWASP MASVS checklist.
level: intermediate
minutes: 15
---
A mobile app runs on a device you do not control. Anyone can download it, unpack it, read its strings, watch its network traffic through a proxy, and run it on a rooted or jailbroken phone. Good mobile security starts from that fact: the client is not trusted, and the server makes the final decisions. This lesson covers the topics that come up in Android and iOS interviews and the platform tools that handle each one.

## Rule one: the app binary is public

An APK or IPA can be decompiled. Strings, endpoints and embedded keys can be extracted in minutes with free tools. So:

- **Never ship secrets** that give real power, such as a payment provider's secret key, an admin API key or a database password. Keep those on your server; the app calls your server, and the server calls the provider.
- **Publishable or client keys** (for example a maps SDK key restricted to your app's package and signing certificate) are fine, because they are designed to be public and are restricted on the provider's side.
- **Enforce rules on the server.** A price, a discount or a premium feature unlocked only by a client-side check will be bypassed.

Code obfuscation (R8 on Android, and the fact that Swift compiles to native code) raises the effort for attackers but does not hide secrets. Treat it as a speed bump, not a lock.

## Storing data on the device

Ask first: does this data need to be stored at all? If it does, choose storage by sensitivity.

- **Tokens, passwords and keys:** on iOS, the Keychain, with an accessibility setting such as "after first unlock, this device only" so items do not move to other devices through backups unless you want them to. On Android, keys in the Android Keystore, which can be hardware-backed and non-exportable; use them to encrypt the small secrets you store.
- **Ordinary preferences:** SharedPreferences, DataStore or UserDefaults are fine for settings that are not secret. They are plain files readable on a rooted device.
- **Databases and files:** use the platform's app-private storage. Enable iOS Data Protection classes for files. Encrypt databases that hold personal data, using a key kept in the Keychain or Keystore.
- **Caches and screenshots:** sensitive screens (banking balances, OTPs) can leak through the app-switcher snapshot or keyboard caches. Both platforms let you hide content when the app goes to the background and mark text fields as secure.

## Network security

- **HTTPS everywhere.** iOS App Transport Security blocks plain HTTP by default. Android blocks cleartext traffic by default for apps targeting Android 9 (API 28) and above, configurable in the Network Security Configuration file. Do not add broad exceptions to make a development server work and then ship them.
- **Validate certificates properly.** Never override the platform's validation with code that trusts every certificate; this is a classic finding in security reviews.
- **Certificate pinning** means the app accepts only specific certificates or public keys for your domain, which stops interception even when a device trusts an extra certificate authority. It adds risk: if you rotate certificates without updating the pins, the app stops working. Pin to public keys, include a backup pin, and plan rotation. Many apps reserve pinning for high-risk traffic such as payments.

## Authentication on mobile

- Use the system browser for OAuth sign-in (ASWebAuthenticationSession on iOS, Custom Tabs on Android), not an embedded WebView, so the app never sees the user's password for the identity provider and the user can trust the address bar.
- Use the **authorization code flow with PKCE**. Mobile apps cannot keep a client secret, and PKCE stops a stolen authorisation code being used by another app.
- Keep **access tokens short-lived** and refresh tokens in secure storage. Support server-side revocation so a stolen or lost device can be signed out.
- **Biometrics** (Face ID, fingerprint) are best used to unlock a key stored in the Keychain or Keystore, rather than as a yes or no flag the app checks. A flag can be bypassed with a debugger; a key that the hardware releases only after biometric success is much stronger.

## Deep links, intents and app links

Deep links let other apps and websites open screens in your app, which also means any app or web page can send you crafted input.

- Treat every parameter from a deep link as untrusted input. Validate it and never perform sensitive actions (payments, account changes) directly from a link without the user confirming in the app.
- Prefer **verified links**: Android App Links and iOS Universal Links prove that your app owns the domain, unlike custom URL schemes that any app can register.
- On Android, do not export activities, services or broadcast receivers unless they must be reachable from other apps. Set `android:exported` explicitly; apps targeting Android 12 and above must declare it for components with intent filters.
- Use explicit intents for your own components and be careful with `PendingIntent` flags; mark them immutable unless they must be mutable.

## WebViews

WebViews are a common source of serious bugs.

- Load only your own trusted content where possible.
- Keep JavaScript disabled unless you need it.
- Be very careful with JavaScript bridges (`addJavascriptInterface` on Android, script message handlers on iOS). Any page loaded in the WebView may be able to call them. Expose the minimum and check the origin.
- Do not allow file access from web content.

## Logging and analytics

Logs and crash reports leave the device. Do not log tokens, passwords, full card numbers or personal data. Strip debug logging from release builds. Review what third-party SDKs collect; they run with your app's permissions and appear in your privacy disclosures.

## Tampering, rooting and jailbreaking

Apps can check for signs of a rooted or jailbroken device, a debugger or a modified binary, and Google's Play Integrity API and Apple's App Attest let your server check that requests come from a genuine copy of your app on a genuine device.

Be realistic in interviews: determined attackers can bypass client-side checks. These checks are useful layers for high-risk apps (banking, games with real money), especially when the server uses attestation results, but the real protection remains server-side validation, rate limits and fraud detection.

## Permissions and privacy

Request permissions only when needed and at the moment they make sense, with a clear explanation. Prefer less invasive options such as the photo picker over full photo library access, or approximate over precise location. Both app stores require privacy disclosures that must match what the app and its SDKs actually do.

## OWASP MASVS as a checklist

The OWASP Mobile Application Security Verification Standard (MASVS) groups requirements into areas such as storage, cryptography, authentication, network, platform interaction, code quality, resilience and privacy. The companion testing guide explains how to test each one. Mentioning MASVS and walking through a few of its areas is a strong way to structure an answer to "how would you review this app's security?"

## Interview questions

1. **Can you store an API secret safely inside a mobile app?** No. The binary can be decompiled; keep powerful secrets on your server and ship only restricted, publishable keys.
2. **Where would you store an access token on iOS and Android?** The iOS Keychain; on Android, data encrypted with a key from the Android Keystore.
3. **What is certificate pinning and what is its main risk?** The app accepts only specific keys for your domain, blocking interception; a rotation without updating pins breaks the app, so use backup pins.
4. **Why use PKCE for mobile OAuth?** The app cannot keep a client secret; PKCE binds the code to the app instance that started the flow.
5. **How can deep links be abused, and how do you protect against it?** Crafted links pass untrusted input or trigger actions; validate parameters, require in-app confirmation, and use verified App Links or Universal Links.
6. **Is root or jailbreak detection enough to protect a banking app?** No. It is one layer; the server must validate requests, use attestation and detect fraud.

## Further reading

- [OWASP Mobile Application Security (MASVS and MASTG)](https://mas.owasp.org/) - the standard and the testing guide.
- [OWASP: Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html) - why secrets belong on the server.
- [Android developers: app architecture guide](https://developer.android.com/topic/architecture) - layers that keep security logic in the right place.
