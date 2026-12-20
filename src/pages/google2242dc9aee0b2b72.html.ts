import { readFile } from 'node:fs/promises';

export async function GET() {
  return new Response(await readFile('google2242dc9aee0b2b72.html'), { headers: { 'Content-Type': 'text/html' } });
}
