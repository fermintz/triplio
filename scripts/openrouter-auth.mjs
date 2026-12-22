import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const PKCE_FILE = '.openrouter-pkce';
const GITIGNORE_FILE = '.gitignore';
const DOCKERIGNORE_FILE = '.dockerignore';
const AUTH_URL = 'https://openrouter.ai/auth';
const TOKEN_URL = 'https://openrouter.ai/api/v1/auth/keys';

function getProjectName() {
  const pkgPath = path.join(process.cwd(), 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      if (typeof pkg.name === 'string' && pkg.name.trim()) {
        return pkg.name.trim();
      }
    } catch {
      // Fall back to directory name
    }
  }
  return path.basename(process.cwd()) || 'openrouter-project';
}

function ensureLineInFile(filePath, entry) {
  let content = '';
  if (fs.existsSync(filePath)) {
    content = fs.readFileSync(filePath, 'utf8');
  }
  const lines = content.split(/\r?\n/);
  if (!lines.includes(entry)) {
    const prefix = content.length > 0 && !content.endsWith('\n') ? '\n' : '';
    fs.writeFileSync(filePath, `${content}${prefix}${entry}\n`, 'utf8');
  }
}

function runGit(args) {
  try {
    return {
      ok: true,
      stdout: execFileSync('git', args, {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim(),
    };
  } catch {
    return { ok: false, stdout: '' };
  }
}

function start() {
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto
    .createHash('sha256')
    .update(codeVerifier)
    .digest('base64url');

  fs.writeFileSync(PKCE_FILE, codeVerifier, { mode: 0o600 });
  fs.chmodSync(PKCE_FILE, 0o600);
  ensureLineInFile(GITIGNORE_FILE, PKCE_FILE);

  const keyLabel = encodeURIComponent(getProjectName());
  const url = `${AUTH_URL}?code_challenge=${codeChallenge}&code_challenge_method=S256&key_label=${keyLabel}&limit=10&expiration=30-days`;
  console.log(url);
}

async function finish(code) {
  if (!code || !code.trim()) {
    console.error('Usage: node openrouter-auth.mjs finish <code>');
    process.exit(1);
  }

  if (!fs.existsSync(PKCE_FILE)) {
    console.error('Missing .openrouter-pkce. Run `start` first.');
    process.exit(1);
  }

  const codeVerifier = fs.readFileSync(PKCE_FILE, 'utf8').trim();
  if (!codeVerifier) {
    console.error('Empty .openrouter-pkce. Run `start` again.');
    process.exit(1);
  }

  const inGitRepo = runGit(['rev-parse', '--is-inside-work-tree']).ok;
  const envTracked = inGitRepo && runGit(['ls-files', '.env']).stdout.length > 0;
  const keyFile = envTracked ? '.env.local' : '.env';

  if (inGitRepo) {
    const ignored = runGit(['check-ignore', '-q', keyFile]).ok;
    if (!ignored) {
      ensureLineInFile(GITIGNORE_FILE, keyFile);
    }
  } else {
    ensureLineInFile(GITIGNORE_FILE, keyFile);
  }

  if (fs.existsSync('Dockerfile')) {
    ensureLineInFile(DOCKERIGNORE_FILE, keyFile);
  }

  let response;
  try {
    response = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: code.trim(),
        code_verifier: codeVerifier,
        code_challenge_method: 'S256',
      }),
    });
  } catch (err) {
    console.error(`Network error exchanging authorization code: ${err.message}`);
    process.exit(1);
  }

  if (response.status === 400 || response.status === 403) {
    console.error(
      'The authorization code was invalid, expired, or already used. Generating a new authorization link:'
    );
    start();
    process.exit(1);
  }

  if (!response.ok) {
    console.error(`Failed to exchange authorization code (HTTP ${response.status}).`);
    process.exit(1);
  }

  let data;
  try {
    data = await response.json();
  } catch {
    console.error('Unexpected non-JSON response from OpenRouter.');
    process.exit(1);
  }

  if (!data || typeof data.key !== 'string' || !data.key.trim()) {
    console.error('OpenRouter response did not contain a valid API key.');
    process.exit(1);
  }

  const keyLine = `OPENROUTER_API_KEY=${data.key.trim()}`;
  let envContent = '';
  if (fs.existsSync(keyFile)) {
    envContent = fs.readFileSync(keyFile, 'utf8');
  }

  const lines = envContent.length > 0 ? envContent.split(/\r?\n/) : [];
  let replaced = false;
  const updatedLines = lines.map((line) => {
    if (line.startsWith('OPENROUTER_API_KEY=')) {
      replaced = true;
      return keyLine;
    }
    return line;
  });

  if (!replaced) {
    if (updatedLines.length > 0 && updatedLines[updatedLines.length - 1] === '') {
      updatedLines[updatedLines.length - 1] = keyLine;
    } else {
      updatedLines.push(keyLine);
    }
  }

  const finalContent = `${updatedLines.join('\n').replace(/\n+$/, '')}\n`;
  fs.writeFileSync(keyFile, finalContent, { mode: 0o600 });
  fs.chmodSync(keyFile, 0o600);

  fs.rmSync(PKCE_FILE, { force: true });
  console.log(`Saved OPENROUTER_API_KEY to ${keyFile}.`);
}

const [command, arg] = process.argv.slice(2);
if (command === 'start') {
  start();
} else if (command === 'finish') {
  await finish(arg);
} else {
  console.error('Usage: node openrouter-auth.mjs <start|finish <code>>');
  process.exit(1);
}
