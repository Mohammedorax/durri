// Read a JS payload file (a function expression) and run it via agent-browser eval.
// Usage: node run-eval.mjs payload.js [timeout]
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const file = process.argv[2];
if (!file) { console.error('usage: node run-eval.mjs <payload.js>'); process.exit(1); }
const code0 = readFileSync(file, 'utf8').replace(/\/\/[^\n]*$/gm, '');
const body = code0.replace(/\s+/g, ' ').trim();
const code = body.startsWith('() =>') || body.startsWith('()=>') ? `(${body})()` : body;
const timeout = process.argv[3] || '15000';
const res = execSync(`agent-browser eval --stdin`, { shell: '/bin/bash', encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, input: code });
console.log(res);
