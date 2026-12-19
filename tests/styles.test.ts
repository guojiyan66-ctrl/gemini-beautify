import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildEffectsCss } from '../src/styles/effects';
import { buildZenCss } from '../src/styles/zen';
import { DEFAULT_CONFIG } from '../src/constants';
import { THEMES } from '../src/themes';
import { buildThemeCss, buildWallpaperCss, hexToRgba, scaleCssAlpha } from '../src/styles';
import { buildPanelCss } from '../src/ui/panel-styles';

describe('scaleCssAlpha', () => {
  it('scales single rgba alpha proportionally', () => {
    assert.equal(scaleCssAlpha('rgba(18, 24, 38, 0.6)', 50), 'rgba(18, 24, 38, 0.3)');
    assert.equal(scaleCssAlpha('rgba(18, 24, 38, 0.6)', 100), 'rgba(18, 24, 38, 0.6)');
  });

  it('scales multiple rgba stops inside linear-gradient', () => {
    const grad = 'linear-gradient(135deg, rgba(80, 120, 255, 0.4), rgba(140, 90, 255, 0.2))';
    const scaled = scaleCssAlpha(grad, 50);
    assert.equal(scaled, 'linear-gradient(135deg, rgba(80, 120, 255, 0.2), rgba(140, 90, 255, 0.1))');
  });
});

describe('hexToRgba', () => {
  it('converts 3-digit and 6-digit hex colors with clamped alpha', () => {
    assert.equal(hexToRgba('#110d1f', 0.354), 'rgba(17, 13, 31, 0.354)');
    assert.equal(hexToRgba('#abc', 1.5), 'rgba(170, 187, 204, 1)');
    assert.equal(hexToRgba('invalid', -0.2), 'rgba(8, 11, 18, 0)');
  });
});

