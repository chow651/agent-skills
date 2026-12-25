import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const fixture = new URL('./fixture/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');

// One static server for the e2e fixtures. Everything under tests/fixture is served as-is.
export function serve() {
  return new Promise((resolve) => {
    const server = createServer(async (req, res) => {
      const name = req.url === '/' ? 'index.html' : decodeURIComponent(req.url.split('?')[0].replace(/^\//, ''));
      try {
        const body = await readFile(join(fixture, name));
        res.writeHead(200, { 'content-type': name.endsWith('.html') ? 'text/html' : 'text/plain' });
        res.end(body);
      } catch {
        res.writeHead(404);
        res.end('not found');
      }
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}
