import { expect, test, type Locator, type Page } from '@playwright/test';
import { dayKey, item, own, person, rows, start, type Row } from './denetim-yardim';

// Çift dokunma, yarım kalan form, klavye odağı, düzen ve İngilizce düzeltmeleri. Bütün veriler sentetiktir.

const days = (page: Page, n: number) =>
  page.evaluate((count) => Array.from({ length: count }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - i);
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  }), n);

/** Aynı noktaya iki dokunuş; ikincisi o anda orada ne varsa ona gider */
async function doubleTap(page: Page, target: Locator, gap: number) {
  await target.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  const b = (await target.boundingBox())!;
  const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
  if (!gap) {
    await page.touchscreen.tap(x, y);
    await page.touchscreen.tap(x, y);
  } else {
    // Arayı sayfanın kendisi tutar: yüklü bilgisayarda Playwright'ın dokunuşları arasındaki süre yarım saniyeyi geçiyor
    await page.evaluate(([cx, cy, wait]) => new Promise<void>((done) => {
      const tap = () => {
        const at = document.elementFromPoint(cx, cy)!;
        const o = { bubbles: true, cancelable: true, composed: true, clientX: cx, clientY: cy, detail: 1 };
        at.dispatchEvent(new PointerEvent('pointerdown', { ...o, pointerType: 'touch', isPrimary: true }));
        at.dispatchEvent(new MouseEvent('mousedown', o));
        at.dispatchEvent(new MouseEvent('click', o));
      };
      tap();
      setTimeout(() => (tap(), done()), wait);
    }), [x, y, gap]);
  }
  // İkinci dokunuşun yapacağı iş bitsin
  await page.waitForTimeout(500);
}

const undo = (page: Page) => page.locator('.toast').getByRole('button', { name: 'Geri al' });
const meal = (id: string, date: string, over: Row = {}): Row => ({ id, date, time: '08:00', type: 'kahvalti', items: [item('menemen', 'Menemen'), item('simit', 'Simit', 120), item('ayran', 'Ayran')], createdAt: 1, updatedAt: 1, ...over });

test.describe('H-19: sil düğmesine çift dokununca yalnız dokunulan silinir', () => {
  for (const gap of [0, 120, 250]) {
    test(`${gap} ms arayla`, async ({ page }) => {
      await page.goto('./');
      const list = await days(page, 5);
      await start(page, '/kilo', {
        profile: [person()],
        weights: list.map((date, i) => ({ date, kg: 70 + i, updatedAt: i })),
        water: [100, 110, 120, 130].map((ml, i) => ({ id: `w${i}`, date: list[0], time: `0${6 + i}:00`, ml, createdAt: i })),
        shopping: ['Elma', 'Muz', 'Nar', 'Üzüm'].map((name, i) => ({ id: `s${i}`, name, aisle: 'diger', source: 'manual', done: false, createdAt: i })),
        meals: [meal('m1', list[0])],
      });
      const check = async (target: Locator, store: string, left: number) => {
        await doubleTap(page, target, gap);
        expect(await rows(page, store)).toHaveLength(left - 1);
        await undo(page).click();
        await expect.poll(() => rows(page, store)).toHaveLength(left);
      };
      await check(page.getByRole('button', { name: /kaydını sil/ }).nth(1), 'weights', 5);

      await page.goto('./#/alisveris');
      await check(page.getByRole('button', { name: /kalemini sil/ }).nth(1), 'shopping', 4);

      await page.goto('./#/');
      await page.locator('summary', { hasText: 'su kayıtları' }).click();
      await check(page.getByRole('button', { name: /su kaydını sil/ }).nth(1), 'water', 4);

      await page.goto('./#/ogun/m1');
      const items = page.locator('.selected-items .item');
      await expect(items).toHaveCount(3);
      await doubleTap(page, items.getByRole('button', { name: /kalemini çıkar/ }).first(), gap);
      await expect(items).toHaveCount(2);
      await undo(page).click();
      await expect(items).toHaveCount(3);
    });
  }
});

