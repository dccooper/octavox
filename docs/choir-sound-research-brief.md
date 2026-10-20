# Research Brief: How Choir actually makes its sound

> **Status**: Tracks 0–4 done (2026-10-20); Track 5 skipped (no engine named anywhere)
> **Follows**: `firmware-research-brief.md` (stopped at encryption), `features/choir-reference-match.md` (fit to one recording)

## Goal

Learn how teenage engineering's Choir produces its voices, from public material only, so Octavox can move closer to it. The user's verdict: "we're close", but there is static in some places, apparently when the loudness peaks.

Findings are **reference values and design facts** (synthesis method, sample rate, voice chain, loudness handling). They are never assets: no audio from videos goes into the repo.

## Hard Rules

1. **Public sources only.** No firmware work (that research is closed), no purchasing, no contacting TE staff without the user's say-so.
2. **Nothing downloaded goes into the repo.** Audio clips and screenshots stay in the scratchpad; only this brief and the numbers measured from them are kept.
3. **Every claim gets a source link and a confidence** (stated by TE / measured by us / community guess). Forum guesses are leads, not facts.
4. **Installing tools needs approval** (e.g. `yt-dlp`, `ffmpeg` if missing, Chrome for Playwright), per SPEC Boundaries.
5. **Time box:** about 2 hours of searching per track before a findings write-up. Stop early when a track's question is answered.

## Track 0: Is the static ours? (local, do first)

Cheapest question, and it may explain the static on its own.

**Suspect:** each voice ends in `tanh`, so it can reach ±1 (`src/synth.ts:292`). In the browser, 8 voices go to the speakers at gain 1 each (`src/ui.ts:180`, `src/player.ts:5`). Their sum can reach ±8, and the browser hard-clips it, which sounds like crackle on loud chords. WAV export normalises to 0.99 (`src/wav.ts`), so an exported WAV would *not* crackle.

Method:
- Render one loud song; measure the summed peak and the share of samples over 1.0 before export normalisation.
- Measure how often each voice sits in the `tanh` knee (|x| > 0.8): soft-clip distortion is a second suspect.
- User check: does the static appear in the browser but not in the exported WAV of the same song?
- Check whether the Choir reference WAV has clipping of its own (flat-topped peaks), so we don't fit to its distortion.

Done when: we know whether the static comes from the summing, the per-voice soft clip, or neither. A fix becomes its own feature spec.

## Track 1: What TE says

Questions: the synthesis method (formant, sample-based, LPC, physical model, a licensed engine?), sample rate and bit depth, how many voices per doll, languages and how lyrics are stored, and how the dolls sync.

Sources:
- The Choir product page, guide/manual and FAQ on teenage.engineering, plus the downloads page's release notes (1.0.78, 1.1.3, 1.2.2: what each changed).
- Launch press and interviews: TE's own posts, Synthtopia, CDM (Create Digital Music), MusicRadar, Engadget, The Verge, Dezeen, Wallpaper*. Design press often quotes the designers on how it works.
- TE's social channels (Instagram, YouTube) for launch and making-of posts.

## Track 2: What the community found

Questions: the same as Track 1, plus what owners say about loudness, distortion, the speakers and the voice quality.

Sources:
- **Elektronauts** (the TE community forum): the Choir thread(s).
- Reddit: r/teenageengineering and r/synthesizers.
- Gearspace and ModWiggler.
- Search terms: "teenage engineering choir" with "formant", "speech synth", "chipspeech", "how it works", "teardown", "sample rate", "firmware", "speaker distortion".

## Track 3: What the hardware shows

Questions: which processor and audio chips, speaker size, DAC or PWM output, battery. These bound the synthesis: a small MCU with PWM audio points to a cheap formant or LPC engine at a low sample rate.

