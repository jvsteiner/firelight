/** @jsxImportSource react */
import { useEffect, useMemo, useState } from 'react';
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  getAuth,
  type User,
  type Auth,
} from 'firebase/auth';
import {
  collection as fsCollection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  serverTimestamp,
  getFirestore,
  type Firestore,
} from 'firebase/firestore';
import { httpsCallable, getFunctions, type Functions } from 'firebase/functions';
import { initializeApp, getApps, type FirebaseApp, type FirebaseOptions } from 'firebase/app';

import { isSingletonKey, splitSingletonKey, type DocSchema, type SchemaRegistry } from '../schema';
import { FieldRenderer } from './FieldRenderer';
import { normaliseFieldMap, denormaliseFieldMap } from './schema-helpers';

export type AdminProps = {
  schemas: SchemaRegistry;
  /**
   * Firebase Web SDK config. If omitted, Firelight tries to read from
   * `import.meta.env.PUBLIC_FIREBASE_*` at build time.
   */
  firebase?: FirebaseOptions;
  /** Name of the publish callable function. Defaults to `publish`. */
  publishFunctionName?: string;
  /** Region of the publish callable function. Defaults to `us-central1`. */
  publishRegion?: string;
};

type View =
  | { kind: 'singleton'; schemaKey: string }
  | { kind: 'collection'; schemaKey: string }
  | { kind: 'item'; schemaKey: string; id: string };

function resolveFirebaseConfig(provided?: FirebaseOptions): FirebaseOptions {
  if (provided) return provided;
  const env: Record<string, string | undefined> =
    typeof import.meta !== 'undefined' && (import.meta as any).env ? (import.meta as any).env : {};
  return {
    apiKey: env.PUBLIC_FIREBASE_API_KEY,
    authDomain: env.PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: env.PUBLIC_FIREBASE_PROJECT_ID,
    appId: env.PUBLIC_FIREBASE_APP_ID,
  } as FirebaseOptions;
}

function firstSingleton(schemas: SchemaRegistry): string | null {
  for (const key of Object.keys(schemas)) if (isSingletonKey(key)) return key;
  const first = Object.keys(schemas)[0];
  return first ?? null;
}

export function AdminApp({ schemas, firebase, publishFunctionName, publishRegion }: AdminProps) {
  const app = useMemo<FirebaseApp>(() => {
    const config = resolveFirebaseConfig(firebase);
    return getApps()[0] ?? initializeApp(config);
  }, [firebase]);

  const auth = useMemo<Auth>(() => getAuth(app), [app]);
  const db = useMemo<Firestore>(() => getFirestore(app), [app]);
  const fns = useMemo<Functions>(() => getFunctions(app, publishRegion ?? 'us-central1'), [app, publishRegion]);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [view, setView] = useState<View>(() => {
    const first = firstSingleton(schemas);
    if (!first) return { kind: 'singleton', schemaKey: '' };
    return isSingletonKey(first)
      ? { kind: 'singleton', schemaKey: first }
      : { kind: 'collection', schemaKey: first };
  });

  useEffect(() => onAuthStateChanged(auth, (u) => { setUser(u); setAuthReady(true); }), [auth]);

  if (!authReady) {
    return <div className="firelight-admin fl-loading">Loading…</div>;
  }
  if (!user) {
    return (
      <div className="firelight-admin">
        <SignIn auth={auth} />
      </div>
    );
  }

  const singletons = Object.entries(schemas).filter(([k]) => isSingletonKey(k));
  const collections = Object.entries(schemas).filter(([k]) => !isSingletonKey(k));

  return (
    <div className="firelight-admin fl-shell">
      <aside className="fl-nav">
        <div className="fl-brand">Firelight admin</div>
        <div className="fl-user">
          <span>{user.email}</span>
          <button type="button" onClick={() => signOut(auth)}>Sign out</button>
        </div>
        <nav>
          {singletons.length > 0 && <div className="fl-nav-section">Pages</div>}
          {singletons.map(([key, schema]) => (
            <button
              key={key}
              type="button"
              className={view.kind === 'singleton' && view.schemaKey === key ? 'fl-active' : ''}
              onClick={() => setView({ kind: 'singleton', schemaKey: key })}
            >
              {schema.label}
            </button>
          ))}
          {collections.length > 0 && <div className="fl-nav-section">Collections</div>}
          {collections.map(([key, schema]) => (
            <button
              key={key}
              type="button"
              className={view.kind !== 'singleton' && view.schemaKey === key ? 'fl-active' : ''}
              onClick={() => setView({ kind: 'collection', schemaKey: key })}
            >
              {schema.label}
            </button>
          ))}
        </nav>
        <PublishPanel db={db} fns={fns} publishFunctionName={publishFunctionName ?? 'publish'} />
      </aside>
      <main className="fl-main">
        {view.kind === 'singleton' && (
          <DocEditor schemas={schemas} db={db} schemaKey={view.schemaKey} />
        )}
        {view.kind === 'collection' && (
          <CollectionList
            schemas={schemas}
            db={db}
            schemaKey={view.schemaKey}
            onOpen={(id) => setView({ kind: 'item', schemaKey: view.schemaKey, id })}
          />
        )}
        {view.kind === 'item' && (
          <DocEditor
            schemas={schemas}
            db={db}
            schemaKey={view.schemaKey}
            docId={view.id}
            onBack={() => setView({ kind: 'collection', schemaKey: view.schemaKey })}
          />
        )}
      </main>
    </div>
  );
}