test('H-19: fareyle çift tıklayınca bir satır silinir, art arda iki tıklama ikisini de siler', async ({ page }) => {
  await page.goto('./');
  const list = await days(page, 9);
  await start(page, '/kilo', { profile: [person()], weights: list.map((date, i) => ({ date, kg: 70 + i, updatedAt: i })) });
  const first = page.getByRole('button', { name: /kaydını sil/ }).first();
  await expect(first).toBeVisible();
  await page.waitForTimeout(500);
  await first.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const b = (await first.boundingBox())!;
  const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
  await page.mouse.click(x, y);
  await page.waitForTimeout(150);
  await page.mouse.down({ clickCount: 2 });
  await page.mouse.up({ clickCount: 2 });
  await page.waitForTimeout(400);
  expect(await rows(page, 'weights')).toHaveLength(8);
  await first.click();
  // Satır kalkmadan gelen tıklama yine aynı satıra düşer; ikinci tıklama sıradaki satıra basmalı
  await expect(page.getByRole('button', { name: /kaydını sil/ })).toHaveCount(7);
  await first.click();
  await expect.poll(() => rows(page, 'weights')).toHaveLength(6);
});

test.describe('H-23: kaydet, güncelle ve sil düğmesine çift dokunmak başka ekrana götürmez', () => {
  for (const gap of [0, 120, 250]) {
    test(`${gap} ms arayla`, async ({ page }) => {
      await page.goto('./');
      const today = await dayKey(page);
      await start(page, '/ekle', { profile: [person()], meals: [meal('m1', today)], favorites: [{ foodId: 'simit', createdAt: 1 }] });
      const home = async () => {
        await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bugün');
        expect(new URL(page.url()).hash).toBe('#/');
      };
      await page.locator('.dish-row button').first().click();
      await doubleTap(page, page.getByRole('button', { name: 'Öğünü kaydet' }), gap);
      await home();
      expect(await rows(page, 'meals')).toHaveLength(2);

      await page.goto('./#/ogun/m1');
      await doubleTap(page, page.getByRole('button', { name: 'Öğünü güncelle' }), gap);
      await home();

      await page.goto('./#/ogun/m1');
      await page.getByRole('button', { name: 'Öğünü sil' }).click();
      await doubleTap(page, page.getByRole('dialog').getByRole('button', { name: 'Öğünü sil' }), gap);
      await home();
      expect(await rows(page, 'meals')).toHaveLength(1);
      await undo(page).click();
      await expect.poll(() => rows(page, 'meals')).toHaveLength(2);
    });
  }
});

test('H-23: kayıt yavaş bitse de ikinci dokunuş alt menüye düşmez', async ({ page }) => {
  // Koruma, düğme ekrandan kalkınca 400 ms sürer. Yoğun bilgisayarda testin dokunuşu bundan geç giderse çift dokunma sayılmaz; baştan denenir.
  for (let attempt = 1; attempt <= 5; attempt++) {
    await start(page, '/ekle', { profile: [person()], favorites: [{ foodId: 'simit', createdAt: 1 }] });
    await page.locator('.dish-row button').first().click();
    const save = page.getByRole('button', { name: 'Öğünü kaydet' });
    const b = (await save.boundingBox())!;
    const before = (await rows(page, 'meals')).length;
    await save.evaluate((button) => {
      const w = window as unknown as { gap?: number };
      let gone = 0;
      new MutationObserver(() => {
        if (!gone && !button.isConnected) gone = performance.now();
      }).observe(document.body, { childList: true, subtree: true });
      addEventListener('pointerdown', (e) => gone && (w.gap ??= e.timeStamp - gone), true);
      // Yazma 900 ms bekler: açık bir işlem öğün tablosunu tutar
      const r = indexedDB.open('tabak');
      r.onsuccess = () => {
        const store = r.result.transaction('meals', 'readwrite').objectStore('meals');
        const end = performance.now() + 900;
        const hold = () => {
          store.count().onsuccess = () => (performance.now() < end ? hold() : r.result.close());
        };
        hold();
      };
    });
    await save.tap();
    await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'Bugün');
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(500);
    const gap = await page.evaluate(() => (window as unknown as { gap?: number }).gap);
    expect(gap).toBeDefined();
    if (gap! > 390) continue;
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bugün');
    expect(await rows(page, 'meals')).toHaveLength(before + 1);
    return;
  }
  throw new Error('ikinci dokunuş beş denemede de geç gitti; koruma sınanamadı');
});

