/**
 * Build-time content loader.
 *
 * Reads from Firestore using firebase-admin and Application Default Credentials.
 * Falls back to local seed JSON if firebase-admin can't initialise — useful for
 * dev environments without a service account, and for CI without secret access.
 *
 * The returned shape is whatever you put in Firestore; Firelight does not
 * impose any normalisation on read. (The admin UI handles its own normalisation
 * for editing — see src/admin/schema-helpers.ts.)
 */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

type FirestoreAdmin = typeof import('firebase-admin/firestore');
type AppAdmin = typeof import('firebase-admin/app');

let _db: any = null;
let _tried = false;

function getDb(): any | null {
  if (_tried) return _db;
  _tried = true;
  try {
    // Lazy require so consumers that don't need firebase-admin at build time
    // (e.g. seed-only flows) don't pay the import cost.
    const adminApp = require('firebase-admin/app') as AppAdmin;
    const adminFs = require('firebase-admin/firestore') as FirestoreAdmin;
    if (!adminApp.getApps().length) {
      adminApp.initializeApp({
        credential: adminApp.applicationDefault(),
        projectId: process.env.FIRELIGHT_PROJECT_ID || process.env.PUBLIC_FIREBASE_PROJECT_ID,
      });
    }
    _db = adminFs.getFirestore();
    return _db;
  } catch (err) {
    if (process.env.FIRELIGHT_DEBUG) {
      console.warn('[firelight] firebase-admin unavailable — falling back to seed JSON.', (err as Error).message);
    }
    return null;
  }
}

/**
 * Where to look for fallback seed JSON when Firestore is unreachable.
 * Override with FIRELIGHT_SEED_DIR. Defaults to `./content-seed/` relative
 * to the project's working directory.
 */
function seedDir(): string {
  return process.env.FIRELIGHT_SEED_DIR ?? join(process.cwd(), 'content-seed');
}

async function readSeedDoc<T>(collection: string, docId: string): Promise<T | null> {
  try {
    const path = join(seedDir(), collection, `${docId}.json`);
    const raw = await readFile(path, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

async function readSeedCollection<T>(collection: string): Promise<T[]> {
  try {
    const dir = join(seedDir(), collection);
    const files = (await readdir(dir)).filter((f) => f.endsWith('.json'));
    const items: T[] = [];
    for (const file of files) {
      const raw = await readFile(join(dir, file), 'utf8');
      items.push(JSON.parse(raw) as T);
    }
    return items;
  } catch {
    return [];
  }
}

/**
 * Load a single document. For singletons, `key` looks like
 * `"pages/home"` and `docId` is unused. For documents inside a collection,
 * pass the collection name and an explicit docId.
 *
 * Example:
 *   const home = await loadDoc('pages/home');
 *   const svc  = await loadDoc('services', 'S01-readiness');
 */
export async function loadDoc<T = Record<string, unknown>>(
  key: string,
  docId?: string,
): Promise<T | null> {
  let collection: string;
  let id: string;
  if (key.includes('/') && !docId) {
    const parts = key.split('/');
    collection = parts[0]!;
    id = parts.slice(1).join('/');
  } else {
    collection = key;
    if (!docId) throw new Error(`loadDoc('${key}') requires a docId or a key like 'collection/docId'`);
    id = docId;
  }

  const db = getDb();
  if (db) {
    const snap = await db.collection(collection).doc(id).get();
    if (snap.exists) return snap.data() as T;
    return null;
  }
  return readSeedDoc<T>(collection, id);
}

export type CollectionOpts = {
  /** Field to sort ascending by. Defaults to `order` if present in the docs, otherwise unsorted. */
  orderBy?: string;
};

/**
 * Load every document in a collection. Falls back to seed JSON if Firestore
 * is unreachable.
 *
 * Example:
 *   const services = await loadCollection('services', { orderBy: 'order' });
 */
export async function loadCollection<T = Record<string, unknown>>(
  collection: string,
  opts: CollectionOpts = {},
): Promise<T[]> {
  const db = getDb();
  let items: T[];
  if (db) {
    const snap = await db.collection(collection).get();
    items = snap.docs.map((d: any) => d.data() as T);
  } else {
    items = await readSeedCollection<T>(collection);
  }
  const orderBy = opts.orderBy ?? 'order';
  if (items.length && (items[0] as any)?.[orderBy] !== undefined) {
    items = [...items].sort((a, b) => ((a as any)[orderBy] ?? 0) - ((b as any)[orderBy] ?? 0));
  }
  return items;
}
