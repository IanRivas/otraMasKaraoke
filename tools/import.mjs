import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { CatalogError, check, readJson, replaceFile, validateLibrary, validateTags, videoId } from './library.mjs';

const hosts = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be']);
const playlistPattern = /^[A-Za-z0-9_-]{10,100}$/;
export function playlistId(input) {
  let id = input.trim();
  if (!playlistPattern.test(id)) {
    let url;
    try {
      url = new URL(/^https?:\/\//i.test(id) ? id : 'https://' + id);
    } catch {
      throw new CatalogError('Pegá un enlace de YouTube o un ID de playlist válido.');
    }
    check(hosts.has(url.hostname) && !url.username && !url.password && !url.port
      && url.searchParams.getAll('list').length === 1, 'Usá un enlace de YouTube con un único parámetro list.');
    id = url.searchParams.get('list');
  }
  check(playlistPattern.test(id), 'El ID de la playlist no es válido.');
  return id;
}

export function seconds(value) {
  if (value === undefined) return undefined;
  const parts = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(value);
  check(parts && parts.slice(1).some(Boolean));
  const [, d = 0, h = 0, m = 0, s = 0] = parts;
  return Number(d) * 86400 + Number(h) * 3600 + Number(m) * 60 + Number(s);
}

export async function importPlaylist({ key, playlist, dir = 'data', request = fetch }) {
  const list = playlistId(playlist);
  check(key?.trim(), 'Falta YOUTUBE_API_KEY. Configurala en el archivo .env local.');
  const path = join(dir, 'library.json');
  const current = await readJson(path);
  if (current) validateLibrary(current);
  validateTags(await readJson(join(dir, 'etiquetas.json')));

  async function api(method, params) {
    const url = new URL('https://youtube.googleapis.com/youtube/v3/' + method);
    url.search = new URLSearchParams(params).toString();
    let response;
    try {
      response = await request(url, {
        headers: { 'X-Goog-Api-Key': key }, signal: AbortSignal.timeout(25000), redirect: 'error'
      });
    } catch {
      throw new CatalogError('Falló la conexión con YouTube. Revisá tu conexión y volvé a intentar.');
    }
    check(response.ok, response.status === 404 || response.status === 403
      ? 'No se pudo consultar la lista. Si es privada, cambiala a pública o no listada. Revisá también el ID, la clave y la cuota.'
      : 'YouTube rechazó la solicitud. Revisá la clave y que YouTube Data API v3 esté habilitada.');
    let data;
    try {
      data = await response.json();
    } catch {
      throw new CatalogError('No se pudo leer la respuesta de YouTube.');
    }
    check(Array.isArray(data?.items) && data.items.length <= 50 && !data.error);
    return data;
  }

  const ids = new Set();
  const tokens = new Set();
  let pageToken, total, count = 0;
  do {
    const page = await api('playlistItems', {
      part: 'contentDetails', playlistId: list, maxResults: '50',
      fields: 'items(contentDetails/videoId),nextPageToken,pageInfo/totalResults',
      ...(pageToken && { pageToken })
    });
    if (page.pageInfo) {
      total ??= page.pageInfo.totalResults;
      check(Number.isSafeInteger(total) && page.pageInfo.totalResults === total);
    }
    for (const item of page.items) {
      const id = item?.contentDetails?.videoId;
      check(typeof id === 'string' && videoId.test(id));
      ids.add(id);
      count++;
    }
    pageToken = page.nextPageToken;
    if (pageToken !== undefined) {
      check(typeof pageToken === 'string' && pageToken && !tokens.has(pageToken) && page.items.length);
      tokens.add(pageToken);
    }
  } while (pageToken);
  check(total === undefined || count === total, 'La playlist cambió o quedó incompleta. Intentá de nuevo.');
  check(count, 'La playlist está vacía. Usá una lista pública o no listada con videos disponibles.');

  const songs = [], unavailable = [], restricted = [];
  const unique = [...ids];
  for (let start = 0; start < unique.length; start += 50) {
    const batch = unique.slice(start, start + 50);
    const data = await api('videos', {
      part: 'snippet,contentDetails,status', id: batch.join(','),
      fields: 'items(id,snippet(title,channelTitle,thumbnails),contentDetails/duration,status(embeddable,privacyStatus,uploadStatus))'
    });
    const details = new Map();
    for (const v of data.items) {
      check(batch.includes(v?.id) && v.status && !details.has(v.id));
      details.set(v.id, v);
    }
    for (const id of batch) {
      const v = details.get(id);
      if (!v || v.status.privacyStatus === 'private' || ['deleted','failed','rejected'].includes(v.status.uploadStatus)) {
        unavailable.push(id);
        continue;
      }
      check(['public', 'unlisted'].includes(v.status.privacyStatus) && v.snippet && v.contentDetails);
      const { title, channelTitle: channel, thumbnails } = v.snippet;
      const thumbnail = (thumbnails?.medium ?? thumbnails?.high ?? thumbnails?.default)?.url;
      const embeddable = v.status.embeddable;
      if (!embeddable) restricted.push(id);
      songs.push({ id, title, channel, thumbnail, duration: seconds(v.contentDetails.duration), embeddable });
    }
  }
  check(songs.length, 'No hay videos disponibles. Usá una lista pública o no listada. IDs omitidos: ' + unavailable.join(', '));

  // Conservar el historial privado de importación. getCatalog asigna los números públicos.
  const codes = { ...current?.codes };
  let last = Object.values(codes).reduce((a, b) => Math.max(a, b), 0);
  for (const { id } of songs) {
    if (!Object.hasOwn(codes, id)) codes[id] = ++last;
  }
  const library = { updatedAt: new Date().toISOString(), codes, songs };
  validateLibrary(library);
  const json = JSON.stringify(library, null, 2);
  check(!json.includes(key), 'La importación contiene un dato sensible.');
  await replaceFile(path, json + '\n');
  return { imported: songs.length, duplicates: count - ids.size, unavailable, restricted };
}

async function main() {
  try { process.loadEnvFile(); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const file = 'data/playlist.txt';
  let input = process.env.YOUTUBE_PLAYLIST_URL?.trim();
  if (!input) {
    try { input = (await readFile(file, 'utf8')).trim(); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  }
  if (!input) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    try { input = await rl.question('Pegá el enlace o el ID de tu playlist de YouTube: '); }
    finally { rl.close(); }
  }
  const playlist = playlistId(input);
  const key = process.env.YOUTUBE_API_KEY?.trim();
  check(playlist !== key, 'El ID de la playlist no es válido.');
  await replaceFile(file, playlist + '\n');
  const stats = await importPlaylist({ key, playlist });
  console.log('Importados: %d · Repetidos: %d', stats.imported, stats.duplicates);
  console.log('No disponibles (omitidos):', stats.unavailable.join(', ') || 'ninguno');
  console.log('Solo en YouTube (sin inserción):', stats.restricted.join(', ') || 'ninguno');
}

if (import.meta.main) {
  main().catch(err => {
    const msg = err instanceof CatalogError ? err.message : 'Revisá los archivos locales y sus permisos.';
    const key = process.env.YOUTUBE_API_KEY?.trim();
    console.error(key ? msg.replaceAll(key, '[oculto]') : msg);
    console.error('No se modificó el catálogo.');
    process.exitCode = 1;
  });
}
