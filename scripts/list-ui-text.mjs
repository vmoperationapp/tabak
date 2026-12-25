// Arayüzde görünen metinleri sözdizim ağacından çıkarır (çeviri denetimi için).
// Kullanım: node scripts/list-ui-text.mjs [--dosya=ad]
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseAst } from 'rolldown/parseAst';

const VISIBLE_ATTRS = new Set(['aria-label', 'placeholder', 'title', 'alt', 'label', 'hint', 'confirmLabel', 'abbr', 'sub', 'actionLabel', 'error']);
const TR = /[çğıöşüÇĞİÖŞÜ’“”]/;

export function uiText(file) {
  const src = readFileSync(file, 'utf8');
  const ast = parseAst(src, { lang: file.endsWith('.tsx') ? 'tsx' : 'ts' });
  const out = [];
  const add = (node, text, kind) => {
    const clean = text.replace(/\s+/g, ' ').trim();
    if (/\p{L}{2,}/u.test(clean)) out.push({ line: src.slice(0, node.start).split('\n').length, kind, text: clean });
  };
  const walk = (n, inT) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) return n.forEach((x) => walk(x, inT));
    if (n.type === 'ImportDeclaration' || n.type?.startsWith('TS')) return;
    const isT = n.type === 'CallExpression' && n.callee.type === 'Identifier' && n.callee.name === 't';
    if (n.type === 'JSXText') add(n, n.value, 'metin');
    if (n.type === 'JSXAttribute' && n.value?.type === 'Literal') {
      if (VISIBLE_ATTRS.has(n.name.name)) add(n, String(n.value.value), 'nitelik');
      return;
    }
    if (!inT && n.type === 'Literal' && typeof n.value === 'string' && TR.test(n.value)) add(n, n.value, 'dize');
    if (!inT && n.type === 'TemplateLiteral') {
      const s = n.quasis.map((q) => q.value.cooked).join('{}');
      if (TR.test(s)) add(n, s, 'şablon');
    }
    for (const [k, v] of Object.entries(n)) if (k !== 'type' && typeof v === 'object') walk(v, inT || isT);
  };
  walk(ast.body, false);
  return out;
}

/** Dosyadaki t('…') anahtarları; sabit metin olmayan ilk argüman hata sayılır. */
export function translationKeys(file) {
  const src = readFileSync(file, 'utf8');
  const keys = [];
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) return n.forEach(walk);
    if (n.type === 'CallExpression' && n.callee.type === 'Identifier' && n.callee.name === 't') {
      const a = n.arguments[0];
      keys.push(a?.type === 'Literal' && typeof a.value === 'string' ? a.value : `SABİT DEĞİL: ${file} ${src.slice(n.start, n.end)}`);
    }
    for (const [k, v] of Object.entries(n)) if (k !== 'type' && typeof v === 'object') walk(v);
  };
  walk(parseAst(src, { lang: file.endsWith('.tsx') ? 'tsx' : 'ts' }).body);
  return keys;
}

if (process.argv[1]?.endsWith('list-ui-text.mjs')) {
  const only = process.argv.find((a) => a.startsWith('--dosya='))?.slice(8);
  let total = 0;
  for (const dir of ['src', 'src/screens', 'src/components', 'src/lib']) {
    for (const f of readdirSync(dir).filter((x) => /\.tsx?$/.test(x) && (!only || x === only))) {
      const list = uiText(join(dir, f));
      total += list.length;
      if (list.length) console.log(`${String(list.length).padStart(4)}  ${dir}/${f}`);
      if (only) for (const x of list) console.log(`      ${x.line}\t${x.kind}\t${x.text}`);
    }
  }
  console.log(`${String(total).padStart(4)}  toplam`);
}
