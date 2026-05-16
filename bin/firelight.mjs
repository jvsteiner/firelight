#!/usr/bin/env node
/**
 * Firelight CLI entry. Dispatches to subcommands in ../cli/.
 */
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const cliDir = join(here, '..', 'cli');

const COMMANDS = {
  init:    'init.mjs',
  seed:    'seed.mjs',
  deploy:  'deploy.mjs',
  grant:   'grant.mjs',
  revoke:  'revoke.mjs',
  help:    null,
  '--help': null,
  '-h':    null,
};

const [, , cmd, ...args] = process.argv;

if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') {
  printHelp();
  process.exit(0);
}

if (!(cmd in COMMANDS)) {
  console.error(`Unknown command: ${cmd}\n`);
  printHelp();
  process.exit(1);
}

const file = COMMANDS[cmd];
const mod = await import(join(cliDir, file));
const main = mod.default ?? mod.main;
if (typeof main !== 'function') {
  console.error(`Command "${cmd}" did not export a default function.`);
  process.exit(1);
}

try {
  await main(args);
} catch (err) {
  console.error(err?.message ?? err);
  if (process.env.FIRELIGHT_DEBUG) console.error(err?.stack);
  process.exit(1);
}

function printHelp() {
  console.log(`Firelight — Firebase-native CMS-lite

Usage:
  firelight <command> [args]

Commands:
  init                Scaffold infra and config into the current project.
  seed                Import content-seed/**.json into Firestore.
  deploy              Build, deploy to Hosting, sync source to GCS.
  grant <email>       Grant a user the 'admin' custom claim.
  revoke <email>      Remove the 'admin' custom claim from a user.
  help                Show this help.

Set FIRELIGHT_DEBUG=1 for stack traces.
`);
}
