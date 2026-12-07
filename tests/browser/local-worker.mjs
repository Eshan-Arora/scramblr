import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

const state = mkdtempSync(join(tmpdir(), 'scramblr-e2e-'));
const wrangler = 'node_modules/wrangler/bin/wrangler.js';
const env = { ...process.env, WRANGLER_LOG_PATH: join(state, 'wrangler.log') };
try {
  execFileSync(process.execPath, [wrangler, 'd1', 'migrations', 'apply', 'scramblr', '--local', '--persist-to', state], { env });
  const worker = spawn(process.execPath, [wrangler, 'dev', '--local', '--infer-origin-from-routes=false', '--persist-to', state, '--port', '8789',
    '--var', 'APP_ORIGIN:http://localhost:8789', '--var', 'LOCAL_MAILBOX:1', '--var', 'LOCAL_MAILBOX_PORT:18794',
    '--var', 'BETTER_AUTH_SECRET:' + randomBytes(32).toString('hex')], { env, stdio: 'inherit' });
  process.on('SIGTERM', () => worker.kill('SIGTERM'));
  process.exitCode = await new Promise(resolve => worker.once('exit', code => resolve(code ?? 0)));
} finally {
  rmSync(state, { recursive: true, force: true });
}
