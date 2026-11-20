import { createApp } from './core.mjs';
import { sqliteAdapter } from './sqlite-adapter.mjs';
import {createReadinessRuntime} from './readiness/integration.mjs';
import {DomainError} from './readiness/service.mjs';
import sharp from 'sharp';
const { KGX_LAB_DB, KGX_LAB_KEY, KGX_LAB_ARCH } = process.env;
if (!KGX_LAB_DB || !KGX_LAB_KEY) throw new Error('Launch only through run.mjs');
const isBun = !!process.versions.bun;
const { DatabaseSync } = isBun ? { DatabaseSync: (await import('bun:sqlite')).Database } : await import('node:sqlite');
const raw = new DatabaseSync(KGX_LAB_DB);
raw.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000');
const db=sqliteAdapter(raw,KGX_LAB_ARCH);
const app = createApp(db, { key: KGX_LAB_KEY, architecture: KGX_LAB_ARCH,readiness:process.env.READINESS_ENABLED==='true'?createReadinessRuntime(db):null, imageProcessor: async bytes => {
  const outputs = [];
  const info = await sharp(bytes, { limitInputPixels: 40000000, animated: false }).metadata().catch(error=>{if(process.env.READINESS_ENABLED==='true'&&/pixel limit/i.test(String(error.message)))throw new DomainError(413,'IMAGE_PIXEL_LIMIT');throw error;});
  if (!['jpeg','png','webp'].includes(info.format) || (info.pages ?? 1) > 1) throw new Error('Unsupported');
  if(process.env.READINESS_ENABLED==='true'&&(info.width>16384||info.height>16384))throw new DomainError(413,'IMAGE_PIXEL_LIMIT');
  for (const width of [480,960,1600,2400]) {
    const {data,info:out} = await sharp(bytes,{limitInputPixels:40000000}).rotate().resize({width,withoutEnlargement:true}).webp({quality:80}).toBuffer({resolveWithObject:true});
    if(process.env.READINESS_ENABLED==='true'&&data.length>8000000)throw new DomainError(413,'PAYLOAD_TOO_LARGE');
    outputs.push({profile:'w'+width,width:out.width,height:out.height,bytes:data.length,format:out.format});
  }
  return {variants:outputs};
}});
if (isBun) {
  const server = Bun.serve({hostname:'127.0.0.1',port:0,fetch:app.fetch});
  console.log(JSON.stringify({ready:true,url:`http://127.0.0.1:${server.port}`,runtime:`bun ${process.versions.bun}`}));
} else {
  const {serve} = await import('@hono/node-server');
  serve({fetch:app.fetch,hostname:'127.0.0.1',port:0},address=>console.log(JSON.stringify({ready:true,url:`http://127.0.0.1:${address.port}`,runtime:`node ${process.version}`})));
}