test('çift dokunma koruması art arda basmayı, etiketi ve klavyeyi engellemez', async ({ page }) => {
  await page.goto('./');
  const today = await dayKey(page);
  await start(page, '/', { profile: [person()], meals: [meal('m1', today)], shopping: ['Elma', 'Muz'].map((name, i) => ({ id: `s${i}`, name, aisle: 'diger', source: 'manual', done: false, createdAt: i })) });
  await doubleTap(page, page.getByRole('button', { name: '+200 ml' }), 120);
  expect(await rows(page, 'water')).toHaveLength(2);

  await page.goto('./#/ogun/m1');
  // Menemen ve ayran aynı ölçüyle yazılı: biri hızlı, öteki yavaş artırılınca sonuç aynı olmalı
  const row = (n: number) => page.locator('.selected-items .item').nth(n);
  const more = (n: number) => row(n).getByRole('button', { name: /: artır/ });
  await doubleTap(page, more(0), 120);
  for (let i = 0; i < 2; i++) {
    await more(2).tap();
    await page.waitForTimeout(600);
  }
  expect(await row(0).locator('.item-portion').innerText()).toBe(await row(2).locator('.item-portion').innerText());

  // Etikete dokunmak kutuya ikinci bir tıklama gönderir
  await page.goto('./#/alisveris');
  await page.getByRole('button', { name: 'Kaydetmeden çık' }).tap();
  await page.getByText('Muz').tap();
  await expect(page.getByRole('checkbox', { name: /Muz/ })).toBeChecked();

  // Klavyeyle art arda silme çalışır
  for (const left of [1, 0]) {
    await page.getByRole('button', { name: /kalemini sil/ }).first().press('Enter');
    await expect.poll(() => rows(page, 'shopping')).toHaveLength(left);
  }
});

test('"Devam"a çift dokunmak sağlık sorularını atlamaz', async ({ page }) => {
  await page.goto('./#/ayarlar/profil?ilk=1');
  await page.getByLabel('Yaş').fill('34');
  await page.getByLabel('Boy').fill('165');
  await page.getByLabel('Kilo').fill('70');
  // Düğme iki adımda da parmağın altına denk gelsin
  await page.addStyleTag({ content: 'form .btn-block { position: fixed; bottom: 120px; left: 20px; width: 300px; z-index: 50 }' });
  await doubleTap(page, page.getByRole('button', { name: 'Devam' }), 120);
  await expect(page.getByText('Adım 2 / 3')).toBeVisible();
});

const question = (page: Page) => page.getByRole('dialog', { name: 'Kaydetmeden çıkılsın mı?' });
const answer = async (page: Page, name: string) => {
  await expect(question(page)).toBeVisible();
  await question(page).getByRole('button', { name }).click();
};

