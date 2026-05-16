# CLAUDE.md — Firelight

Context for AI coding assistants working in this repo.

## What this is

Firelight is a Firebase-native CMS-lite for static sites. It's currently being lifted out of the [autotelica.ai](https://autotelica.ai) consultancy site, which was the proving ground for the pattern.

The pattern in one paragraph: a static site reads its content from Firestore at build time. A non-technical editor signs into a `/admin` page hosted on the same static site (Firebase Auth + custom claim). They edit fields driven by a TypeScript schema, save to Firestore, and hit Publish. Publish triggers a Cloud Build that rebuilds the static site against the latest Firestore content and deploys to Firebase Hosting. The visitor sees pure static HTML.

The two source-of-truth design notes are in the autotelica repo:

- `design/cms-lite.md` — the pattern itself, with mermaid diagrams.
- `design/firelight-packaging.md` — the packaging decisions for this library.

Read those before making non-trivial changes.

## Repo layout

```
firelight/
  src/
    index.ts            # public API barrel
    schema.ts           # DSL helpers + Field / DocSchema types
    content.ts          # loadDoc / loadCollection (build-time, uses firebase-admin)
    admin/
      index.ts          # public admin barrel
      Admin.tsx         # mountable React component (the API surface)
      AdminApp.tsx      # internal SPA shell
      FieldRenderer.tsx # schema-driven form rendering
      schema-helpers.ts # normalise / denormalise (string[] ↔ list-of-{value: string})
      styles.css        # admin-only CSS, themed via CSS variables
  bin/
    firelight.mjs       # CLI entry point (plain Node, no TS)
  cli/
    init.mjs            # scaffolds infra + config into a host project
    seed.mjs            # imports content-seed/**.json into Firestore
    deploy.mjs          # build + firebase deploy + sync source archive
    grant.mjs           # set admin custom claim on a user
    revoke.mjs          # remove admin custom claim
    util.mjs            # shared helpers (resolve config, run commands)
  templates/
    cloudbuild.yaml.tmpl
    firestore.rules.tmpl
    publish-function.js.tmpl
    firelight.config.ts.tmpl
    schemas.ts.tmpl
    env.example.tmpl
  docs/
    architecture.md     # adapted from cms-lite.md
  README.md
  CLAUDE.md             # this file
  LICENSE
  package.json
  tsconfig.json
```

## Design conventions

### Module shape

ESM only. `"type": "module"` in package.json. Modern Node (≥ 20).

The library ships **TypeScript source**, not pre-built JS. Consumers' bundlers (Vite, Astro, Next) handle TS imports. This avoids a build step during development and keeps stack traces honest. When we publish to npm we'll add `tsup` to emit JS + d.ts, but not yet.

### Schema DSL

Schemas are records keyed by `<collection>` or `<collection>/<docId>`:

- `'services'` — a collection. Many docs. Editor sees a list view + per-item editor.
- `'pages/home'` — a singleton. Fixed doc id. Editor sees the editor directly.

The presence of a `/` in the key is the only signal.

Field helpers (`text`, `textarea`, `richtext`, `group`, `list`) are *just sugar* over the underlying `Field` type. They exist so the schema reads like prose:

```ts
hero: group('Hero', {
  tagline: text('Tagline'),
  headline: richtext('Headline'),
})
```

The internal `FieldMap` is a record (object keys preserved in insertion order). Form rendering walks the schema tree depth-first.

### List-of-string special case

Firestore stores `string[]` natively, but rendering an array of bare strings as a form is awkward. The admin internally wraps each string in `{ value: '...' }` for editing, then unwraps on save. This is the only normalisation layer.

If the schema's list `item` has exactly one field named `value` of kind `text`, that's the trigger. See `src/admin/schema-helpers.ts`.

### Auth model

One bit of privilege: Firebase Auth user has `admin: true` custom claim or doesn't.

- Editor sets `admin: true` via `firelight grant <email>`.
- Firestore rules check the claim on writes.
- The admin SPA checks the claim before rendering anything privileged.
- The `publish` Cloud Function refuses callers without the claim.

There is no role hierarchy. If you need one, this isn't the right tool.

### Publish UX

Two states for any change:

- **Saved** — written to Firestore. Site doesn't change. `publish/state.dirty = true`.
- **Published** — Cloud Build has run, deployed Hosting. `publish/state.dirty = false`.

The dirty flag is the editor's affordance for the gap. Save is cheap and instant; Publish is the deliberate act.

### CLI

Written in plain `.mjs` (no TypeScript). No build step. Avoids tooling decisions on what is fundamentally a glue layer.

Each subcommand is a single file under `cli/`. The router (`bin/firelight.mjs`) parses argv and dynamic-imports the matching command.

Commands write to stdout in clear human-readable English. Errors exit non-zero with a message that names the likely cause (e.g. "did you run `gcloud auth application-default login`?").

## Coding standards

- TypeScript strict mode. No `any` without a comment explaining why.
- Prefer `type` over `interface` except when extending.
- Default exports only when there's exactly one obvious thing to export from a module. Named exports otherwise.
- No barrel re-exports of internal modules from the public API — keep `src/index.ts` and `src/admin/index.ts` as the explicit public surface.
- Use `node:` prefix for Node built-ins (`import { readFile } from 'node:fs/promises'`).
- No new dependencies without a comment in the PR explaining why an existing dep can't cover it.

## What to be careful about

### IAM permissions

The CLI's `init` command grants IAM roles to the project's compute default service account. These are *project-wide*. Document any new bindings in `templates/init-iam.md` (TODO) so users understand what they're granting.

### Source archive

`cloudbuild.yaml` pulls source from `gs://<project>-firelight-source/site-source.tar.gz`. The CLI's `deploy` command tars the source and uploads it. **The tar must exclude `.env`, `service-account*.json`, and any other secrets.** See `cli/deploy.mjs` for the exclusion list.

### Schema compatibility

If you change the shape of a `Field` type, you change the shape of every host project's `schemas.ts`. Treat schema-affecting changes as breaking until v1.0.

The `admin` UI also reads existing Firestore docs and tries to render them against the current schema. Adding a new field is fine (renders empty). Removing or renaming a field is a breaking change for existing docs — needs a migration.

### CSS isolation

`src/admin/styles.css` ships scoped to a `.firelight-admin` root class. Don't write unscoped selectors. The admin should never bleed into the host site's styles.

Themeable via CSS variables: `--fl-bg`, `--fl-ink`, `--fl-accent`, `--fl-line`, etc. Document them in the README's "Theming" section before any v1.

## Open questions still being worked out

- Single package vs multi-package. Currently single. If the admin grows, splitting to `firelight` + `@firelight/admin-ui` is the obvious cut.
- Whether to ship pre-built JS for npm consumers, or keep source-only. Source-only works for modern bundlers; pre-built works for tooling-light projects.
- How to handle preview mode. The current plan is `?firelight=draft` on the live site, gated on a signed cookie. Not built yet.
- Multi-environment. Today there's one Firebase project per site. Staging would need either a second project or a runtime "channel" concept.

## Releasing

Not yet. The package is still inside the autotelica repo's `.gitignore`. When we extract:

1. `git init` inside `firelight/`
2. Create the GitHub repo
3. Decide on org / personal account
4. Tag v0.0.1 and publish — *probably under a private npm scope first* until v0.x stabilises.

## What this repo is not

- Not a multi-tenant SaaS. One Firebase project per site.
- Not a real-time collaborative editor. One editor at a time, no operational transform.
- Not a designer's tool. Edits structured copy and content; does not edit layout or design.
- Not a content platform. Doesn't expose your content to other apps — your code reads it the same as before.
