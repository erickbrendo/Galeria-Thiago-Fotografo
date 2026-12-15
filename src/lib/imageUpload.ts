import { PhotoAspect } from '../types';

export interface ProcessedImageResult {
  title: string;
  url: string;
  aspect: PhotoAspect;
}

const MAX_DATA_URL_LENGTH = 680_000;

function stripExtension(filename: string): string {
  return filename
    .replace(/\.[^/.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim()
    .slice(0, 110);
}

export function detectAspect(width: number, height: number): PhotoAspect {
  if (!width || !height) return 'landscape';
  const ratio = width / height;
  if (ratio > 1.08) return 'landscape';
  if (ratio < 0.92) return 'portrait';
  return 'square';
}

function loadBlobAsImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Não foi possível ler a imagem selecionada.'));
    };
    img.src = objectUrl;
  });
}

function encodeCanvasToDataUrl(
  img: HTMLImageElement,
  maxDimension: number,
  initialQuality: number
): { dataUrl: string; aspect: PhotoAspect } {
  const naturalW = img.naturalWidth || img.width || 1200;
  const naturalH = img.naturalHeight || img.height || 800;
  const aspect = detectAspect(naturalW, naturalH);

  let currentMax = maxDimension;
  let quality = initialQuality;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Navegador sem suporte a processamento de imagem (Canvas).');
  }

  for (let attempt = 0; attempt < 6; attempt += 1) {
    let targetW = naturalW;
    let targetH = naturalH;

    if (targetW > currentMax || targetH > currentMax) {
      if (targetW >= targetH) {
        targetH = Math.round((targetH * currentMax) / targetW);
        targetW = currentMax;
      } else {
        targetW = Math.round((targetW * currentMax) / targetH);
        targetH = currentMax;
      }
    }

    canvas.width = Math.max(1, targetW);
    canvas.height = Math.max(1, targetH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length <= MAX_DATA_URL_LENGTH) {
      return { dataUrl, aspect };
    }

    if (quality > 0.66) {
      quality = Math.max(0.62, quality - 0.1);
    } else {
      currentMax = Math.round(currentMax * 0.78);
    }
  }

  // Final guaranteed fit
  const finalW = Math.min(naturalW, 960);
  const finalH = Math.round((naturalH * finalW) / naturalW);
  canvas.width = Math.max(1, finalW);
  canvas.height = Math.max(1, finalH);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.62),
    aspect,
  };
}

export async function processImageBlob(
  blob: Blob,
  fileName: string,
  options?: { maxDimension?: number; quality?: number }
): Promise<ProcessedImageResult> {
  const img = await loadBlobAsImage(blob);
  const { dataUrl, aspect } = encodeCanvasToDataUrl(
    img,
    options?.maxDimension ?? 1600,
    options?.quality ?? 0.86
  );

  return {
    title: stripExtension(fileName) || 'Fotografia',
    url: dataUrl,
    aspect,
  };
}

export async function processMultipleImageFiles(
  files: FileList | File[],
  onProgress?: (current: number, total: number, fileName: string) => void
): Promise<{ processed: ProcessedImageResult[]; failed: string[] }> {
  const list = Array.from(files).filter((file) =>
    file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|avif|bmp)$/i.test(file.name)
  );
  const processed: ProcessedImageResult[] = [];
  const failed: string[] = [];

  for (let i = 0; i < list.length; i += 1) {
    const file = list[i];
    onProgress?.(i + 1, list.length, file.name);
    try {
      const result = await processImageBlob(file, file.name);
      processed.push(result);
    } catch {
      failed.push(file.name);
    }
  }

  return { processed, failed };
}

export function extractGoogleDriveFileId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const patterns = [
    /drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/,
    /drive\.google\.com\/open\?id=([a-zA-Z0-9_-]{10,})/,
    /drive\.google\.com\/uc\?(?:[^#]*&)?id=([a-zA-Z0-9_-]{10,})/,
    /lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]{10,})/,
  ];

  for (const regex of patterns) {
    const match = trimmed.match(regex);
    if (match?.[1]) return match[1];
  }
  return null;
}

export function convertDriveLinkToDirectImageUrl(rawUrl: string): string {
  const driveId = extractGoogleDriveFileId(rawUrl);
  if (driveId) {
    return `https://lh3.googleusercontent.com/d/${driveId}=w2000`;
  }
  return rawUrl.trim();
}

export function parseMultipleDriveOrImageLinks(rawText: string): ProcessedImageResult[] {
  const tokens = rawText
    .split(/[\n,;]+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const results: ProcessedImageResult[] = [];
  tokens.forEach((token, idx) => {
    const driveId = extractGoogleDriveFileId(token);
    if (driveId) {
      results.push({
        title: `Foto Drive ${String(idx + 1).padStart(2, '0')}`,
        url: `https://lh3.googleusercontent.com/d/${driveId}=w2000`,
        aspect: 'landscape',
      });
    } else if (/^https?:\/\//i.test(token)) {
      results.push({
        title: `Foto ${String(idx + 1).padStart(2, '0')}`,
        url: token,
        aspect: 'landscape',
      });
    }
  });

  return results;
}
