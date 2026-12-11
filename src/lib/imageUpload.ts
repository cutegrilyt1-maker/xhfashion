/**
 * Compresses an image file selected from phone gallery or desktop into a lightweight
 * JPEG/WebP data URL so it loads fast on low-end Android devices and fits safely in Firestore.
 */

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

export interface CompressOptions {
  maxWidth?: number;
  maxBytes?: number;
}

export async function compressImageFile(
  file: File,
  options: CompressOptions = {}
): Promise<string> {
  const maxWidth = options.maxWidth ?? 820;
  const maxBytes = options.maxBytes ?? 130_000; // ~130 KB max per uploaded image

  if (!ALLOWED_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Only JPG, PNG, or WebP images are supported.');
  }

  const imageBitmap = await loadFileAsImage(file);
  const scale = imageBitmap.width > maxWidth ? maxWidth / imageBitmap.width : 1;
  const targetWidth = Math.max(1, Math.round(imageBitmap.width * scale));
  const targetHeight = Math.max(1, Math.round(imageBitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image processing is unavailable in this browser.');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(imageBitmap, 0, 0, targetWidth, targetHeight);

  // Try WebP first, then JPEG if needed, lowering quality until under maxBytes
  let quality = 0.82;
  let dataUrl = canvas.toDataURL('image/webp', quality);
  if (!dataUrl.startsWith('data:image/webp')) {
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }
  const mime = dataUrl.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';

  while (dataUrl.length > maxBytes && quality > 0.35) {
    quality -= 0.1;
    dataUrl = canvas.toDataURL(mime, quality);
  }

  if (dataUrl.length > 220_000) {
    // Final downscale pass for unusually complex high-res photos
    const smallerCanvas = document.createElement('canvas');
    smallerCanvas.width = Math.round(targetWidth * 0.7);
    smallerCanvas.height = Math.round(targetHeight * 0.7);
    const sCtx = smallerCanvas.getContext('2d');
    if (sCtx) {
      sCtx.fillStyle = '#FFFFFF';
      sCtx.fillRect(0, 0, smallerCanvas.width, smallerCanvas.height);
      sCtx.drawImage(canvas, 0, 0, smallerCanvas.width, smallerCanvas.height);
      dataUrl = smallerCanvas.toDataURL('image/jpeg', 0.72);
    }
  }

  return dataUrl;
}

function loadFileAsImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Unable to read image "${file.name}".`));
    };
    img.src = objectUrl;
  });
}
