import { createHash } from 'node:crypto';
import http from 'node:http';
import { pathToFileURL } from 'node:url';

/**
 * Minimal in-memory S3/R2-compatible HTTP mock server for E2E attachment tests.
 * Supports path-style URLs: /<bucket>/<key> for PUT, HEAD, GET, DELETE, and CORS preflight.
 */
export function startMockR2Server(port = 4100, host = '127.0.0.1') {
  /** @type {Map<string, { body: Buffer; contentType: string; etag: string }>} */
  const objects = new Map();

  const server = http.createServer((req, res) => {
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, PUT, HEAD, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Expose-Headers': 'ETag, Content-Length',
    };

    if (req.method === 'OPTIONS') {
      res.writeHead(204, corsHeaders);
      res.end();
      return;
    }

    const reqUrl = new URL(req.url || '/', `http://${host}:${port}`);
    if (reqUrl.pathname === '/__health') {
      res.writeHead(200, { ...corsHeaders, 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, objectCount: objects.size }));
      return;
    }

    const key = reqUrl.pathname.replace(/^\/+/, '');
    if (!key) {
      res.writeHead(400, corsHeaders);
      res.end('Missing object key');
      return;
    }

    if (req.method === 'PUT') {
      const chunks = [];
      req.on('data', (chunk) => chunks.push(chunk));
      req.on('end', () => {
        const body = Buffer.concat(chunks);
        const etag = `"${createHash('md5').update(body).digest('hex')}"`;
        const contentType = req.headers['content-type'] || 'application/octet-stream';
        objects.set(key, { body, contentType, etag });
        res.writeHead(200, { ...corsHeaders, ETag: etag });
        res.end();
      });
      return;
    }

    if (req.method === 'HEAD') {
      const entry = objects.get(key);
      if (!entry) {
        res.writeHead(404, corsHeaders);
        res.end();
        return;
      }
      res.writeHead(200, {
        ...corsHeaders,
        'Content-Type': entry.contentType,
        'Content-Length': String(entry.body.length),
        ETag: entry.etag,
      });
      res.end();
      return;
    }

    if (req.method === 'GET') {
      const entry = objects.get(key);
      if (!entry) {
        res.writeHead(404, corsHeaders);
        res.end('Not Found');
        return;
      }
      res.writeHead(200, {
        ...corsHeaders,
        'Content-Type': entry.contentType,
        'Content-Length': String(entry.body.length),
        ETag: entry.etag,
      });
      res.end(entry.body);
      return;
    }

    if (req.method === 'DELETE') {
      objects.delete(key);
      res.writeHead(204, corsHeaders);
      res.end();
      return;
    }

    res.writeHead(405, corsHeaders);
    res.end('Method Not Allowed');
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      resolve({
        server,
        url: `http://${host}:${port}`,
        close: () =>
          new Promise((closeResolve) => {
            server.close(() => closeResolve());
          }),
      });
    });
  });
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  const port = Number(process.env.E2E_R2_PORT || 4100);
  startMockR2Server(port)
    .then(({ url }) => {
      console.log(`[e2e-mock-r2] listening on ${url}`);
    })
    .catch((err) => {
      console.error('[e2e-mock-r2] failed to start:', err);
      process.exit(1);
    });
}