test('H-20: kaydedilmemiş alerji ve su sınırı sorulmadan kaybolmaz', async ({ page }) => {
  await start(page, '/ayarlar/tercihler', { profile: [person()] });
  const gluten = page.getByRole('checkbox', { name: 'Gluten' });
  const back = page.locator('.back-link');
  await back.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ayarlar');
  await page.getByRole('link', { name: /Tercihler ve alerjenler/ }).click();
  await gluten.check();
  await back.click();
  await answer(page, 'Vazgeç');
  await expect(gluten).toBeChecked();
  await page.goBack();
  await expect(question(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(gluten).toBeChecked();
  await page.getByRole('button', { name: 'Tercihleri kaydet' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ayarlar');
  expect((await rows(page, 'profile'))[0].allergens).toEqual(['gluten']);

  // Evdeki malzeme ve hekimin su sınırı da aynı
  await page.getByRole('link', { name: /Tercihler ve alerjenler/ }).click();
  await page.getByLabel('Malzeme', { exact: true }).fill('yumurta');
  await page.getByRole('button', { name: 'Ekle', exact: true }).click();
  await page.getByRole('link', { name: 'Kilo', exact: true }).click();
  await answer(page, 'Kaydetmeden çık');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Kilo');
  await page.goto('./#/ayarlar/su');
  await page.getByText('Hekimimin belirlediği sıvı hedefi').click();
  await back.click();
  await expect(question(page)).toBeVisible();
});

test('H-21: dolu pencere sorulmadan kapanmaz, boş pencere sormaz', async ({ page }) => {
  await start(page, '/ayarlar/yemekler', { profile: [person()] });
  const add = page.getByRole('button', { name: 'Özel yemek ekle' });
  const sheet = page.getByRole('dialog', { name: 'Özel yemek ekle' });
  const ways = [() => page.keyboard.press('Escape'), () => page.mouse.click(4, 4), () => sheet.getByRole('button', { name: 'Kapat' }).click()];
  for (const close of ways) {
    await add.click();
    await expect(sheet).toBeVisible();
    await close();
    await expect(sheet).toBeHidden();
  }
  await add.click();
  await sheet.getByLabel('Yemeğin adı').fill('Ev böreği');
  for (const close of ways) {
    await close();
    await answer(page, 'Vazgeç');
    await expect(sheet.getByLabel('Yemeğin adı')).toHaveValue('Ev böreği');
  }
  // Telefonun geri tuşu ekranı kapatır; o da sorar
  await page.goBack();
  await expect(question(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(question(page)).toBeHidden();
  // Tarayıcı ikinci Escape'te sormadan kapatabilir
  await sheet.evaluate((d: HTMLDialogElement) => d.close());
  await answer(page, 'Kaydetmeden çık');
  await expect(sheet).toBeHidden();
  await add.click();
  await expect(sheet.getByLabel('Yemeğin adı')).toHaveValue('');
  await sheet.getByLabel('Yemeğin adı').fill('Ev böreği');
  await sheet.getByLabel('Ölçü gramajı').fill('100');
  await sheet.getByLabel(/Enerji/).fill('250');
  await sheet.getByRole('button', { name: 'Yemeği kaydet' }).click();
  await expect(sheet).toBeHidden();
  await expect(question(page)).toBeHidden();

  // Yazarak ekleme; pencere kapanınca altındaki öğünün koruması sürer
  await page.goto('./#/ekle');
  await page.getByRole('button', { name: 'Yaz, söyle' }).click();
  const text = page.getByRole('dialog', { name: 'Yazarak veya söyleyerek ekle' });
  await text.getByLabel('Ne yediniz?').fill('1 simit');
  await text.getByRole('button', { name: 'Yemekleri bul' }).click();
  await expect(text.getByRole('list', { name: 'Bulunan yemekler' })).toBeVisible();
  await text.getByRole('button', { name: '1 yemeği ekle' }).click();
  await expect(text).toBeHidden();
  await page.getByRole('button', { name: 'Yaz, söyle' }).click();
  await text.getByLabel('Ne yediniz?').fill('2 elma');
  await page.mouse.click(4, 4);
  await answer(page, 'Kaydetmeden çık');
  await expect(text).toBeHidden();
  await page.goBack();
  await expect(question(page)).toContainText('Bu öğünde yaptığınız değişiklikler kaybolacak.');
  await answer(page, 'Kaydetmeden çık');

  // Şişkinlik notu
  await page.goto('./#/');
  await page.getByRole('button', { name: /Şişkinlik notu/ }).click();
  const note = page.getByRole('dialog', { name: 'Şişkinlik notu' });
  await note.getByLabel('Not').fill('akşam');
  await note.getByRole('button', { name: 'Kapat' }).click();
  await expect(question(page)).toBeVisible();
});

test('H-22: silince klavye odağı sıradaki satıra, satır kalmayınca başlığa geçer', async ({ page }) => {
  await page.goto('./');
  const list = await days(page, 2);
  const two = ['Elma', 'Muz'];
  const plan = (id: string, name: string): Row => ({ id, date: list[0], type: 'ogle', items: [item(id, name)], createdAt: 1 });
  const recipe = { servings: 2, yieldGrams: 400, items: two.map((n) => item(`malz-${n}`, n)) };
  await start(page, '/kilo', {
    profile: [person()],
    settings: [{ key: 'onboarded', value: true }, { key: 'aiCardClosed', value: false }],
    weights: list.map((date, i) => ({ date, kg: 70 + i, updatedAt: i })),
    water: [100, 110].map((ml, i) => ({ id: `w${i}`, date: list[0], time: `0${6 + i}:00`, ml, createdAt: i })),
    // İki reyon: son satırı silinen reyon kaybolunca odak öteki reyona geçer
    shopping: [{ id: 's0', name: 'Elma', aisle: 'sebze', source: 'manual', done: false, createdAt: 1 }, { id: 's1', name: 'Muz', aisle: 'diger', source: 'manual', done: false, createdAt: 1 }],
    foods: [...two.map((n) => own(`ozel-${n}`, n)), own('ozel-t', 'Tarifim', { recipe })],
    meals: [{ id: 'm1', date: list[0], time: '08:00', type: 'kahvalti', items: two.map((n) => item(`x-${n}`, n)), createdAt: 1, updatedAt: 1 }],
    plans: [plan('p1', 'Elma'), plan('p2', 'Muz')],
  });
  const focused = () => page.evaluate(() => {
    const e = document.activeElement;
    return !e || e === document.body ? 'KAYIP' : `${e.tagName} ${(e as HTMLElement).innerText.replace(/\s+/g, ' ')}`;
  });
  /** Sırayla siler: her silmeden sonra odağın olması gereken yer */
  async function removeAll(button: RegExp, expected: RegExp[], confirm?: () => Promise<void>) {
    for (const e of expected) {
      await page.getByRole('button', { name: button }).first().press('Enter');
      await confirm?.();
      await expect.poll(focused).toMatch(e);
    }
  }
  await removeAll(/kaydını sil/, [/^LI 71 kg/, /^H1 Kilo/]);
  await page.goto('./#/alisveris');
  await removeAll(/kalemini sil/, [/^LI Muz/, /^H1 Alışveriş listesi/]);
  await page.goto('./#/ayarlar/yemekler');
  await removeAll(/(Elma|Muz) yemeğini sil/, [/^LI .*Muz/, /^LI .*Tarifim/], () => page.getByRole('dialog').getByRole('button', { name: 'Yemeği sil' }).press('Enter'));
  await page.goto('./#/tarif/ozel-t/duzenle');
  await removeAll(/malzemesini çıkar/, [/^LI Muz/, /^H2 Malzemeler/]);
  await page.goto('./#/');
  await page.getByRole('button', { name: 'Kaydetmeden çık' }).click();
  await page.getByRole('button', { name: 'Şimdi değil' }).press('Enter');
  await expect.poll(focused).toMatch(/^H1 Bugün/);
  await page.locator('summary', { hasText: 'su kayıtları' }).click();
  await removeAll(/su kaydını sil/, [/^LI 07:00/, /^H2 Su/]);
  await page.goto('./#/plan');
  const row = page.locator('.plan-day li button');
  for (const e of [/^LI .*Muz/, /^H/]) {
    await row.first().press('Enter');
    await page.getByRole('button', { name: 'Plandan çıkar' }).press('Enter');
    await expect.poll(focused).toMatch(e);
  }
  await page.goto('./#/ogun/m1');
  await removeAll(/kalemini çıkar/, [/^LI .*Muz/, /^H/]);
});

test('H-24, H-25: yemekle söylenen su bildirilir; fotoğrafsız öğünde fotoğraftan söz edilmez', async ({ page }) => {
  await page.goto('./');
  await start(page, '/ekle', { profile: [person()], meals: [meal('m1', await dayKey(page))] });
  await page.getByRole('button', { name: 'Yaz, söyle' }).click();
  const sheet = page.getByRole('dialog');
  const hint = sheet.getByText('Suyu Bugün ekranından ekleyin.');
  for (const [text, water] of [['mercimek çorbası ve 2 bardak su', true], ['su', true], ['mercimek çorbası', false]] as const) {
    await sheet.getByLabel('Ne yediniz?').fill(text);
    await sheet.getByRole('button', { name: 'Yemekleri bul' }).click();
    await expect(hint).toHaveCount(water ? 1 : 0);
    await expect(sheet.getByText('Yemek bulunamadı', { exact: false })).toHaveCount(0);
    await expect(sheet.getByRole('list', { name: 'Bulunan yemekler' })).toHaveCount(text === 'su' ? 0 : 1);
  }
  await page.goto('./#/');
  await question(page).getByRole('button', { name: 'Kaydetmeden çık' }).click().catch(() => {});
  await page.goto('./#/ogun/m1');
  await page.getByRole('button', { name: 'Öğünü sil' }).click();
  await expect(page.getByRole('dialog')).toContainText('Hemen ardından geri alabilirsiniz.');
  await expect(page.getByRole('dialog')).not.toContainText('Fotoğraf');
});

/** Sayfa yana kayıyor mu, görünen yazı ekranın dışına çıkıyor mu */
const overflow = (page: Page) =>
  page.evaluate(() => {
    const width = window.screen.width;
    const scrolls = (e: Element | null): boolean => !!e && (/auto|scroll/.test(getComputedStyle(e).overflowX) || scrolls(e.parentElement));
    const out = [...document.querySelectorAll('#main *')].filter((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.right > width + 1 && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) && !e.closest('.visually-hidden') && !scrolls(e.parentElement);
    });
    const wide = [...document.querySelectorAll('#main *')].filter((e) => e.getBoundingClientRect().right > width + 1 && !scrolls(e.parentElement)).map((e) => `${e.tagName}.${e.getAttribute('class')}`);
    return [document.documentElement.scrollWidth > width + 1 ? `sayfa ${document.documentElement.scrollWidth}: ${wide.slice(0, 5).join(' ')}` : '', ...out.map((e) => e.textContent!.slice(0, 30))].filter(Boolean);
  });

/** Ekranı baştan açar ve durulmasını bekler: "Yükleniyor" derken ölçülen ekran taşmayı gizler. Kapalı bölümler de açılır. */
async function settle(page: Page, route: string) {
  await page.goto('about:blank');
  await page.goto(`./#${route}`);
  await page.waitForFunction(() => {
    const w = window as Window & { seen?: string; since?: number };
    const main = document.querySelector<HTMLElement>('#main');
    if (!main?.querySelector('h1, .empty strong') || main.querySelector('[aria-busy="true"]') || w.seen !== main.innerText) {
      w.seen = main?.innerText;
      w.since = performance.now();
      return false;
    }
    return performance.now() - w.since! > 300;
  }, null, { polling: 50 });
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
  await page.waitForTimeout(100);
}

test.describe('dar ekran', () => {
  for (const width of [320, 412]) {
    test(`H-26, H-28: ${width} px'te birim rakamın yanında durur, uzun ad taşmaz`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.goto('./');
      const list = await days(page, 5);
      await start(page, '/kilo', { profile: [person()], weights: list.map((date) => ({ date, kg: 102.4, updatedAt: 1 })), foods: [own('ozel-t', 'Zeytinyağlılarımızdan', { recipe: { servings: 2, yieldGrams: 400, items: [item('malz-sogan', 'Soğan')] } })] });
      for (const units of ['metric', 'us']) {
        await page.evaluate((u) => localStorage.setItem('tabak-birim', u), units);
        await page.reload();
        const values = page.locator('.weight-lead dd');
        await expect(values).toHaveCount(2);
        for (const dd of await values.all()) {
          // Rakamın ve birimin satırı aynıysa alt kenarları yakındır
          const gap = await dd.evaluate((el) => {
            const number = document.createRange();
            number.selectNode(el.firstChild!);
            return el.querySelector('.unit')!.getBoundingClientRect().top - number.getBoundingClientRect().bottom;
          });
          expect(gap).toBeLessThan(-8);
        }
        expect(await overflow(page)).toEqual([]);
      }
      for (const screen of ['/tarif/ozel-t', '/tarif/ozel-t/duzenle', '/tarif']) {
        await page.goto(`./#${screen}`);
        await expect(page.getByText('Zeytinyağlılarımızdan').first()).toBeVisible();
        expect(await overflow(page), screen).toEqual([]);
      }
    });
  }
});

for (const width of [360, 412]) test(`H-27: ${width} px'te yazı iki katına çıkınca ekranlar yana kaymaz, Bugün'deki sayılar üst üste binmez`, async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width, height: 839 });
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => {
    const s = document.createElement('style');
    s.textContent = 'html{font-size:200%!important}';
    document.documentElement.append(s);
  }));
  await page.goto('./');
  await expect(page.locator('h1')).toBeVisible();
  expect(await overflow(page), 'karşılama').toEqual([]);
  const list = await days(page, 5);
  const food = (id: string, name: string) => item(id, name, 250);
  await start(page, '/', {
    profile: [person()],
    weights: list.map((date) => ({ date, kg: 68.4, updatedAt: 1 })),
    meals: [meal('m1', list[0], { items: [food('kuru-fasulye', 'Kuru fasulye (etsiz)'), { ...food('pirinc-pilavi', 'Pirinç pilavı'), guess: 'medium' }] }), meal('m2', list[1])],
    plans: [{ id: 'p1', date: list[0], type: 'aksam', items: [food('menemen', 'Menemen')], createdAt: 1 }],
    foods: [own('ozel-1', 'Babaannemin böreği')],
    favorites: ['menemen', 'mercimek-corbasi', 'yogurt'].map((foodId, i) => ({ foodId, createdAt: i })),
  });
  const boxes = (sel: string) => page.locator(sel).evaluateAll((els) => els.map((e) => {
    const range = document.createRange();
    range.selectNodeContents(e);
    const r = range.getBoundingClientRect();
    return [r.left, r.right, r.top, r.bottom];
  }));
  const overlaps = (b: number[][]) => b.some((p, i) => b.slice(i + 1).some((q) => Math.min(p[1], q[1]) - Math.max(p[0], q[0]) > 1 && Math.min(p[3], q[3]) - Math.max(p[2], q[2]) > 1));
  await expect(page.locator('.macro-row')).toHaveCount(3);
  expect(overlaps(await boxes('.macro-row .val'))).toBe(false);
  const settings = ['', '/su', '/tercihler', '/yemekler', '/yedek', '/hatirlatici', '/gorsel', '/bilgi', '/gizlilik', '/hatalar', '/hakkinda', '/yapay-zeka', '/kaynaklar', '/profil', '/profil?ilk=1'];
  for (const s of ['/', `/gun/${list[3]}`, '/ekle', '/ogun/m1', '/gecmis', '/rapor', '/rapor?tur=ay', '/kilo', '/tasi', '/plan', '/alisveris', '/tarif', '/tarif/yeni', '/tarif/menemen', ...settings.map((x) => `/ayarlar${x}`), '/yok']) {
    await settle(page, s);
    expect(await overflow(page), s).toEqual([]);
    if (s === '/ekle') expect(overlaps(await boxes('.dish-row button > span:not(.dish)'))).toBe(false);
    if (s === '/ogun/m1') {
      const [text, button] = [(await page.locator('.savebar .range').boundingBox())!, (await page.locator('.savebar .btn').boundingBox())!];
      expect(text.x + text.width).toBeLessThanOrEqual(button.x);
    }
  }
});

