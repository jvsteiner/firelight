# Changelog

All notable changes to Firelight are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.0.1] — unreleased

Initial scaffold lifted from autotelica.ai.

### Added

- Schema DSL: `defineSchemas`, `text`, `textarea`, `richtext`, `group`, `list`, `cta`.
- Content loader: `loadDoc`, `loadCollection` for build-time Firestore reads.
- Mountable `<Admin>` React component with email/password auth, custom-claim gate, schema-driven form rendering, save/publish flow.
- CLI scaffolds: `firelight init`, `seed`, `deploy`, `grant`, `revoke`.
- Infra templates: `cloudbuild.yaml`, `firestore.rules`, `publish` Cloud Function, `firelight.config.ts`, `schemas.ts` starter.

### Known limitations

- No image upload.
- No preview mode.
- No build-status surfacing in the admin (function returns build URL; UI does not poll).
- CLI does not yet auto-enable Firebase APIs; documents the manual steps.
- One Firebase project per site (no staging/production split).
