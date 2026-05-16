/** @jsxImportSource react */
import { AdminApp, type AdminProps } from './AdminApp';

/**
 * Mountable Firelight admin. Drop into any React-capable static-site framework:
 *
 *   <Admin schemas={schemas} />
 *
 * Reads Firebase config from `import.meta.env.PUBLIC_FIREBASE_*` by default.
 * Pass `firebase={{ apiKey, authDomain, projectId, appId }}` to override.
 */
export function Admin(props: AdminProps) {
  return <AdminApp {...props} />;
}

export type { AdminProps } from './AdminApp';
