import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdir, mkdtempDisposable, writeFile, readFile } from 'node:fs/promises';
import { importPlaylist, playlistId, seconds } from '../tools/import.mjs';
import { getCatalog, readJson, validateTags } from '../tools/library.mjs';

const playlist = 'PL0123_abcdEFG890123456';
const key = 'offline_test_credential';
const id = n => 'Test' + String(n).padStart(7,'0');
const ids = Array.from({length:123}, (_,i) => id(i+1));
const tags = { [id(42)]: { name:'La vuelta', artist:'Martina', language:'Español', genres:['Pop','Salsa'], category:'Anime', aliases:['L.V.'] } };

async function setup(t) {
  const folder = await mkdtempDisposable(join(tmpdir(),'otra-mas-'));
  t.after(() => folder.remove());
  const dir = folder.path;
  await writeFile(join(dir,'etiquetas.json'), JSON.stringify(tags));
  return { dir, key, playlist };
}

function youtube(source, opts = {}) {
  const pages = [], batches = [];
  async function request(url,options) {
    assert.equal(url.origin,'https://youtube.googleapis.com');
    assert.equal(url.href.includes(key), false);
    assert.equal(options.headers['X-Goog-Api-Key'],key);
    assert.equal(options.redirect,'error');
    const params = url.searchParams;
    if (url.pathname === '/youtube/v3/playlistItems') {
      assert.equal(params.get('maxResults'),'50');
      assert.equal(params.get('playlistId'),playlist);
      const offset = Number(params.get('pageToken') || 0);
      pages.push(offset);
      if (offset === opts.networkErrorAt) throw new Error(key);
      const items = source.slice(offset,offset+50).map(videoId => ({ contentDetails:{ videoId } }));
      const nextPageToken = offset+50 < source.length ? String(offset+50) : undefined;
      return Response.json({ items, nextPageToken, pageInfo:{ totalResults:source.length + (opts.incomplete ? 1 : 0) } });
    }
    assert.equal(url.pathname,'/youtube/v3/videos');
    const batch = params.get('id').split(',');
    batches.push(batch.length);
    assert.ok(batch.length <= 50);
    const items = batch.filter(video => video !== opts.missing).reverse().map(video => ({
      id: video,
      status: { privacyStatus:video === opts.private ? 'private' : 'public', embeddable:video !== opts.blocked, uploadStatus:'processed' },
      snippet:{ title: video === opts.malformed ? '' : 'Mismo título', channelTitle:'Canal de prueba', thumbnails:{medium:{url:'https://i.ytimg.com/vi/'+video+'/mqdefault.jpg'}} },
      contentDetails:{ duration:'PT3M20S' }
    }));
    return Response.json({ items });
  }
  return { request, pages, batches };
}

test('123 elementos, tres páginas y tres lotes sin duplicar IDs ni confundir versiones',async t => {
  const config = await setup(t);
  const mock = youtube([...ids.slice(0,121),id(1),id(40)], {missing:id(5),private:id(6),blocked:id(7)});
  const stats = await importPlaylist({...config, request:mock.request});
  assert.deepEqual(mock.pages,[0,50,100]);
  assert.deepEqual(mock.batches,[50,50,21]);
  assert.deepEqual(stats,{imported:119,duplicates:2,unavailable:[id(5),id(6)],restricted:[id(7)]});
  const { catalog } = await getCatalog(config.dir);
  assert.equal(catalog.demo,false);
  assert.equal(catalog.songs.find(x=>x.id===id(7)).embeddable,false);
  const untagged = catalog.songs.find(x=>x.id===id(1));
  assert.equal(untagged.channel,'Canal de prueba');
  assert.deepEqual(untagged.genres,[]);
  assert.equal(untagged.artist,'');
  assert.equal(untagged.duration,200);
  for (const secret of [key,playlist,'"codes"',id(6)]) assert.ok(!JSON.stringify(catalog).includes(secret));
});

test('ordena por título visible, artista e ID y numera sin depender del orden de la playlist', async t => {
  const config = await setup(t);
  const run = videos => importPlaylist({...config, request:youtube(videos).request});
  const labels = {
    ...tags,
    [id(1)]: {name:'Ñandú'},
    [id(2)]: {name:'noche'},
    [id(3)]: {name:'Árbol',artist:'Zoe'},
    [id(4)]: {name:'ARBOL',artist:'Ada'},
    [id(5)]: {name:'Tema 10'},
    [id(6)]: {name:'Tema 2'}
  };
  await writeFile(join(config.dir,'etiquetas.json'), JSON.stringify(labels));
  const videos = [1,2,3,4,5,6,7,8,42].map(id);
  await run(videos);
  const before = (await getCatalog(config.dir)).catalog.songs;
  assert.deepEqual(before.map(s=>s.id),[4,3,42,7,8,2,1,6,5].map(id));
  assert.deepEqual(before.map(s=>s.code),['001','002','003','004','005','006','007','008','009']);
  await run(videos.toReversed());
  assert.deepEqual((await getCatalog(config.dir)).catalog.songs,before);
  await run(videos.filter(video=>video!==id(4)));
  const { catalog, meta } = await getCatalog(config.dir);
  assert.deepEqual(meta,labels);
  assert.deepEqual(catalog.songs[1],{...before[2],code:'002'});
  assert.equal(catalog.songs[1].category,'Anime');
  await run(videos);
  assert.deepEqual((await getCatalog(config.dir)).catalog.songs,before);
  labels[id(1)].name = 'Amanecer';
  await writeFile(join(config.dir,'etiquetas.json'),JSON.stringify(labels));
  const edited = (await getCatalog(config.dir)).catalog.songs;
  assert.equal(edited[0].id,id(1));
  assert.equal(edited[0].code,'001');
  assert.equal(edited[1].code,'002');
});

