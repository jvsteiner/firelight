/**
 * `firelight seed` — import content-seed/**.json into Firestore.
 *
 * Walks `content-seed/` in the host project. Each subdirectory becomes
 * a collection. Each JSON file becomes a doc; the filename (sans .json)
 * is the doc id. Re-running overwrites existing docs.
 *
 * Singletons live as content-seed/<collection>/<docId>.json — e.g.
 * content-seed/pages/home.json → pages/home.
 */
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { findProjectRoot } from './util.mjs';

export default async function seed(args) {
  const reset = args.includes('--reset');
  const root = findProjectRoot();
  const seedDir = join(root, 'content-seed');

  const projectId = await readProjectId(root);

  const adminApp = await import('firebase-admin/app');
  const adminFs = await import('firebase-admin/firestore');

  try {
    adminApp.initializeApp({
      credential: adminApp.applicationDefault(),
      projectId,
    });
  } catch (err) {
    console.error('Failed to initialise firebase-admin. Did you run `gcloud auth application-default login`?');
    process.exit(1);
  }

  const db = adminFs.getFirestore();

  let entries;
  try {
    entries = await readdir(seedDir, { withFileTypes: true });
  } catch {
    console.error(`No content-seed/ directory at ${seedDir}.`);
    console.error('Create one and drop JSON files inside subdirectories per collection.');
    process.exit(1);
  }

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const collection = entry.name;
    console.log(`\n${collection}/`);
    const files = (await readdir(join(seedDir, collection))).filter((f) => f.endsWith('.json'));
    for (const file of files) {
      const raw = await readFile(join(seedDir, collection, file), 'utf8');
      const data = JSON.parse(raw);
      // Firestore doc IDs cannot contain "/", so always derive from filename.
      const id = file.replace(/\.json$/, '');
      const merge = !reset;
      await db.collection(collection).doc(id).set(data, { merge: false });
      console.log(`  · ${collection}/${id}${merge ? '' : ' (overwritten)'}`);
    }
  }
  console.log('\nDone.');
}

async function readProjectId(root) {
  try {
    const body = await readFile(join(root, 'firelight.config.ts'), 'utf8');
    const m = body.match(/projectId:\s*['"]([^'"]+)['"]/);
    if (m) return m[1];
  } catch {}
  throw new Error('Could not read projectId from firelight.config.ts. Run `firelight init` first.');
}
