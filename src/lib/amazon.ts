import { Capacitor, CapacitorHttp } from '@capacitor/core';

/**
 * Liens Amazon : Amazon n'offre pas d'accès libre à ses fiches, mais l'adresse d'un livre
 * contient son ISBN-10 (/dp/2877068161) et souvent son titre (/La-Verite-sur-laffaire/dp/…).
 * On en tire l'ISBN (converti en ISBN-13) pour retrouver le livre complet, et le titre en secours.
 */

const LINK = /https?:\/\/(?:[a-z0-9-]+\.)*(?:amazon\.[a-z.]{2,8}|amzn\.[a-z]{2,4}|a\.co)\/[^\s"'<>]+/i;
const SHORT_HOST = /^(?:www\.)?(?:amzn\.[a-z]{2,4}|a\.co)$/i;

export const findAmazonLink = (text: string) => text.match(LINK)?.[0];

export function isbn10to13(isbn10: string) {
  const core = '978' + isbn10.slice(0, 9);
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(core[i]) * (i % 2 ? 3 : 1);
  return core + ((10 - (sum % 10)) % 10);
}

export interface AmazonBook {
  isbn?: string;
  title?: string;
  url: string;
}

export function parseAmazonUrl(url: string): AmazonBook {
  let path = '';
  try {
    path = new URL(url).pathname;
  } catch {
    return { url };
  }
  const m = path.match(/\/(?:dp|gp\/product|gp\/aw\/d|exec\/obidos\/ASIN)\/([0-9]{9}[0-9X])(?:[/?]|$)/i);
  const isbn = m ? isbn10to13(m[1].toUpperCase()) : undefined;
  // Titre : segment juste avant /dp/ (ex. « La-Vérité-sur-laffaire-Harry-Quebert »)
  const segs = path.split('/').filter(Boolean);
  const i = segs.findIndex((s) => /^(dp|gp)$/i.test(s));
  let title: string | undefined;
  if (i > 0) {
    try {
      title = decodeURIComponent(segs[i - 1]).replace(/[-_]+/g, ' ').trim();
    } catch {
      /* ignoré */
    }
  }
  return { isbn, title: title && /\p{L}{2}/u.test(title) ? title : undefined, url };
}

/** Lien court (amzn.eu/d/…, bouton « Partager » d'Amazon) → adresse complète. */
async function expand(url: string): Promise<string> {
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.get({ url, headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) Mobile' } });
    return res.url || url;
  }
  const res = await fetch(`/api/amazon-link?url=${encodeURIComponent(url)}`);
  if (!res.ok) throw new Error('Lien Amazon illisible');
  return ((await res.json()) as { url: string }).url;
}

/** Lit un lien Amazon dans un texte (collé ou partagé). Renvoie null s'il n'y en a pas. */
export async function readAmazonLink(text: string): Promise<AmazonBook | null> {
  const link = findAmazonLink(text);
  if (!link) return null;
  let url = link;
  try {
    if (SHORT_HOST.test(new URL(link).hostname)) url = await expand(link);
  } catch {
    /* on garde le lien tel quel */
  }
  return parseAmazonUrl(url);
}

/** Recherche Amazon (rayon livres) dans le navigateur. */
export async function openAmazonSearch(query: string) {
  const url = `https://www.amazon.fr/s?k=${encodeURIComponent(query.trim())}&i=stripbooks`;
  if (Capacitor.isNativePlatform()) {
    const { Browser } = await import('@capacitor/browser');
    await Browser.open({ url });
  } else window.open(url, '_blank', 'noopener');
}
