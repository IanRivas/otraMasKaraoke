import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright-core';

const root = resolve('dist/otra-mas/browser');
const types = { '.js':'text/javascript', '.css':'text/css', '.html':'text/html', '.svg':'image/svg+xml', '.woff2':'font/woff2', '.json':'application/json', '.jpg':'image/jpeg' };

export async function preview() {
  const server = createServer(async (req, res) => {
    try {
      const path = new URL(req.url, 'http://localhost').pathname;
      const target = resolve(root, path === '/' ? 'index.html' : '.' + path);
      if (!target.startsWith(root + sep)) throw new Error();
      const data = await readFile(target);
      res.writeHead(200, { 'Content-Type': types[extname(target)] });
      res.end(data);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless:true }).catch(error => {
    server.close();
    throw error;
  });
  return { browser, url, async close() { await browser.close(); server.close(); } };
}

if (import.meta.main) {
  const { browser, url, close } = await preview();
  try {
    for (const [width,height,hash] of [[390,844,''],[1920,1080,'#/tv'],[1366,900,'']]) {
      const page = await browser.newPage({ viewport: { width, height } });
      page.on('pageerror', error => console.log(error.message));
      page.on('console', msg => { if (msg.type() === 'error') console.log(msg.text()); });
      await page.goto(url + '/' + hash);
      await page.waitForSelector('article',{timeout:5000});
      await page.evaluate(() => document.fonts.ready);
      await page.waitForLoadState('networkidle');
      await page.screenshot({ path: 'test-results/' + width + '.png' });
      await page.close();
    }
  } finally { await close(); }
}
