/**
 * `firelight grant <email>` — set the admin custom claim on a Firebase user.
 *
 * Uses firebase-admin with Application Default Credentials. Run
 * `gcloud auth application-default login` first.
 */
import { findProjectRoot } from './util.mjs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export default async function grant(args) {
  const email = args[0];
  if (!email) {
    console.error('Usage: firelight grant <email>');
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
    console.error('Error:', err.message);
    process.exit(1);
  }

  const auth = adminAuth.getAuth();
  let user;
  try {
    user = await auth.getUserByEmail(email);
  } catch (err) {
    if (err.code === 'auth/user-not-found') {
      console.error(`No user with email ${email} in project ${projectId}.`);
      console.error('Create them in the Firebase Auth console first.');
      process.exit(1);
    }
    throw err;
  }

  await auth.setCustomUserClaims(user.uid, { admin: true });
  console.log(`✓ Granted admin claim to ${email} (uid: ${user.uid}).`);
  console.log('  They must sign out and back in for the claim to take effect.');
}

async function readProjectId(root) {
  try {
    const body = await readFile(join(root, 'firelight.config.ts'), 'utf8');
    const m = body.match(/projectId:\s*['"]([^'"]+)['"]/);
    if (m) return m[1];
  } catch {}
  throw new Error('Could not read projectId from firelight.config.ts. Run `firelight init` first.');
}
