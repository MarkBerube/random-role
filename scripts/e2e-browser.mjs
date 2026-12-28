#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 4174;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const SCREENSHOT_DIR = process.env.E2E_SCREENSHOT_DIR || '';

function findChromeBinary() {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }

  // Fallback: check Playwright cached chromium on macOS/Linux
  const pwDir = path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright');
  if (fs.existsSync(pwDir)) {
    const entries = fs.readdirSync(pwDir).filter((d) => d.startsWith('chromium-')).sort().reverse();
    for (const dir of entries) {
      const macArm = path.join(
        pwDir,
        dir,
        'chrome-mac-arm64',
        'Google Chrome for Testing.app',
        'Contents',
        'MacOS',
        'Google Chrome for Testing'
      );
      if (fs.existsSync(macArm)) return macArm;
      const macX64 = path.join(
        pwDir,
        dir,
        'chrome-mac',
        'Chromium.app',
        'Contents',
        'MacOS',
        'Chromium'
      );
      if (fs.existsSync(macX64)) return macX64;
    }
  }
  return null;
}

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForHttp(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await delay(150);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.events = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', reject);
    });
    this.ws.addEventListener('message', (evt) => {
      const msg = JSON.parse(String(evt.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
  }

  async send(method, params = {}) {
    await this.ready;
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(`JS error: ${res.exceptionDetails.text}`);
    }
    return res.result?.value;
  }

  async screenshot(filename) {
    if (!SCREENSHOT_DIR) return;
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    const res = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SCREENSHOT_DIR, filename), Buffer.from(res.data, 'base64'));
  }

  close() {
    this.ws.close();
  }
}