describe('buildThemeCss', () => {
  it('applies cardOpacity to surface, modelCard, and userBubble variables', () => {
    const css = buildThemeCss({ ...DEFAULT_CONFIG, theme: 'emerald-abyss', cardOpacity: 50 });
    assert.match(css, /--ga-surface:\s*rgba\(7, 26, 23, 0\.32\)/);
    assert.match(css, /--ga-model-card:\s*rgba\(6, 23, 20, 0\.28\)/);
  });

  it('uses theme-aware borderHover and dark color-scheme for dark presets', () => {
    const css = buildThemeCss({ ...DEFAULT_CONFIG, theme: 'sakura-twilight' });
    assert.match(css, /color-scheme:\s*dark !important/);
    assert.match(css, /--ga-border-hover:\s*rgba\(249, 168, 212, 0\.42\)/);
    assert.match(css, /border-color:\s*var\(--ga-border-hover\)/);
  });

  it('renders 48px micro-grid background size for cyber-grid preset', () => {
    const css = buildThemeCss({ ...DEFAULT_CONFIG, theme: 'cyber-grid', cardOpacity: 100 });
    assert.match(css, /background-size:\s*48px 48px, 48px 48px/);
    assert.match(css, /--ga-accent:\s*#00f5d4/);
    assert.match(css, /--ga-accent-secondary:\s*#ff2a85/);
    assert.match(css, /\.markdown table/);
  });

  it('applies progressive rules across all zenPreset schemes', () => {
    const offCss = buildThemeCss({ ...DEFAULT_CONFIG, zenPreset: 'off' });
    const cleanCss = buildThemeCss({ ...DEFAULT_CONFIG, zenPreset: 'clean' });
    const focusCss = buildThemeCss({ ...DEFAULT_CONFIG, zenPreset: 'focus' });
    const pureCss = buildThemeCss({ ...DEFAULT_CONFIG, zenPreset: 'pure' });
    const cinemaCss = buildThemeCss({ ...DEFAULT_CONFIG, zenPreset: 'cinema' });

    assert.doesNotMatch(offCss, /hallucination-disclaimer/);
    assert.match(cleanCss, /hallucination-disclaimer/);
    assert.match(cleanCss, /padding-bottom:\s*24px !important/);
    assert.match(cleanCss, /overflow:\s*visible !important/);
    assert.doesNotMatch(cleanCss, /opacity:\s*0\.30/);

    assert.match(focusCss, /hallucination-disclaimer/);
    assert.match(focusCss, /opacity:\s*0\.30/);

    assert.match(pureCss, /margin-left:\s*0 !important/);
    assert.doesNotMatch(pureCss, /min\(92vw,\s*1380px\)/);

    assert.match(cinemaCss, /margin-left:\s*0 !important/);
    assert.match(cinemaCss, /min\(92vw,\s*1380px\)/);
  });

  it('includes download app and share button hiding rules inside clean and higher zenPreset schemes', () => {
    const offCss = buildThemeCss({ ...DEFAULT_CONFIG, zenPreset: 'off' });
    const cleanCss = buildThemeCss({ ...DEFAULT_CONFIG, zenPreset: 'clean' });
    const cinemaCss = buildThemeCss({ ...DEFAULT_CONFIG, zenPreset: 'cinema' });
    assert.doesNotMatch(offCss, /\[data-ga-hidden="download-app"\]/);
    assert.doesNotMatch(offCss, /\[data-ga-hidden="share-button"\]/);
    assert.match(cleanCss, /\[data-ga-hidden="download-app"\]/);
    assert.match(cleanCss, /\[data-ga-hidden="share-button"\]/);
    assert.match(cinemaCss, /\[data-ga-hidden="download-app"\]/);
    assert.match(cinemaCss, /\[data-ga-hidden="share-button"\]/);
  });

  it('generates breathing halo and pastel rainbow text rules when FX options are enabled', () => {
    const fxOn = buildThemeCss({
      ...DEFAULT_CONFIG,
      theme: 'woodfish',
      glowHalo: true,
      rainbowText: true,
    });
    const fxOff = buildThemeCss({
      ...DEFAULT_CONFIG,
      theme: 'woodfish',
      glowHalo: false,
      rainbowText: false,
    });

    assert.match(fxOn, /@keyframes ga-halo-breathe/);
    assert.match(fxOn, /@keyframes ga-halo-breathe\s*\{\s*0%, 100% \{ opacity: 0\.68; \}\s*50% \{ opacity: 1; \}/);
    assert.match(fxOn, /data-ga-active-conv="true"/);
    assert.match(fxOn, /-webkit-background-clip:\s*text/);
    assert.doesNotMatch(fxOff, /@keyframes ga-halo-breathe/);
    assert.doesNotMatch(fxOff, /-webkit-background-clip:\s*text/);
  });

  it('returns minimal CSS when beautification is disabled', () => {
    const disabledCss = buildThemeCss({ ...DEFAULT_CONFIG, enabled: false });
    assert.doesNotMatch(disabledCss, /--ga-bg:/);
    assert.match(disabledCss, /#gemini-aurora-beautify-ui/);
  });

  it('keeps zero clear and progressively shades all themes through the final step', () => {
    const url = 'data:image/webp;base64,AAAA';
    for (const t of Object.values(THEMES)) {
      const cfg = { ...DEFAULT_CONFIG, theme: t.id };
      const off = buildWallpaperCss({ ...cfg, wallpaperDim: 0 }, url);
      assert.match(off, /background: url\("data:image\/webp;base64,AAAA"\)/);
      assert.doesNotMatch(off, /gradient|--ga-spot-x/);
      for (const [wallpaperDim, center, mid, edge, primary, secondary] of [
        [15, 0.015, 0.081, 0.172, 0.063, 0.06],
        [30, 0.035, 0.162, 0.334, 0.127, 0.12],
        [45, 0.060, 0.243, 0.486, 0.190, 0.18],
        [85, 0.155, 0.459, 0.844, 0.359, 0.34],
        [90, 0.169, 0.486, 0.880, 0.380, 0.36],
      ]) {
        const a = hexToRgba(t.accent, primary);
        const b = hexToRgba(t.accentSecondary, secondary);
        const c = hexToRgba(t.bg, center);
        for (const build of [buildWallpaperCss, buildThemeCss]) {
          const css = build({ ...cfg, wallpaperDim }, url);
          assert.ok(css.includes('url("' + url + '")'));
          for (const [corner, color] of [['0% 0%', a], ['100% 0%', b], ['0% 100%', b], ['100% 100%', a]]) {
            assert.ok(css.includes('38% 36% at ' + corner + ', ' + color + ' 0%, transparent 72%'));
          }
          assert.ok(css.includes(
            'ellipse 58% 54% at var(--ga-spot-x, 50%) 48%, ' + c + ' 0%, ' + c + ' 28%, ' +
            hexToRgba(t.bg, mid) + ' 66%, ' + hexToRgba(t.bg, edge) + ' 100%'
          ));
        }
      }
    }
  });

  it('layers the reading base under model cards and existing user gradients', () => {
    const url = 'data:image/png;base64,AAAA';
    for (const t of Object.values(THEMES)) {
      const cfg = { ...DEFAULT_CONFIG, theme: t.id, wallpaperReadingGuard: true, wallpaperDim: 0 };
      for (const build of [buildWallpaperCss, buildThemeCss]) {
        assert.ok(build(cfg, url).includes('--ga-reading-base: ' + hexToRgba(t.bg, 0.62) + ';'));
        assert.ok(build(cfg, url).includes('--ga-reading-card-base: ' + hexToRgba(t.bg, 0.52) + ';'));
        assert.match(build(cfg, 'invalid'), /--ga-reading-base: transparent;/);
        assert.match(build(cfg, 'invalid'), /--ga-reading-card-base: transparent;/);
        assert.match(build({ ...cfg, enabled: false }, url), /--ga-reading-base: transparent;/);
        assert.match(build({ ...cfg, wallpaperReadingGuard: false }, url), /--ga-reading-base: transparent;/);
      }
      const css = buildThemeCss(cfg, url, { externalWallpaperLayer: true });
      assert.doesNotMatch(css, /--ga-reading-base:/);
      assert.doesNotMatch(css, /--ga-reading-card-base:/);
      assert.match(css, /--ga-user-bubble: linear-gradient\(/);
      assert.ok(
        css.includes(
          'background: var(--ga-user-bubble), linear-gradient(var(--ga-user-bubble-base), var(--ga-user-bubble-base)), var(--ga-reading-base, transparent) !important;'
        )
      );
      assert.ok(
        css.includes(
          ', linear-gradient(var(--ga-model-card), var(--ga-model-card)), var(--ga-reading-card-base, transparent) !important;'
        )
      );
      assert.ok(css.includes('display: block !important;'));
      assert.ok(css.includes(hexToRgba(t.accent, 0.09)));
    }
  });

  it('uses a separate image variable only for valid external wallpapers', () => {
    const cfg = { ...DEFAULT_CONFIG, theme: 'cyber-grid', wallpaperReadingGuard: true } as const;
    const url = 'data:image/webp;base64,' + 'A'.repeat(2 ** 21);
    const options = { externalImageVar: true };
    const css = buildWallpaperCss(cfg, url, options);
    assert.doesNotMatch(css, /data:image|url\(/);
    assert.match(css, /background-image: radial-gradient\(.*var\(--ga-wall-image, none\) !important;/);
    assert.match(css, /background-position: center !important;\s*background-size: cover !important;\s*background-repeat: no-repeat !important;/);
    const off = buildWallpaperCss({ ...cfg, wallpaperDim: 0 }, url, options);
    assert.match(off, /background-image: var\(--ga-wall-image, none\) !important;/);
    assert.doesNotMatch(off, /gradient/);
    assert.equal(buildWallpaperCss(cfg, 'data:image/png;base64,A")', options), buildWallpaperCss(cfg));
    assert.ok(buildWallpaperCss(cfg, '', options).includes(THEMES[cfg.theme].backdrop));
  });

  it('respects zero blurPx, zero wallpaperDim, rejects unsafe wallpaper URLs, and keeps excluded elements visible', () => {
    const css = buildThemeCss(
      { ...DEFAULT_CONFIG, theme: 'emerald-abyss', blurPx: 0, wallpaperDim: 0, rainbowText: true },
      'data:image/png;base64,broken")alert('
    );
    assert.match(css, /backdrop-filter:\s*none !important;/);
    assert.doesNotMatch(css, /--ga-blur:/);
    assert.doesNotMatch(css, /broken"\)/);

    const zeroDimCss = buildThemeCss(
      { ...DEFAULT_CONFIG, theme: 'emerald-abyss', wallpaperDim: 0 },
      'data:image/webp;base64,AAAA'
    );
    assert.match(
      zeroDimCss,
      /background:\s*url\("data:image\/webp;base64,AAAA"\) center \/ cover no-repeat fixed !important;/
    );
    assert.match(css, /color:\s*var\(--ga-text\) !important;\s*-webkit-text-fill-color:\s*var\(--ga-text\) !important;/);
  });

  it('prevents duplicate nested bubble, response card, sidebar, topbar, and input box layers', () => {
    const css = buildThemeCss({ ...DEFAULT_CONFIG, zenPreset: 'focus' });
    assert.match(css, /user-query \.query-content:has\(\.user-query-bubble-with-background\)/);
    assert.match(css, /model-response \.response-container/);
    assert.match(css, /input-area-v2 :is\(\.input-area, \.text-input-field, \.input-box-wrapper\)/);
    assert.match(css, /:is\(bard-sidenav, mat-sidenav, \.sidenav-container, \.mat-drawer\) :is\(/);
    assert.match(css, /\[role="banner"\]:not\(header \*\)/);
  });

  it('refines code blocks, inline code/kbd, and KaTeX math formulas while preserving math and syntax colors under rainbowText', () => {
    const css = buildThemeCss({ ...DEFAULT_CONFIG, rainbowText: true });
    assert.match(css, /\.md-has-block-component:has\(code-block\)/);
    assert.match(css, /code-block,\s*\.code-block:not\(code-block \*\)/);
    assert.match(css, /code-block > :not\(\.code-block-decoration\):not\(pre\)/);
    assert.match(css, /code-block \.code-block/);
    assert.match(css, /\.formatted-code-block-internal-container/);
    assert.match(css, /\.code-block-decoration > :not\(\.buttons\):not\(button\):not\(mat-icon\)/);
    assert.match(css, /\.markdown \.math-block/);
    assert.match(css, /\.markdown table :is\(\.math-block, \.katex-display\)/);
    assert.match(css, /\.katex-svg:not\(\.katex-svg-colored\)/);
    assert.match(css, /@scope \(\.markdown\) to \(\.katex, code, pre,/);
    assert.match(css, /:is\(code, pre\) \*[\s\S]*-webkit-text-fill-color:\s*currentColor !important/);
    assert.match(css, /color:\s*var\(--ga-text\) !important;\s*-webkit-text-fill-color:\s*var\(--ga-text\) !important;/);

    const codeMathOffCss = buildThemeCss({
      ...DEFAULT_CONFIG,
      codeMathPolish: false,
      rainbowText: true,
    });
    assert.doesNotMatch(codeMathOffCss, /\.md-has-block-component:has\(code-block\)/);
    assert.doesNotMatch(codeMathOffCss, /\.markdown \.math-block \{/);
    assert.match(codeMathOffCss, /@scope \(\.markdown\) to \(\.katex, code, pre,/);
  });

  it('includes streaming breathing glow rules via cascade-safe ::before ring and outline flash', () => {
    const onCss = buildThemeCss({ ...DEFAULT_CONFIG, streamingGlow: true });
    const offCss = buildThemeCss({ ...DEFAULT_CONFIG, streamingGlow: false });
    assert.match(onCss, /@keyframes ga-streaming-breathe/);
    assert.doesNotMatch(onCss, /ga-streaming-outline/);
    assert.match(onCss, /outline: 1\.5px solid var\(--ga-border-glow\)/);
    assert.match(onCss, /model-response\[data-ga-streaming="true"\]::before[^{]*\{[^}]*linear-gradient[^}]*box-shadow:[^}]*animation: ga-streaming-breathe/);
    for (const name of ['ga-streaming-breathe', 'ga-stop-pulse']) {
      const frames = onCss.split('@keyframes ' + name)[1].match(/^[\s\S]*?\}\s*\}/)![0];
      assert.match(frames, /opacity:/);
      if (name === 'ga-stop-pulse') assert.match(frames, /transform: scale/);
      assert.doesNotMatch(frames, /box-shadow|outline|filter|background/);
    }
    assert.doesNotMatch(onCss, /input-area(?:-v2)?\[data-ga-streaming/);
    assert.match(onCss, /html\[data-ga-streaming="true"\] :is\(input-area-v2, input-area\)/);
    assert.match(onCss, /model-response\[data-ga-streaming="true"\]::before/);
    assert.match(onCss, /html\[data-ga-paused="true"\][\s\S]*animation-play-state:\s*paused !important/);
    assert.doesNotMatch(offCss, /@keyframes ga-streaming-breathe/);
    assert.match(offCss, /@keyframes ga-toc-target-flash/);
    assert.match(offCss, /outline:\s*2\.5px solid var\(--ga-accent\)/);
  });

  it('applies reading fontPreset, lineHeight, and paragraphGap while preserving code/KaTeX fonts', () => {
    const serifCss = buildThemeCss({
      ...DEFAULT_CONFIG,
      fontPreset: 'serif',
      lineHeight: 1.9,
      paragraphGap: 16,
    });
    assert.match(serifCss, /--ga-reading-font:\s*"Georgia"/);
    assert.match(serifCss, /--ga-line-height:\s*1\.9;/);
    assert.match(serifCss, /--ga-paragraph-gap:\s*16px;/);
    assert.match(serifCss, /@scope \(\.markdown\) to \(\.katex, code, pre, code-block, \.code-block, mat-icon, \.google-symbols, \[class\*="material-symbols-"\], \.material-icons\)/);

    const monoCss = buildThemeCss({ ...DEFAULT_CONFIG, fontPreset: 'mono' });
    assert.match(monoCss, /--ga-reading-font:\s*"Cascadia Code"/);
  });

  it('refines in-chat document cards with glass surface, wider title wrapping, multi-card flex, and fast rainbow text', () => {
    const css = buildThemeCss({ ...DEFAULT_CONFIG, rainbowText: true });
    assert.match(css, /\.chip-lr/);
    assert.match(css, /max-width:\s*min\(620px, 100%\) !important;/);
    assert.match(css, /white-space:\s*normal !important;/);
    assert.match(css, /:has\(> \.chip-lr \+ \.chip-lr\)/);
    assert.match(css, /display:\s*flex !important;\s*flex-wrap:\s*wrap !important;/);
    assert.doesNotMatch(css, /filter:\s*drop-shadow\(0 1px 1\.5px/);
    assert.doesNotMatch(css, /@property --ga-halo-angle/);
    assert.doesNotMatch(css, /data-ga-scrolling=/);
    assert.doesNotMatch(css, /data-ga-typing=/);
    assert.match(css, /model-response\[data-ga-streaming="true"\][\s\S]*ga-rainbow-flow/);
    assert.doesNotMatch(css, /text-shadow:\s*0 1px 2px/);
    assert.match(css, /text-shadow:\s*none !important/);
    assert.doesNotMatch(css, /:has\([^)]*\[class\*="(?:attachment-card|immersive-entry)"/);
    assert.match(css, /\[class\*="immersive-entry"\], \[class\*="attachment-card"\]/);
  });

  it('reserves glass blur for floating chrome and keeps plain reading shadows', () => {
    const css = buildThemeCss({ ...DEFAULT_CONFIG, blurPx: 22, rainbowText: false });
    assert.match(css, /text-shadow:\s*0 1px 2px rgba\(4, 6, 14, 0\.52\);/);
    for (const surface of ['user-bubble', 'model-card', 'surface']) {
      const rule = css.split('}').find((block) =>
        block.includes('var(--ga-' + surface + ')') &&
        (surface !== 'surface' || block.includes('suggestion-chip'))
      );
      assert.ok(rule);
      assert.match(rule, /backdrop-filter: none !important;\s*-webkit-backdrop-filter: none !important;/);
      assert.match(rule, /var\(--ga-specular\)/);
      assert.match(rule, /border: 1px solid var\(--ga-border\)/);
    }
    assert.equal(css.match(/(^|\s)backdrop-filter: blur\(/g)?.length, 4);
  });

  it('maps positive blur steps proportionally across sidebar, topbar, composer and popup', () => {
    const radii = (blurPx: number) => {
      const css = buildThemeCss({ ...DEFAULT_CONFIG, blurPx });
      return Array.from(css.matchAll(/\sbackdrop-filter: blur\(([\d.]+)px\)/g), m => Number(m[1]));
    };
    assert.deepEqual(radii(0), []);
    assert.deepEqual(radii(1), [4, 2, 4, 5]);
    assert.deepEqual(radii(10), [6, 4, 5.33, 7.33]);
    let previous = radii(12);
    for (let step = 13; step <= 28; step++) {
      const next = radii(step);
      assert.equal(next.length, 4);
      assert.ok(next.every((px, i) => px > previous[i]), `all surfaces increase at step ${step}`);
      previous = next;
    }
    assert.deepEqual(previous, [10, 8, 8, 12]);
  });

  it('uses the same micro-grid and wallpaper sizing in both backdrop paths', () => {
    const cfg = { ...DEFAULT_CONFIG, theme: 'cyber-grid' } as const;
    const url = 'data:image/webp;base64,AAAA';
    for (const build of [buildThemeCss, buildWallpaperCss]) {
      assert.match(build(cfg), /background-size: 48px 48px, 48px 48px/);
      assert.doesNotMatch(build(cfg, url), /background-size: 48px 48px/);
      assert.match(build(cfg, url), /radial-gradient\(ellipse 58% 54%/);
    }
    assert.doesNotMatch(buildWallpaperCss(cfg, url), /no-repeat fixed/);
    assert.doesNotMatch(buildThemeCss(cfg, url, { externalWallpaperLayer: true }), /data:image/);
  });

  it('bounds static and streaming rainbow effects and preserves citation button gradients', () => {
    const css = buildEffectsCss({ ...DEFAULT_CONFIG, rainbowText: true });
    const sources = 'source-footnote, sources-carousel-inline, source-inline-chip, .source-inline-chip-container, inline-source-card, source-card';
    const limit = `to (table, ${sources}, code-block, .code-block, .katex, .math-block, .math-inline, pre)`;
    const reply = ':is(model-response, generative-ui-response, .response-container, message-content:not(user-query *)) .markdown';
    assert.ok(css.includes(`@scope (${reply}) ${limit}`));
    assert.equal(css.split(limit).length - 1, 2);
    assert.match(css, /:is\(p, li, h1, h2, h3, h4, blockquote\) \{\s*background-image: linear-gradient/);
    assert.doesNotMatch(css, /:not\((?:table|source-footnote) \*\)|\[class\*=|(?:source-card|source-footnote)\) \*/);
    const reset = css.split(`${reply} :is(${sources}) {`)[1].split('}')[0];
    assert.match(reset, /background-image: none !important;[\s\S]*-webkit-text-fill-color: var\(--ga-text\) !important;/);
    assert.doesNotMatch(css, /button\) \{[^}]*background-image: none/);
    assert.match(css, /@scope \(:is\(model-response\[data-ga-streaming="true"\][^{]*\{\s*:scope > :nth-last-child\(-n\+2\)[^{]*\{\s*animation: ga-rainbow-flow/);
    assert.match(css, /html\[data-ga-paused="true"\] \{\s*--ga-rainbow-state: paused;/);
    assert.match(css, /animation-play-state: var\(--ga-rainbow-state, running\)/);
    assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*:scope > :nth-last-child\(-n\+2\)[^{]*\{ animation: none !important/);
  });

  it('keeps themed table contrast, citation pills and hover cards across presets', () => {
    for (const t of Object.values(THEMES)) {
      const css = buildThemeCss({ ...DEFAULT_CONFIG, theme: t.id, rainbowText: true });
      assert.doesNotMatch(css, /\[class\*="(?:source-card|source-tooltip|citation|footnote)|:is\(div, span, p, h1, h2, h3, h4\):not\(button\)/);
      assert.match(css, /\.markdown button\.multiple-button,[^{]*\{\s*background: linear-gradient[^}]*border-radius: 999px/);
      assert.match(css, /\.markdown button\.multiple-button:hover,[^{]*\{[^}]*border-color: var\(--ga-accent\)/);
      const wrappers = ':is(source-footnote, sources-carousel-inline, source-inline-chip, .source-inline-chip-container)';
      const cards = ':is(inline-source-card, source-card)';
      const overlayCards = ':is(inline-source-card, source-card, sources-carousel-inline, source-footnote)';
      const wrapperRule = css.split(`.markdown ${wrappers} {`)[1].split('}')[0];
      assert.match(wrapperRule, /color: var\(--ga-text\) !important;\s*-webkit-text-fill-color: var\(--ga-text\)/);
      assert.doesNotMatch(wrapperRule, /background:|border:|box-shadow:/);
      assert.ok(css.includes(`.markdown ${cards},`));
      const overlays = css.split(`.cdk-overlay-container ${overlayCards} {`);
      assert.match(overlays[1].split('}')[0], /background: var\(--ga-surface-elevated\)[\s\S]*color: var\(--ga-text\) !important;\s*-webkit-text-fill-color: var\(--ga-text\)/);
      assert.match(overlays[2].split('}')[0], /backdrop-filter: blur\(/);
      assert.match(css, /\.markdown table \{[^}]*box-shadow: [^;]*rgba\([^)]+\) !important;\s*-webkit-text-fill-color: currentColor/);
      assert.ok(css.includes(`.markdown tbody tr:nth-child(even) {\n      background: ${hexToRgba(t.accentSecondary, 0.035)}`));
      assert.ok(css.includes(`.markdown tbody tr:hover {\n      background: ${hexToRgba(t.accent, 0.1)}`));
      assert.ok(css.includes(`border: 1.5px solid ${hexToRgba(t.accent, 0.44)} !important;`));
      assert.ok(css.includes(`border-bottom: 1px solid ${hexToRgba(t.accent, 0.22)} !important;`));
      assert.ok(css.includes(`border-bottom: 1.5px solid ${hexToRgba(t.accent, 0.42)} !important;`));
      assert.ok(css.includes(`background: linear-gradient(135deg, ${hexToRgba(t.accent, 0.16)}, ${hexToRgba(t.accentSecondary, 0.11)}) !important;`));
      assert.ok(css.includes(`border: 1px solid ${hexToRgba(t.accent, 0.44)} !important;`));
      assert.ok(css.includes(`::selection {\n      background: ${hexToRgba(t.accent, 0.28)};`));
    }
  });

  it('decouples GPU wallpaper layer and disables glass blur when blurPx is zero', () => {
    const wallCss = buildWallpaperCss(
      { ...DEFAULT_CONFIG, theme: 'woodfish', wallpaperDim: 20 },
      'data:image/webp;base64,BBBB'
    );
    assert.match(wallCss, /#gemini-aurora-beautify-bg/);
    assert.match(wallCss, /contain:\s*layout paint style !important;/);
    assert.match(wallCss, /transform:\s*translateZ\(0\) !important;/);
    assert.match(wallCss, /url\("data:image\/webp;base64,BBBB"\)/);

    const extThemeCss = buildThemeCss(
      { ...DEFAULT_CONFIG, blurPx: 0, rainbowText: true },
      '',
      { externalWallpaperLayer: true }
    );
    assert.doesNotMatch(extThemeCss, /background-attachment:\s*fixed/);
    assert.doesNotMatch(extThemeCss, /backdrop-filter:\s*blur\(/);
    assert.doesNotMatch(buildPanelCss({ ...DEFAULT_CONFIG, blurPx: 0 }), /backdrop-filter: blur/);
    assert.match(extThemeCss, /model-response:not\(\[data-ga-streaming="true"\]\):not\(:last-of-type\)\s*\{\s*content-visibility:\s*auto;/);
    assert.match(extThemeCss, /user-query:not\(:last-of-type\)\s*\{\s*content-visibility:\s*auto;/);
    assert.match(extThemeCss, /animation:\s*ga-rainbow-flow 8s steps\(32\) infinite;/);
    assert.doesNotMatch(extThemeCss, /text-rendering:\s*geometricPrecision/);
    assert.doesNotMatch(extThemeCss, /\.markdown > :has\(code-block\)/);
  });
});

describe('buildPanelCss', () => {
  it('adapts drawer, theme-derived activeBg, blur linkage, and focus rings across states', () => {
    const disabledPanel = buildPanelCss({ ...DEFAULT_CONFIG, enabled: false });
    const darkPanel = buildPanelCss({ ...DEFAULT_CONFIG, theme: 'woodfish', enabled: true });
    const zeroBlurPanel = buildPanelCss({ ...DEFAULT_CONFIG, theme: 'woodfish', enabled: true, blurPx: 0 });
    assert.match(disabledPanel, /rgba\(16, 21, 34, 0\.90\)/);
    assert.match(disabledPanel, /#eef2ff/);
    assert.match(darkPanel, /#fdf4f7/);
    assert.match(darkPanel, /right:\s*52px;/);
    assert.match(darkPanel, /\.tab-bar/);
    assert.match(darkPanel, /\.fab\.dragging/);
    assert.match(darkPanel, /\.section/);
    assert.doesNotMatch(darkPanel, /\.scene-grid/);
    assert.match(darkPanel, /\.fold/);
    assert.match(darkPanel, /\.gallery-win/);
    assert.match(darkPanel, /\.gallery-card\.active/);
    assert.match(darkPanel, /:focus-visible/);
    assert.match(darkPanel, /prefers-reduced-motion:\s*reduce/);
    assert.ok(darkPanel.includes(hexToRgba(THEMES.woodfish.accent, 0.16)));
    assert.doesNotMatch(darkPanel, /rgba\(122, 162, 255, 0\.18\)/);
    assert.doesNotMatch(darkPanel, /outline:\s*none/);
    assert.doesNotMatch(darkPanel, /\.font-win/);
    assert.doesNotMatch(darkPanel, /\.spacing-win/);
    assert.doesNotMatch(darkPanel, /\.typo-preview/);
    assert.doesNotMatch(darkPanel, /\.monitor-card/);
    assert.doesNotMatch(zeroBlurPanel, /backdrop-filter: blur/);
  });
});

it('uses safe numeric and font fallbacks in both CSS builders', () => {
  for (const bad of [{ toString: null }, true, null, [2], ' ']) {
    const cfg = { ...DEFAULT_CONFIG, fontPreset: 'constructor', blurPx: bad, wallpaperDim: bad } as unknown as typeof DEFAULT_CONFIG;
    const url = 'data:image/png;base64,AAAA';
    assert.equal(buildThemeCss(cfg, url), buildThemeCss(DEFAULT_CONFIG, url));
    assert.equal(buildWallpaperCss(cfg, url), buildWallpaperCss(DEFAULT_CONFIG, url));
  }
});

it('pauses pseudo-elements directly and always honors reduced motion for TOC flashes', () => {
  const css = buildEffectsCss({ ...DEFAULT_CONFIG, glowHalo: true, streamingGlow: true, rainbowText: true });
  assert.doesNotMatch(css, /:is\([^)]*::(?:before|after)/);
  for (const target of ['input-area-v2::after', 'model-response[data-ga-streaming="true"]::before',
    'mat-sidenav .mdc-list-item--activated::after']) {
    assert.ok(css.includes(`html[data-ga-paused="true"] ${target}`));
  }
  assert.ok(css.includes('html[data-ga-paused="true"][data-ga-streaming="true"]'));
  const off = buildEffectsCss({ ...DEFAULT_CONFIG, glowHalo: false, streamingGlow: false, rainbowText: false });
  assert.match(off, /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\[data-ga-toc-flash="true"\]\s*\{\s*animation: none !important;/);
});

it('excludes answers and prompts from the entire Zen hide rule', () => {
  const selectors = buildZenCss('clean').split('{')[0];
  assert.match(selectors, /:is\([\s\S]*apps\.apple\.com[\s\S]*promo[\s\S]*\):not\(/);
  for (const scope of ['model-response', 'user-query', '.markdown', '.query-text']) {
    assert.ok(selectors.split('):not(')[1].includes(`${scope} *`));
  }
  assert.doesNotMatch(selectors, /aria-label\*="Get app"/);
});
