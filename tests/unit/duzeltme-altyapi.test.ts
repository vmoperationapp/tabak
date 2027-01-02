import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { traces } from '../../scripts/check-bundle.mjs';
import { contentPolicy, siteHeaders } from '../../scripts/site-headers.mjs';

const read = (f: string) => readFileSync(f, 'utf8');
const temp = () => mkdtempSync(join(tmpdir(), 'yemilo-yayin-'));

describe('içerik kuralı', () => {
  const template = read('site/_headers');
  const html = read('index.html');

  it('sayfadaki her satır içi betiğin özetini taşır, veri bloğunu ve dosyadan geleni saymaz', () => {
    const policy = contentPolicy(template, '<script>a()</script><script type="application/ld+json">{}</script><script type="module" src="/x.js"></script>');
    expect(policy.match(/'sha256-/g)).toHaveLength(1);
    expect(policy).toContain(createHash('sha256').update('a()').digest('base64'));
    expect(contentPolicy(template, html).match(/'sha256-/g)).toHaveLength(3);
    // Tarayıcı satır sonlarını birleştirir; Windows'ta derlenen dosyada özet yine tutmalı
    expect(contentPolicy(template, html.replace(/\r?\n/g, '\r\n'))).toBe(contentPolicy(template, html.replace(/\r\n/g, '\n')));
  });

  it('dışarıya yalnız barkod adresi açıktır; öteki başlıklar durur, satır sınırı aşılmaz', () => {
    const headers = siteHeaders(template, html);
    expect([...contentPolicy(template, html).matchAll(/https?:\/\/[^ ;]+/g)].map((m) => m[0])).toEqual(['https://world.openfoodfacts.org']);
    expect(contentPolicy(template, html)).not.toMatch(/script-src[^;]*'unsafe-(inline|eval)'/);
    for (const x of ['no-transform', 'X-Frame-Options: DENY', 'nosniff']) expect(headers).toContain(x);
    expect(Math.max(...headers.split('\n').map((l) => l.length))).toBeLessThan(2000); // Cloudflare
    expect(() => siteHeaders(template, '<p>betiksiz</p>')).toThrow();
  });
});

describe('yayın denetimi', () => {
  it('üyelik taslağı pakete girerse derleme durur', () => {
    const dir = temp();
    writeFileSync(join(dir, 'Membership-Ab12_x.js'), 'x');
    expect(traces(dir)).toHaveLength(1);
    rmSync(dir, { recursive: true });
    expect(read('src/App.tsx')).toMatch(/import\.meta\.env\.DEV \? lazy\(\(\) => import\('\.\/screens\/Membership'\)/);
  });

  it('kaydedilmemiş değişiklik varken yayın başlamaz', () => {
    const dir = temp();
    execFileSync('git', ['init', '-q'], { cwd: dir });
    writeFileSync(join(dir, 'yarim.ts'), 'x');
    const r = spawnSync(process.execPath, [resolve('scripts/yayin-oncesi.mjs')], { cwd: dir, encoding: 'utf8' });
    rmSync(dir, { recursive: true, force: true });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('kaydedilmemiş değişiklik var');
    expect(r.stderr).toContain('yarim.ts');
  });

  it('yayın komutu testle başlar, canlı testle biter; eski site de tarayıcı testini bekler', () => {
    const deploy = (JSON.parse(read('package.json')) as { scripts: Record<string, string> }).scripts['deploy:site'].split(' && ');
    expect(deploy[0]).toBe('node scripts/yayin-oncesi.mjs');
    expect(deploy.at(-1)).toBe('node scripts/yayin-oncesi.mjs canli');
    const yml = read('.github/workflows/deploy.yml').replace(/\r\n/g, '\n');
    expect(yml).toContain('needs: [build, e2e]');
    // Yayın izni yalnız yayın işinde
    expect(yml.split('jobs:')[0]).not.toContain('write');
    expect(yml.match(/id-token: write/g)).toHaveLength(1);
  });
});
