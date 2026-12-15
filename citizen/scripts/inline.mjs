// Turns a built folder into one self-contained index.html (scripts and styles inlined), for a shareable preview page.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] ?? 'dist-preview';
const assets = join(dir, 'assets');
let html = readFileSync(join(dir, 'index.html'), 'utf8');

for (const file of readdirSync(assets)) {
  const body = readFileSync(join(assets, file), 'utf8');
  if (file.endsWith('.css')) {
    html = html.replace(
      new RegExp(`<link rel="stylesheet"[^>]*${file}"[^>]*>`),
      () => `<style>${body}</style>`,
    );
  }
  if (file.endsWith('.js')) {
    html = html.replace(
      new RegExp(`<script type="module"[^>]*${file}"[^>]*></script>`),
      () => `<script type="module">${body.replace(/<\/script/g, '<\\/script')}</script>`,
    );
  }
}
// Links to files that are not inlined would break in a single-file page.
html = html.replace(/<link rel="(manifest|icon|apple-touch-icon)"[^>]*>\s*/g, '');
// A short description for search where the page is hosted.
html = html.replace(
  '</title>',
  '</title>\n    <meta name="claude:search" content="A phone app preview for Accra residents: air quality, drain water and bin levels for a chosen neighbourhood, with alerts and what to do. Tabs for today, explore, alerts and reporting a problem." />',
);
writeFileSync(join(dir, 'index.html'), html);
console.log(`Inlined ${dir}/index.html (${Math.round(html.length / 1024)} KB)`);
