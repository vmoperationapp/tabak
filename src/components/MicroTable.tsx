import { t } from '../lib/i18n';
import { fmt0, fmt1, fmtPct } from '../lib/format';
import { MICRO_INFO, microReference, type MicroAmount } from '../lib/micros';
import { MICRO_KEYS, type MicroKey, type Profile } from '../lib/types';

/** Enerjinin bundan azında değer biliniyorsa sayı yanıltır; satırda "veri az" yazılır. */
const MIN_COVERAGE = 0.5;

/** Lif, vitamin ve mineral tablosu. Veri eksiği her satırda görünür; eksik veri "az alındı" diye yorumlanmaz. */
export function MicroTable({ data, profile, caption }: { data: Record<MicroKey, MicroAmount>; profile: Profile | null | undefined; caption: string }) {
  // Bütün yemeklerin verisi tamsa sütun boşuna yer kaplar
  const partial = MICRO_KEYS.some((k) => data[k].coverage < 0.995);
  return (
    <>
    <table className="data-table">
      <caption className="visually-hidden">{caption}</caption>
      <thead>
        <tr>
          <th scope="col">{t('Besin')}</th>
          <th scope="col">{t('Miktar')}</th>
          <th scope="col">{t('Referans')}</th>
          {partial && <th scope="col">{t('Veri')}</th>}
        </tr>
      </thead>
      <tbody>
        {MICRO_KEYS.map((k) => {
          const { label, unit, digits } = MICRO_INFO[k];
          const f = digits ? fmt1 : fmt0;
          const ref = microReference(k, profile);
          const enough = data[k].coverage >= MIN_COVERAGE;
          return (
            <tr key={k}>
              <th scope="row">{label}</th>
              <td className="num">{enough ? `${f(data[k].amount)} ${unit}` : t('veri az')}</td>
              <td className="num">{ref === undefined ? '–' : k === 'sodium' ? t('en çok {0}', `${f(ref)} ${unit}`) : `${f(ref)} ${unit}`}</td>
              {partial && <td className="num">{fmtPct(data[k].coverage)}</td>}
            </tr>
          );
        })}
      </tbody>
    </table>
    {partial && <p className="muted small" style={{ marginTop: 10 }}>{t('Veri: enerjinizin yüzde kaçında bu değer biliniyor. Bilinmeyen yemek toplama girmez.')}</p>}
    </>
  );
}
