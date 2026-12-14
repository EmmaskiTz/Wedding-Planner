import { useEffect, useState } from 'react';
import { api } from './api';
import { useStore } from './store';

export const DEFAULT_SEAL = '/img/seal-el.png';
const K_SEAL = 'wp.cache.monogram';

interface Cached { v: number; src: string }

function readSeal(): Cached | null {
  try {
    const raw = localStorage.getItem(K_SEAL);
    return raw ? (JSON.parse(raw) as Cached) : null;
  } catch {
    return null;
  }
}

/**
 * The monogram seal to show: the E and L seal that ships with the app, or the
 * picture an admin uploaded. The picture is fetched once per version and kept
 * on the phone, so it works offline and is not sent with every refresh.
 */
export function useMonogram(): string {
  const { data } = useStore();
  const v = data?.settings.monogram_v ?? 0;
  const [cached, setCached] = useState<Cached | null>(readSeal);
  useEffect(() => {
    if (v <= 0 || cached?.v === v) return;
    let live = true;
    api.monogram().then((src) => {
      if (!live) return;
      const next = { v, src: src || '' };
      try { localStorage.setItem(K_SEAL, JSON.stringify(next)); } catch { /* storage full: show it anyway */ }
      setCached(next);
    }).catch(() => { /* offline: keep what we have */ });
    return () => { live = false; };
  }, [v, cached?.v]);
  if (v <= 0) return DEFAULT_SEAL;
  return cached?.src || DEFAULT_SEAL;
}

/**
 * Shrink a chosen picture to a small square PNG (centre crop), as a data URL
 * the server accepts. Keeps the seal crisp at 2x the largest size it is shown.
 */
export async function shrinkSeal(file: File, size = 240): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('bad_image'));
      el.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    if (!side) throw new Error('bad_image');
    const out = document.createElement('canvas');
    const n = Math.min(size, side);
    out.width = n;
    out.height = n;
    const ctx = out.getContext('2d');
    if (!ctx) throw new Error('bad_image');
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, n, n);
    let data = out.toDataURL('image/png');
    // A photo can make a large PNG: try WebP, then JPEG (a browser that cannot
    // write WebP hands back a PNG again).
    if (data.length > 190000) data = out.toDataURL('image/webp', 0.85);
    if (data.length > 190000) data = out.toDataURL('image/jpeg', 0.8);
    return data;
  } finally {
    URL.revokeObjectURL(url);
  }
}
