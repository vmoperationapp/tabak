import { t } from '../lib/i18n';
import { SOURCES } from '../lib/nutrition';
import { href } from '../lib/router';
import { IconInfo } from '../components/Icons';

/** "Bilgi ve yasal" altındaki sayfalar: günlük ekranlarda yeri olmayan, yine de bulunması gereken bilgiler. */
export function TargetMethod() {
  return (
    <div className="prose">
      <ul>
        <li>{t('Dinlenirken harcanan enerji Mifflin–St Jeor denklemiyle bulunur: 10 × kilo + 6,25 × boy − 5 × yaş; kadında −161, erkekte +5, belirtilmezse −78.')}</li>
        <li>{t('Sonuç, hareket düzeyinize göre 1,2–1,9 ile çarpılır.')}</li>
        <li>{t('Kilo vermede haftada 0,25 ya da 0,5 kg için günlük açık hesaplanır (1 kg ≈ 7.700 kcal). Açık, harcamanın %25’ini geçmez.')}</li>
        <li>{t('Hedef kadında 1.200, erkekte 1.500, belirtilmezse 1.350 kcal’nin altına inmez. Vücut kitle indeksi 18,5’in altındaysa açık uygulanmaz.')}</li>
        <li>{t('Protein kilo başına 1,0 g, kilo vermede 1,2 g’dır (enerjinin %15–30’u). Yağ enerjinin %30’u, kalanı karbonhidrattır.')}</li>
        <li>{t('18 yaş altında, hamilelikte, emzirmede, yeme bozukluğu öyküsünde ve özel tıbbi beslenmede otomatik hedef ve kalori açığı üretilmez.')}</li>
      </ul>
      <p className="note">
        <IconInfo />
        <span>{t('Hesaplar yaklaşıktır, tıbbi tavsiye değildir. Harcamanız %10–20 farklı olabilir; hedefi uzmanınızla ayarlayın.')}</span>
      </p>
      <p>
        <a href={href('/ayarlar/kaynaklar')}>{t('Kaynaklar')}</a>
      </p>
    </div>
  );
}

export function AiInfo() {
  return (
    <div className="prose">
      <ul>
        <li>{t('Fotoğrafı internette incelemeyi açmadıysanız yapay zekâ telefonunuzda çalışır; fotoğrafınız gönderilmez.')}</li>
        <li>{t('Fotoğraftaki yemeğin adını önerir, doğrusunu siz seçersiniz.')}</li>
        <li>{t('Gram ve kalori ölçmez. Miktar tahmindir, siz düzeltirsiniz.')}</li>
        <li>{t('Yanılabilir ve her yemeği tanımaz. Alerjiniz varsa içeriği kendiniz kontrol edin.')}</li>
        <li>{t('Etiket okuma da böyle çalışır; okunan değerleri paketle karşılaştırın.')}</li>
      </ul>
    </div>
  );
}

/** Özet; metinlerin tamamını scripts/build-licenses.mjs üretir */
const COMPONENTS = [
  ['React, Zod, ONNX Runtime Web, zxing-wasm, barcode-detector, Workbox', 'MIT'],
  ['Dexie', 'Apache-2.0'],
  [t('Yemek tanıma: SigLIP 2 (Google)'), 'Apache-2.0'],
  [t('Etiket okuma: PP-OCRv5 ve PP-OCRv6 (PaddleOCR)'), 'Apache-2.0'],
  ['Manrope, Young Serif', 'SIL OFL 1.1'],
  [t('Örnek yemek fotoğrafları (Wikimedia Commons)'), t('CC0, CC BY ve CC BY-SA; yazarları lisans dosyasında')],
  [t('USDA FoodData Central verisi'), t('kamu malı (CC0)')],
  [t('Open Food Facts verisi'), 'ODbL 1.0'],
];

export function DataSources() {
  return (
    <div className="prose">
      <section className="prose">
        <h2>{t('Yemek değerleri')}</h2>
        <ul>
          <li>{t('100 g için yaklaşık değerlerdir; ev tarifleri ve genel besin tablolarından (USDA, TürKomp gibi) derlenmiş tahminlerdir, laboratuvar ölçümü değildir.')}</li>
          <li>{t('Yağ ve porsiyona göre %20–30 değişebilir. Kase, dilim ve kaşık gramları da yaklaşıktır.')}</li>
          <li>{t('Lif, vitamin ve mineraller USDA’dan gelir ya da malzemelerden hesaplanır; pişirmede C vitamininin %40’ı, folatın %30’u düşülür. Verisi olmayan yemek sıfır sayılmaz.')}</li>
          <li>{t('Paketli ürünleri Open Food Facts gönüllüleri girer; paketle karşılaştırın.')}</li>
        </ul>
      </section>

      <section className="prose">
        <h2>{t('Kaynaklar')}</h2>
        <ol>
          {SOURCES.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noreferrer noopener">
                {s.label}
              </a>
            </li>
          ))}
        </ol>
      </section>

      <section className="prose">
        <h2>{t('Lisanslar')}</h2>
        <ul>
          {COMPONENTS.map(([name, license]) => (
            <li key={name}>{`${name}: ${license}`}</li>
          ))}
        </ul>
        <p>
          <a href="./lisanslar.txt" target="_blank" rel="noopener">{t('Lisans metinlerinin tamamı')}</a>
        </p>
      </section>
    </div>
  );
}
