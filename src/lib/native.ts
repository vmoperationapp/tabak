import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

/**
 * Yalnız iOS/Android uygulamasında yüklenen parçalar (docs/native.md). Web derlemesinde `__NATIVE__` false olduğundan bu dosya
 * pakete girmez.
 */

const toBase64 = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',', 2)[1] ?? '');
    r.onerror = () => reject(r.error ?? new Error('Dosya okunamadı'));
    r.readAsDataURL(file);
  });

const FOLDER = 'disa-aktarim';

/**
 * Uygulama içindeki web görünümü dosya indiremez: dosya geçici klasöre yazılıp paylaşım menüsüne verilir. Alıcı uygulama dosyayı
 * menü kapandıktan sonra da okuyabildiği için hemen silinmez; bir sonraki dışa aktarmada klasör boşaltılır.
 */
export async function shareFile(file: File, title?: string): Promise<void> {
  await Filesystem.rmdir({ path: FOLDER, directory: Directory.Cache, recursive: true }).catch(() => undefined);
  const { uri } = await Filesystem.writeFile({ path: `${FOLDER}/${file.name}`, data: await toBase64(file), directory: Directory.Cache, recursive: true });
  try {
    await Share.share({ title: title ?? file.name, files: [uri] });
  } catch (e) {
    // Kişi menüyü kapattıysa hata değildir
    if (!/cancel/i.test(String((e as Error)?.message ?? e))) throw e;
  }
}
