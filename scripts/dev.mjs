import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const rootDir = process.cwd();
const skipDb = process.argv.includes('--no-db');
const isWindows = process.platform === 'win32';
const npmCmd = isWindows ? 'npm.cmd' : 'npm';

function ensureEnvFile(dirName) {
  const dir = path.join(rootDir, dirName);
  const envPath = path.join(dir, '.env');
  const examplePath = path.join(dir, '.env.example');

  if (!fs.existsSync(envPath) && fs.existsSync(examplePath)) {
    fs.copyFileSync(examplePath, envPath);
    console.log(`[setup] Criado ${dirName}/.env a partir de .env.example`);
  }
}

function startDatabase() {
  console.log('[db] Subindo PostgreSQL (Docker Compose)...');
  const result = spawnSync(
    'docker',
    ['compose', '-f', path.join('backend', 'docker-compose.yml'), 'up', '-d', '--wait'],
    { cwd: rootDir, stdio: 'inherit' },
  );

  if (result.error || result.status !== 0) {
    console.error('[db] Não foi possível iniciar o PostgreSQL. Verifique se o Docker Desktop está aberto.');
    process.exit(result.status ?? 1);
  }
}

function pipePrefixed(stream, prefix, target) {
  if (!stream) return;
  const rl = readline.createInterface({ input: stream });
  rl.on('line', (line) => {
    target.write(`${prefix} ${line}\n`);
  });
}

function killProcessTree(child) {
  if (!child || child.exitCode !== null || child.killed) return;

  if (isWindows) {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    child.kill('SIGTERM');
  }
}

ensureEnvFile('backend');
ensureEnvFile('frontend');

if (!skipDb) {
  startDatabase();
}

const children = [];
let shuttingDown = false;

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;

  console.log('\n[stockflow] Encerrando backend e frontend...');
  for (const child of children) {
    killProcessTree(child);
  }
  process.exit(exitCode);
}

function startService(name, cwd) {
  const prefix = `[${name}]`;
  const child = isWindows
    ? spawn('cmd.exe', ['/d', '/s', '/c', `${npmCmd} run dev`], {
        cwd: path.join(rootDir, cwd),
        stdio: ['ignore', 'pipe', 'pipe'],
      })
    : spawn(npmCmd, ['run', 'dev'], {
        cwd: path.join(rootDir, cwd),
        stdio: ['ignore', 'pipe', 'pipe'],
      });

  pipePrefixed(child.stdout, prefix, process.stdout);
  pipePrefixed(child.stderr, prefix, process.stderr);

  child.on('exit', (code) => {
    if (!shuttingDown && code !== 0 && code !== null) {
      console.error(`${prefix} Encerrou com código ${code}.`);
      shutdown(code);
    }
  });

  children.push(child);
  return child;
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

console.log('[stockflow] Iniciando backend (http://localhost:3333) e frontend (http://localhost:5173)...');
startService('backend', 'backend');
startService('frontend', 'frontend');
