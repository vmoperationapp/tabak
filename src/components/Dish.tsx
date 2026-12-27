import { useState, type CSSProperties } from 'react';
import { LARGE_PHOTO_IDS, PHOTO_IDS } from '../data/foodPhotos';
import { itemName } from '../data/foodNames';
import type { MealItem } from '../lib/types';

const BASE = `${import.meta.env.BASE_URL}yemek/`;
const size = (d: number) => ({ '--d': `${d}px` }) as CSSProperties;

/**
 * Yuvarlak tabakta örnek yemek fotoğrafı (serbest lisanslı, kaynağı lisanslar.txt içinde). Fotoğrafı olmayan yemekte başka bir yemeğin
 * görüntüsü KULLANILMAZ; boş tabakta adının ilk harfi durur. Süstür: adı yanında hep yazar, bu yüzden ekran okuyucuya gizlidir.
 */
export function Dish({ id, name, d = 56 }: { id: string; name: string; d?: number }) {
  const [failed, setFailed] = useState(false);
  if (failed || !PHOTO_IDS.has(id))
    return (
      // Harf CSS'le yazılır: düğme ve satır metnine karışmasın
      <span className="dish blank" style={size(d)} data-letter={name.trim().charAt(0).toLocaleUpperCase('tr')} aria-hidden="true" />
    );
  return (
    <span className="dish" style={size(d)} aria-hidden="true">
      <img src={`${BASE}${id}.webp`} alt="" width={d} height={d} loading="lazy" decoding="async" onError={() => setFailed(true)} />
    </span>
  );
}

/** Bir öğünün yemekleri: üst üste binen en çok üç tabak, önce fotoğrafı olanlar */
export function DishStack({ items, d = 56, max = 3 }: { items: Pick<MealItem, 'foodId' | 'name'>[]; d?: number; max?: number }) {
  const unique = [...new Map(items.map((i) => [i.foodId, i])).values()];
  const shown = [...unique.filter((i) => PHOTO_IDS.has(i.foodId)), ...unique.filter((i) => !PHOTO_IDS.has(i.foodId))].slice(0, max);
  return (
    <span className="dish-stack" style={size(d)} aria-hidden="true">
      {shown.map((i) => (
        <Dish key={i.foodId} id={i.foodId} name={itemName(i)} d={d} />
      ))}
    </span>
  );
}

export const hasLargePhoto = (id: string): boolean => LARGE_PHOTO_IDS.has(id);

/** Büyük örnek fotoğraf; ilk açılışta iner. İnene kadar ve inemezse her zaman cihazda olan küçüğü görünür. */
export function LargePhoto({ id, className, lazy }: { id: string; className?: string; lazy?: boolean }) {
  const [failed, setFailed] = useState(false);
  const behind = { backgroundImage: `url(${BASE}${id}.webp)`, backgroundSize: 'cover' };
  return <img className={className} style={behind} src={`${BASE}${failed ? '' : 'b/'}${id}.webp`} alt="" width={720} height={720} loading={lazy ? 'lazy' : undefined} decoding="async" onError={() => setFailed(true)} />;
}

/** Yemeğin fotoğraftaki yeri: kullanıcının kendi fotoğrafından yuvarlak kesit */
export function PhotoCut({ url, x, y, ratio, d = 56, zoom = 3 }: { url: string; x: number; y: number; /** genişlik / yükseklik */ ratio: number; d?: number; zoom?: number }) {
  // Fotoğrafın kısa kenarı tabağın `zoom` katı büyüklükte çizilir, (x, y) tabağın ortasına getirilir
  const w = d * zoom * Math.max(1, ratio);
  const h = d * zoom * Math.max(1, 1 / ratio);
  const at = (p: number, full: number) => Math.min(0, Math.max(d - full, d / 2 - p * full));
  return <span className="dish" style={{ ...size(d), backgroundImage: `url(${url})`, backgroundSize: `${w}px ${h}px`, backgroundPosition: `${at(x, w)}px ${at(y, h)}px` }} aria-hidden="true" />;
}
