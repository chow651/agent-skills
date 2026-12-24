# Case: hackertube in a DSH panel

A port of an HN-curated video browser into a DSH plugin. Browsing worked inside an hour; playback took the rest of the session. Recorded because the same six-rung walk will recur on any host, and because three of the four misdiagnoses came from the same mistake.

## What was built

`hackertube.org` lists 6454 videos together with the Hacker News comment that recommended each. The plugin fetches the list in its Host half, caches to disk, and renders a grid plus a watch page carrying the title, channel, view count, and the HN recommendation text with a link to the original thread.

## The fault chain

Each row is a rung tried in order, with the signal that retired it.

| Attempt | Signal | Retired because |
|---|---|---|
| `youtube-nocookie.com/embed` | player error 153 | Referer absent |
| `www.youtube.com/embed` with `referrerPolicy` | error 153 | an element attribute cannot restore a Referer the scheme forbids |
| `yewtu.be` (Invidious) | bot-challenge spinner | third-party front end |
| `piped.video/embed` | endless spinner | third-party backend |
| `youtubei.js` direct resolve | `playability_status: OK`, zero formats with a plain URL | library out of date with the platform |
| `yt-dlp` download plus `<video>` | played | disk growth, rejected by the owner |
| `yt-dlp \| ffmpeg` fragmented MP4 stream | played, slow | 17 s to first frame |
| `srcdoc` wrapper around the embed | still 153 | `about:srcdoc` is not a secure context |
| relay page on the host's own web server | blank | 401 — cross-origin, no cookie |
| relay page, absolute URL | blank | same 401 |
| relay page on a plugin-owned server | **played** | — |

## The four misdiagnoses

**"`127.0.0.1` is an IP, so the target rejects it."** A standalone probe page served on `http://127.0.0.1:18080` reached `ready` with no error. The loopback origin was never the problem, and three rounds of reasoning were built on the assumption that it was.

**"The relay page never loaded."** The relay's own `background` was `#000`, and its beacon returned nothing. The beacon was hitting the auth wall; the page had loaded and was rendering exactly the dark rectangle being interpreted as absence. Dark pixels were the document.

**"`origin` came back null, so the client never received the address."** The Host's beacon handler wrote `payload.origin = req.headers.origin`, overwriting the client's field with the request header's empty value. Three more rounds ran on that fabricated number.

**"`X-Frame-Options` was only a hardening detail."** It was the last blocker. The relay refused its own parent, and the frame rendered blank while `load` kept firing.

## What generalises

- Walk the ladder. Retire each rung with a check, not a rewrite of product code.
- Demand two independent signals before believing any report of "nothing happened".
- The observation channel shares failure modes with the subject; a beacon that posts back across the broken boundary is not a diagnostic.
- Read the document context first. Scheme and secure-context flag decide more than any header you can set afterwards.
- Verify a target's framing policy with `curl` before designing around it, and verify the runtime behaviour with a probe page before trusting the policy alone.
