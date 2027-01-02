import { describe, expect, it } from 'vitest';
import { backupFileName, createBackup } from '../../src/lib/backup';
import { isStray, type Tap } from '../../src/lib/tapGuard';

describe('H-19, H-23: çift dokunmanın ikinci yarısı', () => {
  const tap = (o: Partial<Tap> = {}): Tap => ({ control: 'sil-1', time: 1000, x: 100, y: 500, ...o });
  it.each([
    ['hemen ardından başka düğmeye düşerse yutulur', tap({ control: 'sil-2', time: 1120, x: 104, y: 497 }), true],
    ['parmak değdiğinde ekran daha yeni değişmişse de yutulur', tap({ control: 'kilo', time: 990 }), true],
    ['boş yere ya da pencere arkasına düşse de sayılır', tap({ control: null, time: 1100 }), true],
    ['aynı düğmeye art arda basmak serbesttir', tap({ time: 1050 }), false],
    ['başka yerdeki düğmeye hızlı basmak serbesttir', tap({ control: 'sil-2', time: 1120, y: 560 }), false],
    ['bekleyip basmak serbesttir', tap({ control: 'sil-2', time: 1450 }), false],
    ['fareyle iki ayrı tıklama serbesttir', tap({ control: 'sil-2', time: 1120, single: true }), false],
  ])('%s', (_, next, stray) => expect(isStray(tap(), next)).toBe(stray));
  it('ilki boşa gittiyse ya da yoksa ikinci dokunuş geçerlidir', () => {
    expect(isStray(tap({ control: null }), tap({ control: 'sil-2', time: 1100 }))).toBe(false);
    expect(isStray(undefined, tap())).toBe(false);
  });
});

it('H-29: yedek dosyasının adı Türkçede aynıdır, fotoğraf yoksa fotoğraflı demez', async () => {
  const b = await createBackup({ personal: true, photos: true });
  const day = backupFileName(b).match(/\d{4}-\d{2}-\d{2}/)![0];
  expect(backupFileName(b)).toBe(`yemilo-yedek-tam-fotografsiz-${day}.json`);
  const photo = { ...b, data: { ...b.data, photos: [{ id: 'f' }] } } as unknown as typeof b;
  expect(backupFileName(photo)).toBe(`yemilo-yedek-tam-fotografli-${day}.json`);
  expect(backupFileName(photo, true)).toBe(`yemilo-yedek-tam-fotografli-${day}-sifreli.json`);
  const foods = await createBackup({ personal: false, photos: false });
  expect(backupFileName(foods)).toMatch(/^yemilo-.*ozel-yemek.*\.json$/);
});
