// Simpan sebagai bridge.js dan jalankan: node bridge.js
const http = require('http');
const net = require('net');

const BRIDGE_PORT = 9101;

http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  if (req.method === 'GET' && req.url === '/ping') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    return res.end('OK');
  }

  if (req.method === 'POST' && req.url === '/print') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { targetIp, targetPort = 9100, escposBase64 } = JSON.parse(body);
        const rawBytes = Buffer.from(escposBase64, 'base64');

        const client = new net.Socket();
        client.setTimeout(4000);

        client.connect(Number(targetPort), targetIp, () => {
          client.write(rawBytes, () => {
            client.end();
            res.writeHead(200);
            res.end('Printed');
          });
        });

        client.on('timeout', () => {
          client.destroy();
          res.writeHead(504);
          res.end('Printer timeout');
        });

        client.on('error', err => {
          res.writeHead(502);
          res.end('TCP Error: ' + err.message);
        });
      } catch (e) {
        res.writeHead(400);
        res.end('Invalid payload: ' + e.message);
      }
    });
    return;
  }

  res.writeHead(404);
  res.end('Not found');
}).listen(BRIDGE_PORT, '0.0.0.0', () => {
  console.log(`Print Bridge aktif di port ${BRIDGE_PORT}`);
});