# Nupa interactive agent — engineering record

Baseline: `fab7000`. The public production incident has not been independently
reproduced. Keep provider/device evidence separate from local tests.

## Baseline and diagnostics

- A source fixture ran the actual Live tool handler around a busy NourOS command.
  A passing target wait produced `confirmed: true` on `/home`. The Home and
  Projects section targets can resolve to the same carousel element.
- A gateway fixture injected transcript without an endpoint or response.
  `audioTurnPending` became true and the response watch remained unarmed.
- The existing microphone path can send PCM, then `audioStreamEnd`, then PCM
  again. This proves wire ordering only, not that Gemini delayed the reply.
- The existing owner-scoped close summary now includes a capped relay stage
  history; browser counters cover capture boundaries, suppressed output, tool
  handling, and playback drain. No transcript, PCM, selection text, credentials,
  or third-party records are added to operational events.
