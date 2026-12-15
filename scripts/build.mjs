import { build, context } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const pkg = JSON.parse(readFileSync(resolve(rootDir, 'package.json'), 'utf8'));

const isWatch = process.argv.includes('--watch');
const outfile = resolve(rootDir, 'dist', 'gemini-aurora-beautify.user.js');
const metaOutfile = resolve(rootDir, 'dist', 'gemini-aurora-beautify.meta.js');

const REPO_URL = 'https://github.com/guojiyan66-ctrl/gemini-beautify';
const RAW_DIST_BASE =
  'https://raw.githubusercontent.com/guojiyan66-ctrl/gemini-beautify/main/dist';

const userScriptBanner = `// ==UserScript==
// @name         Gemini Aurora Beautify - 界面美化套件
// @namespace    https://gemini.google.com/
// @version      ${pkg.version}
// @description  ${pkg.description}
// @author       Antigravity
// @homepageURL  ${REPO_URL}
// @supportURL   ${REPO_URL}/issues
// @updateURL    ${RAW_DIST_BASE}/gemini-aurora-beautify.meta.js
// @downloadURL  ${RAW_DIST_BASE}/gemini-aurora-beautify.user.js
// @match        https://gemini.google.com/*
// @run-at       document-start
// @grant        GM_addStyle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_registerMenuCommand
// ==/UserScript==
`;

mkdirSync(dirname(outfile), { recursive: true });

/** @type {import('esbuild').BuildOptions} */
const buildOptions = {
  entryPoints: [resolve(rootDir, 'src/main.ts')],
  bundle: true,
  outfile,
  format: 'iife',
  target: ['chrome118', 'edge118'],
  charset: 'utf8',
  minify: false,
  legalComments: 'inline',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  banner: {
    js: userScriptBanner,
  },
};

function writeMetadata() {
  writeFileSync(metaOutfile, userScriptBanner, 'utf8');
}

if (isWatch) {
  const ctx = await context({
    ...buildOptions,
    plugins: [{
      name: 'userscript-metadata',
      setup(builder) {
        builder.onEnd(({ errors }) => {
          if (!errors.length) writeMetadata();
        });
      },
    }],
  });
  await ctx.watch();
  console.log('[watch] Watching src/ for changes -> dist/gemini-aurora-beautify.user.js');
} else {
  await build(buildOptions);
  writeMetadata();
  console.log(
    `[build] Built dist/gemini-aurora-beautify.user.js + .meta.js (v${pkg.version})`
  );
}
