import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

const root = resolve('build');
const base = process.env.BASE_PATH ?? '';
/** @type {Record<string, string>} */
const contentTypes = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.stpa': 'application/json',
  '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json', '.png': 'image/png'
};

createServer(async (request, response) => {
  try {
    const { pathname } = new URL(request.url ?? '/', 'http://127.0.0.1:4173');
    if (base && pathname === base) {
      response.writeHead(301, { Location: `${base}/` }).end();
      return;
    }
    if (!pathname.startsWith(`${base}/`)) {
      response.writeHead(404).end();
      return;
    }
    const path = resolve(root, decodeURIComponent(pathname.slice(base.length + 1)) || 'index.html');
    const exists = path.startsWith(root + sep) && await stat(path).then((entry) => entry.isFile()).catch(() => false);
    const file = exists ? path : resolve(root, '404.html');
    response.writeHead(exists ? 200 : 404, {
      'Content-Type': contentTypes[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    if (request.method === 'HEAD') response.end();
    else createReadStream(file).on('error', () => response.destroy()).pipe(response);
  } catch {
    response.writeHead(400).end();
  }
}).listen(4173, '127.0.0.1');