async function runViewportChecks(cdp, label, width, height) {
  const checks = [];
  const check = (name, ok, detail = '') => checks.push({ name, ok: Boolean(ok), detail });

  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 2,
    mobile: width < 600,
  });

  await cdp.send('Page.navigate', { url: BASE_URL });
  await delay(900);
  await cdp.eval(`localStorage.clear(); location.reload();`);
  await delay(900);

  // 1. Home screen
  const home = await cdp.eval(`(() => ({
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
    h1: document.querySelector('h1')?.textContent?.trim()
  }))()`);
  check('Home renders with zero horizontal overflow', home.sw <= home.cw && home.h1 === 'Clocktower Grimoire', JSON.stringify(home));

  // 2. Changelog modal scrollable
  await cdp.eval(`document.querySelector('button[aria-label="Changelog"]')?.click()`);
  await delay(300);
  const changelog = await cdp.eval(`(() => {
    const dlg = document.querySelector('[role="dialog"]');
    const scrollBox = dlg?.querySelector('.overflow-y-auto');
    return { open: Boolean(dlg), sh: scrollBox?.scrollHeight ?? 0, ch: scrollBox?.clientHeight ?? 0 };
  })()`);
  check('Changelog opens & scrolls', changelog.open && changelog.sh > changelog.ch, JSON.stringify(changelog));
  await cdp.eval(`document.querySelector('[role="dialog"] button[aria-label="Close"]')?.click()`);
  await delay(250);

  // 3. Select Trouble Brewing -> Bag Setup -> Increase to 15 players -> Save Roster -> Skip Draw
  await cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Trouble Brewing'))?.click()`);
  await delay(700);
  const setup = await cdp.eval(`(() => ({
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
    hasAuto: document.body.innerText.includes('Auto-Build Balanced Bag')
  }))()`);
  check('BagSetupScreen lazy-loads with zero overflow', setup.sw <= setup.cw && setup.hasAuto, JSON.stringify(setup));

  // Bump player count from 8 to 15 (yield between taps like a real user so React flushes each increment)
  for (let i = 0; i < 7; i++) {
    await cdp.eval(`document.querySelector('button[aria-label="Increase players"]')?.click()`);
    await delay(60);
  }
  await delay(150);
  await cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Auto-Build Balanced Bag'))?.click()`);
  await delay(250);

  // Open Seating Order section & save a roster
  await cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Seating order names'))?.click()`);
  await delay(250);
  await cdp.eval(`(() => {
    const inp = document.querySelector('input[aria-label="Roster name"]');
    if (inp) {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(inp, 'Friday 15');
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.dispatchEvent(new Event('change', { bubbles: true }));
    }
  })()`);
  await delay(200);
  await cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.textContent?.trim() === 'Save Roster')?.click()`);
  await delay(250);
  const rosterSaved = await cdp.eval(`document.body.innerText.includes('Friday 15 (15)')`);
  check('Saved Player Roster persists in BagSetupScreen', rosterSaved);

  // Skip Draw -> 15-player Grimoire Ring stress test
  await cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Skip Draw'))?.click()`);
  await delay(700);

  const grim15 = await cdp.eval(`(() => {
    const sw = document.documentElement.scrollWidth;
    const cw = document.documentElement.clientWidth;
    const tokens = Array.from(document.querySelectorAll('button[aria-label^="Player "]'));
    const clipped = tokens.filter(t => {
      const r = t.getBoundingClientRect();
      return r.left < -1 || r.right > cw + 1;
    }).length;
    return { sw, cw, tokenCount: tokens.length, clipped };
  })()`);
  check(
    '15-seat Grimoire ring has zero overflow & zero clipped tokens',
    grim15.sw <= grim15.cw && grim15.tokenCount === 15 && grim15.clipped === 0,
    JSON.stringify(grim15)
  );
  await cdp.screenshot(`e2e-${label}-grim15.png`);

  // 4. Day Timer modal opens & shows 05:00
  await cdp.eval(`document.querySelector('button[aria-label="Day discussion timer"]')?.click()`);
  await delay(250);
  const timerOk = await cdp.eval(`document.body.innerText.includes('Day Discussion Timer') && document.body.innerText.includes('05:00')`);
  check('Day Discussion Timer opens cleanly', timerOk);
  await cdp.screenshot(`e2e-${label}-timer.png`);
  await cdp.eval(`document.querySelector('[role="dialog"] button[aria-label="Close"]')?.click()`);
  await delay(200);

  // 4.5 Night Order -> Card -> dismiss returns to Night Order & checks step done
  await cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Night Order'))?.click()`);
  await delay(250);
  await cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.textContent?.trim() === 'Card')?.click()`);
  await delay(250);
  await cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Tap anywhere to return to Night Order'))?.click()`);
  await delay(250);
  const nightReturn = await cdp.eval(`(() => {
    const dlg = document.querySelector('[role="dialog"]')?.getAttribute('aria-label');
    const checked = document.querySelector('button[aria-label="Mark Minion Info done"]')?.className?.includes('bg-[#2E9E6B]');
    return { dlg, checked };
  })()`);
  check(
    'Night Order Card dismiss auto-checks step and returns to Night Order',
    nightReturn.dlg === 'Night Order (First Night)' && nightReturn.checked,
    JSON.stringify(nightReturn)
  );
  await cdp.eval(`document.querySelector('[role="dialog"] button[aria-label="Close"]')?.click()`);
  await delay(200);

  // 5. Mark Player 1 dead -> Undo -> Redo
  await cdp.eval(`document.querySelector('button[aria-label^="Player 1,"]')?.click()`);
  await delay(250);
  await cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Mark Dead'))?.click()`);
  await delay(200);
  await cdp.eval(`document.querySelector('[role="dialog"] button[aria-label="Close"]')?.click()`);
  await delay(200);
  const afterKill = await cdp.eval(`document.body.innerText.includes('14 / 15')`);
  await cdp.eval(`document.querySelector('button[aria-label="Undo"]')?.click()`);
  await delay(150);
  const afterUndo = await cdp.eval(`document.body.innerText.includes('15 / 15')`);
  await cdp.eval(`document.querySelector('button[aria-label="Redo"]')?.click()`);
  await delay(150);
  const afterRedo = await cdp.eval(`document.body.innerText.includes('14 / 15')`);
  check('Mark Dead -> Undo -> Redo updates alive count', afterKill && afterUndo && afterRedo);

  // 6. Session Menu -> Rotate Circle CW + Share QR + Grim Reveal -> Archive -> Past Game History
  await cdp.eval(`document.querySelector('button[aria-label="Session menu"]')?.click()`);
  await delay(250);
  await cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Rotate Circle CW'))?.click()`);
  await delay(200);
  await cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Share Player Script'))?.click()`);
  await delay(400);
  const qrRendered = await cdp.eval(`Boolean(document.querySelector('[role="dialog"] svg path'))`);
  check('Share Player Script QR code renders inline SVG', qrRendered);
  await cdp.screenshot(`e2e-${label}-qr.png`);
  await cdp.eval(`document.querySelector('[role="dialog"] button[aria-label="Close"]')?.click()`);
  await delay(200);

  await cdp.eval(`document.querySelector('button[aria-label="Session menu"]')?.click()`);
  await delay(200);
  await cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Post-Game Grim Reveal'))?.click()`);
  await delay(250);
  await cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Good Wins'))?.click()`);
  await cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Archive to History'))?.click()`);
  await delay(200);
  const archivedText = await cdp.eval(`document.body.innerText.includes('Archived to History')`);
  check('Grim Reveal archives finished game to Past Game History', archivedText);
  await cdp.eval(`document.querySelector('[role="dialog"] button[aria-label="Close"]')?.click()`);
  await delay(200);

  // Verify Past Game History modal shows the archived game
  await cdp.eval(`document.querySelector('button[aria-label="Session menu"]')?.click()`);
  await delay(200);
  await cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Past Game History'))?.click()`);
  await delay(250);
  const historyVisible = await cdp.eval(`document.body.innerText.includes('Trouble Brewing') && document.body.innerText.includes('Good Wins')`);
  check('Past Game History lists archived game', historyVisible);
  await cdp.eval(`document.querySelector('[role="dialog"] button[aria-label="Close"]')?.click()`);
  await delay(200);

  // 7. Direct shared companion link ?script=tb&mod=angel (spoiler-free check)
  await cdp.send('Page.navigate', { url: `${BASE_URL}/?script=tb&mod=angel` });
  await delay(800);
  const shared = await cdp.eval(`(() => ({
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
    hasSharedBanner: document.body.innerText.includes('Shared player reference sheet'),
    hasAngel: document.body.innerText.includes('Angel:'),
    hasReturnToGrim: document.body.innerText.includes('Return to Grimoire')
  }))()`);
  check(
    'Shared ?script=tb&mod=angel companion URL is spoiler-free with zero overflow',
    shared.sw <= shared.cw && shared.hasSharedBanner && shared.hasAngel && !shared.hasReturnToGrim,
    JSON.stringify(shared)
  );

  return { viewport: `${label} (${width}x${height})`, checks };
}

