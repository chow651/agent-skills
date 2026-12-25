# Motion spec: <name>

Status: draft | measured | verified
Base: <url and commit or capture date>
Viewport: <width x height>, DPR <n>
Trigger: <hover | click | load | none>, <persistent | one-shot | loop>
Capture: <capture directory>, <fps> fps, <duration> ms, pre-roll <ms>

## Scope

- Target: <selector and visible region>
- Clone: <route or file>
- Fidelity: motion-faithful | pixel-faithful | mixed
- Not cloned: <explicit exclusions>

## Rows

| ID | Element | Property | Start | End | From | To | Hold / reverse | Easing | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| M1 | | | | | | | | | |
| M2 | | | | | | | | | |

## Sequence

```text
t=0ms    <what starts>
t=...    <what holds>
t=...    <what reverses>
t=...    <what resets>
```

## Static dependencies

- Element sizes and positions:
- Transform origin:
- Overflow / clipping:
- Fonts:
- Z-order:
- Assets:

## Verification

| Row | Timing error | Shape error | Direction | Result |
| --- | --- | --- | --- | --- |
| M1 | | | | |
| M2 | | | | |

Command:

```sh
node scripts/motion.mjs verify --ref <ref> --clone <clone> --out <out>
```

## Residuals

- <row, number, reason>

## Evidence

- `motion-spec.json`
- `track.json`
- `frames/`
- `verify.json`
- compare sheets or diff frames:
