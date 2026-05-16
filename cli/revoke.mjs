/**
 * `firelight revoke <email>` — remove the admin custom claim from a Firebase user.
 */
import { findProjectRoot } from './util.mjs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export default async function revoke(args) {
  const email = args[0];
  if (!email) {
    console.error('Usage: firelight revoke <email>');
    process.exit(1);
  }

  const root = findProjectRoot();
  const projectId = await readProjectId(root);

  const adminApp = await import('firebase-admin/app');
  const adminAuth = await import('firebase-admin/auth');

  try {
    adminApp.initializeApp({
      credential: adminApp.applicationDefault(),
      projectId,
    });
  } catch (err) {
    console.error('Failed to initialise firebase-admin. Did you run `gcloud auth application-default login`?');
    process.exit(1);
  }

  const auth = adminAuth.getAuth();
  const user = await auth.getUserByEmail(email);
  await auth.setCustomUserClaims(user.uid, { admin: false });
  console.log(`✓ Revoked admin claim from ${email} (uid: ${user.uid}).`);
  console.log('  Their existing session is still valid until next sign-in.');
}

async function readProjectId(root) {
  try {
    const body = await readFile(join(root, 'firelight.config.ts'), 'utf8');
    const m = body.match(/projectId:\s*['"]([^'"]+)['"]/);
    if (m) return m[1];
  } catch {}
  throw new Error('Could not read projectId from firelight.config.ts.');
}
