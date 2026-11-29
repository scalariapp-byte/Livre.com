import { fetchOpenLibraryDescription } from './bookApi';

/**
 * Trouve le résumé d'un livre : Google Livres (4e de couverture), puis Open Library,
 * puis Wikipédia en français (présentation de l'œuvre). Renvoie un texte propre ou undefined.
 */

interface Ref {
  title: string;
  authors?: string[];
  isbn?: string;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ');
const words = (s: string) => new Set(norm(s).split(/\s+/).filter((w) => w.length >= 3));

/** Part des mots du titre retrouvés dans un autre titre. */
export function titleOverlap(a: string, b: string) {
  const wa = words(a);
  if (!wa.size) return 0;
  const wb = words(b);
  let n = 0;
  for (const w of wa) if (wb.has(w)) n++;
  return n / wa.size;
}

export function cleanSummary(text?: string): string | undefined {
  if (!text) return undefined;
  const t = text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\(\s*\[source[^)]*\)/gi, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (t.length < 60) return undefined;
  if (t.length <= 1500) return t;
  const cut = t.slice(0, 1500);
  return cut.slice(0, Math.max(cut.lastIndexOf('. '), 1000) + 1).trim() + ' …';
}

async function json<T>(url: string, signal?: AbortSignal): Promise<T | null> {
  try {
    const r = await fetch(url, { signal });
    return r.ok ? ((await r.json()) as T) : null;
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    return null;
  }
}

async function fromGoogle(b: Ref, signal?: AbortSignal) {
  type V = { items?: { volumeInfo: { title?: string; description?: string; language?: string } }[] };
  const queries = [
    b.isbn ? `isbn:${b.isbn}` : '',
    `intitle:${b.title}${b.authors?.[0] ? ` inauthor:${b.authors[0]}` : ''}`,
  ].filter(Boolean);
  for (const q of queries) {
    const data = await json<V>(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=8`, signal);
    const items = (data?.items ?? []).filter((i) => i.volumeInfo.description && titleOverlap(b.title, i.volumeInfo.title ?? '') >= 0.6);
    // Résumé en français de préférence, puis le plus complet.
    items.sort((x, y) => Number(y.volumeInfo.language === 'fr') - Number(x.volumeInfo.language === 'fr') || (y.volumeInfo.description!.length - x.volumeInfo.description!.length));
    const d = cleanSummary(items[0]?.volumeInfo.description);
    if (d) return d;
  }
  return undefined;
}

async function fromOpenLibrary(b: Ref, signal?: AbortSignal) {
  const params = b.isbn ? `isbn=${b.isbn}` : `title=${encodeURIComponent(b.title)}${b.authors?.[0] ? `&author=${encodeURIComponent(b.authors[0])}` : ''}`;
  const data = await json<{ docs?: { key: string; title?: string }[] }>(`https://openlibrary.org/search.json?${params}&limit=3&fields=key,title`, signal);
  for (const d of data?.docs ?? []) {
    if (titleOverlap(b.title, d.title ?? '') < 0.6) continue;
    const desc = cleanSummary(await fetchOpenLibraryDescription(d.key, signal));
    if (desc) return desc;
  }
  return undefined;
}

async function fromWikipedia(b: Ref, signal?: AbortSignal) {
  const q = `${b.title} ${b.authors?.[0] ?? ''}`.trim();
  const search = await json<{ query?: { search?: { title: string }[] } }>(
    `https://fr.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=3&format=json&origin=*`,
    signal,
  );
  const author = b.authors?.[0] ? norm(b.authors[0]).split(/\s+/).filter((w) => w.length >= 3).pop() : undefined;
  for (const hit of search?.query?.search ?? []) {
    if (titleOverlap(b.title, hit.title) < 0.6) continue;
    const page = await json<{ extract?: string; type?: string }>(`https://fr.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(hit.title.replace(/ /g, '_'))}`, signal);
    const text = page?.extract;
    if (!text || page?.type === 'disambiguation') continue;
    // La page doit bien parler d'un livre (de cet auteur si on le connaît).
    const n = norm(text);
    if (author && !n.includes(author)) continue;
    if (!/\b(roman|livre|recueil|essai|bande dessinee|manga|nouvelle|saga|serie|ouvrage|tome|ecrit|publie)\b/.test(n)) continue;
    return cleanSummary(text);
  }
  return undefined;
}

export async function findSummary(b: Ref, signal?: AbortSignal): Promise<string | undefined> {
  if (!b.title?.trim()) return undefined;
  for (const source of [fromGoogle, fromOpenLibrary, fromWikipedia]) {
    const d = await source(b, signal).catch((e) => {
      if ((e as Error).name === 'AbortError') throw e;
      return undefined;
    });
    if (d) return d;
  }
  return undefined;
}
