# Nupa desktop interaction walkthrough

Captured at 1440 × 900 in Chromium with mocked text, gateway and tools.

1. [Home and idle dock](01-home-idle.jpg): Alpine Dawn and the revised Me card. The empty composer shows a microphone; non-whitespace text switches it to Send.
2. [Text generation](02-text-thinking.jpg) and [moved conversation](02b-moved-conversation.jpg): send a message and the dock itself grows upward. The header shows the current section, New conversation, and Collapse. Drag the header to move the conversation and resize it by the corner. Collapse and reopen to find the same thread and draft.
3. [Voice with presentation paused](03-voice-paused.jpg) and [voice speaking](04-voice-speaking.jpg): voice starts with the conversation collapsed. Mute, presentation pause and End are separate controls. Typing during voice uses the same conversation. The portfolio remains navigable.
4. [Voice allowance exhausted](05-voice-exhausted.jpg): the gateway ends voice, the mic track is released, and text remains available.

To reproduce, run `npm run build`, then `node scripts/test-nupa-desktop.mjs` with Playwright and Chromium installed. For an external installation, set `PLAYWRIGHT_MODULE` to Playwright's `index.mjs` and `CHROMIUM_EXECUTABLE` to the Chromium executable. The runner intercepts all HTTP and WebSocket traffic and uses synthetic microphone input.
