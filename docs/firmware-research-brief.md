# Firmware Research Brief: teenage engineering choir `.tfw`

> **Status**: Stopped at encryption (2026-10-19, session 1 of 2)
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

**Storage**: `~/firmware/choir/`, **outside the repo**.

| File | Bytes | sha256 |
|---|---|---|
| choir-firmware-1.0.78.tfw | 480630 | eae28a7f03fa1eeb17ee27f0d206c15ded31edcd99a59a83d51ad7c08b13bd4f |
| choir-firmware-1.1.3.tfw | 485230 | b5870be343a9ee596ed89da7d828d3f535d062c3afc3e66d0ffe49c917552e3b |
| choir-firmware-1.2.2.tfw | 477562 | 4c05b88287345bc6570798f6f8d8ffe50a31746e13fce121e064312495ae9274 |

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

**Findings**:
- **Header (64 bytes, plaintext).** Bytes 0-3 are magic `BA BE CA FE`. Bytes 8-15 are the version as three little-endian u16/u32 fields: `01 00 | 00 00 | 4E 00 00 00` reads 1.0.78. 1.1.3 and 1.2.2 read the same way, matching the download names. Bytes 16-19 are `06 00 01 00` in all three, probably a device/type ID and a count. Bytes 4-6 differ per version (`02 59 02`, `02 B4 AC`, `02 A8 63`), probably a checksum or length field; not decoded. Bytes 20-63 are zero.
- **Payload (offset 0x40 to end).** Shannon entropy is 7.84-7.96 bits/byte in every 4 KiB block, and 8.000 over the whole file. There is no structure anywhere.
- **No signatures.** I found no ELF header and no gzip, xz, lz4 or zstd magic. The zlib byte pair `78 9C` appears 9 times, which is what chance predicts in 480 KB (about 7). There are no readable strings: `strings -n 8` gives 116 random-looking hits.
- **Encryption, not compression.** At the same offsets, 1.0.78 and 1.2.2 have 1.23% identical bytes, against 0.39% for random data. The matches cluster near the start. Compressed streams fall out of step after the first change, so scattered byte-level matches point to a fixed keystream (a stream cipher, or a block cipher in CTR mode with a reused nonce) applied over largely shared plaintext.
- **Target CPU:** not determinable from ciphertext.
- `binwalk` was not installed and was not needed: the Python entropy and signature scan covered the same ground. The scripts lived in the session scratchpad and are not committed.
- **Verdict: encrypted. Stopped per Hard Rule 2.** No attempt was made to recover the keystream or plaintext. That includes not XORing the versions against each other, which would itself be circumvention.

### Q2: Song data
Are the songs stored as readable data (MIDI-like events, note or duration tables, tempo)?

Method: **a diff between 1.0.78 and 1.1.3.** Exactly 4 known songs were added, so the regions that grew are likely song data. Look for runs of values in the MIDI range 40–81, which covers E2–A5, the ensemble's range. Check against Silent Night's known melody (opening intervals 0, +2, 0, −3).

**Findings**: Not attempted. The payload is encrypted (see Q1), and the version diff only works on plaintext. The one usable signal is size. 1.1.3 is 4,600 bytes larger than 1.0.78 and added exactly 4 songs, about 1.1 KB per song. If that growth is all song data (an assumption), songs are stored as compact symbolic data, such as notes and syllables, not audio.

### Q3: Voice data
Are there formant or phoneme tables, or PCM samples?

Method: look for tables of 16-bit values in typical formant ranges (F1 about 250–900 Hz, F2 about 600–2800 Hz), strings that look like phoneme names, and stretches that read as audio, e.g. low-entropy runs that look plausible when interpreted as 8 or 16-bit PCM.

Implications:
- **Formant tables found**: use them as tuning targets for `phonemes.ts`. Confirms A1.
- **PCM samples found**: Choir uses sample playback. A1 changes to "Choir-like by a different method". Octavox keeps formant synthesis.
- **Nothing found or encrypted**: A1 stays unverified, and the A/B by ear is the only check.

**Findings**: Not attempted (encrypted). Indirect hint: the whole image is about 480 KB including code. That is too small for meaningful PCM recordings of 8 voices, which fits synthesis (formant or similar) over sample playback. This is weak evidence, not proof.

## Outcome

The `.tfw` format is a 64-byte plaintext header (magic `BABECAFE` plus the version) followed by an encrypted payload. Research stopped at encryption in session 1, as the hard rules require.

- **A6** ("not encrypted"): **invalidated**.
- **A1** ("formant-like"): **still unverified**, with weak support from the image size. The A/B listen by ear remains the only check.
- **No follow-ups planned.** Reopen only if teenage engineering publishes documentation or an unencrypted format. The firmware files stay in `~/firmware/choir/`, outside the repo.
