const p = await openTab('http://127.0.0.1:8771/index.html?ainour=dev&v=' + Date.now());
await p.setViewportSize({ width: 1440, height: 900 });
await p.waitForFunction(() => Boolean(window.NourOS), { timeout: 30000 });
await p.waitForSelector('#introChoices [data-explore="independent"]', { timeout: 20000 });
await p.evaluate(() => {
  localStorage.setItem('ainour:consent', JSON.stringify({ version: '2026-12-04-v1.5', age18: true, terms: true, privacy: true, acceptedAt: new Date().toISOString() }));
  localStorage.setItem('ainour:locale', 'en');
  sessionStorage.setItem('ainour:key', 'local-test');
  sessionStorage.setItem('ainour:mic-consent', '1');
});
await p.reload({ ignoreCache: true });
await p.waitForFunction(() => Boolean(window.NourOS), { timeout: 30000 });
await p.waitForSelector('#introChoices [data-explore="independent"]', { timeout: 20000 });
await p.evaluate(() => document.querySelector('[data-explore="independent"]')?.click());
await p.waitForFunction(() => document.body.classList.contains('ready'), { timeout: 30000 });
const result = await p.evaluate(async () => {
  await window.NourOS.openProject('acquisition');
  await window.NourOS.openProjectFlow('acquisition', 'demo');
  await new Promise((resolve) => setTimeout(resolve, 500));
  const action = await window.NourOS.applyPresentationAction({ type: 'expandElement', targetId: 'flow-node:acquisition:demo' });
  await new Promise((resolve) => setTimeout(resolve, 500));
  return {
    action,
    route: window.NourOS.getStatus().route,
    nodeId: window.NourOS.getStatus().context?.project?.nodeId,
    active: document.querySelector('#projectFlow [data-flow-node="demo"]')?.classList.contains('is-active'),
    activeNodes: [...document.querySelectorAll('#projectFlow .pw-flow-node.is-active')].map((node) => node.dataset.flowNode),
    detailVisible: !document.querySelector('#projectFlowTip')?.hidden,
    detailText: document.querySelector('#projectFlowTip')?.innerText.replace(/\s+/g, ' ').trim().slice(0, 180) || ''
  };
});
const checks = [
  { name: 'expandElement reports success', pass: result.action?.result?.ok === true },
  { name: 'route points at the selected workflow node', pass: result.route === '/projects/acquisition/flow/demo' },
  { name: 'project context node matches', pass: result.nodeId === 'demo' },
  { name: 'only the selected node is active', pass: result.active === true && result.activeNodes.length === 1 && result.activeNodes[0] === 'demo' },
  { name: 'existing detail UI opens for the selected node', pass: result.detailVisible === true && /AI-powered demonstrations/i.test(result.detailText) }
];
console.log(JSON.stringify({ generatedAt: new Date().toISOString(), passed: checks.filter((c) => c.pass).length, failed: checks.filter((c) => !c.pass).length, total: checks.length, checks, result }, null, 2));
