/**
 * Package the built game into ONE self-contained HTML file.
 *
 *   npm run build && node scripts/build-single-file.mjs out.html
 *
 * Inlines the JS bundle and stylesheet into dist/index.html and embeds every
 * recorded voice clip as a data URI (the client checks
 * window.__DCE_EMBEDDED_VOICES before touching the network). The result runs
 * from a single file anywhere — a private artifact, an email attachment, a
 * USB stick — with no server and no external requests beyond Google Fonts.
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const outPath = process.argv[2] ?? join(root, 'dungeon-crawler-earth.html');

let html = readFileSync(join(dist, 'index.html'), 'utf8');
const assets = readdirSync(join(dist, 'assets'));

// --- Inline the stylesheet ---
const cssFile = assets.find((f) => f.endsWith('.css'));
if (!cssFile) throw new Error('no css bundle found');
const css = readFileSync(join(dist, 'assets', cssFile), 'utf8');
html = html.replace(
  new RegExp(`<link rel="stylesheet"[^>]*${cssFile.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^>]*>`),
  () => `<style>${css}</style>`,
);
if (html.includes(cssFile)) throw new Error('stylesheet link not fully inlined');

// --- Inline the JS bundle ---
const jsFile = assets.find((f) => f.endsWith('.js'));
if (!jsFile) throw new Error('no js bundle found');
let js = readFileSync(join(dist, 'assets', jsFile), 'utf8');
js = js.replace(/\/\/# sourceMappingURL=.*$/m, '');
// `</script` inside JS strings would terminate the inline tag early; the
// standard escape is valid everywhere it can legally appear.
js = js.replaceAll('</script', '<\\/script');
html = html.replace(
  new RegExp(`<script type="module"[^>]*${jsFile.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^>]*></script>`),
  '',
);
if (html.includes(jsFile)) throw new Error('script tag not fully removed');

// --- Embed every recorded voice clip as a data URI ---
const manifest = JSON.parse(readFileSync(join(root, 'public', 'voices', 'manifest.json'), 'utf8'));
const voices = {};
for (const clip of manifest.clips) {
  const bytes = readFileSync(join(root, 'public', 'voices', `${clip.hash}.ogg`));
  voices[clip.hash] = `data:audio/ogg;base64,${bytes.toString('base64')}`;
}

// Voices first, then the game module, at the end of the body so the <title>
// stays within the first 8 KB of the file.
html = html.replace(
  '</body>',
  `<script>window.__DCE_EMBEDDED_VOICES=${JSON.stringify(voices)}</script>\n` +
    `<script type="module">${js}</script>\n</body>`,
);

writeFileSync(outPath, html);
const size = (Buffer.byteLength(html) / 1024 / 1024).toFixed(2);
console.log(`${outPath} — ${size} MB, ${manifest.clips.length} voice clips embedded`);
