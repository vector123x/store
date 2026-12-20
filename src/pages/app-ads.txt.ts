import { readFile } from 'node:fs/promises';

export async function GET() {
  return new Response(await readFile('app-ads.txt'), { headers: { 'Content-Type': 'text/plain' } });
}
