import { estimateRow, type Mark } from '../lib/pieceRow';
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { fnddsFood, loadFndds } from '../lib/fndds';
import { fmtG, fmtKcal } from '../lib/format';
import { t } from '../lib/i18n';
import { portionError } from '../lib/portions';
import type { Food } from '../lib/types';
import { useProfile } from '../hooks/useData';
import { FitNote } from './FitNote';
import { Sheet } from './Sheet';

const names = [
  t('Avokadolu roll'), t('California roll'), t('Yılan balıklı roll'), t('Somonlu roll'),
  t('Karidesli roll'), t('Ton balıklı roll'), t('Sebzeli roll'), t('Yengeçli nigiri'),
  t('Yılan balıklı nigiri'), t('Somonlu nigiri'), t('Karidesli nigiri'), t('Ton balıklı nigiri'), t('Yumurtalı nigiri'),
];

export function PieceSheet({ food, url, onClose, onPick }: {
  food: Food; url?: string; onClose: () => void; onPick: (food: Food, count: number) => void;
}) {
  const profile = useProfile();
  const [points, setPoints] = useState<Mark[]>([]);
  const [row, setRow] = useState<Mark[] | null>(null);
  const [notice, setNotice] = useState('');
  const [input, setInput] = useState('');
  const [id, setId] = useState(food.id);
  const variants = useLiveQuery(async () => {
    if (food.id !== 'us-sushi') return [];
    try {
      const { rows } = await loadFndds();
      return rows.filter(r => r[0] >= 2708960 && r[0] <= 2708972 && r[7][0]?.[0] === 'piece')
        .map(r => ({ ...fnddsFood(r), name: names[r[0] - 2708960] }));
    } catch { return []; }
  }, [food.id]);
  const selected = variants?.find(v => v.id === id) ?? food;
  const count = points.length || Number(input);
  const unit = selected.measures[0].grams;
  const valid = Number.isSafeInteger(count) && count > 0 && !portionError(count, unit);
  return (
    <Sheet open title={food.name} onClose={onClose} footer={
      <button type="button" className="btn btn-primary btn-big" disabled={!valid || !!row}
        onClick={() => onPick(selected, count)}>{t('Öğüne ekle')}</button>
    }>
      {variants && variants.length > 0 && <label className="field">{t('Sushi türü')}
        <select value={id} onChange={e => setId(e.target.value)}>
          <option value={food.id}>{t('Türünü bilmiyorum')}</option>
          {variants.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
        </select>
      </label>}
      <FitNote food={selected} profile={profile} />
      {url && <>
        <p className="hint">{t('Adedi yaz veya fotoğrafta yediğin parçalara dokun.')}</p>
        {!input && <button type="button" className="btn btn-quiet" aria-pressed={!!row}
          onClick={() => { setRow(row ? null : []); setNotice(''); }}>
          {row ? t('Sıra sayımını iptal et') : t('Düz sırayı say')}
        </button>}
        {row && <p role="status">{row.length === 0 ? t('Sıranın ilk parçasına dokun.') : row.length === 1 ? t('Hemen yanındaki ikinci parçaya dokun.') : t('Aynı sıranın son parçasına dokun.')}</p>}
        {notice && <p className="hint" role="status">{notice}</p>}
        <button type="button" aria-label={t('Fotoğrafta parça işaretle')} disabled={!!input}
          style={{ display: 'block', position: 'relative', margin: '12px auto', padding: 0, border: 0, background: 'transparent', maxWidth: '100%', touchAction: 'manipulation' }}
          onClick={e => {
            if (!e.detail || input) return;
            const r = e.currentTarget.getBoundingClientRect();
            const x = (e.clientX - r.left) / r.width;
            const y = (e.clientY - r.top) / r.height;
            setNotice('');
            if (row) {
              const taps: Mark[] = [...row, [x,y]];
              if (taps.length < 3) return setRow(taps);
              const marks = estimateRow(taps, r.width, r.height);
              if (!marks || marks.some(([u,v]) => points.some(([a,b]) => Math.hypot((u-a)*r.width,(v-b)*r.height)<10))) {
                setRow([]);
                return setNotice(t('Sıra net değil. Yeniden dene veya tek tek işaretle.'));
              }
              setPoints([...points,...marks]);
              setRow(null);
              return setNotice(t('Tahmini {0} parça eklendi. İşaretleri kontrol et.', marks.length));
            }
            const hit = points.findIndex(([a,b]) => Math.hypot((x-a)*r.width, (y-b)*r.height) < 10);
            setPoints(hit < 0 ? [...points, [x,y]] : points.filter((_,i) => i !== hit));
          }}>
          <img src={url} alt="" style={{ display: 'block', width: 'auto', height: 'auto', maxWidth: '100%', maxHeight: '35dvh', borderRadius: 14 }} />
          {[...points, ...(row ?? [])].map(([x,y],i) => <span key={i} aria-hidden="true" style={{position:'absolute',left:x*100+'%',top:y*100+'%',transform:'translate(-50%,-50%)',background:'#164838',color:'white',border:'2px solid white',borderRadius:'50%',minWidth:23,lineHeight:'20px',fontSize:12,pointerEvents:'none'}}>{i+1}</span>)}
        </button>
        {!row && points.length > 0 && <button type="button" className="btn btn-quiet" onClick={() => { setPoints([]); setNotice(''); }}>{t('İşaretleri temizle')}</button>}
        {!row && points.length > 0 && <button className="btn btn-quiet" type="button" onClick={() => { setPoints(points.slice(0,-1)); setNotice(''); }}>{t('Son işareti kaldır')}</button>}
      </>}
      <label className="field">{t('Kaç parça yedin?')}
        <input inputMode="numeric" autoComplete="off" value={points.length || input}
          onChange={e => { if (/^\d{0,4}$/.test(e.target.value)) { setRow(null); setNotice(''); setPoints([]); setInput(e.target.value); } }} />
      </label>
      <p className="hint">{t('Bir parça yaklaşık {0}.', fmtG(unit))}</p>
      <p role="status">{valid ? t('Tahmini toplam: {0}, {1}', fmtG(count * unit), fmtKcal(selected.per100.kcal * count * unit / 100))
        : input || points.length ? t('Geçerli bir adet yazın.') : null}</p>
    </Sheet>
  );
}
