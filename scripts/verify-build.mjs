import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const originals = {
  'app-ads.txt': '3e68fb3013854d6480db04e96038252de7d3ec9d9b9f56f0f3fc9f454ee05ca3',
  'google2242dc9aee0b2b72.html': '58c188b5d0bee30f24c5a0bbabc8c156224e1f300381854fc9d72fbcccb2dcfd'
};

export function verifyBuild(dir) {
  for (const [name, digest] of Object.entries(originals)) {
    const source = readFileSync(new URL('../' + name, import.meta.url));
    const output = readFileSync(new URL(name, dir));
    if (createHash('sha256').update(source).digest('hex') !== digest || !source.equals(output)) {
      throw new Error('Protected file changed: ' + name);
    }
  }
}
