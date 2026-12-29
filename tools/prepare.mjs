import { copyFile, mkdir, rm } from 'node:fs/promises';
import { getCatalog, replaceFile } from './library.mjs';
import { verifySecrets } from './verify.mjs';

const { catalog } = await getCatalog('data', process.argv.includes('--demo'));
const json = JSON.stringify(catalog);
await verifySecrets([Buffer.from(json)]);
await mkdir('.generated', { recursive: true });
if (catalog.demo) {
  await copyFile('data/portadas.jpg', '.generated/portadas.jpg');
} else {
  await rm('.generated/portadas.jpg', { force: true });
}
await replaceFile('.generated/catalogo.json', json);
console.log(catalog.demo ? 'DEMO · Canciones ficticias, sin videos.' : 'Catálogo de YouTube preparado.');
