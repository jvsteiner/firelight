/**
 * `firelight deploy` — full code deploy.
 *
 *   1. Build the host's static site (npm run build).
 *   2. Deploy Hosting + Functions via firebase-tools.
 *   3. Tar the source and upload to gs://<projectId>-firelight-source/site-source.tar.gz
 *      so the next Cloud Build (triggered by editor publish) uses up-to-date code.
 */
import { existsSync } from 'node:fs';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { findProjectRoot, run } from './util.mjs';

export default async function deploy() {
  const root = findProjectRoot();
  const projectId = await readProjectId(root);
  const bucket = `${projectId}-firelight-source`;
  const objectName = 'site-source.tar.gz';

  console.log(`\n▸ Building site\n`);
  await run('npm', ['run', 'build'], { cwd: root });

  console.log(`\n▸ Deploying to Firebase (hosting + functions)\n`);
  await run('npx', ['firebase', 'deploy', '--only', 'hosting,functions', '--project', projectId], { cwd: root });

  console.log(`\n▸ Syncing source archive to gs://${bucket}/${objectName}\n`);
  const tmp = await mkdtemp(join(tmpdir(), 'firelight-deploy-'));
  const archive = join(tmp, objectName);

  const excludes = [
    'node_modules',
    '.git',
    '.firebase',
    '.astro',
    'dist',
    'build',
    'out',
    '_site',
    '.next',
    '.env',
    '.env.local',
    'service-account.json',
    'functions/node_modules',
    'functions/firelight/node_modules',
  ];
  const excludeFlags = excludes.map((e) => `--exclude=${e}`).join(' ');

  await run('bash', ['-c', `tar ${excludeFlags} -czf "${archive}" .`], { cwd: root });

  if (!existsSync(archive)) {
    throw new Error(`Source archive was not created at ${archive}`);
  }

  await run('gsutil', ['cp', archive, `gs://${bucket}/${objectName}`]);
  await rm(tmp, { recursive: true, force: true });

  console.log('\n✓ Done. Editors can now publish and the build will use this source.\n');
}

async function readProjectId(root) {
  try {
    const body = await readFile(join(root, 'firelight.config.ts'), 'utf8');
    const m = body.match(/projectId:\s*['"]([^'"]+)['"]/);
    if (m) return m[1];
  } catch {}
  throw new Error('Could not read projectId from firelight.config.ts. Run `firelight init` first.');
}
