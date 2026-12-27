import { useState } from 'react';
import { decryptText, type Encrypted } from '../lib/crypt';
import { t } from '../lib/i18n';
import { FieldError } from './Fields';

export interface LockedFile {
  data: Encrypted;
  name: string;
}

/** Parolalı yedeği açar; içindeki metni verir. Yedekleme ve Taşı ekranları kullanır. */
export function UnlockForm({ file, onOpen }: { file: LockedFile; onOpen: (text: string) => void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function unlock(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const text = await decryptText(file.data, password);
    setBusy(false);
    if (text !== null) return onOpen(text);
    setError(t('Parola yanlış ya da dosya bozuk. Kayıtlarınız değişmedi.'));
    document.getElementById('unlock-pass')?.focus();
  }

  return (
    <form className="panel" style={{ marginTop: 12 }} onSubmit={unlock}>
      <p style={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{file.name}</p>
      <div className="field" style={{ marginTop: 10 }}>
        <label htmlFor="unlock-pass">{t('Bu yedeğin parolası')}</label>
        <input
          id="unlock-pass"
          name="unlock-pass"
          type="password"
          autoComplete="off"
          value={password}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'unlock-err' : undefined}
          onChange={(e) => {
            setPassword(e.target.value);
            setError(undefined);
          }}
        />
        <FieldError id="unlock-err">{error}</FieldError>
      </div>
      <button type="submit" className="btn btn-primary btn-block" style={{ marginTop: 12 }} disabled={busy || !password}>
        {busy ? t('Açılıyor…') : t('Yedeği aç')}
      </button>
    </form>
  );
}
