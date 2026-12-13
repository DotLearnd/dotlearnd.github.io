---
title: CDNs and blob storage
summary: Where large files like images and videos actually live, how object storage works, how a CDN serves them close to users, and how uploads and cache invalidation fit into a design.
level: intermediate
minutes: 12
---
Text and numbers fit in a database. Photos, videos, PDFs and backups do not. Almost every design question that involves user content, from Instagram to Google Drive to Netflix, needs two pieces you will learn here: blob (object) storage to keep the files, and a content delivery network (CDN) to serve them quickly worldwide. After this lesson you will be able to explain both, draw a safe upload path, and handle cache invalidation when files change.

## Why not put files in the database?

Imagine storing each 3 MB photo as a column in your users table. A backup now copies terabytes of images every night. Every read of a profile row drags the image through the database's memory, pushing out the small hot rows the database should be caching. Replication sends every image to every replica.

Databases are built for many small, structured reads and writes. Large files want something different: cheap storage per gigabyte, huge total capacity, and simple whole-file reads. That is object storage.

The standard pattern: **store the file in object storage, store its metadata and location in the database.**

```flow
title: Files in object storage, metadata in the database
App server -> Object storage: PUT photos/u42/9f3c.jpg
App server -> Database: INSERT photo (id, owner, key, size, created_at)
note: The database row is a few hundred bytes; the 3 MB file lives elsewhere.
```

## How object storage works

Amazon S3, Google Cloud Storage and Azure Blob Storage all follow the same model:

- **Buckets** hold **objects**. An object is a blob of bytes plus metadata such as content type.
- Each object has a **key**, like `photos/u42/9f3c.jpg`. The slashes look like folders but the store is really a flat key-value map.
- You **PUT** and **GET** whole objects over HTTP. You do not edit the middle of an object; you replace it.
- Data is copied across several machines and zones, so S3 advertises eleven nines of durability: losing a stored object is extremely unlikely.
- It is cheap compared with database storage, and scales to effectively unlimited size.

The trade-off is latency. A GET from object storage might take tens of milliseconds, which is fine for a file but too slow to serve every image view to millions of users around the world from one region. That is where the CDN comes in.

## What a CDN does

A CDN is a network of servers, called edge locations or points of presence, spread across many cities. When a user in Chennai requests an image, the request goes to a nearby edge, not to your origin in Virginia.

```flow
title: First and second request through a CDN
User in Chennai -> CDN edge Chennai: GET /img/9f3c.jpg
CDN edge Chennai -> Object storage: miss, fetch from origin
Object storage -> CDN edge Chennai: image (cache 1 year)
CDN edge Chennai -> User in Chennai: image
note: The next user in Chennai gets the image straight from the edge, in a few milliseconds.
```

Benefits:

- **Lower latency**: the round trip to a nearby edge is a few milliseconds instead of a couple of hundred.
- **Less origin load**: if 98 percent of requests hit the edge, your storage sees only 2 percent.
- **Absorbs spikes and attacks**: a viral image or a flood of junk traffic hits the CDN's huge capacity, not yours.

Examples include Cloudflare, Amazon CloudFront, Akamai and Fastly.

### Pull and push

- A **pull CDN** fetches from your origin on the first miss, as above. Easy to set up, and the usual choice.
- A **push CDN** has you upload content to the CDN ahead of time. Useful when you know exactly what will be requested, such as a big game patch or a film release.

## Controlling what the CDN caches

The CDN obeys HTTP caching headers from your origin:

```http
Cache-Control: public, max-age=31536000, immutable
```

This says any cache may keep the file for a year and it will never change. Perfect for files whose name includes their content hash, like `app.3f9a1c.js` or a photo key with a random ID.

For content that does change, use a short lifetime:

```http
Cache-Control: public, max-age=60
```

Private, per-user responses should say `Cache-Control: private` or `no-store` so the CDN never serves one user's data to another.

## Invalidation: the hard part

A user replaces their profile photo. The CDN still has the old one cached for a year. What now?

