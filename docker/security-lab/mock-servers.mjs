#!/usr/bin/env node
// Offline mock servers for Docker workerd security lab:
//   9001: mock-access-jwks (ephemeral RS256 JWKS)
//   9002: mock-resend-images (fault-injection 200 / 408 / 422 / 429 / 500)
//   9003: mock-ssrf-target (302 -> 127.0.0.1 / 169.254.169.254)
import http from 'node:http';
import crypto from 'node:crypto';

const { publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = publicKey.export({ format: 'jwk' });
jwk.kid = 'lab-key-1';
jwk.alg = 'RS256';
jwk.use = 'sig';

http.createServer((req, res) => {
  if (req.url === '/.well-known/jwks.json') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ keys: [jwk] }));
    return;
  }
  res.writeHead(404);
  res.end();
}).listen(9001, '0.0.0.0');

http.createServer((req, res) => {
  const mode = req.headers['x-mock-status'] ? Number(req.headers['x-mock-status']) : 200;
  res.writeHead(mode, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ id: 'mock-msg-1', error: mode >= 400 ? 'mock-error' : undefined }));
}).listen(9002, '0.0.0.0');

http.createServer((_req, res) => {
  res.writeHead(302, { Location: 'http://127.0.0.1/internal-secret' });
  res.end();
}).listen(9003, '0.0.0.0');

console.log('KGX security-lab mock servers listening on 9001, 9002, 9003');
