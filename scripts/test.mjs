import { build } from 'esbuild';
import { readdirSync, rmSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const testsDir = resolve(rootDir, 'tests');
const outDir = resolve(rootDir, '.test-dist');

async function runTests() {
  const testFiles = readdirSync(testsDir)
    .filter((f) => f.endsWith('.test.ts'))
    .map((f) => resolve(testsDir, f));

  if (testFiles.length === 0) {
    console.log('No test files found.');
    return;
  }

  try {
    rmSync(outDir, { recursive: true, force: true });
    mkdirSync(outDir, { recursive: true });

    await build({
      entryPoints: testFiles,
      outdir: outDir,
      bundle: true,
      platform: 'node',
      format: 'esm',
      target: 'node24',
      outExtension: { '.js': '.mjs' },
    });

    const builtFiles = readdirSync(outDir)
      .filter((f) => f.endsWith('.mjs'))
      .map((f) => resolve(outDir, f));

    const res = spawnSync(process.execPath, ['--test', ...builtFiles], {
      stdio: 'inherit',
    });

    process.exitCode = res.status ?? 1;
  } finally {
    rmSync(outDir, { recursive: true, force: true });
  }
}

await runTests();
