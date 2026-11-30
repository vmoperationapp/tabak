export function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // Güvenli bağlam dışındaki eski tarayıcılar için yedek
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
