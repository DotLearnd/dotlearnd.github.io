---
title: Design a file sync service like Google Drive
summary: A walkthrough of Dropbox or Google Drive style storage - chunking files, content-addressed deduplication, metadata versus block storage, the sync protocol between devices, conflict handling, sharing and notifications.
level: advanced
minutes: 14
---
Save a file on your laptop and it appears on your phone a few seconds later. Edit a 2 GB video and only the changed part uploads. Two people edit the same file offline and nobody loses work. A file sync service hides a lot of engineering behind a folder icon. After this lesson you will be able to design one, with the two ideas that make it efficient: splitting files into chunks, and keeping metadata separate from file contents.

## Step 1: Requirements

Functional:

- Upload, download, delete and rename files and folders.
- Sync automatically across a user's devices.
- Keep file version history.
- Share files and folders with others, with view or edit permission.
- Work offline and sync when back online.

Non-functional:

- Durability: never lose a file.
- Efficient on bandwidth: small edits to big files should not re-upload the whole file.
- Changes appear on other devices within seconds.
- Scale: say 100 million users, 50 million daily active, each with a few thousand files.

Estimates: with 100 million users averaging 10 GB, total stored data is around 1 exabyte before deduplication. Storage cost dominates, so deduplication matters.

## Step 2: Split files into chunks

Instead of treating a file as one blob, split it into **chunks** of about 4 MB. Identify each chunk by the **hash of its content** (for example SHA-256). A file is then just an ordered list of chunk hashes.

```text
holiday.mov  (10 MB)
  chunk 1  sha256: 9f2c...  (4 MB)
  chunk 2  sha256: a71e...  (4 MB)
  chunk 3  sha256: 03bd...  (2 MB)
```

Benefits:

- **Delta sync**: edit the end of the file, and only the last chunk's hash changes. Upload one chunk, not the whole file.
- **Resumable transfers**: a failed upload resumes from the last finished chunk.
- **Parallel transfers**: upload several chunks at once.
- **Deduplication**: identical chunks share one stored copy, across versions and even across users. A popular installer uploaded by 100,000 users is stored once.

Fixed-size chunks have a weakness: inserting one byte at the start shifts every boundary, so every chunk hash changes. **Content-defined chunking** picks boundaries from the data itself, using a rolling hash, so an insertion only changes the chunks near it. Mention it as the refinement.

## Step 3: Metadata and blocks are separate systems

```flow
title: Two stores for two kinds of data
Desktop client -> Sync service: commit file version (list of chunk hashes)
Sync service -> Metadata DB: files, versions, folders, permissions
Desktop client -> Block service: upload missing chunks
Block service -> Object storage: chunk 9f2c... stored by hash
Sync service -> Notification service: folder changed
Notification service -> Phone client: you have changes
note: Small structured metadata in a database; large immutable chunks in object storage.
```

**Block storage** holds chunks in object storage, keyed by hash. Chunks never change once written, so they are easy to replicate and cache.

**Metadata database** holds:

- `files`: file ID, owner, parent folder, name, current version, deleted flag.
- `versions`: file ID, version number, list of chunk hashes, size, modified time, device.
- `chunks`: hash, size, reference count (for garbage collection).
- `shares`: who can access which folder or file, with which role.
- A per-user or per-namespace **change journal**: an ordered log of every change, used for sync.

Metadata needs strong consistency: two devices must agree on which version is current. A relational database works well, partitioned by user or namespace ID.

## Step 4: Uploading a change

```seq
title: Saving an edited file
actors: Client, Sync service, Block service
Client -> Client: split file, hash chunks
Client -> Sync service: which of these hashes are new? [9f2c, a71e, 77c0]
Sync service --> Client: only 77c0 is missing
Client -> Block service: upload chunk 77c0
Block service --> Client: stored
Client -> Sync service: commit version 8 = [9f2c, a71e, 77c0], based on version 7
Sync service --> Client: committed
note: Only one 4 MB chunk crossed the network.
```

The commit says "based on version 7". If the server's current version is still 7, the commit succeeds and becomes version 8. If someone else committed in the meantime, the server rejects it as a conflict. This is **optimistic concurrency control**.

