import { href } from '../lib/router';

export function NotFound() {
  return (
    <div className="empty" style={{ marginTop: 24 }}>
      <h1>Sayfa bulunamadı</h1>
      <span>Bağlantı eski ya da hatalı olabilir.</span>
      <a className="btn btn-primary" href={href('/')}>
        Bugün ekranına dön
      </a>
    </div>
  );
}
