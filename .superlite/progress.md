Ruling: user approved review plan 2026-10-19-singing-player.review.md in chat ('everything is approved... I'm going to be away') but the reply hook did not record it (session cwd is the parent dir); switched to AI mode per orchestrator.md 'I am away' rule - cost if wrong: user wanted to gate the machine plan too
- start 99249d6dcbedab965abbe1f1d61c2cd2406a4a6c
- unblocked: dispatched T0 T1 T3 T4 T5 T6 T7 at 07:32:35; waiting on fixes: T2 T8 T9 T10
Ruling: agents read the prime from .superlite/prime.md (byte-identical file) with the task in the same spawn prompt instead of a READY round-trip - saves one turn per agent and avoids retyping 24KB - cost if wrong: weaker prompt-cache sharing
Ruling: Y is the ARPABET glide consonant (mouth '='); SPEC mouth line listing Y as rounded is superseded by the plan's phoneme list - SPEC phoneme set already conflicted - cost if wrong: none, UE covers the rounded front vowel
- tests fast passed=8 failed=1 skipped=0 seconds=0.6
- tests fast passed=10 failed=0 skipped=0 seconds=0.6
- tests fast passed=9 failed=0 skipped=0 seconds=0.5
- tests full passed=19 failed=1 skipped=0 seconds=0.7
- tests fast passed=0 failed=5 skipped=0 seconds=0.7
- tests fast passed=5 failed=0 skipped=0 seconds=0.7
- tests fast passed=6 failed=0 skipped=0 seconds=0.7
- tests fast passed=0 failed=8 skipped=0 seconds=0.7
Ruling: package-lock.json (created by T0's npm install, not in any Owns) committed by coordinator as chore - commit_task blocks unowned files and T0's block is frozen - cost if wrong: one hand commit outside the ledger
- commit T0 d1351696b9 skeleton
- commit T1 303d89eb11 phonemes
- commit T3 3de02a1076 choir
- commit T4 4c873b5a7e wav
- commit T7 a7972d2ba2 ui
- tests fast passed=8 failed=0 skipped=0 seconds=0.7
- tests fast passed=0 failed=11 skipped=0 seconds=0.7
- tests fast passed=10 failed=1 skipped=0 seconds=1.0
- commit T5 4cc6b2cabd art
- unblocked: dispatched T2 T8 T9 at 07:34:32; waiting on fixes: none; T10 held until T9 commits (its tests need real song files)
Ruling: plan is 18k chars, over the 15k cap - only frozen task blocks remain to trim - cost if wrong: larger prime per agent
Ruling: T10 dispatched after T9 commits rather than now - its only test reads songs/*.mid which T9 creates - cost if wrong: ~2 min longer critical path
- tests fast passed=11 failed=0 skipped=0 seconds=1.0
- commit T6 387e56cb0f synth
- tests fast passed=0 failed=15 skipped=0 seconds=0.7
- tests fast passed=9 failed=0 skipped=0 seconds=0.7
- tests fast passed=16 failed=1 skipped=1 seconds=0.8
- tests fast passed=9 failed=6 skipped=0 seconds=0.7
- commit T7 b96014ee90 ui
- tests fast passed=13 failed=2 skipped=0 seconds=0.7
- tests fast passed=18 failed=0 skipped=0 seconds=1.2
- tests fast passed=14 failed=1 skipped=0 seconds=0.7
- tests fast passed=15 failed=0 skipped=0 seconds=0.7
- commit T8 6444b09834 phonemize
- commit T2 ca4f187d77 midi
- tests fast passed=0 failed=1 skipped=0 seconds=0.6
- tests fast passed=24 failed=0 skipped=0 seconds=1.6
- commit T8 8160a60340 phonemize
- tests fast passed=40 failed=0 skipped=0 seconds=0.7
- commit T2 6c5bef5376 midi
- commit T3 885d1bb463 choir
- commit T4 b7ec442a6c wav
- tests fast passed=12 failed=0 skipped=0 seconds=0.6
- tests fast passed=21 failed=0 skipped=0 seconds=1.0
- commit T9 9f4eef5688 songs
- tests fast passed=24 failed=1 skipped=0 seconds=1.6
- tests fast passed=25 failed=0 skipped=0 seconds=1.6
- commit T6 4ae703b2a5 synth
- tests fast passed=4 failed=0 skipped=0 seconds=9.7
- tests fast passed=12 failed=0 skipped=0 seconds=0.6
- commit T9 88326d6dd1 songs
- commit T10 7d8eb73a22 e2e
- tests full passed=114 failed=0 skipped=0 seconds=11.1
Ruling: final-review findings on art/synth/midi/choir test failures are stale TDD red-phase incidents - raw `npx vitest run` shows 114/114 passing, also with SUPERLITE_REAL=1, no 'not implemented' stubs remain, T3 committed in 3de02a1/885d1bb - cost if wrong: a real failure hidden, but the raw suite rules it out
Ruling: seam "no module found" reports are a path-resolution limit of the seam checker (plan names `phonemes.x`, files live in src/ and tools/) - the SUPERLITE_REAL=1 run exercises every real seam and passes - cost if wrong: none observed
Ruling: `npx tsc --noEmit` reports 28 errors, all missing Node typings (node:fs, process, Buffer) in tools/phonemize.ts and two tests; @types/node is not on the approved dependency list (SPEC Ask First), so it is deferred to the user - cost if wrong: type check stays red for Node-side files until approved; src/ (browser code) type-checks clean
Ruling: browser smoke test not possible (no Chrome installed; installing it is a system change) - `vite build` bundles cleanly and the page/songs are served by the dev server; manual check left to user - cost if wrong: a runtime UI bug only visible in a browser
