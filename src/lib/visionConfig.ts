/**
 * Fotoğraftan öneri (deneysel) için model ayarları.
 *
 * Model: Google SigLIP base patch16-224 (Apache-2.0), Xenova'nın ONNX dönüşümü.
 * Yöntem: sıfır atış. Katalog yemeklerinin metin gömmeleri derleme sırasında hesaplanır
 * (scripts/build-vision-embeddings.mjs → scripts/ml/text-labels.json), sonra fotoğraflarla
 * düzeltilir (scripts/ml/head-train.py → public/models/tabak-labels.json); cihazda yalnız
 * 4-bit görüntü kodlayıcı çalışır ve fotoğraf cihazdan çıkmaz.
 * Değerlendirme: docs/gorsel-model.md
 */
export const VISION_MODEL = {
  id: 'Xenova/siglip-base-patch16-224',
  revision: '4649052661e53c7000355844105f8a1792088239',
  dtype: 'q4',
  /** Görüntü kodlayıcı dosyasının yaklaşık boyutu (indirme uyarısı için) */
  approxDownloadMb: 64,
  license: 'Apache-2.0',
} as const;

/** Bu benzerliğin altında "tanınamadı" denir (kapsam dışı görsellerle ayarlandı). */
export const MIN_SCORE = 0.04;
/** SigLIP girişi: 224×224, piksel değeri (x/255 − 0,5) / 0,5 (preprocessor_config.json) */
export const INPUT_SIZE = 224;
/** Gösterilen öneri sayısı. Dünya mutfağı eklenince 3'te kalmak Türk yemeklerini geriletiyordu (docs/kendi-model.md). */
export const TOP_K = 4;
/**
 * Model dosyalarının önbellek adı. Aynı github.io kökünde başka uygulamalar olabileceği için
 * transformers.js'in genel 'transformers-cache' adı yerine uygulamaya özel ad kullanılır.
 */
export const MODEL_CACHE = 'tabak-transformers';
