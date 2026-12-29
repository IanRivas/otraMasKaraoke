import { readFile, readdir } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import { join } from 'node:path';
import { check, readJson, validatePublicCatalog } from './library.mjs';

export async function verifySecrets(files) {
  let env = {};
  try { env = parseEnv(await readFile('.env', 'utf8')); }
  catch (e) { if (e.code !== 'ENOENT') throw e; }
  const keys = [env.YOUTUBE_API_KEY, process.env.YOUTUBE_API_KEY].filter(Boolean);
  for (const data of files) {
    check(!keys.some(k => data.includes(k)) && !/AIza[\w-]{35}|YOUTUBE_API_KEY|YOUTUBE_PLAYLIST_URL/.test(data.toString()),
      'Se detectó una posible credencial. No publiques la salida.');
  }
}

if (import.meta.main) {
  const root = 'dist/otra-mas/browser';
  const entries = await readdir(root, { withFileTypes: true, recursive: true });
  const names = entries.filter(e => e.isFile()).map(e => e.name);
  const output = join(root, 'catalogo.json');
  const catalog = await readJson(output);
  validatePublicCatalog(catalog);
  check((await readFile(output)).equals(await readFile('public/catalogo.json')),
    'El catálogo compilado no coincide con public/catalogo.json.');
  check(['index.html', 'catalogo.json', '_headers'].every(file => names.includes(file))
    && !names.some(file => /^\.env|^(library\.json|playlist\.txt|etiquetas\.json)|\.map$|\.mjs$/.test(file)),
    'Revisá los archivos de salida antes de publicar.');
  await verifySecrets(await Promise.all(entries.filter(e => e.isFile()).map(e => readFile(join(e.parentPath, e.name)))));
  console.log('Salida estática verificada · %d canciones · %s', catalog.songs.length, root);
}
