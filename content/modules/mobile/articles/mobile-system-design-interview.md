---
title: The mobile system design interview
summary: How to run a mobile system design round - clarifying requirements, drawing the client architecture, offline-first data and sync, API shape for phones, pagination, images, push notifications, background work, battery and data limits, releases and feature flags - with a full worked example of a chat app.
level: advanced
minutes: 18
---
Mobile system design rounds look like backend design rounds, but the focus is the app. Interviewers want to see how you structure the client, how data moves between the phone and the server, and how the app behaves on a slow train with 5% battery. You still talk about the backend, but mainly where it shapes the client: API design, push, sync and rollout. This lesson gives you a structure for the 45 minutes and a worked example.

## A structure for the round

1. **Clarify (5 minutes):** core features, platforms (Android, iOS or both), scale, offline needs, and what is out of scope.
2. **High-level picture (5 minutes):** the app, the API, push service and any CDN.
3. **Client architecture (10 to 15 minutes):** layers, data flow and state.
4. **Deep dives (15 minutes):** two or three of offline sync, pagination, images, real-time updates, background work, security.
5. **Quality and operations (5 minutes):** testing, monitoring, releases, feature flags.

Say this plan out loud at the start. It shows you can manage the time.

## Clarifying questions worth asking

- Which features are in scope for this round? For a chat app: one-to-one messages, groups, media, read receipts?
- Must the app work offline? Can users write while offline, or only read?
- How fresh must data be? Real time, or within a minute?
- How many users and how much data per user? A chat app with years of history needs local pagination.
- Any constraints: low-end devices, poor networks, strict privacy rules?

## Client architecture

Most modern apps on both platforms follow a similar layered shape, and Google's Android architecture guide describes it well.

```flow
title: Client layers
UI screens -> ViewModel: user events
ViewModel -> Repository: requests data
Repository -> Local database: read and write
Repository -> Network client: fetch and send
Network client -> API server: HTTPS
Local database -> ViewModel: observed updates
```

- **UI layer:** screens built with Jetpack Compose or SwiftUI (or older views), showing state and sending user events.
- **State holder:** a ViewModel (or observable model on iOS) that turns data into UI state and survives configuration changes such as rotation.
- **Data layer:** repositories that decide whether to read from the local database, the network or both, hiding that choice from the UI.
- **Local storage:** Room or SQLite on Android, Core Data, SwiftData or SQLite on iOS.
- **Networking:** Retrofit or OkHttp, URLSession, with a shared client for auth headers, retries and logging.

The key idea to state: **the local database is the single source of truth for the UI.** The network updates the database; the UI observes the database. This gives offline support and consistent screens almost for free.

Mention dependency injection (Hilt or manual on Android, initialiser injection on iOS) for testability, and modularisation by feature for large teams.

## Offline-first and sync

For reading offline, cache server data in the local database and show it immediately, then refresh in the background.

For writing offline (sending a message on the train), use an outbox:

1. Save the new item locally with a client-generated id and a status of `pending`.
2. Show it in the UI right away (an optimistic update).
3. A sync worker sends pending items when the network is available.
4. The server stores it and returns the server id and timestamp; the client marks it `sent`.
5. On failure, retry with backoff; after repeated failures show an error the user can act on.

The client-generated id makes retries safe: if the same message is sent twice, the server recognises the id and does not create a duplicate. That is idempotency, and saying the word earns credit.

For **conflicts** (the same item edited on two devices), pick a rule and explain it: last write wins using server timestamps, per-field merges, or for collaborative text, specialised approaches such as CRDTs. Most interview answers only need last write wins plus a note on its limits.

## API shape for mobile

- **Cursor-based pagination:** `GET /conversations/42/messages?before=<cursor>&limit=50`. Cursors stay stable when new items arrive, unlike page numbers.
- **Small payloads:** send only fields the screen needs; compress responses.
- **Delta sync:** `GET /changes?since=<token>` returns only what changed since the last sync token, which saves data and battery.
- **Versioning:** old app versions stay installed for months, so the API must keep supporting them, or the app must be able to force an upgrade when truly necessary.

## Real-time updates

