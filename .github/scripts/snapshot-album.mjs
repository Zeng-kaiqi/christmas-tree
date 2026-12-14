import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const api = 'https://christmas-tree-album-zkq.biggrove64.chatgpt.site/photos';
const site = 'https://zeng-kaiqi.github.io/christmas-tree/';
const mediaExtensions = new Map([['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/webp', 'webp']]);
const validId = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;
const destination = process.argv[2];
if (!destination) throw new Error('Pass the static site output directory.');

async function request(url) {
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`HTTP ${response.status} while building the shared album`);
  return response;
}

async function deployOutput(value) {
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `deploy=${value}\n`);
}

const { photos } = await (await request(api)).json();
if (!Array.isArray(photos) || photos.some(({ id }) => typeof id !== 'string' || !validId.test(id))) {
  throw new Error('Invalid shared album manifest');
}

if (process.env.GITHUB_EVENT_NAME === 'schedule') {
  const current = await request(new URL('shared-album/index.json', site)).then(response => response.json()).catch(() => null);
  if (current?.photos?.map(photo => photo.id).join(',') === photos.map(photo => photo.id).join(',')) {
    await deployOutput(false);
    process.exit(0);
  }
}

const album = join(destination, 'shared-album');
await mkdir(album, { recursive: true });
const snapshot = [];
for (let index = 0; index < photos.length; index += 6) {
  const entries = await Promise.all(photos.slice(index, index + 6).map(async ({ id }) => {
    const response = await request(`${api}/${id}`);
    const extension = mediaExtensions.get(response.headers.get('Content-Type')?.split(';')[0]);
    if (!extension) throw new Error('Unsupported image in the shared album');
    await writeFile(join(album, `${id}.${extension}`), Buffer.from(await response.arrayBuffer()));
    return { id, extension };
  }));
  snapshot.push(...entries);
}
await writeFile(join(album, 'index.json'), JSON.stringify({ photos: snapshot }));
await deployOutput(true);
console.log(`Prepared ${snapshot.length} shared photo(s) for the same-origin fallback.`);
