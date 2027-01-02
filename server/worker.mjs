// ziftbase.com/yemilo Cloudflare Worker'ı (wrangler.jsonc). Dosyaları Cloudflare kendisi verir; bu kod yalnız /yemilo/api/ adresinde çalışır.
import { createHandler, MODEL } from './analyse.mjs';

/** @type {((req: Request) => Promise<Response>) | undefined} */
let photo;

export default {
  /** @param {Request} req @param {{ AI: { run(model: string, input: object): Promise<any> }, ASSETS: { fetch(req: Request): Promise<Response> } }} env */
  async fetch(req, env) {
    if (new URL(req.url).pathname !== '/yemilo/api/foto') return env.ASSETS.fetch(req);
    photo ??= createHandler({ ask: (input) => env.AI.run(MODEL, input) });
    return photo(req);
  },
};
