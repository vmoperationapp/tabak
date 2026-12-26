// YALNIZ `npm run dev`. Yapay zekâ test ekranının (#/gelistirici) konuştuğu yerel uç; derlemede ve `vite preview`da yoktur.
import { createReadStream, existsSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { PROVIDERS, type ProviderId } from './shared.ts';

type Providers = typeof import('./providers.ts');
/** Sağlayıcı kodu yalnız ilk istekte yüklenir; `vite build` onu hiç okumaz */
const providers = () => import(/* @vite-ignore */ new URL('./providers.ts', import.meta.url).href) as Promise<Providers>;

const MAX_BYTES = 2_000_000;
/** Sunucu açık kaldıkça sağlayıcı başına en çok istek: yanlışlıkla kotayı bitirmemek için */
export const MAX_REQUESTS = 60;

/** Yalnız bu bilgisayardan ve ekranın kendisinden gelen istek geçer (başka site ya da ağdaki başka cihaz kullanamaz) */
export function allowed(req: Pick<IncomingMessage, 'headers' | 'socket'>): boolean {
  const host = (req.headers.host ?? '').replace(/:\d+$/, '');
  const ip = req.socket.remoteAddress ?? '';
  const origin = req.headers.origin;
  return ['localhost', '127.0.0.1', '[::1]'].includes(host) && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(ip)
    && req.headers['x-tabak-ai-lab'] === '1' && (!origin || new URL(origin).host === req.headers.host);
}

const send = (res: ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
};

export function aiLab(): Plugin {
  const count = new Map<string, number>();
  return {
    name: 'tabak-ai-lab',
    apply: 'serve',
    // Baştan hazırlanmazsa Vite ilk fotoğrafta sayfayı yeniler ve seçilen fotoğraf kaybolur
    config: () => ({ optimizeDeps: { include: ['onnxruntime-web/wasm'] } }),
    configureServer(server) {
      if (process.env.VITEST) return;
      // Vite, public/ altındaki .mjs dosyasını modül olarak vermiyor; ONNX Runtime onu worker'dan import eder
      server.middlewares.use((req, res, next) => {
        const m = /\/ort\/([\w.-]+)\/(ort-[\w.-]+\.mjs)\?import/.exec(req.url ?? '');
        const file = m && `public/ort/${m[1]}/${m[2]}`;
        if (!file || !existsSync(file)) return next();
        res.setHeader('Content-Type', 'text/javascript');
        createReadStream(file).pipe(res);
      });
      server.middlewares.use('/__ai-lab', async (req, res) => {
        if (!allowed(req)) return send(res, 403, { error: 'Yalnız bu bilgisayardaki test ekranı kullanabilir' });
        const url = new URL(req.url ?? '/', 'http://localhost');
        const id = url.searchParams.get('saglayici') as ProviderId;
        const { ask, codexQuota, Stop } = await providers();
        try {
          if (url.pathname === '/kota') return send(res, 200, await codexQuota());
          if (req.method !== 'POST' || url.pathname !== '/analiz' || !Object.hasOwn(PROVIDERS, id)) return send(res, 404, { error: 'Bilinmeyen istek' });
          const n = count.get(id) ?? 0;
          if (n >= MAX_REQUESTS) return send(res, 429, { stop: true, error: `Bu oturumda ${MAX_REQUESTS} istek sınırına gelindi` });
          const chunks: Buffer[] = [];
          let size = 0;
          for await (const c of req) { size += (c as Buffer).length; if (size > MAX_BYTES) return send(res, 413, { error: 'Fotoğraf çok büyük' }); chunks.push(c as Buffer); }
          const jpeg = Buffer.concat(chunks);
          if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) return send(res, 415, { error: 'JPEG değil' });
          if (id === 'chatgpt') { const q = await codexQuota(); if (!q.ok) return send(res, 429, { stop: true, error: q.text }); }
          count.set(id, n + 1);
          return send(res, 200, await ask(id, jpeg, url.searchParams.get('model') ?? undefined));
        } catch (e) {
          return send(res, 502, { stop: e instanceof Stop, error: (e as Error).message });
        }
      });
    },
  };
}
