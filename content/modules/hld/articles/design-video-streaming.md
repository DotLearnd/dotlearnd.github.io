---
title: Design a video streaming service
summary: A walkthrough of a YouTube or Netflix style system - the upload and transcoding pipeline, adaptive bitrate streaming with HLS and DASH, CDN delivery, metadata, view counts and cost.
level: advanced
minutes: 15
---
Video is the heaviest thing most systems ever serve: a single 10-minute 1080p video is a few hundred megabytes, and popular services push a large share of all internet traffic. Designing YouTube or Netflix tests whether you can separate the slow, heavy work of processing video from the fast, cached work of serving it. After this lesson you will be able to walk through both paths and explain adaptive streaming, transcoding pipelines and CDN strategy.

## Step 1: Requirements

Functional:

- Creators upload videos.
- Viewers watch on phones, laptops and TVs, on fast and slow networks.
- Search, video pages with title, description and view count, and recommendations (out of scope for depth today).

Non-functional:

- Smooth playback: start in about 2 seconds, rarely pause to buffer.
- Very high availability for watching; uploads can tolerate a little more.
- Scale: say 500 million daily viewers, 5 million uploads a day.

Quick estimates:

- 5 million uploads × 300 MB average = 1.5 PB of raw uploads per day. After transcoding into several resolutions, storage grows further, so storage cost is a real design concern.
- Watching: if 500 million people watch 30 minutes at an average 3 Mbps, that is enormous bandwidth. It must come from CDNs near users, not from our data centres.

## Step 2: Two very different paths

```flow
title: Upload path and watch path
Creator -> Upload service: upload video
Upload service -> Raw storage: original file
Raw storage -> Transcoding pipeline: new video event
Transcoding pipeline -> Processed storage: segments in many resolutions
Viewer -> Video API: open video page
Video API -> Metadata DB: title, manifest URL
Viewer -> CDN: fetch segments
CDN -> Processed storage: on cache miss
note: Uploads are heavy but rare per video; watching is light per request but enormous in total.
```

## Step 3: The upload path

1. The client asks the upload service to start an upload. The service checks auth and limits, creates a video row with status `uploading`, and returns a **pre-signed URL** to object storage.
2. The client uploads straight to storage using **resumable, multipart upload**, so a dropped connection on a 2 GB file resumes instead of starting over.
3. When the upload completes, storage emits an event onto a queue.
4. The transcoding pipeline picks it up. The video row moves to `processing`, then `ready`.

The creator sees "processing" for a few minutes. That is acceptable and much better than blocking the upload request.

## Step 4: Transcoding

A raw upload might be a 4K file from a phone in one format. Viewers need many versions:

- **Resolutions and bitrates**: for example 240p, 360p, 480p, 720p, 1080p, 4K, each at a suitable bitrate. This set is called the **bitrate ladder**.
- **Codecs**: H.264 plays everywhere; newer codecs such as VP9 and AV1 cut file size significantly for the same quality, but take more compute to encode.
- **Segments**: each version is cut into short chunks, typically 2 to 6 seconds each.

Transcoding a long video on one machine is slow. Split the work:

```flow
title: Parallel transcoding
Raw video -> Splitter: cut into 1-minute pieces
Splitter -> Encoder workers: piece x resolution jobs
Encoder workers -> Merger: encoded pieces
Merger -> Processed storage: segments and manifest
note: A 60-minute video becomes 60 pieces x 6 resolutions = 360 jobs that run in parallel.
```

Model the steps as a **directed acyclic graph (DAG)** of tasks: validate, split, encode each piece at each resolution, generate thumbnails, extract audio, run content checks, assemble, publish. A workflow engine schedules tasks onto a pool of workers and retries failed ones. Workers are stateless; jobs read inputs from and write outputs to object storage.

Cost tip: encode popular videos in efficient codecs like AV1, which costs more compute once but saves bandwidth on every view. Rarely watched videos can stay on cheaper-to-encode formats.

## Step 5: Adaptive bitrate streaming

Instead of one big file, the player downloads a **manifest** and then segments one at a time. The two standard formats are **HLS** (from Apple, `.m3u8` manifests) and **MPEG-DASH** (`.mpd` manifests). Both work the same way.

```text
#EXTM3U
#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360
360p/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=2500000,RESOLUTION=1280x720
720p/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=5000000,RESOLUTION=1920x1080
1080p/index.m3u8
```

