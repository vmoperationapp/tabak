// YALNIZ GELİŞTİRME. Gemini anahtarını terminalde gizli alır ve depoya girmeyen .env.ai-lab dosyasına yazar; hiçbir yere yazdırmaz.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../../.env.ai-lab', import.meta.url));
const { stdin, stdout } = process;
if (!stdin.isTTY) { console.error('Bu komutu terminalde çalıştırın.'); process.exit(1); }

let key = '';
const end = (message, code) => { stdin.setRawMode(false); stdout.write('\n' + message + '\n'); process.exit(code); };
stdout.write('Gemini anahtarını buraya yapıştırıp Enter\'a basın (yazdığınız görünmez): ');
stdin.setRawMode(true).setEncoding('utf8').on('data', (chunk) => {
  // Bazı terminaller yapıştırmayı özel işaretlerle sarar
  for (const c of chunk.replace(/\x1b\[20[01]~/g, '')) {
    if (c === '\x03') end('Vazgeçildi, bir şey kaydedilmedi.', 1);
    else if (c === '\r' || c === '\n') {
      if (!/^[\w.-]{20,200}$/.test(key.trim())) end('Bu bir anahtara benzemiyor, kaydedilmedi. Komutu yeniden çalıştırın.', 1);
      writeFileSync(FILE, `GEMINI_API_KEY=${key.trim()}\n`, { mode: 0o600 });
      end('Kaydedildi.', 0);
    } else if (c === '\x7f' || c === '\b') key = key.slice(0, -1);
    else if (c >= ' ') key += c;
  }
});
