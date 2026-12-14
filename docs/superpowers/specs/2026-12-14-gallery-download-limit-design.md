# Download limit per client gallery (TYN-11, part 2)

Approved by Alex, 2026-12-14: one shared count per gallery.

## Why

A session includes a set number of digital downloads. Without a limit, a client with a gallery
link can save every photo.

## What it does

- Tynnell sets a number on a gallery, under "Allow downloads". Blank or 0 means no limit, which
  is how every gallery behaves today.
- With a limit, the album shows how many downloads are used and each photo has its own download
  button (on the grid and in the full-screen view).
- Downloading the same photo again does not use another one.
- At the limit, photos not yet downloaded cannot be downloaded, and the client is pointed to the
  studio's email. There is no store yet (TYN-12).
- "Download All" is offered only when everything still to download fits in what is left.
- A signed-in studio user's downloads do not count, so checking a gallery costs the client nothing.
- The full-screen view says when a photo is downloading, when it failed and when the limit is
  reached, since it covers the bar above the grid.
- Only a real download claims: a HEAD request (a link checker) uses nothing.

## How

- `galleries.download_limit` holds the number.
- `gallery_downloads (gallery_id, photo_id)` holds one row per photo downloaded from a gallery.
- The download route asks storage for the file first, then claims the download under a per-gallery
  advisory lock, so a failed fetch uses nothing and two devices cannot both take the last one.

## Approaches

1. **One count per gallery in the database (picked).** Matches "this session includes N", and
   survives clearing cookies or changing phones. A shared family gallery shares the number.
2. **One count per browser in a cookie.** No database change, but a private window resets it.

## Limits of this version

The full-size originals are still at public addresses that can be worked out from the displayed
photo. Until PR #149 (private originals) is in, the limit stops the ordinary client, not a
determined one.
