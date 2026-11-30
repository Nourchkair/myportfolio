# Nupa — pronunciation accuracy production validation

**Deployed:** 30 November 2026, source `9d6f248`.

| Resource | Value |
|---|---|
| Worker | `ai-nour-production`, version `fc7b2210-3086-4d7e-b1de-38658fd541f0` |
| Worker source | `9d6f248` |
| Pages | `5507861e-1bb3-4540-b211-eeb2192e230d` (source `c263491`, static unchanged) |
| Model / voice | `gemini-3.8-live` / Sadachbia |
| Migration | none |

## 1. Centralized dictionary

`ai-nour/src/sessions/pronunciation.js` contains the expandable dictionary. The Live prompt uses locale-aware spoken forms; the text prompt and knowledge base keep the canonical written forms.

Required entries:

- **Nour Chkair** → “Nour Chkèr”, French è as in “père”; one continuous “shkèr”; never “Chk-eye-er” or separate “ai” sounds.
- **B.R.A.I.N.** → the English word “brain”; never B-R-A-I-N.

Preserved entries: Safiy, H2Ops, H2Ops Brain, MPN Capital Markets.

The guidance also instructs the model to say the spoken form aloud but keep the original spelling in text and transcripts.

## 2. Validation

### Prompt and dictionary tests

- Pronunciation dictionary unit tests: passed.
- Full unit suite: **127/127**.
- Portfolio validator: **295/295**.
- Legal validator: **79/79**.

Tests cover English and French Live prompt guidance, canonical written names in text, and absence of the old “Noor Shkair” guidance.

### Production instruction delivery

The production token response confirms the new instruction is served:

- “Nour Chkèr” guidance present;
- “B.R.A.I.N. → brain” guidance present;
- written-name/demonstration rule present;
- no “Noor Shkair” guidance.

### Spoken check

A short production Live session asked Nupa to pronounce the two names. The Live output transcript was:

> “Nour Chkèr, brain.”

This is the **spoken-form transcript** of a pronunciation demonstration. The text-chat prompt and knowledge base keep `Nour Chkair` and `B.R.A.I.N.`.

Clean Sadachbia audio was captured: `results/nupa-pronunciation-sadachbia.wav` (24 kHz, 2.26 s).

Acoustic analysis:

- First name utterance: **0.02–0.97 s**, followed by **0.37 s** silence; no extra “eye-er” syllable after the surname.
- B.R.A.I.N. utterance: **1.34–1.72 s**, one continuous burst rather than five letter-name segments.
- Spectral peak window around the surname vowel: F1 ≈ **404 Hz**, F2 ≈ **1,740–1,869 Hz**, consistent with a monophthong-like vowel and rhotic tail. This is an acoustic check, not a laboratory phonetic audit.

## 3. Budget after validation

| Item | Value |
|---|---:|
| Spent today | **$2.407472** |
| Daily remaining | **$2.592528** |
| Cumulative spent | **$11.622235** |
| Cumulative remaining | **$0.377765** |
| Daily Live mints | **8 / 20** |
| Held Live / text | **0 / 0** |
| Active retained leases | **2** (expire 07:58:03 / 08:01:28 UTC) |

Two short Live checks were used: one to discover and correct the voice-transcript spelling issue, and one clean spoken validation. The retained leases expire after their ten-minute windows. Cumulative headroom is now **$0.377765**; no further paid testing should be run without a budget decision.

No credits were purchased, no caps increased, and no mobile work started.

## 4. Rollback

- Current Worker: `fc7b2210-3086-4d7e-b1de-38658fd541f0` (source `9d6f248`).
- Previous Worker: `027c4549-04f6-4abd-b597-fc257fe81d3c` (source `bfd9915`, first pronunciation guidance).
- Previous stable Worker: `1138dc88-4b07-4866-8986-71f51b98f8d4` (source `c263491`, before pronunciation).
- Pages unchanged: `5507861e-1bb3-4540-b211-eeb2192e230d` (source `c263491`).
- No D1 migration or schema change.

```bash
cd ai-nour
npx wrangler rollback 1138dc88-4b07-4866-8986-71f51b98f8d4 \
  --config wrangler.production.toml \
  --name ai-nour-production \
  -m "Rollback pronunciation guidance" -y
```

## 5. Remaining limitations

- The Live output transcript is ASR of the spoken demonstration and may phonetically spell names; text chat and knowledge keep the canonical forms.
- Exact perceptual French è quality needs the owner’s listening; the acoustic check confirms syllable/word structure and no “Chk-eye-er” or letter-by-letter B.R.A.I.N.
- Physical-device/browser microphone behavior is outside this pronunciation check.
- The two retained leases temporarily occupy global capacity by design.
