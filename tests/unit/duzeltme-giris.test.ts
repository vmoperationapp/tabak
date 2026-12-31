import { readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getSetting, setSetting } from '../../src/lib/db';
import { OCR_BYTES, RUNTIME, VISION_MB, VISION_MODEL } from '../../src/lib/visionConfig';
import { missingVisionMb, readBytes, SILENCE_MS } from '../../src/lib/visionDownload';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('düğmede yazan indirme boyutu', () => {
  it('depodaki dosyalarla aynıdır', () => {
    expect([...VISION_MODEL.partBytes]).toEqual(JSON.parse(readFileSync(`public/models/${VISION_MODEL.dir}/model.json`, 'utf8')).parts);
    expect(statSync(`public/models/${VISION_MODEL.splitter}`).size).toBe(VISION_MODEL.splitterBytes);
    expect(statSync('public/ocr/ppocr-1/det.onnx').size + statSync('public/ocr/ppocr-1/rec.onnx').size).toBe(OCR_BYTES);
    const wasm = readFileSync('node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm');
    expect(Math.abs(wasm.length / RUNTIME.unpacked - 1)).toBeLessThan(0.05);
    expect(Math.abs(gzipSync(wasm).length / RUNTIME.download - 1)).toBeLessThan(0.1);
  });

  it('yarıda kalan indirmede yalnız kalan parçalar sayılır', async () => {
    const have: string[] = [];
    vi.stubGlobal('caches', { open: async () => ({ keys: async () => have.map((url) => ({ url })) }) });
    expect(await missingVisionMb()).toBe(VISION_MB);
    have.push(`http://x/yemilo/models/${VISION_MODEL.dir}/0.bin`, `http://x/yemilo/models/${VISION_MODEL.dir}/1.bin`);
    expect(await missingVisionMb()).toBe(VISION_MB - 40);
    // Model tamam, yalnız ayırma dosyası eksik (eski sürümden gelen kişi)
    have.push(`http://x/yemilo/models/${VISION_MODEL.dir}/model.json`);
    expect(await missingVisionMb()).toBe(20);
    have.push(`http://x/yemilo/models/${VISION_MODEL.splitter}`);
    expect(await missingVisionMb()).toBe(0);
  });
});

