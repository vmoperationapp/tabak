// YALNIZ `npm run dev`: http://localhost:5173/#/gelistirici — yayınlanan sürümde bu ekran yoktur (docs/ai-test-modu.md).
// Kendi üyeliğinizle bir fotoğrafı sorar ve cihazdaki modelle yan yana gösterir. Sonuç günlüğe kaydedilmez.
import { useState } from 'react';
import { resizePhoto } from '../../src/lib/photos';
import { localAnswer } from './local';
import { PROVIDERS, type Answer, type ProviderId, type Quota } from './shared';

type Row = { label: string; answer?: Answer; error?: string };
const HEAD = { 'x-tabak-ai-lab': '1' };
const IDS = Object.keys(PROVIDERS) as ProviderId[];
const n = (x: number) => Math.round(x).toLocaleString('tr-TR');
const total = (a: Answer, k: 'g' | 'kcal') => a.foods.reduce((s, f) => s + f[k], 0);

export default function AiLab() {
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [use, setUse] = useState<Record<ProviderId, boolean>>({ chatgpt: true, claude: false, grok: false, gemini: false });
  const [model, setModel] = useState(() => Object.fromEntries(IDS.map((i) => [i, PROVIDERS[i].models[0]])) as Record<ProviderId, string>);
  // Kota dolan ya da oturumu olmayan sağlayıcıya bu ekran açıkken yeniden sorulmaz
  const [stopped, setStopped] = useState<Partial<Record<ProviderId, string>>>({});
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState('');
  const [quota, setQuota] = useState('');
  const [truth, setTruth] = useState({ g: '', kcal: '' });
  const real = { g: Number(truth.g) || 0, kcal: Number(truth.kcal) || 0 };

  async function pick(file?: File) {
    if (!file) return;
    const { blob } = await resizePhoto(file);
    if (photo) URL.revokeObjectURL(photo.url);
    setPhoto({ blob, url: URL.createObjectURL(blob) });
    setRows([]);
  }

  async function run() {
    if (!photo) return;
    setRows([]);
    const add = (r: Row) => setRows((l) => [...l, r]);
    setBusy('Cihazdaki model');
    await localAnswer(photo.blob).then((answer) => add({ label: 'Cihazdaki model', answer }), (e: Error) => add({ label: 'Cihazdaki model', error: e.message }));
    for (const id of IDS.filter((i) => use[i] && !stopped[i])) {
      const label = `${PROVIDERS[id].name} (${model[id]})`;
      setBusy(label);
      try {
        const r = await fetch(`/__ai-lab/analiz?saglayici=${id}&model=${model[id]}`, { method: 'POST', headers: HEAD, body: photo.blob });
        const j = (await r.json()) as Answer & { error?: string; stop?: boolean };
        if (j.stop) setStopped((s) => ({ ...s, [id]: j.error ?? 'durdu' }));
        add(r.ok ? { label, answer: j } : { label, error: j.error });
      } catch (e) { add({ label, error: (e as Error).message }); }
    }
    setBusy('');
  }

  const diff = (value: number, r: number) => (r ? ` (gerçek değerden ${value >= r ? '+' : '−'}${n(Math.abs(value - r))}, %${n((100 * Math.abs(value - r)) / r)})` : '');

  return (
    <div className="prose">
      <h1>Yapay zekâ test ekranı</h1>
      <p>Yalnız geliştirme ortamında çalışır. Seçtiğiniz sağlayıcıya fotoğraf gönderilir ve kendi üyelik kotanız kullanılır; kota dolunca durur, ücretli kullanıma geçmez. Sonuç günlüğe kaydedilmez.</p>

      <div className="field">
        <label htmlFor="lab-foto">Yemek fotoğrafı</label>
        <input id="lab-foto" type="file" accept="image/*" onChange={(e) => void pick(e.target.files?.[0])} />
      </div>
      {photo && <img src={photo.url} alt="Seçilen yemek" style={{ maxWidth: '100%', maxHeight: 260, borderRadius: 12 }} />}

      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend>Sorulacak sağlayıcılar</legend>
        {IDS.map((id) => (
          <div key={id} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', minHeight: 44 }}>
            <label style={{ flex: '1 1 200px' }}>
              <input type="checkbox" checked={use[id] && !stopped[id]} disabled={!!stopped[id]} onChange={(e) => setUse({ ...use, [id]: e.target.checked })} /> {PROVIDERS[id].plan}
            </label>
            <select aria-label={`${PROVIDERS[id].name} modeli`} value={model[id]} onChange={(e) => setModel({ ...model, [id]: e.target.value })}>
              {PROVIDERS[id].models.map((m) => <option key={m}>{m}</option>)}
            </select>
            {stopped[id] && <p className="error-text" style={{ flexBasis: '100%' }}>Durduruldu: {stopped[id]}</p>}
          </div>
        ))}
      </fieldset>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, alignItems: 'end' }}>
        <div className="field" style={{ margin: 0 }}><label htmlFor="lab-g">Tartılan gram</label><input id="lab-g" type="text" inputMode="decimal" value={truth.g} onChange={(e) => setTruth({ ...truth, g: e.target.value })} /></div>
        <div className="field" style={{ margin: 0 }}><label htmlFor="lab-kcal">Gerçek kalori</label><input id="lab-kcal" type="text" inputMode="decimal" value={truth.kcal} onChange={(e) => setTruth({ ...truth, kcal: e.target.value })} /></div>
      </div>
      {!real.g && !real.kcal && <p className="muted">Gerçek değer girilmedi: aşağıdaki sayılar yalnız tahmindir, doğru sayılmaz.</p>}

      <button type="button" className="btn btn-primary btn-block" disabled={!photo || !!busy} onClick={() => void run()}>{busy ? `${busy} inceliyor…` : 'Analiz et'}</button>
      <button type="button" className="btn btn-secondary btn-block" onClick={() => void fetch('/__ai-lab/kota', { headers: HEAD }).then((r) => r.json()).then((q: Quota & { error?: string }) => setQuota(q.text ?? q.error ?? ''))}>ChatGPT kotasını göster</button>
      {quota && <p role="status">{quota}</p>}

      <div aria-live="polite">
        {rows.map((r) => (
          <section key={r.label} className="prose">
            <h2>{r.label}</h2>
            {r.error && <p className="error-text">{r.error}</p>}
            {r.answer && (
              <>
                <ul>
                  {r.answer.foods.map((f, i) => <li key={i}>{f.name}{f.id === 'diger' ? ' (listemizde yok)' : ''}: {n(f.g)} g, {n(f.kcal)} kcal{f.sure ? '' : ', emin değil'}</li>)}
                  {!r.answer.foods.length && <li>Yiyecek bulunamadı</li>}
                </ul>
                <p><strong>Toplam {n(total(r.answer, 'g'))} g</strong>{diff(total(r.answer, 'g'), real.g)}, <strong>{n(total(r.answer, 'kcal'))} kcal</strong>{diff(total(r.answer, 'kcal'), real.kcal)}. Süre {(r.answer.ms / 1000).toFixed(1).replace('.', ',')} sn.</p>
              </>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
