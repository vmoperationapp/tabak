import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

/**
 * Barkod çözücü. iPhone'da (Safari) yerleşik BarcodeDetector olmadığı için her tarayıcıda aynı
 * ZXing WASM çözücüsü kullanılır; dosya uygulamayla aynı adresten gelir (CDN yok) ve yalnız
 * barkod sayfası açılınca yüklenir. Görüntü cihazdan çıkmaz.
 */
export interface Scanner {
  detect: (source: CanvasImageSource & ImageBitmapSource) => Promise<string | null>;
}

let scanner: Promise<Scanner> | null = null;

export function loadScanner(): Promise<Scanner> {
  scanner ??= (async () => {
    const [{ BarcodeDetector, prepareZXingModule }, { purgeZXingModule }] = await Promise.all([import('barcode-detector/ponyfill'), import('zxing-wasm/reader')]);
    // Dosya gerçekten yüklenene kadar bekle; başarısızsa sonraki denemede yeniden indirilsin
    const ready = prepareZXingModule({ fireImmediately: true, overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) } });
    try {
      await ready;
    } catch (e) {
      purgeZXingModule();
      throw e;
    }
    const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a'] });
    return {
      async detect(source) {
        const found = await detector.detect(source);
        return found[0]?.rawValue ?? null;
      },
    };
  })();
  scanner.catch(() => {
    scanner = null;
  });
  return scanner;
}