1. **Versioned names (best)**: never overwrite. Upload the new photo under a new key, like `avatars/u42/v2.jpg`, and update the database. Old URLs stay cached harmlessly; new pages point at the new URL. No purge needed.
2. **Purge**: ask the CDN to drop a path. It works, but takes seconds to minutes to spread to every edge, and purge APIs are rate limited.
3. **Short lifetimes**: accept that changes appear within, say, 60 seconds.

In interviews, say "content-addressed or versioned keys, so files are immutable and can be cached forever". It shows you understand why invalidation is painful.

> **Tip:** Most "hard" CDN problems disappear once files never change in place.

## A safe upload path

A naive upload sends a 200 MB video through your app servers, tying them up for minutes. Instead, let the client upload straight to object storage with a **pre-signed URL**.

```seq
title: Upload with a pre-signed URL
actors: Client, App server, Object storage, Queue
Client -> App server: I want to upload a 200 MB video
App server -> App server: check auth, quota, file type
App server --> Client: pre-signed PUT URL, valid 15 min
Client -> Object storage: PUT video bytes directly
Object storage --> Client: 200 OK
Object storage -> Queue: event: new object uploaded
note: A worker picks up the event to scan, transcode or make thumbnails.
```

A pre-signed URL is a link signed with your credentials that allows exactly one operation on one key for a short time. The client never gets your keys, your servers never touch the bytes, and you still control who can upload what.

For very large files, use **multipart upload**: split the file into parts, say 10 MB each, upload them in parallel, retry only failed parts, then ask the store to join them.

## Processing after upload

Uploaded files usually need work: virus scanning, making thumbnails, transcoding video into several resolutions, stripping location data from photos. Do this asynchronously. The storage service emits an event, a queue holds it, and workers process it and write the results back to storage, updating the database row's status from `processing` to `ready`. The user sees "processing" for a few seconds instead of waiting on a slow request.

## Private files

Not everything should be public. For a private document in a Drive-like app:

- Keep the bucket private.
- When an authorised user asks for the file, the app server checks permissions and returns a **pre-signed GET URL** valid for a few minutes, or a signed CDN URL.
- The link expires, so forwarding it is low risk.

## Storage classes and cost

Object stores offer cheaper classes for data you rarely read, such as S3 Standard-IA or Glacier. A photo app might move images older than a year to a cheaper class automatically with a lifecycle rule. Mentioning this shows cost awareness, which interviewers value at senior levels.

## Interview questions

**Q:** Why store images in object storage instead of the database?

Databases are optimised for small structured rows; large blobs bloat backups, replication and memory. Object storage is cheaper per gigabyte, scales without limit and is very durable. The database keeps only metadata and the object key.

**Q:** How does a CDN reduce latency?

It caches content at edge servers in many cities, so users fetch from a nearby edge rather than a distant origin. Only cache misses go back to the origin, which also cuts origin load.

**Q:** A user updates their profile picture but still sees the old one. How do you fix it?

The CDN is serving a cached copy. The cleanest fix is to give each upload a new versioned key and update the URL in the database, so files are immutable and the new URL is a fresh cache entry. A purge also works but is slower and rate limited.

**Q:** How would you let users upload 2 GB videos without overloading your servers?

The app server checks permissions and returns a pre-signed URL, and the client uploads straight to object storage using multipart upload with parallel, retryable parts. An upload event then triggers asynchronous processing such as transcoding.

**Q:** How do you serve private files through a CDN?

Keep the bucket private and have the app issue short-lived signed URLs or signed cookies after checking permissions. The CDN validates the signature, so only users with a fresh link can fetch the file.

**Q:** Pull CDN or push CDN?

Pull for most sites: it fetches on demand and needs no upload step. Push when you know the content in advance and want it on every edge before demand arrives, such as a large software release.

## Further reading

- [What is a CDN? (Cloudflare Learning Center)](https://www.cloudflare.com/learning/cdn/what-is-a-cdn/)
- [Cache-Control header (MDN)](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Cache-Control)
- [Sharing objects with presigned URLs (Amazon S3 docs)](https://docs.aws.amazon.com/AmazonS3/latest/userguide/ShareObjectPreSignedURL.html)
