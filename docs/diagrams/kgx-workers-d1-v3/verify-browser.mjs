import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const previewDir = path.join(here, 'previews');
fs.mkdirSync(previewDir, { recursive: true });

const browser = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe'
].find(x => fs.existsSync(x));
if (!browser) throw Error('No local Chromium browser available');

const profile = path.join(root, 'sandbox-lab/.state', 'architecture-v3-preview-' + Date.now());
fs.mkdirSync(profile, { recursive: true });

const proc = spawn(
  browser,
  [
    '--headless',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-sync',
    '--remote-debugging-port=0',
    '--user-data-dir=' + profile,
    '--window-size=1600,1100',
    'about:blank'
  ],
  { windowsHide: true, stdio: ['ignore', 'ignore', 'ignore'] }
);

const wait = ms => new Promise(r => setTimeout(r, ms));
let ws;
const checks = [];
const errors = [];
const network = [];
let counter = 0;
const pending = new Map();

try {
  const active = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !fs.existsSync(active); i++) await wait(100);
  if (!fs.existsSync(active)) throw Error('Headless browser did not start');

  const [port, suffix] = fs.readFileSync(active, 'utf8').trim().split('\n');
  ws = new WebSocket('ws://127.0.0.1:' + port + suffix);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data);
    if (m.id) {
      const p = pending.get(m.id);
      if (p) {
        pending.delete(m.id);
        clearTimeout(p.timer);
        if (m.error) p.reject(Error(m.error.message));
        else p.resolve(m.result);
      }
    } else if (m.method === 'Runtime.exceptionThrown') {
      errors.push(m.params.exceptionDetails.text + ': ' + (m.params.exceptionDetails.exception?.description ?? ''));
    } else if (m.method === 'Network.requestWillBeSent') {
      network.push(m.params.request.url);
    }
  });

  function send(method, params = {}, sessionId) {
    return new Promise((resolve, reject) => {
      const id = ++counter;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(Error('CDP timeout ' + method));
      }, 10000);
      pending.set(id, { resolve, reject, timer });
      ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }

  const target = await send('Target.createTarget', { url: 'about:blank' });
  const session = (await send('Target.attachToTarget', { targetId: target.targetId, flatten: true })).sessionId;
  const call = (method, params = {}) => send(method, params, session);

  await call('Page.enable');
  await call('Runtime.enable');
  await call('Network.enable');
  await call('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1100, deviceScaleFactor: 1, mobile: false });

  const evaluate = async expression => {
    const r = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw Error(r.exceptionDetails.text);
    return r.result.value;
  };

  await call('Page.navigate', { url: pathToFileURL(path.join(here, 'index.html')).href });
  await wait(1200);

  assert.equal(await evaluate("document.querySelectorAll('[role=tab]').length"), 10);
  checks.push('Ten atlas v3 tabs present');

  const manifest = JSON.parse(fs.readFileSync(path.join(here, 'build-manifest.json'), 'utf8'));
  for (let i = 0; i < 10; i++) {
    await evaluate(`document.getElementById('tab-${i}').click()`);
    await wait(120);
    const state = await evaluate(`(()=>{const p=document.getElementById('panel-${i}');return {visible:!p.hidden,nodes:p.querySelectorAll('.ak-node').length,svg:p.querySelector('svg')?.getBoundingClientRect().width??0}})()`);
    assert(state.visible, `Panel ${i} not visible`);
    assert.equal(state.nodes, manifest.artifacts[i].nodes, `Panel ${i} node count mismatch`);
    assert(state.svg > 100, `Panel ${i} SVG too narrow`);
    checks.push(`Tab ${i + 1} (${manifest.artifacts[i].name}) visible with ${state.nodes} nodes`);
  }

  await evaluate("location.hash='#10'");
  await wait(150);
  assert.equal(await evaluate("document.getElementById('panel-9').hidden"), false);
  checks.push('Deep hash link #10 activates panel-9');

  assert.equal(await evaluate("document.body.innerText.includes('undefined')"), false);
  checks.push('No undefined labels rendered');

  await evaluate("document.getElementById('tab-0').click()");
  await wait(250);
  assert.equal(await evaluate("document.querySelectorAll('#panel-0 .ak-node.is-dimmed').length"), 0);
  checks.push('Topology view starts un-dimmed');

  const found = await evaluate("(()=>{const p=document.getElementById('panel-0'),s=p.querySelector('.ak-diagram-search-input');s.value='D1';s.dispatchEvent(new Event('input',{bubbles:true}));return p.querySelectorAll('.ak-node.is-focused').length})()");
  assert(found > 0, 'Search did not highlight matching D1 nodes');
  checks.push(`Search highlights ${found} matching nodes`);

  await evaluate("(()=>{const s=document.querySelector('#panel-0 .ak-diagram-search-input');s.value='';s.dispatchEvent(new Event('input',{bubbles:true}));const n=document.querySelector('#panel-0 .ak-node[data-node-id=domain-svc]');n.dispatchEvent(new MouseEvent('click',{bubbles:true}))})()");
  assert.equal(await evaluate("document.querySelector('#panel-0 .ak-node[data-node-id=domain-svc]').classList.contains('is-focused')"), true);
  checks.push('Clicking node focuses domain-svc');

  await evaluate("document.querySelector('#panel-0 .ak-node[data-node-id=domain-svc]').dispatchEvent(new MouseEvent('click',{bubbles:true}))");
  await evaluate("document.getElementById('tab-0').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}))");
  assert.equal(await evaluate("document.getElementById('panel-1').hidden"), false);
  checks.push('Keyboard ArrowRight advances tab');

  await evaluate("document.getElementById('tab-0').click()");
  await wait(200);
  const atlasShot = await call('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(previewDir, 'atlas-preview.png'), Buffer.from(atlasShot.data, 'base64'));

  const previewFiles = ['atlas-preview.png'];
  for (const art of manifest.artifacts) {
    await call('Page.navigate', { url: pathToFileURL(path.join(here, `${art.name}.html`)).href });
    await wait(900);
    const shot = await call('Page.captureScreenshot', { format: 'png' });
    const outPng = `${art.name}-preview.png`;
    fs.writeFileSync(path.join(previewDir, outPng), Buffer.from(shot.data, 'base64'));
    previewFiles.push(outPng);
  }

  const remoteRequests = network.filter(x => /^https?:/.test(x));
  assert.equal(errors.length, 0, 'Browser JavaScript errors');
  assert.equal(remoteRequests.length, 0, 'Unexpected remote page resource');
  checks.push('Zero JS errors and zero remote HTTP requests');

  const result = {
    status: 'PASS',
    browser: path.basename(browser),
    previewCount: previewFiles.length,
    checks,
    errors,
    remoteRequests,
    note: 'Ephemeral headless profile; cleaned up automatically after verification'
  };
  fs.writeFileSync(path.join(here, 'browser-validation.json'), JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result));
  await send('Browser.close');
} finally {
  ws?.close();
  for (const p of pending.values()) clearTimeout(p.timer);
  if (proc.exitCode === null) {
    await Promise.race([new Promise(r => proc.once('exit', r)), wait(3000)]);
    if (proc.exitCode === null) proc.kill();
  }
  fs.rmSync(profile, { recursive: true, force: true });
}
