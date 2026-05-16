/**
 * Schema DSL for Firelight.
 *
 * A schema describes which Firestore documents are editable and how each
 * field should render in the admin UI. The host project defines schemas
 * once; the same schemas drive the admin forms and (indirectly) the shape
 * of the data your site code reads.
 */

export type FieldKind = 'text' | 'textarea' | 'richtext' | 'group' | 'list';

export type FieldHelp = string;

export type TextField = {
  kind: 'text';
  label: string;
  help?: FieldHelp;
};

export type TextareaField = {
  kind: 'textarea';
  label: string;
  help?: FieldHelp;
  rows?: number;
};

export type RichtextField = {
  kind: 'richtext';
  label: string;
  help?: FieldHelp;
};

export type GroupField = {
  kind: 'group';
  label: string;
  help?: FieldHelp;
  fields: FieldMap;
};

export type ListField = {
  kind: 'list';
  label: string;
  help?: FieldHelp;
  item: Field;
};

export type Field = TextField | TextareaField | RichtextField | GroupField | ListField;

export type FieldMap = Record<string, Field>;

/** Schema for one editable document or one collection. */
export type DocSchema = {
  /** Human-readable label shown in the admin nav. */
  label: string;
  /** Optional description shown above the form. */
  description?: string;
  /**
   * For collections only: which field's value to show in the list view.
   * Defaults to "title" if present, otherwise the doc id.
   */
  listField?: string;
  /** Field tree. Keys become Firestore field names. */
  fields: FieldMap;
};

/**
 * A registry of all editable documents in the project, keyed by either
 * `<collection>` (a collection of docs) or `<collection>/<docId>` (a singleton).
 */
export type SchemaRegistry = Record<string, DocSchema>;

/**
 * Identity helper so the consumer's `schemas.ts` gets full type inference
 * without having to annotate the type manually.
 */
export function defineSchemas<T extends SchemaRegistry>(registry: T): T {
  return registry;
}

/** Detect whether a schema key is a singleton (`collection/docId`) or a collection. */
export function isSingletonKey(key: string): boolean {
  return key.includes('/');
}

/** Split a singleton key into `[collection, docId]`. */
export function splitSingletonKey(key: string): [string, string] {
  const [collection, ...rest] = key.split('/');
  if (!collection || rest.length === 0) {
    throw new Error(`Not a singleton key: ${key}`);
  }
  return [collection, rest.join('/')];
}

/* ─── Field helpers — sugar for authoring schemas ─────────────────────── */

export function text(label: string, opts: { help?: FieldHelp } = {}): TextField {
  return { kind: 'text', label, ...opts };
}

export function textarea(label: string, opts: { help?: FieldHelp; rows?: number } = {}): TextareaField {
  return { kind: 'textarea', label, ...opts };
}

export function richtext(label: string, opts: { help?: FieldHelp } = {}): RichtextField {
  return { kind: 'richtext', label, help: opts.help ?? 'Use <em>…</em> to apply the accent italic style.' };
}

export function group(label: string, fields: FieldMap, opts: { help?: FieldHelp } = {}): GroupField {
  return { kind: 'group', label, fields, ...opts };
}

export function list(label: string, opts: { item: Field; help?: FieldHelp }): ListField {
  return { kind: 'list', label, item: opts.item, help: opts.help };
}

/** Convenience: a CTA button is a 2-field group of label + href. */
export function cta(label: string): GroupField {
  return group(label, {
    label: text('Button text'),
    href: text('Link'),
  });
}

/** Convenience: a list of plain strings, rendered uniformly with one input per item. */
export function stringList(label: string, itemLabel = 'Value'): ListField {
  return list(label, { item: group('Item', { value: text(itemLabel) }) });
}
