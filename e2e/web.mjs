// Sirve la versión web exportada (dist-e2e) para las pruebas E2E. Cualquier ruta sin archivo devuelve index.html (app de una página).
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const RAIZ = join(process.cwd(), 'dist-e2e');
const PUERTO = 8091;
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.woff2': 'font/woff2',
};

createServer((req, res) => {
  const ruta = normalize(decodeURIComponent((req.url ?? '/').split('?')[0])).replace(/^([/\\])+/, '');
  let archivo = join(RAIZ, ruta);
  if (!archivo.startsWith(RAIZ) || !existsSync(archivo) || statSync(archivo).isDirectory()) {
    const html = join(RAIZ, `${ruta}.html`);
    archivo = existsSync(html) ? html : join(RAIZ, 'index.html');
  }
  res.writeHead(200, { 'Content-Type': TIPOS[extname(archivo)] ?? 'application/octet-stream' });
  createReadStream(archivo).pipe(res);
}).listen(PUERTO, () => console.log(`Web de pruebas E2E en http://localhost:${PUERTO}`));
