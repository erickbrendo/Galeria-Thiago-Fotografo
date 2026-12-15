import JSZip from 'jszip';
import { AlbumPhoto } from '../types';

export type DownloadResolution = 'max' | 'web';

function sanitizeFileName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64) || 'fotografia';
}

function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Não foi possível carregar a imagem para download.'));
    img.src = url;
  });
}

async function renderPhotoBlob(url: string, resolution: DownloadResolution): Promise<Blob> {
  if (resolution === 'max') {
    try {
      const response = await fetch(url);
      if (response.ok) {
        return await response.blob();
      }
    } catch {
      // Fallback to canvas export below
    }
  }

  const img = await loadImageElement(url);
  const canvas = document.createElement('canvas');

  let targetW = img.naturalWidth || img.width;
  let targetH = img.naturalHeight || img.height;

  if (resolution === 'web') {
    const maxDim = 1440;
    if (targetW > maxDim || targetH > maxDim) {
      if (targetW >= targetH) {
        targetH = Math.round((targetH * maxDim) / targetW);
        targetW = maxDim;
      } else {
        targetW = Math.round((targetW * maxDim) / targetH);
        targetH = maxDim;
      }
    }
  }

  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexto gráfico indisponível no navegador.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const quality = resolution === 'max' ? 0.96 : 0.84;
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Falha ao gerar arquivo da fotografia.'));
      },
      'image/jpeg',
      quality
    );
  });
}

function triggerBrowserDownload(blob: Blob, filename: string) {
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
}

export async function downloadSinglePhoto(
  photo: AlbumPhoto,
  resolution: DownloadResolution
): Promise<void> {
  const blob = await renderPhotoBlob(photo.url, resolution);
  const suffix = resolution === 'max' ? 'Maxima_Impressao' : 'Otimizada_RedesSociais';
  const filename = `ThiagoCarvalho_${sanitizeFileName(photo.title)}_${suffix}.jpg`;
  triggerBrowserDownload(blob, filename);
}

export async function downloadAllPhotosZip(
  photos: AlbumPhoto[],
  albumTitle: string,
  resolution: DownloadResolution,
  onProgress?: (current: number, total: number) => void
): Promise<void> {
  const zip = new JSZip();
  const folderName = `Galeria_Thiago_Carvalho_${sanitizeFileName(albumTitle)}_${
    resolution === 'max' ? 'Maxima' : 'Otimizada'
  }`;
  const folder = zip.folder(folderName) ?? zip;

  for (let i = 0; i < photos.length; i += 1) {
    const photo = photos[i];
    onProgress?.(i + 1, photos.length);
    const blob = await renderPhotoBlob(photo.url, resolution);
    const indexStr = String(i + 1).padStart(2, '0');
    const suffix = resolution === 'max' ? 'Maxima' : 'Otimizada';
    folder.file(`${indexStr}_${sanitizeFileName(photo.title)}_${suffix}.jpg`, blob);
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  triggerBrowserDownload(zipBlob, `${folderName}.zip`);
}
