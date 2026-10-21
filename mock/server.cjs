const http = require('node:http');

function createMockRestServer() {
  return http.createServer({ maxHeaderSize: 16 * 1024 * 1024 }, async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const rawBody = Buffer.concat(chunks).toString();

    if (request.url === '/health' && request.method === 'GET') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end('{"status":"ok"}');
      return;
    }

    if (request.method === 'GET' && /^\/items\/\d+/.test(request.url ?? '')) {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ item: request.url.split('?')[0].split('/').pop(), tags: new URL(request.url, 'http://localhost').searchParams.getAll('tag') }));
      return;
    }

    if (request.url === '/numbers' && request.method === 'POST') {
      const value = JSON.parse(rawBody || 'null');
      const valid = Number.isInteger(value) && value >= 1 && value <= 10;
      response.writeHead(valid ? 201 : 400, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ value }));
      return;
    }

    if (request.url === '/broken' && request.method === 'GET') {
      response.writeHead(500, { 'content-type': 'application/json' });
      response.end('{"error":"deliberate test failure"}');
      return;
    }

    response.writeHead(404, { 'content-type': 'application/json' });
    response.end('{"error":"not found"}');
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT ?? 4317);
  createMockRestServer().listen(port, '127.0.0.1', () => {
    console.log(`Mock REST server listening on http://127.0.0.1:${port}`);
  });
}

module.exports = { createMockRestServer };
