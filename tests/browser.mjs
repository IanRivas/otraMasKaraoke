import assert from 'node:assert/strict';
import { readFile, mkdtempDisposable, copyFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { preview } from './preview.mjs';
import { editor } from '../tools/editor.mjs';
import { getCatalog } from '../tools/library.mjs';

const simulated = {
  demo:false,
  updatedAt:'2026-12-20T12:00:00Z',
  songs:Array.from({length:43}, (_,i) => ({
    id:'Fake' + String(i).padStart(7,'0'),
    code:i === 42 ? '1000' : String(i+1).padStart(3,'0'),
    title:'Título original ' + i + ' (versión en vivo con letra) · Karaoke',
    name:i === 42 ? 'Un nombre bastante largo para probar la tarjeta' : 'Tema ' + (i+1),
    artist:'Artista de ejemplo',
    channel:'Canal de la prueba',
    genres:i === 1 ? [] : ['Rock nacional','Indie'],
    category:i === 1 || i === 2 ? 'Anime' : i === 3 ? 'Juegos' : i === 4 ? 'Disney' : undefined,
    language:'Español',
    duration:180,
    aliases:i === 4 ? ['Pixar'] : ['otro alias'],
    thumbnail:i === 41 ? '/portadas.jpg' : undefined,
    embeddable:i !== 0
  }))
};
const iframeAPI = `
  window.starts = [];
  window.destroyed = 0;
  window.YT = {
    PlayerState:{ ENDED:0, PLAYING:1, PAUSED:2, BUFFERING:3, CUED:5 },
    Player:class {
      constructor(target, options) {
        window.starts.push({ id:options.videoId, params:options.playerVars });
        this.frame = document.createElement('iframe');
        this.frame.title = 'Simulación local';
        target.replaceWith(this.frame);
        window.playerEvents = options.events;
        queueMicrotask(() => options.events.onReady());
      }
      destroy(){ this.frame.remove(); window.destroyed++; }
    }
  };
  window.onYouTubeIframeAPIReady();
`;

const { browser, url, close } = await preview();
async function checkVideoTab(page, link, id) {
  const source = page.url();
  const dialogOpen = await page.locator('dialog').isVisible();
  const [tab] = await Promise.all([page.waitForEvent('popup'),link.click()]);
  try {
    await tab.waitForLoadState('domcontentloaded');
    assert.equal(tab.url(),'https://www.youtube.com/watch?v=' + id);
    assert.equal(await tab.evaluate(()=>window.opener === null),true);
    assert.equal(page.url(),source);
    assert.equal(await page.locator('dialog').isVisible(),dialogOpen);
  } finally {
    await tab.close();
  }
}

const errors = [];
const frameRequests = [];
const temp = await mkdtempDisposable(join(tmpdir(),'otra-mas-ui-'));
let localEditor;
try {
  const phone = await browser.newPage({ viewport:{width:390,height:844}, isMobile:true, hasTouch:true });
  const tv = await browser.newPage({ viewport:{width:1920,height:1080} });
  const { catalog } = await getCatalog('data',true);
  let library = catalog;
  let failNext = false;
  for (const page of [phone,tv]) {
    page.setDefaultTimeout(5000);
    await page.clock.install();
    // La primera navegación de una pestaña nueva se intercepta en el contexto.
    await page.context().route('https://www.youtube.com/watch**', route =>
      route.fulfill({contentType:'text/html',body:'<title>Video de prueba</title>'}));
    page.on('pageerror', error=>errors.push(error.message));
    await page.addInitScript(() => {
      Object.defineProperty(navigator,'clipboard',{ value:{writeText:async text=> {
        if (window.blockClipboard) throw new Error('denied');
        window.clipboardValue = text;
      }} });
    });
    await page.route('**/*', async route => {
      const target = new URL(route.request().url());
      if (target.href === 'https://www.youtube.com/iframe_api') {
        frameRequests.push(page);
        return route.fulfill({contentType:'text/javascript',body:iframeAPI});
      }
      if (target.hostname !== '127.0.0.1') {
        errors.push('Solicitud externa inesperada a ' + target.hostname);
        return route.abort();
      }
      if (target.pathname === '/catalogo.json') {
        if (failNext) {
          failNext = false;
          return route.fulfill({status:503});
        }
        return route.fulfill({json:library});
      }
      if (target.pathname === '/portadas.jpg') return route.fulfill({path:'data/portadas.jpg'});
      return route.continue();
    });
  }
  const code = (page,n) => page.locator('[data-code="' + n + '"]');
  const title = (page,n) => code(page,n).locator('strong').innerText();
  const noOverflow = async page => assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  const open = async (page,path) => {
    await page.goto(url + path);
    await page.waitForSelector('article');
    await page.evaluate(()=>document.fonts.ready);
    await noOverflow(page);
  };
  const home = url + '/';
  await Promise.all([open(phone,'/?privado=uno'),open(tv,'/')]);
  assert.equal(tv.url(),home);
  for (const page of [phone,tv]) {
    assert.equal(await page.locator('.brand').evaluate(link=>link.href),home);
    assert.equal(await page.locator('header nav').count(),0);
    assert.equal(await page.locator('.tracks:not(.rows)').count(),1);
  }
  for (const page of [phone,tv]) {
    assert.equal(await title(page,'001'),'A contraluz');
    assert.equal(await title(page,'013'),'Olas de diciembre');
    assert.equal(await title(page,'020'),'Zamba del regreso');
  }
  await phone.locator('.search input').fill('#013');
  await code(phone,'013').locator('.favorite').click();
  await phone.locator('.fav-filter').click();
  assert.equal(await phone.locator('article').count(),1);
  assert.equal(await tv.locator('article').count(),20);
  assert.equal(await tv.locator('.search input').inputValue(),'');
  assert.equal(await code(tv,'013').locator('.favorite').getAttribute('aria-pressed'),'false');
  assert.equal(await phone.locator('.copy').count(),0);
  await phone.locator('.share').click();
  assert.equal(await phone.evaluate(()=>window.clipboardValue),home);
  await phone.evaluate(()=>window.blockClipboard=true);
  await phone.locator('.share').click();
  assert.equal(await phone.locator('dialog input').inputValue(),home);
  await phone.locator('.dismiss').click();
  await phone.reload();
  await phone.locator('.fav-filter').click();
  await phone.waitForFunction(()=>document.querySelectorAll('article').length===1);
  assert.equal(await phone.locator('article').getAttribute('data-code'),'013');
  await phone.getByText('Limpiar filtros').click();
  await phone.locator('select').selectOption('Inglés');
  await phone.waitForFunction(()=>document.querySelectorAll('article').length===3);
  assert.equal(await phone.locator('article').count(),3);
  await phone.getByText('Limpiar filtros').click();
  await phone.getByRole('button',{name:'Pop',exact:true}).click();
  await phone.locator('.surprise').click();
  await phone.locator('dialog .detail-title').waitFor();
  assert.match(await phone.locator('dialog').innerText(),/Pop · Español/);
  await phone.locator('.dismiss').click();
  await tv.locator('.search input').fill('13');
  await code(tv,'013').locator('.track').click();
  await tv.locator('dialog .detail-title').waitFor();
  assert.match(await tv.locator('dialog').innerText(),/no tiene video/);
  await tv.keyboard.press('Escape');
  assert.equal(frameRequests.length,0);
  console.log('✓ Demo, dos dispositivos independientes, favoritos, filtros, copias, fallback y sugerencia');

  library = simulated;
  await Promise.all([open(tv,'/?test=1#/tv'),open(phone,'/#/catalogo')]);
  assert.equal(tv.url(),home+'?test=1');
  assert.equal(phone.url(),home);
  await phone.evaluate(()=>location.hash = '/tv');
  await phone.waitForURL(home);
  for (const page of [phone,tv]) {
    assert.equal(await code(page,'042').locator('.track').getAttribute('aria-label'),'Reproducir 042 Tema 42');
  }
  const chip = (page, name) => page.getByRole('button',{name,exact:true});
  await chip(phone,'Anime').click();
  await phone.waitForFunction(()=>document.querySelectorAll('article').length===2);
  await chip(phone,'Indie').click();
  await phone.waitForFunction(()=>document.querySelectorAll('article').length===1);
  assert.equal(await phone.locator('article').getAttribute('data-code'),'003');
  assert.match(await phone.locator('article .genre').innerText(),/Anime · Rock nacional · Indie/);
  await phone.getByText('Limpiar filtros').click();
  await phone.waitForFunction(()=>document.querySelectorAll('article').length===43);
  await chip(phone,'Disney').click();
  await phone.waitForFunction(()=>document.querySelectorAll('article').length===1);
  assert.equal(await phone.locator('article').getAttribute('data-code'),'005');
  await phone.locator('.search input').fill('pixar');
  await chip(phone,'Indie').click();
  assert.match(await phone.locator('article .genre').innerText(),/Disney · Rock nacional · Indie/);
  await phone.getByText('Limpiar filtros').click();
  await phone.waitForFunction(()=>document.querySelectorAll('article').length===43);
  await chip(tv,'Juegos').click();
  await tv.waitForFunction(()=>document.querySelectorAll('article').length===1);
  assert.equal(await tv.locator('article').getAttribute('data-code'),'004');
  await chip(tv,'Todos').click();
  await tv.waitForFunction(()=>document.querySelectorAll('article').length===43);
  console.log('✓ Anime, Juegos y Disney, combinación con género, búsqueda y limpieza de filtros en celular y TV');
  await phone.getByRole('button',{name:'Ver lista'}).click();
  await phone.locator('.tracks.rows').waitFor();
  for (const [page,number,id] of [[tv,'001','Fake0000000'],[phone,'042','Fake0000041']]) {
    const card = code(page,number);
    await card.getByRole('button',{name:/Copiar enlace de YouTube/}).click();
    await page.getByText('Enlace de YouTube copiado').waitFor();
    assert.equal(await page.evaluate(()=>window.clipboardValue),'https://www.youtube.com/watch?v='+id);
    assert.equal(await page.locator('dialog').isVisible(),false);
  }
  await phone.evaluate(()=>window.blockClipboard=true);
  await code(phone,'001').locator('.copy').click();
  assert.equal(await phone.locator('dialog input').inputValue(),'https://www.youtube.com/watch?v=Fake0000000');
  await phone.locator('.dismiss').click();
  await phone.evaluate(()=>window.blockClipboard=false);
  console.log('✓ Enlace de YouTube en cuadrícula, lista y copia manual, incluso con inserción deshabilitada');
  await code(phone,'1000').scrollIntoViewIfNeeded();
  await noOverflow(phone);
  assert.ok(await code(phone,'1000').evaluate(article => {
    const code = article.querySelector('.code');
    return code.scrollWidth <= code.clientWidth && code.getBoundingClientRect().right <= article.querySelector('.cover').getBoundingClientRect().left;
  }));
  await phone.screenshot({path:'test-results/long-mobile.png'});
  await phone.locator('.search input').fill('#001');
  await checkVideoTab(phone,code(phone,'001').locator('.track strong'),'Fake0000000');
  assert.equal(await phone.locator('.search input').inputValue(),'#001');
  assert.equal(await phone.locator('dialog[open], om-player').count(),0);
  await phone.locator('.surprise').click();
  await phone.locator('dialog .detail-title').waitFor();
  await checkVideoTab(phone,phone.getByRole('link',{name:'Abrir en YouTube',exact:true}),'Fake0000000');
  assert.equal(await phone.locator('om-player').count(),0);
  await phone.locator('.dismiss').click();
  await phone.locator('.search input').fill('#042');
  await phone.locator('.surprise').click();
  await phone.locator('dialog .original').waitFor();
  assert.match(await phone.locator('dialog').innerText(),/Título original 41/);
  await checkVideoTab(phone,phone.locator('dialog .original'),'Fake0000041');
  await phone.mouse.click(3,3);
  await phone.locator('dialog').waitFor({state:'hidden'});
  await tv.screenshot({path:'test-results/imported.png'});
  assert.equal(await title(phone,'042'),await title(tv,'042'));
  await code(tv,'042').locator('.favorite').click();
  await tv.locator('.surprise').click();
  await tv.locator('dialog .detail-title').waitFor();
  assert.equal(await tv.locator('iframe').count(),0);
  await tv.locator('.dismiss').click();
  await checkVideoTab(tv,code(tv,'001').locator('.track .play'),'Fake0000000');
  assert.equal(await tv.locator('dialog[open], om-player').count(),0);
  assert.equal(frameRequests.length,0);
  console.log('✓ Las canciones restringidas abren YouTube en otra pestaña desde la cuadrícula, la lista y la sugerencia sin cargar el reproductor');

  await tv.getByRole('button',{name:'Rock nacional',exact:true}).click();
  await tv.locator('.search input').fill('tema');
  const track = code(tv,'042').locator('.track');
  await track.scrollIntoViewIfNeeded();
  await track.focus();
  const y = await tv.evaluate(()=>window.scrollY);
  assert.ok(y>0);
  await track.click();
  await tv.waitForSelector('iframe');
  const rect = await tv.locator('iframe').boundingBox();
  assert.ok(Math.abs(rect.width/rect.height - 16/9) < 0.001);
  const starts = await tv.evaluate(()=>window.starts);
  assert.deepEqual(starts,[{id:'Fake0000041',params:{autoplay:1,controls:1,fs:1,playsinline:1,origin:url}}]);
  await tv.evaluate(()=>window.playerEvents.onAutoplayBlocked());
  await tv.getByText('Tocá Play en el video para empezar.').waitFor();
  const changeState = (page,data) => page.evaluate(data=>window.playerEvents.onStateChange({data}),data);
  const waitForControls = (page,visible) => page.waitForFunction(visible=>{
    const controls = document.querySelectorAll('.player-heading .control');
    return controls.length === 2 && [...controls].every(el=>getComputedStyle(el).opacity === (visible ? '1' : '0'));
  },visible);
  await tv.clock.fastForward(4500);
  await waitForControls(tv,true);
  assert.equal(await tv.locator('.equalizer').count(),0);
  await changeState(tv,1);
  await tv.getByText('Sonando ahora').waitFor();
  assert.equal(await tv.locator('.ambience img').getAttribute('src'),'/portadas.jpg');
  assert.equal(await tv.locator('.equalizer i').first().evaluate(el=>getComputedStyle(el).animationName),'meter');
  assert.equal(await tv.locator('.ambience').evaluate(el=>getComputedStyle(el,'::before').animationPlayState),'running');
  await tv.clock.fastForward(4100);
  await waitForControls(tv,false);
  assert.deepEqual(await tv.locator('iframe').boundingBox(),rect);
  await tv.mouse.move(10,10);
  await waitForControls(tv,true);
  await tv.clock.fastForward(4100);
  await waitForControls(tv,false);
  await tv.keyboard.press('ArrowRight');
  await waitForControls(tv,true);
  await changeState(tv,2);
  await tv.getByText('En pausa').waitFor();
  await tv.clock.fastForward(4500);
  await waitForControls(tv,true);
  assert.equal(await tv.locator('.equalizer').count(),0);
  assert.equal(await tv.locator('.ambience').evaluate(el=>getComputedStyle(el,'::after').animationPlayState),'paused');
  await changeState(tv,3);
  await tv.getByText('Cargando video…').waitFor();
  await changeState(tv,1);
  await tv.getByText('Sonando ahora').waitFor();
  console.log('✓ Luces, ecualizador, pausa y controles con mouse y teclado sin desplazar el video');
  await tv.evaluate(()=>window.playerEvents.onStateChange({data:0}));
  await tv.waitForSelector('dialog',{state:'hidden'});
  await tv.waitForTimeout(200);
  assert.equal(await tv.locator('iframe').count(),0);
  assert.deepEqual(await tv.evaluate(()=>[window.destroyed,window.starts.length,window.scrollY]),[1,1,y]);
  assert.equal(await tv.locator('.search input').inputValue(),'tema');
  assert.equal(await tv.locator('.chips [aria-pressed="true"]').innerText(),'Rock nacional');
  assert.equal(await track.evaluate(e=>e===document.activeElement),true);
  await tv.keyboard.press('/');
  assert.equal(await tv.locator('.search input').evaluate(e=>e===document.activeElement && e.selectionEnd-e.selectionStart===4),true);
  await tv.keyboard.type('042');
  for (const [data,reason] of [[150,/no permite/],[101,/no permite/],[153,/identificar el sitio/],[100,/privado/],[5,/navegador/]]) {
    await track.click();
    await tv.waitForSelector('iframe');
    if (data === 150) {
      await changeState(tv,1);
      await tv.clock.fastForward(4100);
      await waitForControls(tv,false);
    }
    await tv.evaluate(code=>window.playerEvents.onError({data:code}),data);
    const alert = tv.locator('.unavailable');
    await alert.waitFor();
    await waitForControls(tv,true);
    assert.equal(await tv.locator('.equalizer').count(),0);
    assert.match(await alert.innerText(),new RegExp('Error ' + data + ' de YouTube'));
    assert.match(await alert.innerText(),reason);
    if (data === 150) await checkVideoTab(tv,tv.getByRole('link',{name:'Abrir en YouTube',exact:true}),'Fake0000041');
    if ([150,101,153].includes(data)) {
      assert.equal(await alert.locator('a').getAttribute('href'),home.replace('127.0.0.1','localhost'));
    } else assert.equal(await alert.locator('a').count(),0);
    await tv.getByText('Volver a las canciones').click();
    await tv.waitForSelector('om-player',{state:'detached'});
  }
  await track.click();
  await tv.waitForSelector('iframe');
  await tv.getByText('Volver a las canciones').click();
  await tv.waitForSelector('iframe',{state:'detached'});
  assert.equal(await tv.locator('iframe').count(),0);
  assert.equal(frameRequests.length,1);
  assert.equal(frameRequests[0],tv);
  await code(phone,'042').locator('.track').click();
  await phone.waitForSelector('iframe');
  assert.equal(await phone.evaluate(()=>window.starts[0].id),'Fake0000041');
  await phone.emulateMedia({reducedMotion:'reduce'});
  await changeState(phone,1);
  await phone.getByText('Sonando ahora').waitFor();
  assert.equal(await phone.locator('.equalizer i').first().evaluate(el=>getComputedStyle(el).animationName),'none');
  assert.equal(await phone.locator('.ambience').evaluate(el=>getComputedStyle(el,'::before').animationName),'none');
  await phone.clock.fastForward(4100);
  await waitForControls(phone,false);
  await phone.touchscreen.tap(12,120);
  await waitForControls(phone,true);
  await noOverflow(phone);
  console.log('✓ Controles táctiles y preferencia de movimiento reducido');
  await phone.getByText('Volver a las canciones').click();
  await phone.waitForSelector('dialog',{state:'hidden'});
  assert.equal(frameRequests.length,2);
  assert.equal(frameRequests[1],phone);
  console.log('✓ El karaoke abre en la raíz, limpia las rutas anteriores y permite reproducir en cuadrícula y lista');
  console.log('✓ YouTube abre el video correcto en una pestaña nueva desde la ficha y el error 150');
  console.log('✓ Player simulado, error de inserción, bloqueo de inicio, ENDED sin avance, foco, scroll, tecla / y salida manual');

  failNext = true;
  await phone.reload();
  await phone.getByText('No se pudo cargar el catálogo').waitFor();
  assert.equal(await phone.locator('article').count(),0);
  await phone.getByText('Volver a intentar').click();
  await code(phone,'042').waitFor();
  assert.equal(await title(phone,'042'),'Tema 42');
  assert.equal(await phone.locator('.demo').count(),0);
  console.log('✓ Una falla de carga permite reintentar sin cambiar a la demo');

  await copyFile('data/demo.json',join(temp.path,'demo.json'));
  await writeFile(join(temp.path,'etiquetas.json'),JSON.stringify({'demo-2':{artist:'Lola Vega',aliases:['lv']}}));
  localEditor = await editor(0,temp.path,true);
  await tv.goto('http://127.0.0.1:'+localEditor.address().port);
  assert.equal(await tv.locator('#category option[value="Disney"]').count(),1);
  assert.equal(await tv.locator('#categoryFilter option[value="Disney"]').count(),1);
  await tv.locator('#query').fill('Lola');
  await tv.locator('#all').click();
  await tv.locator('#category').selectOption('Juegos');
  await tv.locator('#assign').click();
  await tv.locator('#query').fill('');
  await tv.locator('#categoryFilter').selectOption('Juegos');
  assert.equal(await tv.locator('main label').count(),2);
  await tv.locator('#all').click();
  await tv.locator('#genre').fill('Indie, Soul');
  await tv.locator('#apply').click();
  const download = tv.waitForEvent('download');
  await tv.locator('#save').click();
  const file = await download;
  assert.equal(file.suggestedFilename(),'etiquetas.json');
  const meta = JSON.parse(await readFile(await file.path(),'utf8'));
  assert.equal(Object.keys(meta).length,2);
  assert.equal(meta['demo-2'].category,'Juegos');
  assert.deepEqual(meta['demo-2'].aliases,['lv']);
  assert.deepEqual(meta['demo-20'].genres,['Pop','Indie','Soul']);
  assert.deepEqual(errors,[]);
  console.log('✓ Editor de géneros, selección múltiple y descarga con etiquetas preservadas');
} finally {
  localEditor?.close();
  await close();
  await temp.remove();
}
