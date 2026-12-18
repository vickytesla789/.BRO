import { spawn, spawnSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

const root = process.cwd();
const rendererEntry = path.join(root, 'dist', 'index.html');
const mainEntry = path.join(root, 'dist-electron', 'electron', 'main.js');

if (!fs.existsSync(rendererEntry) || !fs.existsSync(mainEntry)) {
  console.log('[.BROWSER] Build artifacts missing — building once before launch...');
  const res = spawnSync('npm', ['run', 'build'], { stdio: 'inherit', shell: true });
  if (res.status !== 0) process.exit(res.status ?? 1);
}

const electronExe = path.join(root, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron');
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(electronExe, ['.'], { stdio: 'inherit', env });
child.on('exit', (code) => process.exit(code ?? 0));
