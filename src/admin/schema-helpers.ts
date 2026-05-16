/**
 * The schema lets us model `string[]` fields uniformly with all other lists
 * by wrapping each string in `{ value: '...' }` at the form layer. On save
 * we unwrap.
 *
 * The trigger is: list whose `item` is a group with exactly one field,
 * named `value`, of kind `text`. `stringList()` in the schema DSL produces
 * exactly that shape.
 */
import type { Field, FieldMap } from '../schema';

function isStringListShape(item: Field): boolean {
  if (item.kind !== 'group') return false;
  const keys = Object.keys(item.fields);
  if (keys.length !== 1) return false;
  return keys[0] === 'value' && item.fields.value?.kind === 'text';
}

function normaliseField(field: Field, value: unknown): unknown {
  if (field.kind === 'list') {
    if (!Array.isArray(value)) return [];
    if (isStringListShape(field.item)) {
      return value.map((v) => (typeof v === 'string' ? { value: v } : v));
    }
    return value.map((item) => normaliseField(field.item, item));
  }
  if (field.kind === 'group') {
    return normaliseFieldMap(field.fields, (value ?? {}) as Record<string, unknown>);
  }
  return value;
}

function denormaliseField(field: Field, value: unknown): unknown {
  if (field.kind === 'list') {
    if (!Array.isArray(value)) return [];
    if (isStringListShape(field.item)) {
      return value.map((v) => (v && typeof v === 'object' ? (v as Record<string, unknown>).value ?? '' : v));
    }
    return value.map((item) => denormaliseField(field.item, item));
  }
  if (field.kind === 'group') {
    return denormaliseFieldMap(field.fields, (value ?? {}) as Record<string, unknown>);
  }
  return value;
}

export function normaliseFieldMap(fields: FieldMap, data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...data };
  for (const [key, field] of Object.entries(fields)) {
    out[key] = normaliseField(field, data[key]);
  }
  return out;
}

export function denormaliseFieldMap(fields: FieldMap, data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...data };
  for (const [key, field] of Object.entries(fields)) {
    out[key] = denormaliseField(field, data[key]);
  }
  return out;
}
