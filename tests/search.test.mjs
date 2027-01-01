import test from 'node:test';
import assert from 'node:assert/strict';
import { indexSong, search, timeLabel } from '../src/library.ts';
const tracks = [
  {code:'001', name:'Ruta 42',title:'Título original', aliases:['En la brújula']},
  {code:'042', name:'Amaneció', artist:'Maia & Sol', aliases:['R.O.S.A.']},
  {code:'1000', name:'Mar',aliases:[]}
].map(s=>indexSong({artist:'',genres:[],language:'',...s}));

test('número exacto primero, sin ocultar títulos numéricos',()=>{
  for(const query of ['42','042','#042','00042']) assert.equal(search(tracks,query)[0].code,'042');
  assert.equal(search(tracks,'42')[1].code,'001');
  assert.equal(search(tracks,'1000')[0].code,'1000');
  assert.equal(search(tracks,'42 ruta')[0].code,'001');
});
test('busca por palabras, tildes, alias y títulos originales sin depender del orden',()=>{
  for (const q of ['   sol  AMANECIO,   maia', 'rosa', 'Amaneció', 'SOL---maia']) assert.equal(search(tracks,q)[0].code,'042');
  for(const q of ['BRUJULA', 'orig titulo', 'ruta-42']) assert.equal(search(tracks,q)[0].code,'001');
  assert.equal(search(tracks,'sin resultados').length,0);
  assert.deepEqual(tracks[0].genres,['Sin clasificar']);
  assert.equal(timeLabel(3631),'1:00:31');
});

test('el enlace de YouTube usa solo el ID del video aunque no permita inserción',()=>{
  const song = indexSong({...tracks[1], id:'Fake_42-abc', embeddable:false});
  assert.equal(song.videoUrl,'https://www.youtube.com/watch?v=Fake_42-abc');
});

test('combina la categoría con el género, los alias de una serie y el código',()=>{
  const songs = [
    indexSong({...tracks[0],category:'Anime',genres:['J-rock'],aliases:['Serie Uno','Openings']}),
    indexSong({...tracks[1],category:'Juegos',genres:['Jazz','Funk'],aliases:['Persona 5']})
  ];
  assert.equal(search(songs, 'opening anime')[0].code,'001');
  assert.equal(search(songs, 'juegos 5 jazz persona')[0].code,'042');
  assert.equal(search(songs, '042 funk')[0].classification,'Juegos · Jazz · Funk');
  assert.equal(search(songs, 'anime jazz').length,0);
});
