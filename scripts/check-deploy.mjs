import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';

const branch = process.env.CF_PAGES_BRANCH;
assert.ok(branch === 'preview' || branch === 'main', 'Unexpected branch');
const preview = branch === 'preview';
const site = preview ? 'https://preview.vector123-store-live.pages.dev' : 'https://store.vector123.com';

async function check(path, file) {
  const url = site + path;
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(10000) });
  assert.equal(response.status, 200, url);
  if (path.endsWith('/')) {
    assert.equal(/noindex/i.test(response.headers.get('x-robots-tag') ?? ''), preview, url);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.ok(bytes.equals(readFileSync(file)), 'Unexpected content at ' + url);
}

// The branch alias and custom domain can still serve the previous deployment during propagation.
const deadline = Date.now() + 90000;
for (;;) {
  try {
    await Promise.all([
      check('/', 'dist/index.html'),
      check('/zh-cn/', 'dist/zh-cn/index.html'),
      check('/sitemap-index.xml', 'dist/sitemap-index.xml'),
      check('/app-ads.txt', 'app-ads.txt'),
      check('/google2242dc9aee0b2b72.html', 'google2242dc9aee0b2b72.html'),
    ]);
    console.log('Verified ' + site);
    break;
  } catch (error) {
    if (Date.now() >= deadline) throw error;
    console.warn(error.message);
    await delay(5000);
  }
}
