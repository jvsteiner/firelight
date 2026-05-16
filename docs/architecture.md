# Firelight architecture

How the pieces fit, and what's running where.

## The shape

Firelight is a Firebase-native CMS-lite. Three things, deliberately split:

1. **Schemas** — TypeScript that declares what's editable.
2. **Admin UI** — a mountable React component that turns schemas into forms.
3. **Publish pipeline** — Firestore writes + Cloud Build triggers + Firebase Hosting deploys.

Visitors only ever hit the static CDN. The CMS plumbing exists to refresh the CDN.

## Two control planes

Two distinct paths can change what's on the CDN, and they have different inputs, different actors, and different cadences.

| Plane | Actor | Trigger | What it touches |
|---|---|---|---|
| **Content** | Editor | Hits Publish in `/admin` | Firestore content, then the CDN via a Cloud Build |
| **Code** | Developer | Runs `firelight deploy` | The Astro/Next/... source archive in GCS, then the CDN via Firebase CLI |

Code changes are rare. Content changes are frequent and need zero developer involvement.

## The whole picture

```mermaid
flowchart TB
  subgraph "Code plane (developer)"
    Repo[Repo on laptop] -->|firelight deploy| GCS[(GCS bucket<br/>site-source.tar.gz)]
    Repo -->|firelight deploy| Hosting1[Hosting]
  end

  subgraph "Content plane (editor)"
    Admin["/admin SPA<br/>Firebase Auth + admin claim"] -->|writes| FS[(Firestore)]
    Admin -->|httpsCallable| Pub[publish<br/>Cloud Function]
    Pub -->|createBuild| CB[Cloud Build]
    CB -->|reads source| GCS
    CB -->|reads content via ADC| FS
    CB -->|firebase deploy| Hosting2[Hosting]
  end

  Hosting1 --> CDN
  Hosting2 --> CDN[Firebase Hosting CDN]
  CDN -->|cached static HTML| Visitor

  style CDN fill:#faf7f1,stroke:#1c1612,stroke-width:2px
  style FS fill:#fbf8f2,stroke:#b45a18
  style GCS fill:#fbf8f2,stroke:#b45a18
```

Two paths in, one path out. The build's only job is to combine source + content + identity into a Hosting deploy.

## Lifecycle of an edit

```mermaid
sequenceDiagram
  participant E as Editor
  participant A as /admin
  participant FS as Firestore
  participant F as publish() function
  participant CB as Cloud Build
  participant H as Hosting
  participant V as Visitor

  E->>A: Sign in (email + password)
  A->>FS: Auth via Firebase Auth (admin claim required)
  E->>A: Edit + Save
  A->>FS: setDoc(collection/doc, data)
  A->>FS: setDoc('publish/state', { dirty: true })
  Note over E,A: Site still serves OLD copy
  E->>A: Click Publish
  A->>F: httpsCallable('publish')
  F->>CB: createBuild(source=GCS, steps=[npm ci, build, firebase deploy])
  F->>FS: setDoc('publish/state', { dirty: false, buildId })
  F-->>A: { buildUrl, message: 'Build started' }
  Note over CB: ~60–120 seconds
  CB->>FS: Read content via Admin SDK + ADC
  CB->>H: firebase deploy --only hosting
  V->>H: GET /
  H-->>V: New HTML
```

Two states for any change: **saved** (in Firestore, not live) and **published** (built into static HTML on the CDN). The dirty flag is the editor's affordance for the gap.

## The schema

A single TS file declares every editable document. The DSL is sugar; the underlying type is a discriminated `Field` union.

```ts
import { defineSchemas, group, text, textarea, richtext, list, cta } from 'firelight/schema';

export default defineSchemas({
  'pages/home': {                       // singleton — fixed doc id "home"
    label: 'Home page',
    fields: {
      hero: group('Hero', {
        tagline: text('Tagline'),
        headline: richtext('Headline'),
        sub: textarea('Sub'),
        primaryCta: cta('Primary button'),
      }),
    },
  },
  services: {                           // collection — many docs
    label: 'Services',
    listField: 'title',
    fields: {
      title: text('Title'),
      body: textarea('Body'),
    },
  },
});
```

The presence of a `/` in the key is the only signal of "singleton vs collection."

## IAM and credentials

The build runs as a Google Cloud service account. Two roles matter:

| Role | Why |
|---|---|
| `roles/datastore.user` | Lets the Firebase Admin SDK read Firestore at build time |
| `roles/firebasehosting.admin` | Lets `firebase deploy --only hosting` succeed |

The `publish` Cloud Function also needs `roles/cloudbuild.builds.editor` to submit builds, plus `roles/storage.objectViewer` for the source bucket.

`firelight init` documents these but does **not** apply them automatically — you'll see the command lines in the `Next steps` output. (Auto-applying IAM is on the v0.1 list.)

## What's NOT in Firelight

- **The host site's framework.** Use Astro, Next, SvelteKit, 11ty — whatever emits `dist/`.
- **The host site's design.** Firelight has no opinions about what your site looks like. The admin UI is themeable; the public site is yours.
- **A content API.** Your site code reads Firestore directly via `loadDoc` / `loadCollection`. There is no Firelight backend.
- **A vendor account.** No central Firelight servers. Your Firebase project; your data.

## What can go wrong

Failure modes worth knowing about:

| Symptom | Cause | Fix |
|---|---|---|
| Editor sees "permission denied" on Save | No `admin: true` claim | `firelight grant <email>` then sign out + back in |
| Editor hits Publish, nothing happens | Source archive not synced | `firelight deploy` from developer's laptop |
| Build fails inside Cloud Build | Various — check `buildUrl` returned by `publish()` | Look at logs in Cloud Build console |
| Visitors see old copy after publish | HTML cache | Hard-refresh; check `firebase.json` `Cache-Control` |
| `firelight grant` errors with bad credential | No ADC | `gcloud auth application-default login` |
