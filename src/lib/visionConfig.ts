/**
 * Fotoğraftan öneri (deneysel) için model ayarları.
 *
 * Model: Google SigLIP 2 base patch16-224 (Apache-2.0), 8 bit (scripts/ml/model-export.py). Uygulamayla aynı adresten, kullanıcı
 * isterse bir kez indirilir. Yöntem: fotoğraf özeti yemek etiketleriyle karşılaştırılır. Etiketler yemek tanımlarının metin
 * gömmelerinden başlar (scripts/ml/text-embed.py → scripts/ml/text-labels.json), sonra fotoğraflarla düzeltilir
 * (scripts/ml/head-train.py → public/models/tabak-labels-2.json). Fotoğraf cihazdan çıkmaz. Değerlendirme: docs/gorsel-model.md
 */
export const VISION_MODEL = {
  id: 'google/siglip2-base-patch16-224',
  /** public/models altındaki klasör; model değişirse numarayı artır */
  dir: 'siglip2-1',
  /** Tabaktaki yiyecekleri ayıran ek model (scripts/ml/ayir/disa_aktar.py); değişirse adındaki numarayı artır */
  splitter: 'tabak-ayir-1.onnx',
  splitterMb: 20,
  /** Yaklaşık indirme (indirme uyarısı için): model, ayırma dosyası ve çalıştırıcı */
  approxDownloadMb: 121,
  license: 'Apache-2.0',
} as const;

/** Yemek etiketleri. Yalnız kendi modeliyle anlamlıdır: model değişirse adı da değişir, yoksa önbellekteki eski etiketler yeni modelle çalışır. */
export const LABELS_FILE = 'tabak-labels-2.json';

/** En iyi öneri bu benzerliğin altındaysa "tanınamadı" denir. Yalnız eğitim fotoğraflarıyla seçildi (head-train.py cv-esik). */
export const MIN_BEST = 0.07;
/** Sonraki önerilerin en düşük benzerliği */
export const MIN_SCORE = 0.04;
/** SigLIP girişi: 224×224, piksel değeri (x/255 − 0,5) / 0,5 (preprocessor_config.json) */
export const INPUT_SIZE = 224;
/** Gösterilen öneri sayısı. Dünya mutfağı eklenince 3'te kalmak Türk yemeklerini geriletiyordu (docs/kendi-model.md). */
export const TOP_K = 4;
/**
 * Model dosyalarının önbellek adı: aynı github.io kökündeki başka uygulamalarla karışmasın diye uygulamaya özel.
 * OLD_CACHES önceki sürümün modelidir (4 bit SigLIP, 64 MB); yenisi inince ya da özellik kapatılınca silinir.
 */
export const MODEL_CACHE = 'tabak-gorsel-siglip2';
export const OLD_CACHES: string[] = ['tabak-transformers'];
