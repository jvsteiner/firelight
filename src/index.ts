/**
 * Firelight — Firebase-native CMS-lite for static sites.
 *
 * This is the top-level entry. Three named subpath exports cover the rest:
 *   - `firelight/schema`  — DSL helpers (text, group, list, …) and types
 *   - `firelight/content` — build-time content loaders (loadDoc, loadCollection)
 *   - `firelight/admin`   — the mountable React admin component
 *
 * Importing from the bare specifier `firelight` gives you the schema DSL +
 * loaders. The admin is opt-in because it pulls React.
 */
export * from './schema';
export * from './content';
