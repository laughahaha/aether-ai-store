import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// Version the exact bytes served for JS/CSS. Payment images keep their own cache policy.
export const assets = new Map(['/app.js','/styles.css'].map(name => [
  name, readFileSync(new URL('../public' + name, import.meta.url))
]));
const hash = createHash('sha256');
for (const body of assets.values()) hash.update(body);
export const assetVersion = hash.digest('hex').slice(0,20);
