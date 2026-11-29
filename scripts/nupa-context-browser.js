const checks = [];
const check = (name, pass, detail = {}) => checks.push({ name, pass: Boolean(pass), detail });
const p = await openTab('http://127.0.0.1:8771/index.html?ainour=dev&v=' + Date.now());
await p.setViewportSize({ width: 1440, height: 900 });
await p.waitForFunction(() => Boolean(window.NourOS), { timeout: 30000 });
await p.waitForSelector('#introChoices [data-explore="independent"]', { timeout: 20000 });
await p.evaluate(() => {
  localStorage.setItem('ainour:consent', JSON.stringify({ version: '2026-11-27-v1.4', age18: true, terms: true, privacy: true, acceptedAt: new Date().toISOString() }));
  localStorage.setItem('ainour:locale', 'en');
  localStorage.removeItem('ainour:session');
  sessionStorage.setItem('ainour:key', 'local-test');
  sessionStorage.setItem('ainour:mic-consent', '1');
});
await p.reload({ ignoreCache: true });
await p.waitForFunction(() => Boolean(window.NourOS), { timeout: 30000 });
await p.waitForSelector('#introChoices [data-explore="independent"]', { timeout: 20000 });
await p.evaluate(() => document.querySelector('[data-explore="independent"]')?.click());
await p.waitForFunction(() => document.body.classList.contains('ready'), { timeout: 30000 });
await p.evaluate(async () => {
  await window.NourOS.navigateTo('projects');
  await window.NourOS.openProject('acquisition');
});
await p.waitForTimeout(600);
await p.evaluate(async () => {
  const ctx = new AudioContext();
  const dest = ctx.createMediaStreamDestination();
  await ctx.resume();
  window.__testAudio = ctx;
  window.__testDest = dest;
  navigator.mediaDevices.getUserMedia = async () => dest.stream;
});
await p.evaluate(() => document.querySelector('[data-ainour="mode-voice"]')?.click());
await p.waitForFunction(() => document.querySelector('#ainourPanel')?.dataset.state === 'listening', { timeout: 45000 });
await p.waitForTimeout(1000);

const play = async (file) => p.evaluate(async (name) => {
  const response = await fetch(name);
  const buffer = await window.__testAudio.decodeAudioData(await response.arrayBuffer());
  const source = window.__testAudio.createBufferSource();
  source.buffer = buffer;
  source.connect(window.__testDest);
  source.start();
}, file);
const state = (label = '') => p.evaluate((label) => ({
  label,
  voice: document.querySelector('#ainourPanel')?.dataset.state,
  live: document.querySelector('#ainourPill')?.dataset.live,
  route: window.NourOS.getStatus().route,
  presentation: window.NourOS.getPresentationState().presentation,
  messages: [...document.querySelectorAll('.ainour-msg')].map((message) => ({ role: message.className, text: message.innerText.trim() }))
}), label);
const select = async (selector) => p.evaluate((selector) => {
  const node = document.querySelector(selector);
  if (!node) return null;
  const range = document.createRange();
  range.selectNodeContents(node);
  const selection = getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  document.dispatchEvent(new Event('selectionchange'));
  return {
    text: selection.toString().replace(/\s+/g, ' ').trim().slice(0, 240),
    target: window.NourOS.getTargetForElement(node)
  };
}, selector);
const assistantCount = async () => p.evaluate(() => document.querySelectorAll('.ainour-msg.assistant').length);
const waitForAssistant = async (before, timeout = 22000) => {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const current = await state('waiting');
    const latest = current.messages.filter((message) => message.role.includes('assistant')).length;
    if (latest > before && current.voice !== 'speaking') return current;
    await p.waitForTimeout(700);
  }
  return state('timeout');
};

await play('/results/audio-samples/test-walkthrough-en.wav');
let speaking = false;
for (let index = 0; index < 40; index += 1) {
  await p.waitForTimeout(500);
  const current = await state('waiting-presentation');
  if (current.presentation.active && current.voice === 'speaking') { speaking = true; break; }
}
check('Nupa starts an autonomous presentation and is speaking', speaking === true);

await p.evaluate(async () => { await window.NourOS.openProjectFlow('acquisition', 'demo'); });
await p.waitForTimeout(800);
const firstSelection = await select('#projectFlow [data-flow-node="demo"]');
const firstBefore = await assistantCount();
await play('/results/audio-samples/test-how-about-this-long.wav');
const firstAnswer = await waitForAssistant(firstBefore);
const firstText = firstAnswer.messages.filter((message) => message.role.includes('assistant')).at(-1)?.text || '';
check('visible selection is captured while Nupa is speaking', Boolean(firstSelection?.target?.id) && firstAnswer.voice !== 'error', { firstSelection, firstAnswer });
check('“How about this?” resolves to the selected demo node', /demo|demonstration|personaliz|demonstration website|AI experience/i.test(firstText), { firstText });

const secondSelection = await select('#projectFlow [data-flow-node="outreach"]');
const secondBefore = await assistantCount();
await play('/results/audio-samples/test-and-this-one.wav');
const secondAnswer = await waitForAssistant(secondBefore);
const secondText = secondAnswer.messages.filter((message) => message.role.includes('assistant')).at(-1)?.text || '';
check('consecutive selection resolves to outreach', Boolean(secondSelection?.target?.id) && /outreach|message|prospect|relevant/i.test(secondText), { secondSelection, secondText });

const thirdSelection = await select('#projectFlow [data-flow-node="target"]');
const thirdBefore = await assistantCount();
await play('/results/audio-samples/test-what-does-that-mean.wav');
const thirdAnswer = await waitForAssistant(thirdBefore);
const thirdText = thirdAnswer.messages.filter((message) => message.role.includes('assistant')).at(-1)?.text || '';
check('“What does that mean?” resolves to the latest target selection', Boolean(thirdSelection?.target?.id) && /target|ideal customer|industry|location|criteria|profile/i.test(thirdText), { thirdSelection, thirdText });

await p.evaluate(async () => { await window.NourOS.openJourneyChapter('education'); });
await p.waitForTimeout(700);
const journeySelection = await select('#proChapter .pro-narrative p');
const journeyBefore = await assistantCount();
await play('/results/audio-samples/test-selection-en.wav');
const journeyAnswer = await waitForAssistant(journeyBefore);
const journeyText = journeyAnswer.messages.filter((message) => message.role.includes('assistant')).at(-1)?.text || '';
check('journey selection overrides stale project context', Boolean(journeySelection?.target?.id) && /university|ottawa|political|economics|study|student|institution|incentive/i.test(journeyText) && !/customer acquisition|H2Ops acquisition system/i.test(journeyText), { journeySelection, journeyText });

const passiveBefore = await assistantCount();
const passiveSelection = await select('#proChapter .pro-narrative p');
await p.waitForTimeout(5000);
const passiveAfter = await assistantCount();
const passiveState = await state('passive');
check('passive selection does not trigger unsolicited speech', Boolean(passiveSelection?.target?.id) && passiveAfter === passiveBefore && passiveState.voice !== 'speaking', { passiveSelection, passiveBefore, passiveAfter, passiveState });

await p.evaluate(() => document.querySelector('[data-ainour="end-live"]')?.click());
await p.waitForTimeout(1600);
const ended = await state('ended');
check('explicit end returns the pill to idle', ended.live === 'false' && ended.voice === 'idle', { ended });

console.log(JSON.stringify({
  generatedAt: new Date().toISOString(),
  passed: checks.filter((item) => item.pass).length,
  failed: checks.filter((item) => !item.pass).length,
  total: checks.length,
  checks
}, null, 2));
