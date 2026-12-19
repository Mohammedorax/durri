#!/usr/bin/env node
/**
 * Cross-platform runner for the TLA-ts models in verification/.
 *
 * The `tla` CLI (0.0.22) resolves module paths with POSIX separators and
 * overflows its stack on Windows paths. This script calls the same public
 * library API (`compile` + `check`) with normalized file names, so it runs
 * identically on Windows, macOS and Linux. On Linux CI the CLI is also run.
 *
 * Usage: node scripts/tla-run.mjs [dir-or-file ...]
 * Exit: 0 if every model passes, 1 if any model reports a violation or error.
 */
import fs from 'node:fs';
import path from 'node:path';
import { compile, check } from 'tla';

const root = process.cwd();
const targets = process.argv.slice(2);
if (targets.length === 0) targets.push('verification');

function collectModels(target) {
  const full = path.resolve(root, target);
  if (!fs.existsSync(full)) return [];
  if (fs.statSync(full).isDirectory()) {
    return fs.readdirSync(full)
      .filter((f) => f.endsWith('.tla.ts'))
      .sort()
      .map((f) => path.join(full, f));
  }
  return [full];
}

const toKey = (p) => p.replaceAll('\\', '/');
const IMPORT_RE = /(?:from|import)\s*['"](\.[^'"]+)['"]/g;

function collectFiles(entry) {
  const files = new Map();
  const visit = (file) => {
    const key = toKey(file);
    if (files.has(key)) return;
    const source = fs.readFileSync(file, 'utf8');
    files.set(key, source);
    for (const match of source.matchAll(IMPORT_RE)) {
      const spec = match[1];
      if (!/\.[cm]?[jt]sx?$/.test(spec)) continue;
      visit(path.resolve(path.dirname(file), spec));
    }
  };
  visit(entry);
  return files;
}

function printStep(step, index) {
  const where = step.label ? ` — ${step.label.replace(/\s+of module.*$/, '')}` : '';
  const action = step.action ? ` (${step.action})` : '';
  if (!step.action && !step.label && index === 0) {
    console.log(`  State ${index + 1}: <Initial predicate>`);
  } else {
    console.log(`  State ${index + 1}: <${step.action ?? 'step'}>${action}${where}`);
  }
  console.log('  ' + JSON.stringify(step.state));
}

const models = targets.flatMap(collectModels);
let failed = 0;

for (const model of models) {
  const fileName = toKey(model);
  const rel = toKey(path.relative(root, model));
  console.log(`\n=== ${rel} ===`);
  try {
    const files = collectFiles(model);
    const source = files.get(fileName);
    const spec = await compile({ source, fileName, files });
    // Local debugging aid: TLA_ONLY_INV=a,b narrows the checked invariants without editing the model.
    const only = process.env.TLA_ONLY_INV?.split(',').map((s) => s.trim()).filter(Boolean);
    const config = only?.length
      ? spec.config
          .split('\n')
          .filter((line) => !/^INVARIANT\s/.test(line) || only.some((n) => line.trim() === `INVARIANT ${n}`))
          .join('\n')
      : spec.config;
    const result = await check({
      source: spec.source,
      config,
      loadModule: spec.loadModule,
      preparedModules: spec.preparedModules,
    });
    const stats = `generated=${result.generatedStates} distinct=${result.distinctStates} queued=${result.queuedStates} depth=${result.depth}`;
    if (result.status === 'success') {
      console.log(`PASS  ${stats}`);
      continue;
    }
    failed++;
    if (result.violation) {
      const v = result.violation;
      console.log(`FAIL  ${result.status}: ${v.name} is violated`);
      v.trace.forEach(printStep);
      if (v.message) console.log('  ' + v.message);
      console.log(`  ${stats}`);
    } else if (result.failure) {
      console.log(`FAIL  ${result.status}: evaluation failure (${result.failure.code})`);
      console.log('  ' + result.failure.message.split('\n').slice(0, 6).join('\n  '));
      console.log(`  ${stats}`);
    } else {
      console.log(`FAIL  ${result.status}  ${stats}`);
    }
  } catch (error) {
    failed++;
    console.log(`FAIL  compile/eval error: ${error?.message ?? error}`);
    if (process.env.TLA_DEBUG) console.log(error?.stack ?? '');
  }
}

console.log(`\n${models.length - failed}/${models.length} models passed.`);
process.exit(failed === 0 ? 0 : 1);