async function main() {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    console.error('Could not find Chrome/Chromium binary. Set CHROME_PATH or install Chrome.');
    process.exit(1);
  }

  const preview = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
    stdio: 'ignore',
  });
  let chrome;
  try {
    await waitForHttp(BASE_URL);
    const debugPort = 9223;
    chrome = spawn(
      chromeBin,
      [
        '--headless=new',
        '--no-sandbox',
        '--disable-gpu',
        `--remote-debugging-port=${debugPort}`,
        'about:blank',
      ],
      { stdio: 'ignore' }
    );
    await waitForHttp(`http://127.0.0.1:${debugPort}/json/list`);
    const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
    const pageTarget = targets.find((t) => t.type === 'page');
    const cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');

    const mobile = await runViewportChecks(cdp, 'mobile', 390, 844);
    const desktop = await runViewportChecks(cdp, 'desktop', 1280, 800);

    const runtimeErrors = cdp.events
      .filter((e) => e.method === 'Runtime.exceptionThrown')
      .map((e) => e.params?.exceptionDetails?.text || 'Unknown exception');

    cdp.close();

    const report = { runtimeErrors, mobile, desktop };
    console.log(JSON.stringify(report, null, 2));

    const allOk =
      runtimeErrors.length === 0 &&
      mobile.checks.every((c) => c.ok) &&
      desktop.checks.every((c) => c.ok);
    if (!allOk) process.exitCode = 1;
  } finally {
    chrome?.kill('SIGTERM');
    preview.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