Sources:
- **FCC ID filings.** Wireless products file external and often internal photos, which show chip markings. Find the FCC ID on the product page, the manual or the label, then look it up on fccid.io or fcc.report.
- Teardown photos or videos (iFixit, YouTube, forum posts).
- Interpret chip markings from datasheets: MCU family, codec or amplifier, and the audio sample rate it supports.

## Track 4: What videos let us measure

Questions: the timbre of **one doll alone** (our reference is all 8 mixed through speakers in a room), the doll's formants for a few vowels, the vibrato rate and depth, the note attack and release, and whether its own sound distorts at full volume.

Sources: unboxings, reviews and demos on YouTube and Instagram, preferring any with a single doll singing, a line-out or close-mic recording, and several songs.

Method:
- Log each usable clip: URL, timestamp, what's audible (solo doll? mix? speech over it?), and recording quality.
- With approval, pull short clips into the scratchpad and run the same analysis as `choir-reference-match.md`: spectrogram, 1/3-octave band levels, energy above 5.5 kHz, level spread, plus F1/F2 per vowel and the vibrato rate.
- Compare against an Octavox render of the same vowel and pitch.

Caution: phone and room recordings colour the sound. Trust what agrees across several clips, and features that don't depend on the room (vibrato, glides, timing, the upper band edge).

## Track 5: Related synthesizers

Choir is described as sounding like chipspeech. If TE says or the community shows that it uses a known engine, that engine's documentation is the fastest route to its exact behaviour.

Sources: Plogue's chipspeech and Alter/Ego notes (the voices model old speech chips: Votrax SC-01, TI LPC, General Instrument SP0256, Klatt-style DECtalk); papers and docs for whichever engine fits; datasheets of those chips, which give their sample rates and filter structures.

## Deliverable

One findings section per track, added to this file, ending in a table:

| Finding | Source | Confidence | What Octavox should change | Test or measurement that would prove it |
|---|---|---|---|---|

Each row that leads to a change becomes a feature spec of its own, before any code.

## Order

Track 0 first (local, may fix the static outright). Then Tracks 1 and 2 together (cheap text searches), then 3 (needs the FCC ID from Track 1), then 4 (needs tool approval), and Track 5 only if Tracks 1–3 point to a known engine.

---

# Findings (2026-10-20)

Raw notes, scripts and spectrograms are in the session scratchpad (`research/t0`–`t4`), not in the repo.

## Track 0: the static

- **Browser summing clips, but only a little.** 43 of 44 songs sum past ±1 (median peak 1.43, worst 2.16 in Immortal, Invisible). Clipped samples are 0–0.33% per song, in 0.7 ms bursts when all 8 voices sound. Worst: Amazing Grace, Adeste Fideles, In the Bleak Midwinter.
- **The per-voice `tanh` is not the cause.** Under 0.02% of samples reach its knee.
- **The reference recording doesn't clip** (peak −8.4 dBFS, no flat tops).
- **Fix candidate:** a master gain of 1/√8 (−9 dB) removes clipping in all 44 songs (worst peak 0.76).
- **Open:** confirm by ear that the static is in the browser but not in an exported WAV of the same song.

## Track 1: what TE says

- No synthesis method is named anywhere, by TE or the press.
- Each doll has one "speaker module" that "also functions as the cpu and ble transmitter". Sync is BLE MIDI; volume is set by tilting the doll.
- The firmware notes (1.0.78, 1.1.3, 1.2.2) add songs only; none change the sound.
- No sample rate, bit depth or line out is published.

## Track 2: the community (main source: github.com/jetztgradnet/Choirama, one owner's notes, CC0)