The player measures how fast each segment downloaded and how much video is buffered, then picks the quality for the next segment.

```seq
title: Adaptive bitrate in action
actors: Player, CDN
Player -> CDN: master manifest
CDN --> Player: list of qualities
Player -> CDN: 720p segment 1
CDN --> Player: arrived fast, buffer healthy
Player -> CDN: 1080p segment 2
note: The user walks into a lift and bandwidth drops.
Player -> CDN: 360p segment 3
note: Quality drops for a few seconds instead of the video freezing.
```

This is why video quality sometimes changes mid-play: the player is trading quality to avoid buffering. Starting at a lower quality also makes playback begin faster.

## Step 6: Delivery through CDNs

Segments are immutable, perfect for caching with long lifetimes. The CDN serves almost all watch traffic.

- **Popular videos** are cached at edges worldwide and often pre-pushed before a big release.
- **Long-tail videos** (most of the catalogue, watched rarely) are served from regional caches or the origin on demand.
- Large services place their own cache servers inside internet providers' networks (Netflix's Open Connect is the well-known example), so traffic never crosses the wider internet.

A useful framing: **pull** popular content close to users, keep cold content in central storage, and accept a slightly slower start for rarely watched videos.

## Step 7: Metadata

The video page needs title, description, creator, upload date, thumbnails and the manifest URL. This is small, structured, read-heavy data:

- Store it in a database partitioned by video ID, with replicas.
- Cache hot video metadata in Redis; popular videos get millions of page views.
- Comments and likes are separate services with their own storage, since their write patterns are very different.

## Step 8: View counts

A popular video might get 100,000 views per minute. Updating one database row per view would turn that row into a hotspot.

- The player sends view events to a queue (with rules for what counts as a view, such as 30 seconds watched).
- A stream processor aggregates counts per video over short windows and adds them to the stored total.
- Displayed counts lag by seconds or minutes, which viewers accept.
- Fraud filtering (bots, repeated views from one device) runs on the event stream before counting.

## Step 9: Resuming and history

"Continue watching from 12:34" needs each user's position per video. Players send a position update every few seconds; store the latest in a key-value store keyed by user and video, written asynchronously. Losing a few seconds of position on failure is fine.

## Step 10: Reliability and cost

- **Upload and transcode**: queues and retries mean a failed worker only delays a video; nothing is lost because the raw file is safe in storage.
- **Watching**: multiple CDNs, multiple origins, and players that retry a failed segment from another CDN.
- **Storage cost**: keep the original for re-encoding later, move cold videos' extra resolutions to cheaper storage classes, and even drop rarely used resolutions for videos nobody watches.
- **Content safety and copyright**: automated checks run as steps in the transcoding DAG before a video goes public.

## Interview questions

**Q:** Why split videos into short segments?

Segments let the player switch quality every few seconds, start playing before the whole file arrives, seek by fetching the right segment, and they cache perfectly in CDNs because each one is an immutable small file.

**Q:** How does adaptive bitrate streaming work?

Each video is encoded at several bitrates and cut into segments, listed in an HLS or DASH manifest. The player measures download speed and buffer level and picks the quality of each next segment, dropping quality instead of freezing when bandwidth falls.

**Q:** How would you make transcoding fast for long videos?

Split the video into pieces and encode each piece at each resolution in parallel across a worker pool, orchestrated as a DAG with retries, then merge and write the manifest.

**Q:** How do you serve video to hundreds of millions of viewers?

Almost entirely from CDNs: segments are immutable and cached at edges with long lifetimes. Popular content is pushed close to users; long-tail content is fetched from regional caches or origin on demand.

**Q:** How do you count views without hotspotting the database?

Send view events to a queue, aggregate per video in a stream processor over short windows, and add batched counts to the total. Counts lag slightly, and fraud filtering happens on the stream.

**Q:** How would you reduce storage and bandwidth cost?

Encode popular videos with efficient codecs such as AV1 to save bandwidth on every view, move cold videos to cheaper storage classes, and avoid storing every resolution for videos that are rarely watched.

## Further reading

- [HTTP Live Streaming overview (Apple developer docs)](https://developer.apple.com/documentation/http-live-streaming)
- [Netflix Open Connect](https://openconnect.netflix.com/en/)
- [Netflix Technology Blog](https://netflixtechblog.com/)
