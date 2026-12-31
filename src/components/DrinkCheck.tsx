import { useEffect, useRef, useState, type ReactNode } from 'react';
import { t } from '../lib/i18n';
import { readDrink } from '../lib/drinkLabel';
import type { Food } from '../lib/types';
import type { Part } from '../lib/visionParts';

export function DrinkCheck({ image, part, foods, chip }: {
  image: Blob; part: Part; foods: Map<string, Food>; chip: (food: Food) => ReactNode;
}) {
  const current = useRef<AbortController | null>(null);
  const [status, setStatus] = useState<string>('');
  useEffect(() => {
    setStatus('');
    return () => current.current?.abort();
  }, [image, part.x, part.y]);
  async function scan() {
    if (current.current && !current.current.signal.aborted) return;
    const ctrl = new AbortController();
    current.current = ctrl;
    setStatus('busy');
    try {
      const id = await readDrink(image, part, ctrl.signal);
      if (!ctrl.signal.aborted) setStatus(id && foods.has(id) ? id : 'missing');
    } catch {
      if (!ctrl.signal.aborted) setStatus('missing');
    } finally {
      if (current.current === ctrl) current.current = null;
    }
  }
  const drink = foods.get(status);
  if (drink) return <div className="twins"><span>{t('Etikete göre olası içecek')}</span>{chip(drink)}</div>;
  if (status === 'busy') return <p role="status">{t('Ambalaj okunuyor…')}</p>;
  return <div>
    {status === 'missing' && <p role="status">{t('İçecek adı okunamadı. Elle seçebilirsin.')}</p>}
    <button type="button" className="chip" onClick={scan}>{t('İçecek etiketini oku')}</button>
    <p className="small muted">{t('İlk kullanımda yaklaşık 5 MB indirilebilir.')}</p>
  </div>;
}
