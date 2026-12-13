import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root_dir = path.resolve(__dirname, '..');

const is_win = process.platform === 'win32';
const npm_cmd = is_win ? 'npm.cmd' : 'npm';

const client_watch = spawn(
  npm_cmd,
  ['--prefix', path.join(root_dir, 'client'), 'run', 'watch'],
  { stdio: 'inherit', shell: is_win }
);

const server_dev = spawn(
  npm_cmd,
  ['--prefix', path.join(root_dir, 'server'), 'run', 'dev'],
  { stdio: 'inherit', shell: is_win }
);

function shutdown() {
  client_watch.kill();
  server_dev.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
