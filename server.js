import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { requestDraft } from './src/ai-server.js';

const root = process.cwd();
const origin = 'http://127.0.0.1:4173';
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json' };

async function draft(req, res) {
  if (req.method !== 'POST' || ![origin, 'http://localhost:4173'].includes(req.headers.origin) ||
      req.headers['content-type'] !== 'application/json') {
    res.writeHead(403).end();
    return;
  }
  res.setHeader('Content-Type', 'application/json');
  try {
    const chunks = [];
    let bytes = 0;
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      bytes += chunk.length;
      if (bytes > 2_000_000) {
        res.writeHead(413, { Connection: 'close' }).end(JSON.stringify({ error: 'AI request is too large' }));
        return;
      }
      chunks.push(chunk);
    }
    const input = JSON.parse(Buffer.concat(chunks).toString());
    const output = await requestDraft(input, process.env.OPENAI_API_KEY, process.env.ANIMATIONTOOL_AI_MODEL);
    res.end(JSON.stringify(output));
  } catch (error) {
    res.writeHead(400).end(JSON.stringify({ error: error.message }));
  }
}

http.createServer(async (req, res) => {
  const pathname = new URL(req.url, origin).pathname;
  if (pathname === '/api/draft') return draft(req, res);
  try {
    const path = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!path.startsWith(root + sep) || pathname.split('/').some(segment => segment.startsWith('.'))) throw Error();
    const body = await readFile(path);
    res.setHeader('Content-Type', mime[extname(path)] || 'text/plain');
    res.end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(4173, '127.0.0.1', () => console.log('Open http://localhost:4173'));
