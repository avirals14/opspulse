import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';

const npm = process.env.npm_execpath;
if (!npm) throw new Error('Run through npm run verify:startup');
async function check(mode, port) {
  const child = spawn(process.execPath, [npm, 'run', mode], {
    stdio: 'inherit', detached: process.platform !== 'win32',
  });
  let exited = false;
  child.on('exit', () => { exited = true; });
  try {
    const base = 'http://127.0.0.1:' + port;
    let response;
    for (let i = 0; i < 120 && !exited; i++) {
      try { response = await fetch(base + '/api/overview', { signal: AbortSignal.timeout(1000) }); if (response.ok) break; }
      catch { /* Wait for startup. */ }
      await delay(500);
    }
    if (!response?.ok) throw new Error(mode + ' did not start successfully');
    const overview = await response.json();
    if (overview.date !== '2026-10-30' || overview.kpis.degradedServices !== 1) throw new Error(mode + ' returned unexpected overview');
    const page = await fetch(base + '/');
    if (!page.ok || !(await page.text()).includes('id="root"')) throw new Error(mode + ' frontend unavailable');
    console.log(mode, 'HTTP verified', JSON.stringify({ date: overview.date, kpis: overview.kpis }));
    if (mode === 'start' && process.argv.includes('--snapshot')) {
      mkdirSync('docs', { recursive: true });
      writeFileSync('docs/latest-overview.json', JSON.stringify(overview, null, 2) + '\n');
    }
  } finally {
    if (child.pid && !exited) {
      if (process.platform === 'win32') execFileSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
      else process.kill(-child.pid, 'SIGTERM');
      await delay(1000);
    }
  }
}
await check('start', 3001);
await check('dev', 5173);
