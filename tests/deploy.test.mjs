import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtempDisposable, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getCatalog, validatePublicCatalog } from '../tools/library.mjs';

const song = {
  id: 'Test0000042', code: '001', title: 'Canción original', channel: 'Canal',
  name: 'Mi canción', artist: 'Artista', language: 'Español', genres: ['Pop'],
  category: 'Anime', aliases: ['Tema'], embeddable: true
};
const catalog = { demo: false, updatedAt: '2026-12-29T12:00:00.000Z', songs: [song] };

test('la publicación exige un catálogo real en orden alfabético con códigos consecutivos', () => {
  validatePublicCatalog(catalog);
  const next = {...song, id:'Test0000043', name:'Otra canción', code:'002'};
  validatePublicCatalog({...catalog, songs:[song,next]});
  assert.throws(() => validatePublicCatalog({...catalog, songs:[song,{...next,name:'Antes'}]}), /orden alfabético/);
  for (const invalid of [
    null, { ...catalog, demo:true }, { ...catalog, songs:[] }, { ...catalog, codes:{} },
    { ...catalog, songs:[{...song, playlistId:'privado'}] },
    { ...catalog, songs:[song, {...next, code:'003'}] },
    { ...catalog, songs:[song, {...next, id:song.id}] },
    { ...catalog, songs:[song, {...song, id:'Test0000043'}] }
  ]) assert.throws(() => validatePublicCatalog(invalid), /catálogo real/);
});

test('una copia de Git usa el archivo público intacto y la demo queda aislada', async t => {
  const folder = await mkdtempDisposable(join(tmpdir(), 'otra-mas-deploy-'));
  t.after(() => folder.remove());
  const root = folder.path;
  const run = (script, ...args) => {
    const env = {...process.env};
    delete env.YOUTUBE_API_KEY;
    delete env.YOUTUBE_PLAYLIST_URL;
    const cli = fileURLToPath(new URL('../tools/' + script + '.mjs', import.meta.url));
    return spawnSync(process.execPath, [cli,...args], { cwd:root, env, encoding:'utf8', timeout:5000 });
  };
  const data = join(root,'data');
  const file = join(root,'public','catalogo.json');
  await mkdir(data);
  await mkdir(join(root,'public'));
  await writeFile(join(data,'etiquetas.json'),'{}');
  await writeFile(join(data,'demo.json'),JSON.stringify({ songs:[{id:'demo-1',name:'Ficticia',code:'001'}] }));
  await writeFile(join(data,'portadas.jpg'),'portadas de prueba');
  assert.notEqual(run('prepare').status,0);
  const json = JSON.stringify(catalog,null,2) + '\n';
  await writeFile(file,json);
  assert.equal(run('prepare').status,0);
  assert.deepEqual((await getCatalog(data)).catalog,catalog);
  assert.equal(run('prepare','--demo').status,0);
  assert.equal(JSON.parse(await readFile(join(root,'.generated','catalogo.json'),'utf8')).demo,true);
  assert.equal(await readFile(file,'utf8'),json);

  const output = join(root,'dist','otra-mas','browser');
  await mkdir(output,{recursive:true});
  for (const name of ['index.html','_headers']) await writeFile(join(output,name),'');
  const published = join(output,'catalogo.json');
  await writeFile(published,json);
  assert.equal(run('verify').status,0);
  await writeFile(published,JSON.stringify({...catalog,updatedAt:'2025-12-31T00:00:00Z'}));
  assert.notEqual(run('verify').status,0);
  await writeFile(published,JSON.stringify({...catalog,demo:true}));
  assert.notEqual(run('verify').status,0);
});
