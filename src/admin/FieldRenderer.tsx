/** @jsxImportSource react */
import type { Field } from '../schema';

type Props = {
  field: Field;
  value: any;
  onChange: (v: any) => void;
};

export function FieldRenderer({ field, value, onChange }: Props) {
  if (field.kind === 'text' || field.kind === 'richtext') {
    return (
      <label className={`fl-field fl-field-${field.kind}`}>
        <span className="fl-field-label">{field.label}</span>
        {field.help && <span className="fl-field-help">{field.help}</span>}
        <input
          type="text"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
    );
  }

  if (field.kind === 'textarea') {
    return (
      <label className="fl-field fl-field-textarea">
        <span className="fl-field-label">{field.label}</span>
        {field.help && <span className="fl-field-help">{field.help}</span>}
        <textarea
          rows={field.rows ?? 4}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
    );
  }

  if (field.kind === 'group') {
    return (
      <fieldset className="fl-field fl-field-group">
        <legend>{field.label}</legend>
        {field.help && <span className="fl-field-help">{field.help}</span>}
        <div className="fl-group-fields">
          {Object.entries(field.fields).map(([key, sub]) => (
            <FieldRenderer
              key={key}
              field={sub}
              value={value?.[key]}
              onChange={(v) => onChange({ ...(value ?? {}), [key]: v })}
            />
          ))}
        </div>
      </fieldset>
    );
  }

  if (field.kind === 'list') {
    const items: any[] = Array.isArray(value) ? value : [];

    const addItem = () => onChange([...items, defaultValueFor(field.item)]);
    const removeItem = (i: number) => onChange(items.filter((_, idx) => idx !== i));
    const moveItem = (i: number, dir: -1 | 1) => {
      const j = i + dir;
      if (j < 0 || j >= items.length) return;
      const next = [...items];
      [next[i], next[j]] = [next[j], next[i]];
      onChange(next);
    };

    return (
      <fieldset className="fl-field fl-field-list">
        <legend>{field.label}</legend>
        {field.help && <span className="fl-field-help">{field.help}</span>}
        <div className="fl-list-items">
          {items.map((item, i) => (
            <div key={i} className="fl-list-item">
              <div className="fl-list-item-header">
                <span>#{i + 1}</span>
                <div className="fl-list-item-actions">
                  <button type="button" onClick={() => moveItem(i, -1)} disabled={i === 0}>↑</button>
                  <button type="button" onClick={() => moveItem(i, 1)} disabled={i === items.length - 1}>↓</button>
                  <button type="button" onClick={() => removeItem(i)} className="fl-danger">Remove</button>
                </div>
              </div>
              <div className="fl-list-item-body">
                <FieldRenderer
                  field={field.item}
                  value={item}
                  onChange={(v) => {
                    const next = [...items];
                    next[i] = v;
                    onChange(next);
                  }}
                />
              </div>
            </div>
          ))}
          <button type="button" onClick={addItem} className="fl-add-item">
            + Add item
          </button>
        </div>
      </fieldset>
    );
  }

  return null;
}

function defaultValueFor(field: Field): any {
  if (field.kind === 'text' || field.kind === 'richtext' || field.kind === 'textarea') return '';
  if (field.kind === 'list') return [];
  if (field.kind === 'group') {
    const out: Record<string, any> = {};
    for (const [key, sub] of Object.entries(field.fields)) {
      out[key] = defaultValueFor(sub);
    }
    return out;
  }
  return null;
}
