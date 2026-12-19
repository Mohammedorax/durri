// Print eval result pretty. Usage: node run-eval.mjs payload.js | node fmt.mjs
import { readFileSync } from 'node:fs';
const raw = readFileSync(0, 'utf8');
const i = raw.indexOf('='), j = raw.lastIndexOf('}');
try {
  const d = JSON.parse(raw.slice(i + 1, j + 1));
  console.log(JSON.stringify(d, null, 1));
} catch {
  console.log(raw);
}
