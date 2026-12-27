import { Component, type ReactNode } from 'react';
import { t } from '../lib/i18n';
import { logError } from '../lib/errorLog';

interface Props {
  /** Değişince (başka ekrana geçince) yeniden denenir */
  resetKey: string;
  children: ReactNode;
  /** Verilirse açıklama yerine bu çizilir (ekranın kendisi değil, yanındaki parça çökmüştür) */
  fallback?: ReactNode;
}

export function Failed({ title, text }: { title: string; text: string }) {
  return (
    <div className="empty" role="alert">
      <strong>{title}</strong>
      <span>{text}</span>
      <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
        {t('Sayfayı yenile')}
      </button>
    </div>
  );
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
    if (this.props.fallback !== undefined) return this.props.fallback;
    return <Failed title={t('Bu ekran açılamadı.')} text={t('Kayıtlarınız duruyor. Sayfayı yenileyin.')} />;
  }
}