test.describe('fotoğraf ve model', () => {
  test.use({ serviceWorkers: 'block' });
  const cached = (page: Page) => page.evaluate(async () => {
    const c = await caches.open('tabak-gorsel-siglip2');
    for (const f of ['model.json', 'tabak-ayir-2.onnx']) await c.put(`/sahte/${f}`, new Response('{}'));
  });

  test('"Fotoğrafa dokunarak seç" fotoğrafın hemen altında, önerilerin üstünde', async ({ page }) => {
    const worker = `onmessage = (e) => {
      if (e.data.type === 'init') postMessage({ type: 'ready', ms: 1 });
      if (e.data.type === 'classify') postMessage({ type: 'result', id: e.data.id, ms: 9, guesses: ['kuru-fasulye', 'pirinc-pilavi', 'nohut', 'cacik'].map((id) => ({ id, score: 0.09 })) });
    };`;
    await page.route(/vision\.worker[-.]/, (r) => r.fulfill({ contentType: 'text/javascript', body: worker }));
    await start(page, '/', { settings: [{ key: 'onboarded', value: true }, { key: 'visionEnabled', value: true }, { key: 'cloudCardClosed', value: true }] });
    await cached(page);
    await page.getByLabel('Fotoğrafla öğün ekle').setInputFiles('public/yemek/kuru-fasulye.webp');
    const pick = page.getByRole('button', { name: 'Fotoğrafa dokunarak seç' });
    await expect(page.getByRole('group', { name: 'Olası yemekler' }).getByRole('button')).toHaveCount(4);
    const bottom = (b: { y: number; height: number } | null) => b!.y + b!.height;
    const below = (await pick.boundingBox())!.y - bottom(await page.locator('.stage').boundingBox());
    expect(below).toBeGreaterThanOrEqual(0);
    expect(below).toBeLessThan(24);
    await pick.press('Enter');
    await expect(page.locator('.spot-layer')).toBeFocused();
    await page.getByRole('button', { name: 'Bütün fotoğrafa dön' }).press('Enter');
    await expect(pick).toBeFocused();
  });

  test('H-21: eksik ürünün doldurulan değerleri sorulmadan kaybolmaz', async ({ page }) => {
    const product = { code: '8690000000012', product_name: 'Örnek kraker', nutriments: { 'energy-kcal_100g': 450, proteins_100g: 8 } };
    await page.context().route('https://world.openfoodfacts.org/**', (r) => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ status: 1, product }) }));
    await start(page, '/ekle', { profile: [person()] });
    const sheet = page.locator('dialog[open]').first();
    for (const filled of [false, true]) {
      await page.getByRole('button', { name: 'Barkod', exact: true }).click();
      await page.getByLabel('Barkod numarası').fill('8690000000012');
      await page.getByRole('button', { name: 'Ürünü bul' }).click();
      await expect(sheet.getByRole('button', { name: 'Ürünü kaydet' })).toBeVisible();
      if (filled) await sheet.getByLabel(/Karbonhidrat/).fill('60');
      await sheet.getByRole('button', { name: 'Kapat' }).click();
      if (filled) await answer(page, 'Vazgeç');
      else await expect(sheet).toHaveCount(0);
    }
    await expect(sheet.getByLabel(/Karbonhidrat/)).toHaveValue('60');
  });

  test('Ş-11: model cihazda ama kapalıyken karttan silinebilir', async ({ page }) => {
    await start(page, '/', { profile: [person()], settings: [{ key: 'onboarded', value: true }, { key: 'aiCardClosed', value: false }] });
    const files = () => page.evaluate(async () => (await (await caches.open('tabak-gorsel-siglip2')).keys()).length);
    const remove = page.getByRole('button', { name: 'Dosyaları sil' });
    await expect(page.getByRole('button', { name: /İndir/ })).toBeVisible();
    await expect(remove).toHaveCount(0);
    await cached(page);
    await page.goto('./#/kilo');
    await page.goto('./#/');
    await expect(page.getByRole('button', { name: 'Aç', exact: true })).toBeVisible();
    await remove.click();
    await page.getByRole('dialog').getByRole('button', { name: 'Dosyaları sil' }).click();
    await expect(page.getByRole('button', { name: /İndir/ })).toBeVisible();
    expect(await files()).toBe(0);
  });
});

