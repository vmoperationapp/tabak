// Derlenen pakette geliştirici test modundan, bulut sağlayıcılarından ya da kapalı üyelik taslağından iz kalmadığını denetler; bulursa derleme durur.
//   node scripts/check-bundle.mjs dist
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const TRACES = /__ai-lab|tabak-ai-lab|Yapay zekâ test ekranı|sonnet-5|gpt-6|grok-4|gemini-[34]|api\.openai\.com|api\.anthropic\.com|api\.x\.ai|generativelanguage|API_KEY|\bsk-[A-Za-z0-9_-]{20,}|\bAIza[A-Za-z0-9_-]{30,}/;
/** src/screens/Membership.tsx kendi parçası olarak çıkar; üyelik kullanıcı kararıyla açılırsa bu satır kalkar */
const DRAFT = /(?:^|[\\/])Membership-[\w-]+\.(?:js|css)$/;
const files = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));

export function traces(dir) {
  return files(dir).filter((f) => /\.(m?js|html|css|json|webmanifest|map|txt)$/.test(f)).flatMap((f) => {
    if (DRAFT.test(f)) return [`${f}: üyelik taslağı`];
    const m = TRACES.exec(readFileSync(f, 'utf8'));
    return m ? [`${f}: ${m[0].slice(0, 24)}`] : [];
  });
}

if (process.argv[2]) {
  const bad = traces(process.argv[2]);
  if (bad.length) {
    console.error('Yayın paketinde geliştirme izi var:\n' + bad.join('\n'));
    process.exit(1);
  }
  console.log(`${process.argv[2]}: geliştirme izi yok`);
}
