// Takes keys, tokens and tracking ids out of a page before it's saved as a fixture: sites put their own
// browser keys (Google Maps "AIza…", data-api-key="…") and tag-manager ids in their pages, and those
// don't belong in this repository. Every value becomes REDACTED; nothing a reader reads is touched.
//
//     node status/test/sanitise.mjs <fixture> [...]     (rewrites the files in place)
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const R = 'REDACTED';
const RULES = [
  [/AIza[0-9A-Za-z_-]{20,}/g, R],                                                       // Google API keys
  [/(data-(?:api-)?key|data-token|data-secret)="[^"]*"/gi, `$1="${R}"`],                // keys in attributes
  [/([?&](?:key|apikey|api_key|token|access_token|auth|sig|signature|sid|session)=)[^&"'\s\\<]+/gi, `$1${R}`],
  [/((?:\\?")(?:api_?key|api_?token|access_?token|token|secret|client_?secret|password|auth)(?:\\?")\s*:\s*\\?")[^"\\]+/gi, `$1${R}`],
  [/Bearer\s+[A-Za-z0-9._~+/=-]{8,}/g, `Bearer ${R}`],
  [/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, R],             // JWTs
  [/\b(GTM-[A-Z0-9]{4,}|UA-\d{4,}-\d+|G-[A-Z0-9]{8,})\b/g, R],                          // tracking ids
];

export function sanitise(s) {
  return RULES.reduce((t, [re, to]) => t.replace(re, to), s);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  for (const f of process.argv.slice(2)) {
    const before = readFileSync(f, 'utf8'), after = sanitise(before);
    if (after !== before) { writeFileSync(f, after); console.log(`${f}: cleaned`); }
  }
}
