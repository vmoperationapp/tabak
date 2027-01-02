/**
 * Çift dokunma koruması. İlk dokunuş satırı siler ya da ekranı değiştirirse parmağın altına başka bir düğme gelir ve ikinci dokunuş ona basardı
 * (bir kayıt daha silinir, kaydettikten sonra alt menüden başka ekrana geçilir). Kısa süre içinde aynı yere gelen dokunuş başka bir düğmeye
 * düşüyorsa yutulur. Süre, basılan düğme ekrandan kalkınca yeniden başlar: yavaş kaydeden telefonda ikinci dokunuş geç gelir. Aynı düğmeye
 * art arda basmak (+200 ml, artı, eksi) ve klavye etkilenmez. Farede çift tıklamayı tarayıcının kendisi sayar; saymadıysa iki ayrı tıklamadır.
 */
const SOON_MS = 400;
/** Kayıt bundan uzun sürerse beklenmez */
const WAIT_MS = 2000;
const NEAR_PX = 24;

export interface Tap {
  /** Basılan düğme, bağlantı ya da etiket; boş yere basıldıysa `null` */
  control: unknown;
  time: number;
  x: number;
  y: number;
  /** Fareyle yapılan ayrı bir tıklama: çift tıklamanın ikincisi değil */
  single?: boolean;
}

/** `next`, `last` ile başlayan çift dokunmanın başka bir düğmeye düşen ikinci yarısı mı? */
export function isStray(last: Tap | undefined, next: Tap): boolean {
  // İlki boş yere geldiyse kişi düğmeyi ıskalayıp yeniden denemiştir
  return !next.single && !!last?.control && last.control !== next.control && next.time - last.time < SOON_MS && Math.hypot(next.x - last.x, next.y - last.y) <= NEAR_PX;
}

function controlOf(target: EventTarget | null): Element | null {
  if (!(target instanceof Element)) return null;
  // Pencerenin arka planına dokunmak da bir iş yapar: pencereyi kapatır
  return target.closest('label') ?? target.closest('button, a[href], summary, input, select, textarea') ?? (target.matches('dialog') ? target : null);
}

export function guardTaps(): void {
  let last: Tap | undefined;
  /** İlk basılan düğme kalktığı anda süreyi yeniden başlatır */
  const renew = (tap: Tap, from: number) => {
    if (last !== tap || performance.now() - from > WAIT_MS) return;
    if (tap.control instanceof Element && !tap.control.isConnected) tap.time = performance.now();
    else requestAnimationFrame(() => renew(tap, from));
  };
  /** Parmağın son değdiği an ve yer. Etiketin kutuya gönderdiği ikinci tıklamada yoktur: her dokunuş bir kez sayılır. */
  let down: (Omit<Tap, 'control'> & { mouse: boolean }) | undefined;
  const tapOf = (e: MouseEvent, d: NonNullable<typeof down>): Tap => ({ time: d.time, x: d.x, y: d.y, control: controlOf(e.target), single: d.mouse && e.detail < 2 });
  const stop = (e: Event) => {
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  const at = { capture: true };
  window.addEventListener('pointerdown', (e) => void (down = { time: e.timeStamp, x: e.clientX, y: e.clientY, mouse: e.pointerType === 'mouse' }), at);
  window.addEventListener('pointercancel', () => void (down = undefined), at);
  // Yutulacak dokunuş alttaki kutuya odaklanıp klavyeyi de açmasın
  window.addEventListener('mousedown', (e) => down && isStray(last, tapOf(e, down)) && e.preventDefault(), at);
  window.addEventListener(
    'click',
    (e) => {
      if (!down || e.detail === 0) return;
      const tap = tapOf(e, down);
      down = undefined;
      if (isStray(last, tap)) return stop(e);
      last = { ...tap, time: e.timeStamp };
      if (last.control) renew(last, e.timeStamp);
    },
    at,
  );
}