test('H-29: İngilizcede yedek dosyasının adı ve kaynaklar İngilizcedir', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.setItem('tabak-dil', 'en'));
  await start(page, '/ayarlar/yedek', { profile: [person()], meals: [meal('m1', '2026-10-01')] });
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^(Save|Download).*backup|^Back up/i }).first().click()]);
  expect(download.suggestedFilename()).toMatch(/^yemilo-backup-full-no-photos-\d{4}-\d{2}-\d{2}\.json$/);
  await page.goto('./#/ayarlar/kaynaklar');
  await expect(page.getByText(/Mifflin MD et al\./)).toBeVisible();
  await expect(page.locator('#main')).not.toContainText('ve ark.');
});

test('Ş-14: uzun özel yemek listesinde arama alanı çıkar', async ({ page }) => {
  const foods = (n: number) => Array.from({ length: n }, (_, i) => own(`ozel-${i}`, i === 7 ? 'Babaannemin böreği' : `Yemek ${i}`));
  await start(page, '/ayarlar/yemekler', { foods: foods(20) });
  const search = page.getByRole('searchbox', { name: 'Özel yemek ara' });
  const list = page.locator('#main .list > li');
  await expect(list).toHaveCount(20);
  await expect(search).toHaveCount(0);
  await start(page, '/ayarlar/yemekler', { foods: foods(21) });
  await search.fill('böreği');
  await expect(list).toHaveCount(1);
  await expect(list).toContainText('Babaannemin böreği');
  await search.fill('zzz');
  await expect(page.getByText('“zzz” listede yok.')).toBeVisible();
});

test('kilo listesi son 10 ölçümü gösterir, içe aktarma hemen altındadır', async ({ page }) => {
  await page.goto('./');
  const list = await days(page, 14);
  await start(page, '/kilo', { profile: [person()], weights: list.map((date, i) => ({ date, kg: 70 + i, updatedAt: i })) });
  const items = page.locator('.long-list > li');
  await expect(items).toHaveCount(10);
  await expect(page.getByText('14 kayıt')).toBeVisible();
  await page.getByRole('button', { name: 'Tümünü göster' }).press('Enter');
  await expect(items).toHaveCount(14);
  await expect(items.nth(10)).toBeFocused();
  await expect(page.getByRole('button', { name: 'Tümünü göster' })).toHaveCount(0);
});
