const MAX_SIDE = 1280;
const TARGET_BYTES = 700 * 1024; // the server accepts up to 900 KB

const toJpeg = (canvas, quality) =>
  new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));

/**
 * Turns a chosen photo into a small JPEG before upload. Redrawing it also drops
 * hidden data such as the GPS position a phone may store in the file.
 */
export async function shrinkPhoto(file) {
  const bitmap = await createImageBitmap(file);
  try {
    let side = MAX_SIDE;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff'; // transparent PNGs would otherwise turn black
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      const blob = await toJpeg(canvas, 0.82);
      if (blob && blob.size <= TARGET_BYTES) return new File([blob], 'photo.jpg', { type: 'image/jpeg' });
      side = Math.round(Math.max(canvas.width, canvas.height) * 0.75);
    }
    throw new Error('Photo could not be made small enough');
  } finally {
    bitmap.close();
  }
}
