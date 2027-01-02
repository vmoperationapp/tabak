import { t } from '../lib/i18n';
import { useEffect, useRef, useState } from 'react';
import { installLocalSpeech, localSpeechStatus, localSpeechSupported, startDictation, type Dictation, type LocalSpeech } from '../lib/dictation';
import { useProfile } from '../hooks/useData';
import { logError } from '../lib/errorLog';
import { fmtKcal } from '../lib/format';
import { asGuess, describePortion, itemNutrients, makeItem } from '../lib/portions';
import { parseMealText, type ParsedItem } from '../lib/textParse';
import type { Food, MealItem } from '../lib/types';
import { typicalPortion } from '../data/typical';
import { FitNote } from './FitNote';
import { IconInfo, IconMic, IconTrash } from './Icons';
import { Sheet } from './Sheet';
import { SheetGuard } from './SheetGuard';
import { keepFocus } from '../lib/focus';

/** Yazarak ya da söyleyerek ekleme. Bulunanlar önce listelenir; kullanıcı onaylamadan öğüne girmez. */
export function TextAddSheet({ open, foods, recipe, onClose, onAdd }: { open: boolean; foods: Food[]; /** Tarifin malzeme listesi */ recipe?: boolean; onClose: () => void; onAdd: (items: MealItem[]) => void }) {
  return (
    <Sheet open={open} title={recipe ? t('Malzemeleri yazarak ekle') : t('Yazarak veya söyleyerek ekle')} onClose={onClose}>
      {open && <TextAddForm foods={foods} recipe={recipe} onAdd={onAdd} />}
    </Sheet>
  );
}

