/**
 * Güvenlik başlıkları site/_headers içinde yazılıdır; sayfadaki satır içi betiklerin özetleri derlenen dosyadan hesaplanıp yerine konur.
 * Elle yazılsaydı index.html değişince betik sessizce engellenirdi.
 */
import { createHash } from 'node:crypto';

const SLOT = "'satir-ici-betikler'";

/** @param {string} html */
export function scriptHashes(html) {
  // Tarayıcı özeti satır sonlarını birleştirdikten sonra alır; Windows'ta dosya CRLF olabilir
  const page = html.replace(/\r\n?/g, '\n');
  return [...page.matchAll(/<script(?![^>]*\s(?:src|type="application\/ld\+json"))[^>]*>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
}

/** @param {string} template @param {string} html */
export function siteHeaders(template, html) {
  const hashes = scriptHashes(html);
  if (!hashes.length || template.split(SLOT).length !== 2) throw new Error('site/_headers: satır içi betik özetleri yazılamadı');
  return template.replace(SLOT, hashes.join(' '));
}

/** Yerel önizleme de aynı içerik kuralıyla açılır ki engellenen bir şey yayından önce testte görünsün. @param {string} template @param {string} html */
export const contentPolicy = (template, html) => /** @type {RegExpExecArray} */ (/Content-Security-Policy: (.+)/.exec(siteHeaders(template, html)))[1].trim();
