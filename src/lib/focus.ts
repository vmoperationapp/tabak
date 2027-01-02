/**
 * Basılan düğme satırıyla birlikte kaybolunca odağı yakında tutar: sıradaki satır, o yoksa önceki, satır kalmadıysa bölümün ya da ekranın başlığı.
 * Satırın kendisi odaklanır, sil düğmesi değil: basılı tutulan Enter sıradakini de silmesin. Silmeden önce çağrılır.
 * `rows`: satırlar birkaç listeye dağılmışsa hepsini bulan seçici.
 */
export function keepFocus(from: Element | null | undefined, rows?: string): void {
  if (!from) return;
  const row = from.closest('li');
  const all = row ? [...(rows ? document.querySelectorAll(rows) : row.parentElement!.children)] : [];
  const at = row ? all.indexOf(row) : -1;
  const heading = (el: Element | null | undefined) => el?.querySelector('h1, h2, h3');
  const near = [...all.slice(at + 1), ...all.slice(0, Math.max(at, 0)).reverse(), heading(from.closest('section')), heading(from.closest('dialog'))];
  const keyboard = from.matches(':focus-visible');

  const move = () => {
    if (from.isConnected) return false;
    watch.disconnect();
    clearTimeout(timer);
    // Kişi bu arada başka bir yere geçtiyse odağı oradan alınmaz
    if (document.activeElement && document.activeElement !== document.body) return true;
    // Ekranın başlığı da düğmeyle birlikte yenilenmiş olabilir, şimdikine bakılır
    const next = [...near, heading(document.getElementById('main'))].find((el): el is HTMLElement => el instanceof HTMLElement && el.isConnected);
    if (!next) return true;
    if (!next.hasAttribute('tabindex')) next.tabIndex = -1;
    next.focus({ preventScroll: !keyboard });
    return true;
  };
  const watch = new MutationObserver(move);
  watch.observe(document.body, { childList: true, subtree: true });
  // Yazılamayan kayıt silinmez, satır yerinde kalır
  const timer = setTimeout(() => watch.disconnect(), 5000);
  move();
}
