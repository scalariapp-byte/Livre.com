import { detectGenre } from './constants';
import { hiResCover } from './covers';

export interface BookSearchResult {
  sourceId: string;
  source: 'google' | 'openlibrary';
  title: string;
  subtitle?: string;
  authors: string[];
  description?: string;
  pageCount?: number;
  coverUrl?: string;
  isbn?: string;
  publisher?: string;
  publishedYear?: string;
  language?: string;
  genre?: string;
}

export class BookApiError extends Error {}

const ISBN_RE = /^(97[89])?\d{9}[\dX]$/i;

export function cleanIsbn(q: string) {
  return q.replace(/[\s-]/g, '').toUpperCase();
}

export function isIsbn(q: string) {
  return ISBN_RE.test(cleanIsbn(q));
}

function stripHtml(s?: string) {
  if (!s) return undefined;
  const doc = new DOMParser().parseFromString(s, 'text/html');
  return doc.body.textContent?.trim() || undefined;
}

const httpsify = (u?: string) => u?.replace(/^http:\/\//, 'https://');

interface GoogleVolume {
  id: string;
  volumeInfo: {
    title?: string;
    subtitle?: string;
    authors?: string[];
    description?: string;
    pageCount?: number;
    categories?: string[];
    imageLinks?: { thumbnail?: string; smallThumbnail?: string };
    industryIdentifiers?: { type: string; identifier: string }[];
    publisher?: string;
    publishedDate?: string;
    language?: string;
  };
}

/** Détail de la dernière recherche par ISBN infructueuse (affiché pour comprendre pourquoi). */
export let lastIsbnReport = '';

function toIsbn10(isbn13: string) {
  const core = isbn13.slice(3, 12);
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(core[i]) * (10 - i);
  const c = (11 - (sum % 11)) % 11;
  return core + (c === 10 ? 'X' : String(c));
}

async function searchGoogleRaw(isbn: string, signal?: AbortSignal) {
  const res = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${isbn}&maxResults=5`, { signal });
  if (!res.ok) throw new BookApiError(res.status === 429 ? 'quota dépassé' : `erreur ${res.status}`);
  const data = (await res.json()) as { items?: GoogleVolume[] };
  const ids = (v: GoogleVolume) => (v.volumeInfo?.industryIdentifiers ?? []).map((x) => x.identifier);
  const match = (data.items ?? []).filter((v) => ids(v).some((x) => x === isbn || x === toIsbn10(isbn)));
  return match.length ? googleToResults(match) : [];
}

async function searchGoogle(query: string, signal?: AbortSignal): Promise<BookSearchResult[]> {
  const q = isIsbn(query) ? `isbn:${cleanIsbn(query)}` : query;
  const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=20&printType=books&langRestrict=`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new BookApiError(res.status === 429 ? 'quota dépassé' : `Google Books a répondu ${res.status}`);
  const data = (await res.json()) as { items?: GoogleVolume[] };
  return googleToResults(data.items ?? []);
}

function googleToResults(items: GoogleVolume[]): BookSearchResult[] {
  return items
    .filter((v) => v.volumeInfo?.title)
    .map((v) => {
      const i = v.volumeInfo;
      const ids = i.industryIdentifiers ?? [];
      const isbn = ids.find((x) => x.type === 'ISBN_13')?.identifier ?? ids.find((x) => x.type === 'ISBN_10')?.identifier;
      const thumb = httpsify(i.imageLinks?.thumbnail ?? i.imageLinks?.smallThumbnail);
      return {
        sourceId: v.id,
        source: 'google' as const,
        title: i.title!,
        subtitle: i.subtitle,
        authors: i.authors ?? [],
        description: stripHtml(i.description),
        pageCount: i.pageCount || undefined,
        coverUrl: thumb ? hiResCover(thumb.replace('&edge=curl', '')) : undefined,
        isbn,
        publisher: i.publisher,
        publishedYear: i.publishedDate?.slice(0, 4),
        language: i.language,
        genre: detectGenre({ categories: i.categories, description: i.description, title: i.title, subtitle: i.subtitle, publisher: i.publisher }),
      };
    });
}

interface OLDoc {
  key: string;
  title?: string;
  subtitle?: string;
  author_name?: string[];
  number_of_pages_median?: number;
  cover_i?: number;
  isbn?: string[];
  publisher?: string[];
  first_publish_year?: number;
  language?: string[];
  subject?: string[];
}

async function searchOpenLibrary(query: string, signal?: AbortSignal): Promise<BookSearchResult[]> {
  const param = isIsbn(query) ? `isbn=${cleanIsbn(query)}` : `q=${encodeURIComponent(query)}`;
  const fields = 'key,title,subtitle,author_name,number_of_pages_median,cover_i,isbn,publisher,first_publish_year,language,subject';
  const res = await fetch(`https://openlibrary.org/search.json?${param}&limit=20&fields=${fields}`, { signal });
  if (!res.ok) throw new BookApiError(`Open Library a répondu ${res.status}`);
  const data = (await res.json()) as { docs?: OLDoc[] };
  return (data.docs ?? [])
    .filter((d) => d.title)
    .map((d) => ({
      sourceId: d.key,
      source: 'openlibrary' as const,
      title: d.title!,
      subtitle: d.subtitle,
      authors: d.author_name ?? [],
      pageCount: d.number_of_pages_median,
      coverUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : undefined,
      isbn: d.isbn?.find((x) => x.length === 13) ?? d.isbn?.[0],
      publisher: d.publisher?.[0],
      publishedYear: d.first_publish_year ? String(d.first_publish_year) : undefined,
      language: d.language?.[0],
      genre: detectGenre({ subjects: d.subject, title: d.title, subtitle: d.subtitle, publisher: d.publisher?.[0] }),
    }));
}

/** Open Library, fiche d'édition par ISBN (plus complète que leur moteur de recherche). */
async function openLibraryEdition(isbn: string, signal?: AbortSignal): Promise<BookSearchResult[]> {
  const res = await fetch(`https://openlibrary.org/isbn/${isbn}.json`, { signal });
  if (!res.ok) return [];
  const e = (await res.json()) as {
    key: string;
    title?: string;
    subtitle?: string;
    number_of_pages?: number;
    publishers?: string[];
    publish_date?: string;
    covers?: number[];
    authors?: { key: string }[];
    works?: { key: string }[];
    subjects?: string[];
  };
  if (!e.title) return [];
  const get = async <T,>(path: string) => {
    const r = await fetch(`https://openlibrary.org${path}.json`, { signal }).catch(() => null);
    return r && r.ok ? ((await r.json()) as T) : null;
  };
  const [authors, work] = await Promise.all([
    Promise.all((e.authors ?? []).slice(0, 3).map((a) => get<{ name?: string }>(a.key))),
    e.works?.[0] ? get<{ subjects?: string[] }>(e.works[0].key) : Promise.resolve(null),
  ]);
  const subjects = [...(e.subjects ?? []), ...(work?.subjects ?? [])];
  return [
    {
      sourceId: e.key,
      source: 'openlibrary',
      title: e.title,
      subtitle: e.subtitle,
      authors: authors.map((a) => a?.name).filter(Boolean) as string[],
      pageCount: e.number_of_pages,
      coverUrl: e.covers?.[0] ? `https://covers.openlibrary.org/b/id/${e.covers[0]}-L.jpg` : undefined,
      isbn,
      publisher: e.publishers?.[0],
      publishedYear: e.publish_date?.match(/\d{4}/)?.[0],
      genre: detectGenre({ subjects, title: e.title, subtitle: e.subtitle, publisher: e.publishers?.[0] }),
    },
  ];
}

/** Catalogue de la BnF (dépôt légal : presque tous les livres publiés en France). */
export async function bnfByIsbn(isbn: string, signal?: AbortSignal): Promise<BookSearchResult[]> {
  return parseBnf(await bnfQuery({ isbn }, signal), isbn);
}

/** Recherche BnF par titre (+ auteur) : sert surtout à récupérer le résumé de l'éditeur. */
export async function bnfByTitle(title: string, author?: string, signal?: AbortSignal): Promise<BookSearchResult[]> {
  return parseBnf(await bnfQuery({ title, author }, signal), '');
}

const bnfCql = (q: { isbn?: string; title?: string; author?: string }) => {
  const clean = (t: string) => t.replace(/["\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (q.isbn) return `bib.isbn adj "${q.isbn}"`;
  return `bib.title all "${clean(q.title ?? '')}"${q.author ? ` and bib.author all "${clean(q.author)}"` : ''} and bib.doctype any "a"`;
};

async function bnfQuery(q: { isbn?: string; title?: string; author?: string }, signal?: AbortSignal): Promise<string> {
  const { Capacitor, CapacitorHttp } = await import('@capacitor/core');
  if (Capacitor.isNativePlatform()) {
    const url = `https://catalogue.bnf.fr/api/SRU?version=1.2&operation=searchRetrieve&query=${encodeURIComponent(bnfCql(q))}&recordSchema=dublincore&maximumRecords=5`;
    const r = await CapacitorHttp.get({ url, responseType: 'text' });
    if (r.status !== 200) throw new BookApiError(`erreur ${r.status}`);
    return String(r.data);
  }
  const params = new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][]);
  const r = await fetch(`/api/bnf?${params}`, { signal });
  if (!r.ok) throw new BookApiError(r.status === 404 ? 'relais absent' : `erreur ${r.status}`);
  return r.text();
}

/** Lit la réponse Dublin Core de la BnF. */
export function parseBnf(xml: string, isbn: string): BookSearchResult[] {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const records = [...doc.getElementsByTagNameNS('*', 'dc')];
  const out: BookSearchResult[] = [];
  for (const r of records) {
    const all = (tag: string) => [...r.getElementsByTagNameNS('*', tag)].map((n) => (n.textContent ?? '').trim()).filter(Boolean);
    const rawTitle = all('title')[0];
    if (!rawTitle) continue;
    // « Titre : sous-titre / Auteur ; traduit par… »
    const [main, ...rest] = rawTitle.split(' / ')[0].split(' : ');
    const subtitle = rest.join(' : ').trim();
    const authors = all('creator')
      .filter((c) => !/(illustrat|traduct|préfac|editor|éditeur scientifique)/i.test(c))
      .map((c) => c.replace(/\s*\(.*$/, '').replace(/\..*$/, '').trim())
      .map((c) => (c.includes(',') ? c.split(',').map((x) => x.trim()).reverse().join(' ') : c))
      .filter(Boolean);
    const publisherRaw = all('publisher')[0];
    const pages = all('format').join(' ').match(/(\d+)\s*p\./)?.[1];
    const subjects = all('subject');
    const title = main.trim();
    // Résumé de l'éditeur (souvent présent pour les livres récents), en écartant les notes techniques.
    const description = all('description')
      .filter((d) => d.length > 80 && !/^(bibliogr|index|notes?|trad\.|texte en|titre original)/i.test(d))
      .sort((x, y) => y.length - x.length)[0];
    out.push({
      sourceId: `bnf:${isbn || title}:${out.length}`,
      source: 'openlibrary',
      title,
      subtitle: subtitle && !/^roman$/i.test(subtitle) ? subtitle : undefined,
      authors: [...new Set(authors)].slice(0, 3),
      pageCount: pages ? Number(pages) : undefined,
      isbn: isbn || all('identifier').map((x) => x.replace(/[^0-9X]/gi, '')).find((x) => /^97[89]\d{10}$/.test(x)),
      publisher: publisherRaw?.replace(/\s*\(.*\)\s*/, '').split(/[;,]/)[0].trim() || undefined,
      publishedYear: all('date')[0]?.match(/\d{4}/)?.[0],
      language: all('language')[0]?.slice(0, 2),
      description,
      genre: detectGenre({ subjects, title, subtitle, description: [description, /roman/i.test(rawTitle) ? 'roman' : ''].filter(Boolean).join(' ') || undefined }),
    });
  }
  return isbn ? out.slice(0, 1) : out;
}

/** Récupère la description d'une œuvre Open Library (la recherche ne la renvoie pas). */
export async function fetchOpenLibraryDescription(key: string, signal?: AbortSignal): Promise<string | undefined> {
  try {
    const res = await fetch(`https://openlibrary.org${key}.json`, { signal });
    if (!res.ok) return undefined;
    const data = (await res.json()) as { description?: string | { value: string } };
    const d = data.description;
    return typeof d === 'string' ? d : d?.value;
  } catch {
    return undefined;
  }
}

/**
 * Recherche un livre : Google Books en priorité, Open Library en repli
 * (quota dépassé, réseau indisponible ou aucun résultat).
 */
export async function searchBooks(query: string, signal?: AbortSignal): Promise<BookSearchResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  // ISBN : on interroge plusieurs catalogues (Google, Open Library, BnF) avant d'abandonner.
  if (isIsbn(q)) {
    const isbn = cleanIsbn(q);
    const isbn10 = isbn.length === 13 && isbn.startsWith('978') ? toIsbn10(isbn) : undefined;
    const sources: [string, () => Promise<BookSearchResult[]>][] = [
      ['Google', () => searchGoogle(isbn, signal)],
      // Google indexe parfois l'ISBN seulement comme texte (sans « isbn: »).
      ['Google (texte)', () => searchGoogleRaw(isbn, signal)],
      ['Open Library', () => searchOpenLibrary(isbn, signal)],
      ['Open Library (fiche)', () => openLibraryEdition(isbn, signal).then((r) => (r.length || !isbn10 ? r : openLibraryEdition(isbn10, signal)))],
      ['BnF', () => bnfByIsbn(isbn, signal)],
    ];
    const report: string[] = [];
    for (const [name, run] of sources) {
      if (signal?.aborted) throw new DOMException('Annulé', 'AbortError');
      try {
        const r = await run();
        if (r.length) {
          lastIsbnReport = '';
          return r.map((b) => ({ ...b, isbn: b.isbn ?? isbn }));
        }
        report.push(`${name} : inconnu`);
      } catch (e) {
        if ((e as Error).name === 'AbortError') throw e;
        report.push(`${name} : ${(e as Error).message || 'erreur'}`);
      }
    }
    lastIsbnReport = report.join(' · ');
    return [];
  }
  let googleError: unknown;
  try {
    const results = await searchGoogle(q, signal);
    if (results.length) return results;
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    googleError = e;
  }
  try {
    return await searchOpenLibrary(q, signal);
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    if (googleError) throw new BookApiError('Les services de recherche sont injoignables. Vérifiez votre connexion.');
    throw e;
  }
}

/** Vérifie un code EAN-13 de livre (préfixe 978/979 et clé de contrôle). */
export function isValidIsbn13(code: string): boolean {
  const c = cleanIsbn(code);
  if (!/^97[89]\d{10}$/.test(c)) return false;
  const sum = c
    .slice(0, 12)
    .split('')
    .reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === Number(c[12]);
}
