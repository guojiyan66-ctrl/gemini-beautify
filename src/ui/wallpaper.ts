import { estimateDataUrlBytes } from '../storage';

const MAX_EDGE_PX = 2560;
const THUMB_MAX_EDGE_PX = 320;
const THUMB_MIN_SOURCE_BYTES = 24 * 1024;
const DIRECT_THRESHOLD_BYTES = 1.2 * 1024 * 1024;
const VECTOR_MAX_BYTES = 4 * 1024 * 1024;

export interface ProcessedWallpaper {
  dataUrl: string;
  thumbDataUrl?: string;
  originalBytes: number;
  finalBytes: number;
  compressed: boolean;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('无法读取图片内容'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('文件读取失败'));
    reader.readAsDataURL(file);
  });
}

function loadImageFromUrl(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片解码失败，请更换文件'));
    img.src = src;
  });
}

function loadImage(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  return loadImageFromUrl(url).finally(() => URL.revokeObjectURL(url));
}

export function createThumbnailFromImage(
  img: HTMLImageElement,
  sourceDataUrl: string
): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const { naturalWidth, naturalHeight } = img;
  const maxDim = Math.max(naturalWidth, naturalHeight);
  if (maxDim <= 0) return undefined;
  if (maxDim <= THUMB_MAX_EDGE_PX && estimateDataUrlBytes(sourceDataUrl) < THUMB_MIN_SOURCE_BYTES) {
    return undefined;
  }

  const scale = maxDim > THUMB_MAX_EDGE_PX ? THUMB_MAX_EDGE_PX / maxDim : 1;
  const targetW = Math.max(1, Math.round(naturalWidth * scale));
  const targetH = Math.max(1, Math.round(naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';
  ctx.drawImage(img, 0, 0, targetW, targetH);

  let thumb = canvas.toDataURL('image/webp', 0.72);
  if (!thumb.startsWith('data:image/webp')) {
    thumb = canvas.toDataURL('image/jpeg', 0.74);
  }
  return thumb && thumb.length < sourceDataUrl.length ? thumb : undefined;
}

export async function createThumbnailFromDataUrl(dataUrl: string): Promise<string | undefined> {
  if (typeof Image === 'undefined' || typeof document === 'undefined') return undefined;
  if (!dataUrl || dataUrl.startsWith('data:image/svg+xml') || dataUrl.startsWith('data:image/gif')) {
    return undefined;
  }
  if (estimateDataUrlBytes(dataUrl) < THUMB_MIN_SOURCE_BYTES) return undefined;
  try {
    const img = await loadImageFromUrl(dataUrl);
    return createThumbnailFromImage(img, dataUrl);
  } catch {
    return undefined;
  }
}

/**
 * 智能处理本地壁纸：
 * - 体积小于 1.2MB 且分辨率 <= 2560px 的常见图片保留原画质
 * - 过大的图片自动等比缩放并压缩为 WebP/JPEG，避免内存与存储压力
 * - 同时生成 320px 轻量缩略图，供「预设壁纸」画廊低内存预览
 */
export async function processWallpaperFile(file: File): Promise<ProcessedWallpaper> {
  if (!file.type.startsWith('image/')) {
    throw new Error('请选择有效的图片文件');
  }

  const preserveOriginalFormat = file.type === 'image/gif' || file.type === 'image/svg+xml';
  if (preserveOriginalFormat) {
    if (file.size > VECTOR_MAX_BYTES) {
      throw new Error('GIF / SVG 文件过大（超过 4 MB），请压缩后再上传');
    }
    const dataUrl = await readAsDataUrl(file);
    return {
      dataUrl,
      originalBytes: file.size,
      finalBytes: estimateDataUrlBytes(dataUrl),
      compressed: false,
    };
  }

  const img = await loadImage(file);
  const { naturalWidth, naturalHeight } = img;
  const maxDim = Math.max(naturalWidth, naturalHeight);

  if (file.size <= DIRECT_THRESHOLD_BYTES && maxDim <= MAX_EDGE_PX) {
    const dataUrl = await readAsDataUrl(file);
    return {
      dataUrl,
      thumbDataUrl: createThumbnailFromImage(img, dataUrl),
      originalBytes: file.size,
      finalBytes: estimateDataUrlBytes(dataUrl),
      compressed: false,
    };
  }

  const scale = maxDim > MAX_EDGE_PX ? MAX_EDGE_PX / maxDim : 1;
  const targetW = Math.max(1, Math.round(naturalWidth * scale));
  const targetH = Math.max(1, Math.round(naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('浏览器 Canvas 上下文不可用');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetW, targetH);

  let dataUrl = canvas.toDataURL('image/webp', 0.86);
  if (!dataUrl.startsWith('data:image/webp')) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.86);
  }

  const finalBytes = estimateDataUrlBytes(dataUrl);
  return {
    dataUrl,
    thumbDataUrl: createThumbnailFromImage(img, dataUrl),
    originalBytes: file.size,
    finalBytes,
    compressed: true,
  };
}
