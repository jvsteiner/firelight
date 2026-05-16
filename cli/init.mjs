/**
 * `firelight init` — scaffold infra and config into the host project.
 *
 * Idempotent. Skips files that already exist unless --force is passed.
 * Prompts for Firebase project ID and Web SDK config; defaults derived
 * from the host's existing .env and the gcloud current project.
 */
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import {
  findProjectRoot,
  detectFramework,
  defaultOutputDirFor,
  prompt,
  capture,
  stampTemplate,
  writeIfAbsent,
  fileExists,
} from './util.mjs';

export default async function init(args) {
  const force = args.includes('--force');

  const root = findProjectRoot();
  console.log(`Project root: ${root}\n`);

  // Discover existing config to use as defaults.
  const envPath = join(root, '.env');
  const envValues = (await fileExists(envPath))
    ? Object.fromEntries(
        (await readFile(envPath, 'utf8'))
          .split('\n')
          .filter((l) => l && !l.startsWith('#') && l.includes('='))
          .map((l) => l.split('=').map((s) => s.trim()))
      )
    : {};

  let gcloudProject;
  try { gcloudProject = await capture('gcloud', ['config', 'get', 'project']); } catch {}

  const projectId = await prompt(
    'Firebase project ID:',
    envValues.PUBLIC_FIREBASE_PROJECT_ID || gcloudProject || ''
  );
  if (!projectId) throw new Error('Firebase project ID is required.');

  const apiKey = await prompt(
    'Firebase Web SDK API key:',
    envValues.PUBLIC_FIREBASE_API_KEY || ''
  );
  if (!apiKey) throw new Error('Firebase Web SDK API key is required. Find it in the Firebase console → Project settings.');

  const appId = await prompt(
    'Firebase Web SDK app ID:',
    envValues.PUBLIC_FIREBASE_APP_ID || ''
  );
  if (!appId) throw new Error('Firebase Web SDK app ID is required.');

  const framework = await prompt(
    'Framework (astro, next, sveltekit, 11ty, other):',
    await detectFramework(root)
  );
  const outputDir = defaultOutputDirFor(framework);

  const subs = {
    PROJECT_ID: projectId,
    FIREBASE_API_KEY: apiKey,
    FIREBASE_APP_ID: appId,
    FRAMEWORK: framework,
    OUTPUT_DIR: outputDir,
  };

  console.log('\nScaffolding files:\n');

  await writeIfAbsent(
    join(root, 'firelight.config.ts'),
    await stampTemplate('firelight.config.ts.tmpl', subs),
    { force }
  );

  await writeIfAbsent(
    join(root, 'content', 'schemas.ts'),
    await stampTemplate('schemas.ts.tmpl', subs),
    { force }
  );

  await writeIfAbsent(
    join(root, 'firestore.rules'),
    await stampTemplate('firestore.rules.tmpl', subs),
    { force }
  );

  await writeIfAbsent(
    join(root, 'cloudbuild.yaml'),
    await stampTemplate('cloudbuild.yaml.tmpl', subs),
    { force }
  );

  await writeIfAbsent(
    join(root, 'functions', 'firelight', 'index.js'),
    await stampTemplate('publish-function.js.tmpl', subs),
    { force }
  );

  await writeIfAbsent(
    join(root, 'functions', 'firelight', 'package.json'),
    await stampTemplate('functions-package.json.tmpl', subs),
    { force }
  );

  await writeIfAbsent(
    join(root, '.env.firelight.example'),
    await stampTemplate('env.example.tmpl', subs),
    { force }
  );

  console.log('\nDone. Next steps:\n');
  console.log(`  1. Enable Email/Password sign-in in the Firebase console for project ${projectId}.`);
  console.log(`  2. Create the source bucket:  gsutil mb -p ${projectId} -l us-central1 gs://${projectId}-firelight-source`);
  console.log(`  3. Grant build SA permissions (see docs/architecture.md).`);
  console.log(`  4. Edit content/schemas.ts to describe your editable content.`);
  console.log(`  5. firelight seed   (after dropping seed JSON in content-seed/).`);
  console.log(`  6. firelight deploy`);
  console.log(`  7. firelight grant your-editor@example.com\n`);
}
