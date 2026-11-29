import { searchBooks, type BookSearchResult } from './bookApi';
import { guessGenreFromText } from './constants';

/**
 * Reconnaissance d'un livre à partir de la photo de sa couverture :
 * 1) lecture du texte (Tesseract, dans l'app ; moteur et langue téléchargés une fois, ≈ 3 Mo),
 * 2) recherche du livre avec les lignes les plus grandes (le titre est presque toujours le plus gros texte),
 * 3) choix du résultat qui partage le plus de mots avec la couverture.
 */

export interface CoverMatch {
  /** Livre reconnu (titre, auteur, genre…), ou null. */
  book: BookSearchResult | null;
  /** Genre deviné à partir du texte imprimé (« Thriller », « Roman policier »…), si aucun livre n'est reconnu. */
  genreHint?: string;
  text: string;
  /** Texte principal lu (titre / auteur), pour relancer une recherche. */
  query: string;
}

const NOISE = new Set(
  'roman romans editions édition edition éditions poche folio livre de la le les des du et un une en à au aux pour par sur dans best seller bestseller prix inédit inedit traduit the of and a an by tome vol volume collection'.split(' '),
);

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ');

export const tokens = (s: string) => new Set(norm(s).split(/\s+/).filter((w) => w.length >= 3 && !NOISE.has(w)));

/** Garde les lignes lisibles (surtout des lettres) et retire le bruit de lecture. */
export function cleanLine(s: string) {
  const t = s.replace(/[|_~^*=<>{}[\]\\]/g, ' ').replace(/\s+/g, ' ').trim();
  const letters = (t.match(/\p{L}/gu) ?? []).length;
  if (letters < 3 || letters / Math.max(1, t.replace(/\s/g, '').length) < 0.7) return '';
  return t;
}

/** Note un résultat : part de ses mots (titre + auteur) présents sur la couverture. */
export function scoreMatch(r: Pick<BookSearchResult, 'title' | 'authors' | 'subtitle'>, coverWords: Set<string>) {
  const title = tokens(r.title);
  if (!title.size) return 0;
  let hit = 0;
  for (const w of title) if (coverWords.has(w)) hit++;
  let author = 0;
  for (const w of tokens(r.authors.join(' '))) if (coverWords.has(w)) author++;
  return hit / title.size + (author ? 0.35 : 0);
}

interface Line {
  text: string;
  height: number;
  conf: number;
}

async function readLines(image: string): Promise<Line[]> {
  const { createWorker } = await import('tesseract.js');
  // Modèle français compact (≈ 0,7 Mo, téléchargé une fois puis gardé dans l'appareil) ; lit aussi les titres anglais.
  const worker = await createWorker('fra', 1, { langPath: 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/fra@1.0.0/4.0.0_best_int' });
  try {
    // rotateAuto : redresse une photo légèrement penchée (sinon des lignes du titre se perdent).
    const { data } = await worker.recognize(image, { rotateAuto: true });
    return (data.lines ?? []).map((l) => ({ text: cleanLine(l.text), height: l.bbox.y1 - l.bbox.y0, conf: l.confidence })).filter((l) => l.text && l.conf > 40);
  } finally {
    await worker.terminate();
  }
}

/** Les plus gros textes, dans l'ordre de lecture (auteur, titre…), limités à 12 mots. */
function readingQuery(lines: Line[]) {
  const big = [...lines].sort((a, b) => b.height - a.height).slice(0, 4);
  return lines
    .filter((l) => big.includes(l))
    .map((l) => l.text)
    .join(' ')
    .split(/\s+/)
    .slice(0, 12)
    .join(' ');
}

export async function recognizeCover(image: string, signal?: AbortSignal): Promise<CoverMatch> {
  const lines = await readLines(image);
  const text = lines.map((l) => l.text).join('\n');
  const words = tokens(text);
  const genreHint = guessGenreFromText(text);
  if (!words.size) return { book: null, genreHint, text, query: '' };

  const byHeight = [...lines].sort((a, b) => b.height - a.height);
  const queries = [
    byHeight.slice(0, 2).map((l) => l.text).join(' '),
    byHeight.slice(0, 4).map((l) => l.text).join(' '),
    byHeight[0]?.text ?? '',
  ]
    .map((q) => q.split(/\s+/).slice(0, 10).join(' '))
    .filter((q, i, a) => q.length >= 3 && a.indexOf(q) === i);

  let best: { r: BookSearchResult; s: number } | null = null;
  for (const q of queries) {
    if (signal?.aborted) break;
    const results = await searchBooks(q, signal).catch(() => [] as BookSearchResult[]);
    for (const r of results.slice(0, 10)) {
      const s = scoreMatch(r, words);
      if (!best || s > best.s) best = { r, s };
    }
    if (best && best.s >= 1) break; // titre entièrement retrouvé sur la couverture
  }
  return { book: best && best.s >= 0.5 ? best.r : null, genreHint, text, query: readingQuery(lines) };
}

/** Recherche Amazon (rayon livres) dans le navigateur. */
export async function openAmazonSearch(query: string) {
  const url = `https://www.amazon.fr/s?k=${encodeURIComponent(query.trim())}&i=stripbooks`;
  const { Capacitor } = await import('@capacitor/core');
  if (Capacitor.isNativePlatform()) {
    const { Browser } = await import('@capacitor/browser');
    await Browser.open({ url });
  } else window.open(url, '_blank', 'noopener');
}
