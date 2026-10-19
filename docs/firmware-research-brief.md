# Firmware Research Brief: teenage engineering choir `.tfw`

> **Status**: Not started
> **Time box**: 2 sessions. When the box runs out, write up whatever has been found and stop.
> **Blocks v1?** No. Octavox works without anything found here.

## Purpose

To learn how Choir stores its songs and voice data, so that Octavox can be tuned towards it. Findings are **reference values** (e.g. formant frequencies, song structure). They are never copied in as assets.

## Inputs

| Version | Date | Notes | URL |
|---|---|---|---|
| 1.0.78 | 2022-11-10 | Original, 22 songs | https://teenage.engineering/_software/ch-8/choir-firmware-1.0.78.tfw |
| 1.1.3 | 2022-12-22 | +4 Christmas songs (Silent Night, O Tannenbaum, O Come All Ye Faithful, Sankta Lucia), 26 songs | https://teenage.engineering/_software/ch-8/choir-firmware-1.1.3.tfw |
| 1.2.2 | 2026-06-18 | Midsummer repertoire, +Helan går, 20 songs | https://teenage.engineering/_software/ch-8/choir-firmware-1.2.2.tfw |

The downloads page states no license terms, so this is treated as personal research only.

**Storage**: `~/firmware/choir/`, **outside the repo**. Record `sha256sum` for each file below.

## Hard Rules

1. **Nothing extracted goes into the repo.** No `.tfw` files, dumps, carved files, samples, or song data. Only this written brief.
2. **Stop at encryption.** If the payload is high-entropy throughout (about 7.9 or more bits/byte with no structure) and isn't explained by a known compression format, record "encrypted, stopped" and end. Don't try to get keys, decrypt, or get around any protection (DMCA §1201 risk). *This is the risk picture, not legal advice.*
3. Use Ghidra or disassembly only if Q1–Q3 show the answers are in code, not data.
4. Installing tools (`binwalk`, Ghidra) needs approval first, per SPEC Boundaries.

## Questions

### Q1: Container format
What is a `.tfw`? Look at the header and magic bytes, any sections or a table of contents, checksums, compression, encryption, and the target CPU architecture.

Method:
- Look for prior art: search for existing write-ups of TE's `.tfw` format, e.g. from the OP-Z or OP-1 field communities.
- `xxd | head`, `file`, `strings -n 6`
- `binwalk` signatures and `binwalk -E` entropy plot
- Compare file sizes and headers across the 3 versions

**Findings**: _pending_

### Q2: Song data
Are the songs stored as readable data (MIDI-like events, note or duration tables, tempo)?

Method: **a diff between 1.0.78 and 1.1.3.** Exactly 4 known songs were added, so the regions that grew are likely song data. Look for runs of values in the MIDI range 40–81, which covers E2–A5, the ensemble's range. Check against Silent Night's known melody (opening intervals 0, +2, 0, −3).

**Findings**: _pending_

### Q3: Voice data
Are there formant or phoneme tables, or PCM samples?

Method: look for tables of 16-bit values in typical formant ranges (F1 about 250–900 Hz, F2 about 600–2800 Hz), strings that look like phoneme names, and stretches that read as audio, e.g. low-entropy runs that look plausible when interpreted as 8 or 16-bit PCM.

Implications:
- **Formant tables found**: use them as tuning targets for `phonemes.ts`. Confirms A1.
- **PCM samples found**: Choir uses sample playback. A1 changes to "Choir-like by a different method". Octavox keeps formant synthesis.
- **Nothing found or encrypted**: A1 stays unverified, and the A/B by ear is the only check.

**Findings**: _pending_

## Outcome

_To be filled in: a one-paragraph summary, what changed in SPEC assumptions A1/A6, and follow-ups._
