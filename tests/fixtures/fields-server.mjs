// Serves the field fixtures over HTTP on a free local port, with the bundle of
// fields-entry.ts built in memory: nothing is written to the repository, and a
// real origin lets the browser restore form state on a back navigation.
import * as esbuild from 'esbuild';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));

export async function serveFields() {
  const built = await esbuild.build({
    entryPoints: [path.join(here, 'fields-entry.ts')],
    bundle: true,
    format: 'iife',
    minify: true,
    write: false,
  });
  const bundle = built.outputFiles[0].contents;
  const send = (res, type, body) => {
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
    res.end(body);
  };
  const server = http.createServer(async (req, res) => {
    const name = path.basename(new URL(req.url, 'http://localhost').pathname);
    if (name === 'fields-bundle.js') return send(res, 'text/javascript', bundle);
    if (name === 'away') return send(res, 'text/html', '<!doctype html><html lang="en"><title>Away</title><p>Away</p></html>');
    try {
      if (!name.endsWith('.html')) throw new Error('not a fixture');
      send(res, 'text/html; charset=utf-8', await readFile(path.join(here, name)));
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    close: () => {
      server.closeAllConnections();
      return new Promise((resolve) => server.close(resolve));
    },
  };
}
