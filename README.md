# Firelight

> Firebase-native CMS-lite for static sites. Schema-driven admin, Cloud-Build-on-publish, no vendor.

Firelight is what you reach for when:

- You're building a static site (Astro, Next, SvelteKit, 11ty, anything that emits `dist/`).
- A non-technical partner needs to edit the copy without learning Git.
- You already use Firebase, or are happy to.
- You don't want to rent a CMS at $25–100/month.

Firelight gives you:

- A **schema DSL** for declaring editable documents.
- A **mountable React admin** that turns the schema into forms.
- A **publish pipeline** that triggers Cloud Build to rebuild your static site against the latest Firestore content.
- A **CLI** (`firelight init`, `firelight deploy`, `firelight grant <email>`) that wires the Firebase infra so you don't have to.

Visitors never hit Firestore. The site is plain static HTML on the CDN, the same as it was without Firelight. Firelight only runs at build time and inside `/admin`.

## Status

**v0.0.1 — pre-release.** The pattern was first built for [autotelica.ai](https://autotelica.ai) and is being lifted out here. Expect breaking changes through v0.x.

## Install

```bash
npm install firelight
```

## Hello world (Astro)

```ts
// content/schemas.ts
import { defineSchemas, group, text, textarea, richtext, list } from 'firelight/schema';

export default defineSchemas({
  'pages/home': {
    label: 'Home page',
    fields: {
      hero: group('Hero', {
        tagline: text('Tagline'),
        headline: richtext('Headline', { help: 'Use <em>…</em> for italic accent.' }),
        sub: textarea('Sub'),
      }),
    },
  },
  services: {
    label: 'Services',
    listField: 'title',
    fields: {
      title: text('Title'),
      body: textarea('Body'),
      chips: list('Chips', { item: text('Chip') }),
    },
  },
});
```

```astro
---
// src/pages/index.astro
import { loadDoc } from 'firelight/content';
const home = await loadDoc('pages/home');
---
<main>
  <p>{home.hero.tagline}</p>
  <h1 set:html={home.hero.headline}></h1>
  <p>{home.hero.sub}</p>
</main>
```

```astro
---
// src/pages/admin/[...path].astro
import { Admin } from 'firelight/admin';
import 'firelight/admin.css';
import schemas from '../../../content/schemas';
---
<html>
  <body>
    <Admin client:only="react" schemas={schemas} />
  </body>
</html>
```

## Set-up flow

```bash
# 1. Scaffold infra + config in your project root
npx firelight init

# 2. Seed initial content from JSON files
npm run firelight:seed

# 3. Deploy site + admin + publish pipeline
npm run firelight:deploy

# 4. Grant a non-technical user editor access
npx firelight grant editor@example.com
```

`firelight init` writes:

- `firelight.config.ts` — project ID, source bucket, admin route.
- `content/schemas.ts` — starter schema (overwritten if you've already authored one).
- `firestore.rules` — locks Firestore writes to users with `admin: true` custom claim.
- `cloudbuild.yaml` — build-and-deploy pipeline.
- `functions/firelight/` — the `publish` Cloud Function.
- IAM bindings on the Firebase project's compute service account.

You write the schemas. Firelight writes everything else.

## How it works

See [docs/architecture.md](./docs/architecture.md). Short version: content lives in Firestore, the editor saves and publishes through `/admin`, Publish triggers Cloud Build which rebuilds your static site against the latest content and deploys to Firebase Hosting. Visitors get pure static HTML.

## What's in scope

| Feature | Status |
|---|---|
| Schema DSL (text, textarea, richtext, group, list) | ✅ |
| Mountable React admin | ✅ |
| Save / Publish / dirty-flag UX | ✅ |
| Content loader (`loadDoc`, `loadCollection`) | ✅ |
| CLI: `init`, `seed`, `grant`, `revoke`, `deploy` | 🟡 partial |
| Build status surfacing in admin | ⏳ |
| Image upload | ⏳ |
| Preview mode (draft content on live site) | ⏳ |
| Multi-framework admin host (non-React) | ⏳ |
| Editor migrations beyond optional-everywhere | ⏳ |
| Multi-environment (staging / production) | ⏳ |

## License

MIT. See [LICENSE](./LICENSE).

## Acknowledgements

The pattern was extracted from the [autotelica.ai](https://autotelica.ai) consultancy site. The packaging decisions are described in `design/cms-lite.md` and `design/firelight-packaging.md` in that repo.