describe('askıda kalan indirme', () => {
  it('30 saniye veri gelmezse kesilir, isteğin kendisi de durur', async () => {
    vi.useFakeTimers();
    let signal: AbortSignal | undefined;
    vi.stubGlobal('fetch', (_u: string, o: { signal: AbortSignal }) => ((signal = o.signal), new Promise(() => {})));
    const failed = expect(readBytes('/a.bin')).rejects.toThrow('Veri gelmiyor');
    await vi.advanceTimersByTimeAsync(SILENCE_MS - 1);
    expect(signal!.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await failed;
    expect(signal!.aborted).toBe(true);
  });

  it('yavaş ama süren indirme kesilmez; veri yarıda durursa kesilir', async () => {
    vi.useFakeTimers();
    let push!: (b: number) => void;
    let close!: () => void;
    vi.stubGlobal('fetch', async () => new Response(new ReadableStream({ start: (c) => ((push = (b) => c.enqueue(Uint8Array.of(b))), (close = () => c.close())) })));
    const slow = readBytes('/a.bin');
    for (const b of [1, 2, 3]) {
      await vi.advanceTimersByTimeAsync(SILENCE_MS - 5000);
      push(b);
    }
    await vi.advanceTimersByTimeAsync(0);
    close();
    expect([...(await slow)]).toEqual([1, 2, 3]);

    const stuck = expect(readBytes('/a.bin')).rejects.toThrow('Veri gelmiyor');
    await vi.advanceTimersByTimeAsync(0);
    push(1);
    await vi.advanceTimersByTimeAsync(SILENCE_MS + 5000);
    await stuck;
  });
});

describe('indirme durumu', () => {
  class FakeWorker {
    static last: FakeWorker;
    static count = 0;
    onmessage?: (e: { data: unknown }) => void;
    onerror?: () => void;
    terminated = false;
    constructor() {
      FakeWorker.last = this;
      FakeWorker.count++;
    }
    postMessage() {}
    terminate() {
      this.terminated = true;
    }
    say(data: unknown) {
      this.onmessage?.({ data });
    }
  }
  let setup: typeof import('../../src/lib/visionSetup');
  let vision: typeof import('../../src/lib/vision');
  beforeEach(async () => {
    vi.resetModules();
    FakeWorker.count = 0;
    vi.stubGlobal('Worker', FakeWorker);
    vi.stubGlobal('navigator', { onLine: true });
    vision = await import('../../src/lib/vision');
    setup = await import('../../src/lib/visionSetup');
    await setSetting('visionEnabled', false);
  });

  it('worker oluşturulamazsa sonraki deneme takılmaz', async () => {
    vi.stubGlobal('Worker', class { constructor() { throw new Error('blocked'); } });
    await setup.startVisionSetup(() => {});
    expect(setup.visionSetup()).toMatchObject({ kind: 'error', message: expect.stringContaining('yenileyin') });
    vi.stubGlobal('Worker', FakeWorker);
    const retry = setup.startVisionSetup(() => {});
    FakeWorker.last.say({ type: 'ready', ms: 1 });
    await retry;
    expect(setup.visionSetup().kind).toBe('ready');
  });

  it('ikinci çağrı süren indirmenin ilerlemesini görür, ikinci kez indirmez', async () => {
    const a: number[] = [];
    const b: number[] = [];
    const first = vision.prepareVision((p) => a.push(p.loaded));
    FakeWorker.last.say({ type: 'progress', loaded: 10, total: 100 });
    const second = vision.prepareVision((p) => b.push(p.loaded));
    FakeWorker.last.say({ type: 'progress', loaded: 40, total: 100 });
    FakeWorker.last.say({ type: 'ready', ms: 5 });
    expect(await Promise.all([first, second])).toEqual([5, 5]);
    expect([a, b]).toEqual([[10, 40], [10, 40]]);
    expect(FakeWorker.count).toBe(1);
  });

  it('bitince açılır ve bildirir; durdurulunca açılmaz, yeniden başlatılabilir', async () => {
    const said: string[] = [];
    const stopped = setup.startVisionSetup((m) => said.push(m));
    FakeWorker.last.say({ type: 'progress', loaded: 10, total: 100 });
    expect(setup.visionSetup()).toEqual({ kind: 'busy', loaded: 10, total: 100 });
    const old = FakeWorker.last;
    setup.stopVisionSetup();
    await stopped;
    expect(old.terminated).toBe(true);
    expect(setup.visionSetup().kind).toBe('idle');
    expect(await getSetting('visionEnabled', false)).toBe(false);

    const again = setup.startVisionSetup((m) => said.push(m));
    old.say({ type: 'progress', loaded: 99, total: 100 }); // kapatılan worker'dan geç gelen ileti sayılmaz
    expect(setup.visionSetup()).toEqual({ kind: 'busy', loaded: 0, total: 0 });
    FakeWorker.last.say({ type: 'ready', ms: 1 });
    await again;
    expect(setup.visionSetup().kind).toBe('ready');
    expect(await getSetting('visionEnabled', false)).toBe(true);
    expect(said).toEqual(['Yapay zekâ hazır.']);
  });

  it('hata anlaşılır yazılır ve sonraki deneme temiz bir worker ile başlar', async () => {
    const run = setup.startVisionSetup(() => {});
    const old = FakeWorker.last;
    old.say({ type: 'error', message: 'Veri gelmiyor' });
    await run;
    expect(setup.visionSetup()).toEqual({ kind: 'error', message: 'İndirilemedi. Bağlantınızı kontrol edip yeniden deneyin.' });
    expect(old.terminated).toBe(true);
    const again = setup.startVisionSetup(() => {});
    expect(FakeWorker.last).not.toBe(old);
    FakeWorker.last.say({ type: 'ready', ms: 1 });
    await again;
    expect(setup.visionSetup().kind).toBe('ready');
  });
});