Options, from simplest to most real time:

- **Polling** at an interval: simple but wasteful.
- **Push notifications** (FCM on Android, APNs on iOS) to wake the app or tell it to sync. Delivery is not guaranteed and can be delayed, so treat a push as a hint to fetch, not as the data itself.
- **A persistent connection** (WebSocket) while the app is in the foreground for instant updates. Mobile operating systems close such connections in the background, so combine it with push.

A common answer for chat: WebSocket in the foreground, push notifications in the background, and a delta sync whenever the app opens, to fill any gaps.

## Images and media

- Use a mature image library (Coil or Glide on Android, Kingfisher or SDWebImage on iOS, or the platform's own async image loading) for memory and disk caching.
- Request images sized for the screen from a CDN that resizes on demand.
- Show placeholders or blurred previews while loading.
- For uploads, compress on the device, upload in the background with resumable or chunked uploads, and show progress.

## Background work, battery and data

Both platforms limit background work to protect battery. Use WorkManager on Android and BGTaskScheduler or background URLSession transfers on iOS, rather than trying to keep the app alive. Batch network calls, respect low-data and low-power modes, avoid frequent wake-ups, and prefer Wi-Fi for large downloads such as offline media.

## Performance

Talk about cold start time (defer non-essential work after the first screen appears), smooth scrolling (avoid heavy work on the main thread, use lazy lists), memory (load images at the right size), and app size (remove unused resources, use app bundles and on-demand resources).

## Releases and operations

Mobile releases are slow to undo: a bad build stays on phones until users update. So:

- **Staged rollouts** (Play Console percentage rollouts, App Store phased release) to catch problems with a few users first.
- **Feature flags** and remote config to turn features off without a new release.
- **Crash and performance monitoring** with alerts on crash-free user rate.
- **Analytics** on key funnels, with privacy rules respected.
- **Forced upgrade** support for rare critical cases.

## Worked example: a chat app

Requirements: one-to-one and small group chat, text and images, offline reading and sending, read receipts, millions of users.

- **Client:** chat list screen and conversation screen in Compose or SwiftUI; ViewModels expose UI state; a `MessageRepository` reads from a local database table of messages indexed by conversation and timestamp.
- **Sending:** outbox pattern with client-generated message ids, optimistic display, a background sync worker, idempotent server handling.
- **Receiving:** WebSocket in the foreground; push notifications in the background that trigger a delta sync; the database update refreshes the screen.
- **History:** cursor-based pagination loading older messages from the server as the user scrolls up, stored locally.
- **Images:** compressed and uploaded in the background with progress; thumbnails shown first; full images loaded from a CDN on tap.
- **Read receipts:** sent in batches rather than per message, to save requests.
- **Security:** tokens in the Keychain or Keystore-encrypted storage; HTTPS; mention end-to-end encryption as a larger topic if the interviewer wants it.
- **Operations:** staged rollout, crash monitoring, a feature flag on the new media viewer.

## Interview questions

1. **Why make the local database the single source of truth?** The UI always reads one consistent place, offline works naturally, and network results simply update the database.
2. **How do you let users send messages while offline?** An outbox of pending items with client-generated ids, optimistic UI, background sync with retries, and idempotent server handling.
3. **Why cursor-based pagination instead of page numbers?** Cursors stay correct when new items are inserted; page numbers shift and cause duplicates or gaps.
4. **Can you rely on push notifications to deliver chat messages?** No. Delivery can be delayed or dropped; use push as a signal to sync and keep a delta sync on app open.
5. **How do you roll out a risky new feature in a mobile app?** Ship it behind a remote feature flag, enable it for a small share, watch crashes and metrics, then expand; use staged store rollouts for the build itself.
6. **What do you do differently for users on slow networks and low-end phones?** Smaller payloads and images, caching, delta sync, lazy loading, deferring non-essential start-up work and respecting data-saver modes.

## Further reading

- [Android developers: guide to app architecture](https://developer.android.com/topic/architecture) - layers, single source of truth and offline-first guidance.
- [OWASP Mobile Application Security](https://mas.owasp.org/) - security points to raise in a design round.
