import { Component, type ReactNode } from 'react';
import { t } from '../lib/i18n';
import { logError } from '../lib/errorLog';

interface Props {
  /** Değişince (başka ekrana geçince) yeniden denenir */
  resetKey: string;
  children: ReactNode;
}

/** Bir ekran çökerse uygulamanın geri kalanı (alt menü) çalışmaya devam eder; kayıtlar etkilenmez. */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    void logError(error);
  }

  componentDidUpdate(prev: Props) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="empty" role="alert">
        <strong>{t('Bu ekran açılamadı.')}</strong>
        <span>{t('Kayıtlarınız duruyor. Sayfayı yenileyin; sorun sürerse Ayarlar’daki hata kaydını geliştiriciye iletebilirsiniz.')}</span>
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
          {t('Sayfayı yenile')}
        </button>
      </div>
    );
  }
}