test('la numeración alfabética supera las tres cifras', async t => {
  const config = await setup(t);
  const videos = Array.from({length:1000},(_,i)=>id(i+1));
  await importPlaylist({...config,request:youtube(videos).request});
  const result = await getCatalog(config.dir);
  assert.equal(result.catalog.songs[0].code,'001');
  assert.equal(result.catalog.songs.at(-2).code,'999');
  assert.equal(result.catalog.songs.at(-1).code,'1000');
  assert.deepEqual(result.meta,tags);
});

test('error de red en la segunda página, lista privada, campos inválidos y total incompleto dejan intacto el archivo',async t=>{
  const config = await setup(t);
  const path = join(config.dir,'library.json');
  await importPlaylist({...config,request:youtube(ids).request});
  const good = await readFile(path,'utf8');
  const broken = youtube([...ids].reverse(),{networkErrorAt:50});
  await assert.rejects(importPlaylist({...config,request:broken.request}), error =>
    error.message.includes('conexión') && !error.message.includes(key));
  assert.deepEqual(broken.pages,[0,50]);
  for (const request of [
    youtube(ids,{malformed:id(115)}).request,
    youtube(ids,{incomplete:true}).request,
    youtube([]).request,
    async () => Response.json({error:key},{status:403})
  ]) {
    await assert.rejects(importPlaylist({...config,request}), error => !error.message.includes(key));
    assert.equal(await readFile(path,'utf8'),good);
  }
  await writeFile(path,'{');
  await assert.rejects(getCatalog(config.dir),/formato JSON/);
  await assert.rejects(readJson(path),/JSON/);
});

test('acepta enlaces oficiales e ID y rechaza dominios engañosos, protocolo o ID inválidos',()=>{
  for (const prefix of ['', 'https://www.youtube.com/playlist?list=', 'm.youtube.com/watch?v=xxx&list=', 'https://youtu.be/xxxxxxxxxxx?list=']) {
    assert.equal(playlistId(prefix+playlist),playlist);
  }
  for (const bad of ['ejemplo.com/?list='+playlist, 'https://youtube.com.foo/?list='+playlist, 'https://foo@youtube.com/?list='+playlist,
    'ftp://youtube.com/?list='+playlist, 'https://youtube.com/watch?v=abc', 'a b','PL!','https://www.youtube.com/?list=abc&list='+playlist]) {
    assert.throws(()=>playlistId(bad));
  }
  assert.equal(seconds('P1DT2H3M4S'),93784);
  assert.throws(()=>seconds('PTxx'));
  assert.throws(()=>validateTags({[id(1)]:{genres:'Pop'}}));
  assert.throws(()=>validateTags({[id(1)]:{category:'Pop'}}));
  assert.throws(()=>validateTags({[id(1)]:{private:'no publicar'}}));
});

test('terminal inicial, .env local, enlace recordado, reintento y preparación sin credenciales', async t => {
  const { dir } = await setup(t);
  await mkdir(join(dir,'data'));
  await writeFile(join(dir,'data','etiquetas.json'),JSON.stringify(tags));
  await writeFile(join(dir,'.env'),'YOUTUBE_API_KEY=' + key + '\nYOUTUBE_PLAYLIST_URL=\n');
  await writeFile(join(dir,'mock.mjs'), `
    globalThis.fetch = async (url, config) => {
      if (config.headers['X-Goog-Api-Key'] !== '${key}') throw Error('clave incorrecta');
      if (process.env.SIMULATE_ERROR) throw Error('${key}');
      if (url.pathname.endsWith('playlistItems')) {
        return Response.json({items:[{contentDetails:{videoId:'${id(42)}'}}],pageInfo:{totalResults:1}});
      }
      return Response.json({items:[{
        id:'${id(42)}',status:{privacyStatus:'unlisted',embeddable:true},
        snippet:{title:'Mi canción',channelTitle:'Fuente original'},contentDetails:{duration:'PT2M'}
      }]});
    };
  `);
  const run = (name, input='', flags={}) => {
    const env = {...process.env,...flags};
    delete env.YOUTUBE_API_KEY;
    delete env.YOUTUBE_PLAYLIST_URL;
    const path = fileURLToPath(new URL('../tools/' + name + '.mjs',import.meta.url));
    const child = spawnSync(process.execPath,['--import','./mock.mjs',path],{
      cwd:dir, env, encoding:'utf8', input, timeout:5000
    });
    assert.ok(!(child.stderr+child.stdout).includes(key));
    return child;
  };
  const first = run('import','https://youtu.be/xxxxxxxxxxx?list=' + playlist + '\n');
  assert.equal(first.status,0,first.stderr);
  assert.match(first.stdout,/Pegá el enlace/);
  assert.equal((await readFile(join(dir,'data','playlist.txt'),'utf8')).trim(),playlist);
  const retry = run('import','',{SIMULATE_ERROR:'1'});
  assert.equal(retry.status,1);
  assert.doesNotMatch(retry.stdout,/Pegá el enlace/);
  assert.match(retry.stderr,/No se modificó/);
  await writeFile(join(dir,'.env'),'');
  assert.equal(run('prepare').status,0);
  const file = join(dir,'public','catalogo.json');
  const data = await readFile(file,'utf8');
  assert.equal(JSON.parse(data).songs[0].name,'La vuelta');
  for (const value of [playlist,key,'YOUTUBE_API_KEY']) assert.ok(!data.includes(value));
  await writeFile(join(dir,'data','etiquetas.json'),JSON.stringify({[id(42)]:{name:key}}));
  await writeFile(join(dir,'.env'),'YOUTUBE_API_KEY=' + key);
  assert.notEqual(run('prepare').status,0);
  assert.equal(await readFile(file,'utf8'),data);
});