function SignIn({ auth }: { auth: Auth }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className="fl-signin-wrap">
      <form
        className="fl-signin"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true); setError(null);
          try {
            await signInWithEmailAndPassword(auth, email, password);
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <h1>Firelight admin</h1>
        <label>
          <span>Email</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>
          <span>Password</span>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <p className="fl-signin-error">{error}</p>}
        <button type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  );
}

type CollectionListProps = {
  schemas: SchemaRegistry;
  db: Firestore;
  schemaKey: string;
  onOpen: (id: string) => void;
};

function CollectionList({ schemas, db, schemaKey, onOpen }: CollectionListProps) {
  const schema = schemas[schemaKey] as DocSchema;
  const [items, setItems] = useState<{ id: string; data: any }[] | null>(null);

  useEffect(() => {
    (async () => {
      const snap = await getDocs(fsCollection(db, schemaKey));
      const list = snap.docs.map((d) => ({ id: d.id, data: d.data() }));
      const labelField = schema.listField ?? 'title';
      list.sort((a, b) =>
        (a.data.order ?? 0) - (b.data.order ?? 0) ||
        (a.data[labelField] ?? '').localeCompare(b.data[labelField] ?? '')
      );
      setItems(list);
    })();
  }, [schemaKey, db, schema]);

  if (!items) return <div className="fl-loading">Loading…</div>;
  const labelField = schema.listField ?? 'title';

  return (
    <div className="fl-collection">
      <header>
        <h1>{schema.label}</h1>
        {schema.description && <p>{schema.description}</p>}
      </header>
      <ul>
        {items.map((it) => (
          <li key={it.id}>
            <button type="button" onClick={() => onOpen(it.id)}>
              <span className="fl-item-id">{it.data.id ?? it.id}</span>
              <span className="fl-item-title">{it.data[labelField] ?? it.id}</span>
              <span className="fl-item-arrow">→</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

type DocEditorProps = {
  schemas: SchemaRegistry;
  db: Firestore;
  schemaKey: string;
  docId?: string;
  onBack?: () => void;
};

function DocEditor({ schemas, db, schemaKey, docId, onBack }: DocEditorProps) {
  const schema = schemas[schemaKey] as DocSchema;
  const { collection, resolvedDocId } = useMemo(() => {
    if (isSingletonKey(schemaKey)) {
      const [c, d] = splitSingletonKey(schemaKey);
      return { collection: c, resolvedDocId: d };
    }
    if (!docId) throw new Error('docId required for collection editor');
    return { collection: schemaKey, resolvedDocId: docId };
  }, [schemaKey, docId]);

  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const ref = doc(db, collection, resolvedDocId);
      const snap = await getDoc(ref);
      const raw = (snap.exists() ? snap.data() : {}) as Record<string, unknown>;
      setData(normaliseFieldMap(schema.fields, raw));
    })();
  }, [collection, resolvedDocId, db, schema]);

  if (!data) return <div className="fl-loading">Loading…</div>;

  const save = async () => {
    setSaving(true); setError(null);
    try {
      const out = denormaliseFieldMap(schema.fields, data);
      await setDoc(doc(db, collection, resolvedDocId), out, { merge: false });
      await setDoc(
        doc(db, 'publish', 'state'),
        { dirty: true, updatedAt: serverTimestamp() },
        { merge: true },
      );
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fl-editor">
      <header className="fl-editor-header">
        {onBack && <button type="button" className="fl-back" onClick={onBack}>← Back</button>}
        <h1>{schema.label}{docId ? ` · ${docId}` : ''}</h1>
        <div className="fl-editor-actions">
          {saved && <span className="fl-saved-flag">Saved</span>}
          {error && <span className="fl-error-flag">{error}</span>}
          <button type="button" onClick={save} disabled={saving} className="fl-btn-save">
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </header>
      <div className="fl-editor-fields">
        {Object.entries(schema.fields).map(([key, field]) => (
          <FieldRenderer
            key={key}
            field={field}
            value={data[key]}
            onChange={(v) => setData({ ...data, [key]: v })}
          />
        ))}
      </div>
    </div>
  );
}

function PublishPanel({
  db,
  fns,
  publishFunctionName,
}: {
  db: Firestore;
  fns: Functions;
  publishFunctionName: string;
}) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [buildUrl, setBuildUrl] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const ref = doc(db, 'publish', 'state');
    getDoc(ref).then((s) => setDirty(Boolean(s.data()?.dirty)));
  }, [db, busy, status]);

  const publish = async () => {
    setBusy(true); setStatus(null); setBuildUrl(null);
    try {
      const call = httpsCallable(fns, publishFunctionName);
      const res = (await call({})) as { data?: { message?: string; buildUrl?: string } };
      setStatus(res?.data?.message ?? 'Publish started.');
      if (res?.data?.buildUrl) setBuildUrl(res.data.buildUrl);
    } catch (err) {
      setStatus(`Error: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fl-publish">
      <div className="fl-publish-state">
        <span className={`fl-dot ${dirty ? 'fl-dot-dirty' : 'fl-dot-clean'}`}></span>
        <span>{dirty ? 'Unpublished changes' : 'Live'}</span>
      </div>
      <button type="button" onClick={publish} disabled={busy} className="fl-btn-publish">
        {busy ? 'Publishing…' : 'Publish'}
      </button>
      {status && <p className="fl-publish-status">{status}</p>}
      {buildUrl && (
        <a href={buildUrl} target="_blank" rel="noreferrer" className="fl-publish-link">
          View build →
        </a>
      )}
    </div>
  );
}
