import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { getCatalog } from './library.mjs';
import { genres } from '../src/library.ts';

// Herramienta de escritorio de solo lectura. El usuario descarga el JSON final.
export async function editor(port = 4310, dir = 'data') {
  const { catalog, meta } = await getCatalog(dir);
  const html = await readFile(new URL('./editor.html', import.meta.url));
  const data = JSON.stringify({ catalog, meta, genres });
  const server = createServer((req, res) => {
    if (req.method !== 'GET' || req.headers.host !== '127.0.0.1:' + server.address().port
      || !['/', '/datos'].includes(req.url)) return res.writeHead(404).end();
    const isData = req.url === '/datos';
    res.writeHead(200, {
      'Content-Type': (isData ? 'application/json' : 'text/html') + '; charset=utf-8',
      'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY'
    });
    res.end(isData ? data : html);
  });
  await new Promise((resolve,reject) => server.once('error',reject).listen(port,'127.0.0.1',resolve));
  return server;
}

if (import.meta.main) {
  await editor();
  console.log('Abrí http://127.0.0.1:4310 · Para terminar presioná Ctrl+C.');
}
