// What each entry point costs a page, minified and gzipped, counting only select-lab's own
// code: Lit, Floating UI and Maskito are the consumer's own dependencies, measured apart.
// The shared core is measured once; each field is measured without it, since a page that
// uses two fields pays for the core once.
//   node tests/size-check.mjs
import * as esbuild from 'esbuild';
import { existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KB = 1000;
const DEPENDENCIES = ['lit', 'lit/*', '@lit/*', '@floating-ui/*', '@maskito/*', 'libphonenumber-js', 'libphonenumber-js/*'];
// The pieces every field builds on (plan 027, section 5).
const CORE = ['form-element', 'popup-controller', 'dismiss-controller', 'positioning-controller', 'locale-controller', 'date-math', 'keyed-loader', 'theme'];
const coreFile = (file) => CORE.some((name) => file === path.join(root, 'src/core', `${name}.ts`));

// Budgets in KB, gzip (plan 027, section 5). Entries not built yet are skipped.
const BUDGETS = [
  { name: 'core (shared)', core: true, budget: 5 },
  { name: '/single', entry: 'src/single/select-lab.ts', withCore: true, budget: 10.5, note: 'the select as it ships, core included; 10.36 in 1.0.2' },
  { name: '/multi', entry: 'src/multi/select-lab-multi.ts', withCore: true, budget: 10.5, note: '10.38 in 1.0.2' },
  { name: '/date', entry: 'src/date/select-lab-date.ts', budget: 12 },
  { name: '/time', entry: 'src/time/select-lab-time.ts', budget: 6 },
  { name: '/number', entry: 'src/number/select-lab-number.ts', budget: 4 },
  { name: '/phone', entry: 'src/phone/select-lab-phone.ts', budget: 6 },
  { name: '/calendar', entry: 'src/calendar/select-lab-calendar.ts', budget: 15 },
];

// Leaves the core out of a field's bundle, so the field is measured on its own.
const coreAsExternal = {
  name: 'core-as-external',
  setup(build) {
    build.onResolve({ filter: /^\.\.?\// }, (args) => {
      const file = path.resolve(args.resolveDir, args.path.endsWith('.ts') ? args.path : `${args.path}.ts`);
      // the import keeps its relative path, so the size does not depend on where the repo lives
      return coreFile(file) ? { path: args.path, external: true } : undefined;
    });
  },
};

async function gzipped({ entry, contents, withCore }) {
  const result = await esbuild.build({
    ...(entry ? { entryPoints: [path.join(root, entry)] } : { stdin: { contents, resolveDir: path.join(root, 'src/core'), loader: 'ts' } }),
    bundle: true,
    minify: true,
    format: 'esm',
    write: false,
    external: DEPENDENCIES,
    plugins: withCore || contents ? [] : [coreAsExternal],
    logLevel: 'silent',
  });
  return gzipSync(result.outputFiles[0].contents, { level: 9 }).length / KB;
}

let failed = 0;
for (const { name, entry, core, withCore, budget, note } of BUDGETS) {
  if (entry && !existsSync(path.join(root, entry))) continue;
  const size = await gzipped(core ? { contents: CORE.map((m) => `export * from './${m}';`).join('\n') } : { entry, withCore });
  const ok = size <= budget;
  if (!ok) failed++;
  console.log(`  ${ok ? '✓' : '✗'} ${name.padEnd(14)} ${size.toFixed(2).padStart(6)} KB  (budget ${budget} KB)${note ? `  ${note}` : ''}`);
}

if (failed) {
  console.error(`\n✗ ${failed} entr${failed === 1 ? 'y is' : 'ies are'} over budget.`);
  process.exitCode = 1;
} else {
  console.log('\nSize OK — every entry is within its budget.');
}
