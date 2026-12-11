import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = readFileSync(resolve(__dirname, '../public/sw.js'), 'utf8');

/** Runs public/sw.js's install step against an in-memory cache and returns what it saved. */
async function install(html: string): Promise<string[]> {
  const saved: string[] = [];
  const cache = {
    addAll: async (urls: string[]) => void saved.push(...urls),
    match: async () => ({ text: async () => html }),
  };
  let installed: Promise<unknown> = Promise.resolve();
  const self = {
    addEventListener: (name: string, handler: (e: unknown) => void) => {
      if (name === 'install') handler({ waitUntil: (p: Promise<unknown>) => (installed = p) });
    },
    skipWaiting: () => {},
  };
  new Function('self', 'caches', source)(self, { open: async () => cache });
  await installed;
  return saved;
}

describe('service worker install (#43)', () => {
  it('saves the scripts and styles the page names, so one visit is enough to open offline', async () => {
    const saved = await install(
      '<script type="module" crossorigin src="./assets/index-AbC_1.js"></script>' +
        '<link rel="stylesheet" crossorigin href="./assets/index-xY-2.css">' +
        '<link href="https://fonts.googleapis.com/css2?family=Poppins" rel="stylesheet">',
    );

    expect(saved).toEqual(
      expect.arrayContaining(['./index.html', './assets/index-AbC_1.js', './assets/index-xY-2.css']),
    );
    expect(saved.filter((url) => url.startsWith('http'))).toEqual([]);
  });
});