Upload chunks before committing metadata, so no version ever points to a missing chunk.

## Step 5: Syncing other devices

Each device keeps a **cursor**: the position in the change journal it has applied up to.

1. When a change is committed, the notification service tells the user's other online devices, using a long-lived connection (WebSocket or long polling).
2. The device calls `list_changes(since=cursor)` and gets every change after its cursor: new versions, renames, deletes.
3. For each changed file, it downloads only the chunks it does not already have, rebuilds the file, and advances its cursor.

A device that was offline for a week just asks for all changes since its old cursor. The notification is only a hint to check now; correctness comes from the journal, so a missed notification causes delay, never lost changes.

## Step 6: Conflicts

You edit `report.docx` on a plane; a colleague edits it in the office. Both commit, based on version 7. The first commit becomes version 8; the second is rejected.

Generic file sync cannot merge arbitrary binary files, so the usual answer is: keep both. Save the second as `report (Asha's conflicted copy 2026-12-13).docx` and let people reconcile. Real-time collaborative editors such as Google Docs avoid this by syncing individual edits with algorithms like operational transformation or CRDTs, which is a different design.

## Step 7: Versions, deletion and garbage collection

- Every commit creates a version row; old versions remain available for history and restore.
- Deleting a file marks it deleted (trash) and keeps versions for a retention period.
- Chunks are shared, so you cannot delete a chunk when one file version goes away. Keep a **reference count** per chunk, or periodically mark chunks reachable from any live version and sweep the rest. Run garbage collection lazily and carefully: deleting a chunk that is still referenced loses data.

## Step 8: Sharing and permissions

- Shares are rows linking a user or group to a folder or file with a role (viewer, editor).
- Permission checks happen in the sync and download paths, and results are cached.
- A shared folder has its own change journal, so every member's devices sync from it.
- Download links for chunks are short-lived pre-signed URLs issued only after the check.

## Step 9: Scaling and durability

- **Metadata**: partition by namespace (a user's root or a shared folder). Hot shared folders with many members may need their own partitions.
- **Block storage**: object storage replicates across zones; cold chunks move to cheaper storage classes.
- **Notifications**: millions of open connections spread across gateway servers; a pub/sub layer routes "namespace changed" to the servers holding connected devices.
- **Client efficiency**: batch small changes, compress chunks, and limit bandwidth use on metered connections.
- **Security**: encrypt chunks at rest and in transit. Content-hash deduplication across users can leak information (you could learn someone has a known file), so some services deduplicate only within a user's own data.

## Interview questions

**Q:** Why split files into chunks?

Chunking lets a small edit upload only changed chunks, makes uploads resumable and parallel, and enables deduplication when chunks are identified by content hash. Content-defined boundaries keep insertions from shifting every chunk.

**Q:** Why keep metadata and file data in separate stores?

Metadata is small, structured and needs strong consistency for versions and permissions, which suits a database. File contents are large immutable chunks, which suit cheap, durable object storage keyed by hash.

**Q:** How does a phone learn about a change made on a laptop?

The server pushes a notification over a long-lived connection, and the phone asks for changes since its cursor in the change journal, then downloads only the chunks it lacks. The journal guarantees nothing is missed even if a notification is lost.

**Q:** How do you handle two people editing the same file offline?

Commits use optimistic concurrency: each says which version it was based on. The first wins; the second is saved as a conflicted copy so no work is lost, and users reconcile it.

**Q:** How do you safely delete chunks that may be shared?

Track references per chunk, or run a mark-and-sweep that finds chunks reachable from any retained version and deletes only unreachable ones, with a grace period to avoid races.

**Q:** Does deduplication across users have downsides?

It saves a lot of storage, but it can reveal whether a particular file already exists in the system, which is a privacy risk. Some services limit deduplication to each user's own files, especially for encrypted data.

## Further reading

- [Dropbox engineering blog](https://dropbox.tech/)
- [Rolling hash and content-defined chunking (Wikipedia)](https://en.wikipedia.org/wiki/Rolling_hash)
- [The System Design Primer (GitHub)](https://github.com/donnemartin/system-design-primer)
