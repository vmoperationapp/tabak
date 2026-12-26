/** Dosyayı cihaza indirir ya da destekleniyorsa paylaşım menüsünü açar. Hiçbir sunucuya gitmez. */
export async function saveFile(file: File, opts: { share?: boolean; title?: string } = {}): Promise<void> {
  if (__NATIVE__) {
    const { shareFile } = await import('./native');
    await shareFile(file, opts.title);
    return;
  }
  if (opts.share && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: opts.title });
    return;
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
