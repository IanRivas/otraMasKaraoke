import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { categories } from '../src/library.ts';

export const videoId = /^[\w-]{11}$/;
const record = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const label = x => typeof x === 'string' && !!x.trim();
const tags = x => Array.isArray(x) && x.every(label);

const alphabet = new Intl.Collator('es-AR', { sensitivity: 'base', numeric: true });
const songCode = index => String(index + 1).padStart(3, '0');

function compareSongs(a, b) {
  return alphabet.compare(a.name, b.name) || alphabet.compare(a.artist, b.artist)
    || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export class CatalogError extends Error {}

export function check(ok, message = 'La respuesta de YouTube está incompleta o tiene datos inválidos.') {
  if (!ok) throw new CatalogError(message);
}

export async function readJson(file) {
  let content;
  try {
    content = await readFile(file, 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
  try {
    const value = JSON.parse(content.replace(/^\uFEFF/, ''));
    if (record(value)) return value;
  } catch {}
  throw new CatalogError('Revisá el formato JSON de ' + file + '.');
}

export async function replaceFile(path, contents) {
  const temp = path + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(temp, contents, { flag: 'wx' });
    await rename(temp, path);
  } finally {
    await rm(temp, { force: true });
  }
}

function validVideo(s) {
  return record(s) && typeof s.id === 'string' && videoId.test(s.id)
    && label(s.title) && label(s.channel) && typeof s.embeddable === 'boolean'
    && (s.duration == null || Number.isSafeInteger(s.duration) && s.duration >= 0)
    && (s.thumbnail == null || /^https:\/\/(?:i\d?\.ytimg\.com|img\.youtube\.com)\/[^?#\s]+(?:\?[\w%=&.-]+)?$/.test(s.thumbnail));
}

export function validateLibrary(lib) {
  const msg = 'La biblioteca o la numeración es inválida. Recuperá data/library.json desde una copia válida.';
  check(record(lib?.codes) && Array.isArray(lib.songs) && lib.songs.length && Number.isFinite(Date.parse(lib.updatedAt)), msg);
  const numbers = new Set();
  for (const [id, n] of Object.entries(lib.codes)) {
    check(videoId.test(id) && Number.isSafeInteger(n) && n > 0 && !numbers.has(n), msg);
    numbers.add(n);
  }
  const ids = new Set();
  for (const s of lib.songs) {
    check(validVideo(s) && Object.hasOwn(lib.codes, s.id) && !ids.has(s.id), msg);
    ids.add(s.id);
  }
}

export function validatePublicCatalog(catalog) {
  const msg = 'Falta el catálogo real o es inválido. Prepará public/catalogo.json en tu PC e incluilo en Git.';
  check(catalog?.demo === false && Number.isFinite(Date.parse(catalog.updatedAt))
    && Array.isArray(catalog.songs) && catalog.songs.length > 0
    && Object.keys(catalog).every(k => ['demo', 'updatedAt', 'songs'].includes(k)), msg);
  const fields = new Set(['id', 'title', 'channel', 'thumbnail', 'duration', 'embeddable',
    'code', 'name', 'artist', 'language', 'category', 'genres', 'aliases']);
  const ids = new Set();
  for (const [index, s] of catalog.songs.entries()) {
    check(validVideo(s) && Object.keys(s).every(k => fields.has(k))
      && s.code === songCode(index) && !ids.has(s.id)
      && label(s.name) && typeof s.artist === 'string' && typeof s.language === 'string'
      && tags(s.genres) && tags(s.aliases) && (s.category === undefined || categories.includes(s.category)), msg);
    check(index === 0 || compareSongs(catalog.songs[index - 1], s) < 0,
      'El catálogo está fuera de orden alfabético. Volvé a preparar public/catalogo.json.');
    ids.add(s.id);
  }
}

export function validateTags(all) {
  const msg = `Revisá data/etiquetas.json. Cada ID admite name, artist, language, category (${categories.join(', ')}) y listas genres y aliases.`;
  check(record(all), msg);
  for (const [id, fields] of Object.entries(all)) {
    check((videoId.test(id) || /^demo-\d+$/.test(id)) && record(fields), msg);
    for (const [key, val] of Object.entries(fields)) {
      if (key === 'category') check(categories.includes(val), msg);
      else if (['genres','aliases'].includes(key)) check(tags(val), msg);
      else check(['artist', 'name', 'language'].includes(key) && typeof val === 'string', msg);
    }
  }
}

export async function getCatalog(dir = 'data', forceDemo = false) {
  const library = forceDemo ? null : await readJson(join(dir, 'library.json'));
  const meta = await readJson(join(dir, 'etiquetas.json'));
  validateTags(meta);
  if (!library && !forceDemo) {
    const catalog = await readJson(join(dir, '..', 'public', 'catalogo.json'));
    validatePublicCatalog(catalog);
    return { catalog, meta, fromSnapshot: true };
  }
  let source;
  if (library) {
    validateLibrary(library);
    source = library;
  } else {
    source = await readJson(join(dir, 'demo.json'));
    check(source?.songs?.length, 'Faltan las canciones de demostración.');
  }
  const songs = source.songs.map(raw => {
    const { id, title, channel, thumbnail, duration, embeddable } = raw;
    const t = meta[id] ?? {};
    const clean = items => [...new Set((items ?? []).map(value => value.trim()))];
    const fields = library ? { title, channel, thumbnail, embeddable } : { art: raw.art };
    return {
      id, duration, ...fields,
      name: t.name?.trim() || raw.name || title,
      artist: t.artist?.trim() || raw.artist || '',
      language: t.language?.trim() || raw.language || '',
      category: t.category,
      genres: clean(t.genres ?? raw.genres),
      aliases: clean(t.aliases ?? raw.aliases)
    };
  });
  // El número corresponde a la posición del título visible en el catálogo completo.
  songs.sort(compareSongs);
  songs.forEach((song, index) => { song.code = songCode(index); });
  return { catalog: { demo: !library, updatedAt: source.updatedAt, songs }, meta };
}