function TextAddForm({ foods, recipe, onAdd }: { foods: Food[]; recipe?: boolean; onAdd: (items: MealItem[]) => void }) {
  const profile = useProfile();
  const [text, setText] = useState('');
  const [rows, setRows] = useState<ParsedItem[] | null>(null);
  const [unknown, setUnknown] = useState<string[]>([]);
  const [water, setWater] = useState(false);
  /** null: destek var gibi görünüyor, kullanıcı dokununca sorulacak */
  const [speech, setSpeech] = useState<LocalSpeech | null>(() => (localSpeechSupported() ? null : 'none'));
  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState<string>();
  const dictation = useRef<Dictation | null>(null);

  useEffect(() => () => dictation.current?.stop(), []);

  function find(input = text) {
    const r = parseMealText(input, foods);
    setRows(r.items);
    setUnknown(r.unknown);
    setWater(!recipe && !!r.water);
  }

  async function listen() {
    if (listening) {
      dictation.current?.stop();
      return;
    }
    setMessage(undefined);
    if (speech === null) {
      const status = await localSpeechStatus();
      setSpeech(status);
      if (status === 'downloadable') setMessage(t('Önce konuşma paketi inmeli. Bir kez iner.'));
      if (status !== 'ready') return;
    }
    if (speech === 'downloadable') {
      setMessage(t('Konuşma paketi indiriliyor…'));
      if (!(await installLocalSpeech())) {
        setMessage(t('Konuşma paketi indirilemedi. Klavyenizdeki mikrofon tuşunu kullanabilirsiniz.'));
        return;
      }
      setSpeech('ready');
      setMessage(undefined);
    }
    try {
      let last = '';
      setListening(true);
      dictation.current = startDictation({
        text: (s) => {
          last = s;
          setText(s);
        },
        error: () => setMessage(t('Ses anlaşılamadı. Yeniden deneyin ya da yazın.')),
        end: () => {
          setListening(false);
          if (last) find(last);
        },
      });
    } catch (e) {
      void logError(e);
      setListening(false);
      setMessage(t('Mikrofon açılamadı. Yazarak devam edebilirsiniz.'));
    }
  }

  const replace = (i: number, food: Food) =>
    setRows((l) =>
      l!.map((r, j) => {
        if (j !== i) return r;
        const p = typicalPortion(food);
        const same = r.item.measureLabel === 'gram';
        return { food, assumed: !same, alternatives: [r.food, ...r.alternatives.filter((a) => a.id !== food.id)], item: same ? makeItem(food, 'gram', r.item.grams) : makeItem(food, p.measure, p.quantity) };
      }),
    );

  return (
    <>
    <form
      onSubmit={(e) => {
        e.preventDefault();
        find();
      }}
    >
      <div className="field">
        <label htmlFor="free-text">{recipe ? t('Malzeme listesi') : t('Ne yediniz?')}</label>
        <textarea
          id="free-text"
          name="free-text"
          rows={recipe ? 6 : 3}
          maxLength={recipe ? 2000 : 500}
          value={text}
          placeholder={recipe ? t('ör. 500 g kıyma, 2 soğan, 1 yemek kaşığı salça…') : t('ör. 2 yumurta, 1 dilim ekmek ve bir bardak çay…')}
          onChange={(e) => {
            setText(e.target.value);
            setRows(null);
          }}
        />
      </div>
      {speech === 'none' ? (
        <p className="hint" style={{ marginTop: 6 }}>{t('Söylemek için klavyedeki mikrofona dokunun.')}</p>
      ) : (
        <button type="button" className="btn btn-secondary btn-block" style={{ marginTop: 10 }} aria-pressed={listening} onClick={listen}>
          <IconMic /> {listening ? t('Dinleniyor… Bitirmek için dokunun') : speech === 'downloadable' ? t('Konuşma paketini indir') : t('Söyle')}
        </button>
      )}
      {message && (
        <p className="small" role="status" style={{ marginTop: 6 }}>
          {message}
        </p>
      )}
      <button type="submit" className={`btn btn-block ${rows?.length ? 'btn-secondary' : 'btn-primary btn-big'}`} style={{ marginTop: 12 }} disabled={!text.trim()}>
        {recipe ? t('Malzemeleri bul') : t('Yemekleri bul')}
      </button>

      <div aria-live="polite">
        {rows && rows.length === 0 && !(water && !unknown.length) && <p style={{ marginTop: 14 }}>{recipe ? t('Malzeme bulunamadı. Daha kısa yazın ya da arayın.') : t('Yemek bulunamadı. Daha kısa yazın ya da arayın.')}</p>}
        {rows && rows.length > 0 && (
          <>
            <ul className="list" style={{ marginTop: 14 }} aria-label={t('Bulunan yemekler')}>
              {rows.map((r, i) => (
                <li key={r.item.uid} className="list-row">
                  <span className="grow">
                    <span className="title" style={{ display: 'block' }}>{r.food.name}</span>
                    <span className="sub">
                      {describePortion(r.item)}
                      {r.assumed && !r.item.guess && t(', tipik porsiyon')}
                    </span>
                    <FitNote food={r.food} profile={profile} />
                    {r.alternatives.length > 0 && (
                      <label className="alt-select">
                        <span className="visually-hidden">{t('{0} yerine başka yemek seç', r.food.name)}</span>
                        <select
                          value=""
                          onChange={(e) => {
                            const f = r.alternatives.find((a) => a.id === e.target.value);
                            if (f) replace(i, f);
                          }}
                        >
                          <option value="">{t('Bu değilse…')}</option>
                          {r.alternatives.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </span>
                  <span className="end">{fmtKcal(itemNutrients(r.item).kcal)}</span>
                  <button type="button" className="icon-btn" aria-label={t('{0} kalemini çıkar', r.food.name)} onClick={(e) => { keepFocus(e.currentTarget); setRows((l) => l!.filter((_, j) => j !== i)); }}>
                    <IconTrash />
                  </button>
                </li>
              ))}
            </ul>
            <p className="note" style={{ marginTop: 12 }}>
              <IconInfo />
              <span>{t('Tahminidir, kontrol edin.')}</span>
            </p>
          </>
        )}
        {rows && water && <p className="note" style={{ marginTop: 12 }}><IconInfo /><span>{t('Suyu Bugün ekranından ekleyin.')}</span></p>}
        {rows && unknown.length > 0 && <p className="note warn" style={{ marginTop: 10 }}><IconInfo /><span>{t('Anlaşılamayan: {0}', unknown.join('; '))}</span></p>}
      </div>
      {rows && rows.length > 0 && (
        <button type="button" className="btn btn-primary btn-block btn-big" style={{ marginTop: 14 }} onClick={() => onAdd(rows.map((r) => (r.assumed ? asGuess(r.item, r.item.guess) : r.item)))}>
          {rows.length === 1 ? (recipe ? t('1 malzemeyi ekle') : t('1 yemeği ekle')) : recipe ? t('{0} malzemeyi ekle', rows.length) : t('{0} yemeği ekle', rows.length)}
        </button>
      )}
    </form>
    <SheetGuard dirty={!!text.trim()} />
    </>
  );
}
