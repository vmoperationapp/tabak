import { useEffect, useState } from 'react';
import { dateKey, msUntilNextMidnight } from '../lib/dates';

/**
 * Yerel "bugün" anahtarı. Uygulama açıkken gece yarısı geçerse kendiliğinden yeni güne
 * geçer. Arka planda zamanlayıcılar kısıtlanabildiği için sekme görünür olduğunda ve
 * dakikada bir de kontrol edilir.
 */
export function useToday(): string {
  const [today, setToday] = useState(() => dateKey());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const check = () => setToday((prev) => {
      const now = dateKey();
      return now === prev ? prev : now;
    });
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        check();
        schedule();
      }, msUntilNextMidnight() + 250);
    };
    schedule();
    const interval = setInterval(check, 60_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        check();
        schedule();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, []);

  return today;
}
