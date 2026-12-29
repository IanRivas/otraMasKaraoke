import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';

export const videoId = /^[\w-]{11}$/;
const record = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const label = x => typeof x === 'string' && !!x.trim();
const tags = x => Array.isArray(x) && x.every(label);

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
    check(record(s) && videoId.test(s.id) && Object.hasOwn(lib.codes, s.id) && !ids.has(s.id)
      && label(s.title) && label(s.channel) && typeof s.embeddable === 'boolean'
      && (s.duration == null || Number.isSafeInteger(s.duration) && s.duration >= 0)
      && (s.thumbnail == null || /^https:\/\/(?:i\d?\.ytimg\.com|img\.youtube\.com)\/[^?#\s]+(?:\?[\w%=&.-]+)?$/.test(s.thumbnail)), msg);
    ids.add(s.id);
  }
}

export function validateTags(all) {
  const msg = 'Revisá data/etiquetas.json. Cada ID admite name, artist, language y listas genres y aliases.';
  check(record(all), msg);
  for (const [id, fields] of Object.entries(all)) {
    check((videoId.test(id) || /^demo-\d+$/.test(id)) && record(fields), msg);
    for (const [key, val] of Object.entries(fields)) {
      check(['artist', 'name', 'language'].includes(key) ? typeof val === 'string'
        : ['genres', 'aliases'].includes(key) && tags(val), msg);
    }
  }
}

export async function getCatalog(dir = 'data', forceDemo = false) {
  const library = forceDemo ? null : await readJson(join(dir, 'library.json'));
  const meta = await readJson(join(dir, 'etiquetas.json'));
  validateTags(meta);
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
    const fields = library ? {
      title, channel, thumbnail, embeddable, code: String(library.codes[id]).padStart(3, '0')
    } : { art: raw.art, code: raw.code };
    return {
      id, duration, ...fields,
      name: t.name?.trim() || raw.name || title,
      artist: t.artist?.trim() || raw.artist || '',
      language: t.language?.trim() || raw.language || '',
      genres: clean(t.genres ?? raw.genres),
      aliases: clean(t.aliases ?? raw.aliases)
    };
  });
  return { catalog: { demo: !library, updatedAt: source.updatedAt, songs }, meta };
}
