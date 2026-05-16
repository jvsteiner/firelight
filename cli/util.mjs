/**
 * Shared CLI helpers: project root resolution, command execution, prompts,
 * template stamping.
 */
import { readFile, writeFile, mkdir, access, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

const here = dirname(fileURLToPath(import.meta.url));

export const FIRELIGHT_ROOT = resolve(here, '..');
export const TEMPLATES_DIR = join(FIRELIGHT_ROOT, 'templates');

/** Find the host project root by walking up to the nearest package.json. */
export function findProjectRoot(start = process.cwd()) {
  let dir = resolve(start);
  while (true) {
    if (existsSync(join(dir, 'package.json'))) return dir;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  throw new Error('Could not find package.json in any parent directory.');
}

export async function fileExists(path) {
  try { await access(path); return true; } catch { return false; }
}

/** Render a `*.tmpl` file with `{{KEY}}` substitutions. */
export async function stampTemplate(tmplName, substitutions = {}) {
  const path = join(TEMPLATES_DIR, tmplName);
  let body = await readFile(path, 'utf8');
  for (const [key, value] of Object.entries(substitutions)) {
    body = body.replaceAll(`{{${key}}}`, String(value ?? ''));
  }
  return body;
}

/** Write a file, creating parent directories. Refuses to overwrite unless `force`. */
export async function writeIfAbsent(path, body, { force = false } = {}) {
  if (!force && (await fileExists(path))) {
    console.log(`  · skipped (exists): ${path}`);
    return false;
  }
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, body);
  console.log(`  · wrote: ${path}`);
  return true;
}

/** Run a shell command, streaming output. Returns when the process exits. */
export function run(cmd, args, opts = {}) {
  return new Promise((resolveP, rejectP) => {
    const child = spawn(cmd, args, { stdio: 'inherit', ...opts });
    child.on('error', rejectP);
    child.on('exit', (code) => {
      if (code === 0) resolveP();
      else rejectP(new Error(`${cmd} exited with code ${code}`));
    });
  });
}

/** Run a command silently and return its trimmed stdout. */
export function capture(cmd, args, opts = {}) {
  return new Promise((resolveP, rejectP) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], ...opts });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d.toString()));
    child.stderr.on('data', (d) => (err += d.toString()));
    child.on('error', rejectP);
    child.on('exit', (code) => {
      if (code === 0) resolveP(out.trim());
      else rejectP(new Error(`${cmd} failed: ${err.trim() || code}`));
    });
  });
}

/** Prompt the user for a value. Optionally provides a default. */
export async function prompt(question, fallback) {
  const rl = createInterface({ input, output });
  const display = fallback ? `${question} (${fallback}) ` : `${question} `;
  const answer = (await rl.question(display)).trim();
  rl.close();
  return answer || fallback || '';
}

export async function listSeedCollections(seedDir) {
  if (!(await fileExists(seedDir))) return [];
  return (await readdir(seedDir, { withFileTypes: true }))
    .filter((d) => d.isDirectory())
    .map((d) => d.name);
}

/** Detect framework by scanning the host's package.json. */
export async function detectFramework(projectRoot) {
  const pkgPath = join(projectRoot, 'package.json');
  if (!(await fileExists(pkgPath))) return 'unknown';
  const pkg = JSON.parse(await readFile(pkgPath, 'utf8'));
  const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  if (deps.astro) return 'astro';
  if (deps.next) return 'next';
  if (deps['@sveltejs/kit']) return 'sveltekit';
  if (deps['@11ty/eleventy']) return '11ty';
  return 'unknown';
}

export function defaultOutputDirFor(framework) {
  switch (framework) {
    case 'astro': return 'dist';
    case 'next': return 'out';
    case 'sveltekit': return 'build';
    case '11ty': return '_site';
    default: return 'dist';
  }
}
