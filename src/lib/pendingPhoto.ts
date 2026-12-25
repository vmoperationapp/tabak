/** Bugün ekranında çekilen fotoğrafı öğün ekranına taşır (yalnız bellekte, bir kez okunur). */
let pending: File | null = null;

export function setPendingPhoto(file: File): void {
  pending = file;
}

export function takePendingPhoto(): File | null {
  const f = pending;
  pending = null;
  return f;
}
