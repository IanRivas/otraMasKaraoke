import { copyFile, mkdir } from 'node:fs/promises';
import { getCatalog, replaceFile, validatePublicCatalog } from './library.mjs';
import { verifySecrets } from './verify.mjs';

const { catalog, fromSnapshot } = await getCatalog('data', process.argv.includes('--demo'));
const json = JSON.stringify(catalog);
await verifySecrets([Buffer.from(json)]);
if (catalog.demo) {
  await mkdir('.generated', { recursive: true });
  await copyFile('data/portadas.jpg', '.generated/portadas.jpg');
  await replaceFile('.generated/catalogo.json', json);
  console.log('DEMO · Canciones ficticias, sin videos.');
} else {
  if (!fromSnapshot) {
    validatePublicCatalog(catalog);
    await mkdir('public', { recursive: true });
    await replaceFile('public/catalogo.json', json);
  }
  console.log('public/catalogo.json · %d canciones · %s', catalog.songs.length, catalog.updatedAt);
}
