#!/usr/bin/env node
// Sync the committed repo into the Simular Box and optionally run the motion tests there.
// The Box is a Linux VM; Chrome is /usr/bin/chromium and needs --no-sandbox inside the VM.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const box = args.includes('--box') ? args[args.indexOf('--box') + 1] : 'main';
const remote = args.includes('--remote') ? args[args.indexOf('--remote') + 1] : '/data/work/ui-replica';
const runTest = args.includes('--test');

const git = (argv) => execFileSync('git', argv, { encoding: 'utf8' }).trim();
const dirty = git(['status', '--porcelain']);
if (dirty) {
  console.error('working tree is not clean; commit first so Box gets exactly what you reviewed');
  console.error(dirty);
  process.exit(1);
}

const tmp = mkdtempSync(join(tmpdir(), 'motion-box-'));
const tar = join(tmp, 'ui-replica.tar');
try {
  execFileSync('git', ['archive', '--format=tar', `--output=${tar}`, 'HEAD'], { stdio: 'inherit' });
  run('instabox', ['push', box, tar, '/data/tmp/ui-replica.tar']);
  run('instabox', ['exec', box, '--', 'mkdir', '-p', remote]);
  run('instabox', ['exec', box, '--', 'sleep', '2']);
  run('instabox', ['exec', box, '--', 'tar', '-xf', '/data/tmp/ui-replica.tar', '-C', remote]);
  run('instabox', ['exec', box, '--cwd', `${remote}/scripts`, '--', 'npm', 'install', '--no-audit', '--no-fund']);
  if (runTest) {
    run('instabox', ['exec', box, '--cwd', `${remote}/scripts`, '--env', 'CHROME_PATH=/usr/bin/chromium', '--env', 'MOTION_REPLICA_NO_SANDBOX=1', '--', 'npm', 'test']);
  }
  console.log(`synced ${remote} on ${box}${runTest ? ' and ran tests' : ''}`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

function quote(s) {
  const v = String(s);
  return /[\s"]/g.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

function run(cmd, argv) {
  const r = process.platform === 'win32'
    ? spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', [cmd, ...argv].map(quote).join(' ')], { stdio: 'inherit' })
    : spawnSync(cmd, argv, { stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
