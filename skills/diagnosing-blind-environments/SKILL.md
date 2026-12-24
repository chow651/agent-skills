---
name: diagnosing-blind-environments
description: Diagnosing a system whose internal state you cannot observe directly. Use when the only signals are indirect — logs, beacons, callbacks, events, side effects — and especially when a diagnostic reports nothing and you cannot tell whether the subject or the observation channel is broken.
---

# Diagnosing blind environments

You are in **fog of war**: the subject's internal state is hidden, and every fact arrives through a channel that can itself fail. The failure this skill prevents is analysing absent or fabricated data as though it were real, then building further reasoning on top of it.

## The core move

When a signal reports "nothing happened", enumerate the channel before the subject.

1. What carried the signal — a fetch, a `postMessage`, a log write, an event callback?
2. What breaks that carrier independently of the subject — auth, CORS, scheme, sandbox, a stale process, a full buffer?
3. Is there a second carrier that does not share that dependency?

A diagnostic that shares the subject's dependency reports the same failure twice and reads as a single absence.

## Signals ranked

For the question "did this reach, run, or render":

| Signal | Proves |
|---|---|
| Probe returns 200 | the endpoint exists |
| `load` or `onLoad` event fires | navigation was attempted |
| Callback from inside the frame | the document executed |
| Content visibly correct | the whole path worked |

The weaker entries are necessary and never sufficient. Name which one you are holding.

## Channel independence

Pair carriers whose failure modes are disjoint. A cross-origin frame that cannot `fetch` the host can still `postMessage` to its parent. A process that cannot reach a network log can still write a local file. Two carriers that fail for the same reason are one carrier sampled twice.

## Namespace your fields

Logging a client-reported payload and request metadata under the same key destroys the client's value. `payload.origin = req.headers.origin` overwrites silently and leaves a number that looks measured. Prefix metadata with its origin: `reqOrigin`, `reqReferer`.

## Completion criteria

- Every fact is attributed to the channel it arrived through, and you can say why that channel is immune to the failure under investigation.
- At least one conclusion rests on two independent carriers.

## Worked example

[`case-hackertube.md`](references/case-hackertube.md) — four misdiagnoses in one port. Three came from the observer sharing the subject's failure: a beacon that crossed the same auth boundary that broke the frame, and a log field overwritten by the same handler that recorded it.