- **A note is one syllable: an optional onset consonant plus a vowel,** fixed at note-on and never changed during the note.
- **CC2 consonant (onsets only):** B Bj Bl Br Tsh D Dr F Fj Fl Fr G Gl Gr H Dj K Kl Kr L M N Nj P Pl Pr R S Sl Sh T Tr Th Thr V W Y. There are no codas.
- **CC3 vowel:** ɑː aɪ æ ə ɔː ɔɪ ɒ ʌ uː iː ɪə eɪ ɛə ʊə, plus an "m" hum. This is a British (RP-style), non-rhotic set.
- **CC1** sets vibrato and **CC4** sets reverb length; both are mostly heard on long notes. Velocity effect unknown.
- **Doll ranges match Octavox's exactly.**
- llllllll.co thread (105 posts): no owner complains of distortion. Owners report flaky BLE and stuck notes beyond about 4–5 dolls.

## Track 3: hardware

- **MCU:** Nordic nRF52840 (Cortex-M4F at 64 MHz, 1 MB flash, 256 KB RAM). The marking was read from a teardown photo.
- **Amplifier:** MAX98390, a boosted class-D amp with dynamic speaker management (limiter and excursion protection). Identified by the teardown author; we didn't read the marking.
- **Speaker:** 4 Ω.
- **Implication:** with 1 MB of flash shared with the BLE stack and the songs, there's no room for a sample bank. The voice is almost certainly synthesized from parameters.
- **FCC ID:** candidate Z23024A ("BLE Speaker", TE AB, 2021). Unconfirmed, because every exhibit returned 403.

## Track 4: videos (5 usable clips, 3 of a single doll)

| Measure | Choir (agrees across clips) | Octavox now |
|---|---|---|
| Upper edge | ~4.4 kHz, then −20 to −30 dB within a few hundred Hz | 4.4 kHz low-pass ✓ |
| High peaks | Fixed near 2.75–2.8 kHz and 3.67–3.75 kHz for every vowel; only F1/F2 move | F3/F4 vary per vowel; F5 fixed at 4.0 kHz |
| Vibrato rate | 5.8–6.1 Hz, tightly clustered | 5.5 Hz (5.2–5.8 Hz across dolls) |
| Vibrato onset | Starts 0.4–0.6 s, full at ~1.2 s | Starts 0.6 s, fades in over 0.5 s ✓ |
| Vibrato depth | 14–17 cents on 1.5 s notes, 30–50 cents on 3 s notes | 30 cents |
| Vibrato always on? | No (one MIDI clip is flat within 3 cents): it's CC1 | Always on |
| Attack | ~70 ms (10–90%) | 20 ms |
| Release | 30–90 ms | 50 ms ✓ |
| Glide timing | Starts at 38–70% of the note, lasts 100–200 ms | Starts at 35%, lasts 0.2 s |
| Distortion | None seen (peaks −1.3 to −7.7 dBFS) | Browser clipping (Track 0) |

Caveat: phone and room recordings colour band levels, so only features that agree across clips are listed.

## What Octavox could change

| Finding | Source | Confidence | Change | Proof |
|---|---|---|---|---|
| Browser mix clips | Track 0 | measured | Master gain of 1/√8 before the speakers | No sample over 1.0 in any song; static gone by ear |
| Vibrato 6 Hz | Track 4 | measured, 3 clips | `VIB_HZ` 6.0, spread ±0.2 Hz | Pitch-track test |
| Vibrato depth grows with note length | Track 4 | measured, 2 clips | Depth ramps 15 → 40 cents over 1.5–3 s | Pitch-track test |
| Slower attack | Track 4 | measured, 2 clips | `ATTACK` 0.07 s | Envelope test |
| Fixed F3/F4 near 2.8/3.7 kHz | Track 4 | measured, all vowels | Fixed upper formants; F5 → 3.7 kHz, or drop it | Re-fit against the reference band levels |
| Later glides | Track 4 | measured | `GLIDE_AT` ~0.5 | Formant-track test |
| Reverb | Track 2 | owner docs | Short reverb (a feature in its own right) | A/B listen |
| One syllable per note, onsets only, British vowels | Track 2 | owner docs, MIDI mode | Optional "Choir-strict" mode: drop codas, RP vowels | A/B listen; built-in songs may differ |
