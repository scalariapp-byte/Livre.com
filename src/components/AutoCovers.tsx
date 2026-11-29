import { useEffect, useRef } from 'react';
import { useLibrary } from '@/store/useLibrary';
import { findCovers, probeImage } from '@/lib/covers';
import { GENERIC_GENRES, detectGenre } from '@/lib/constants';
import type { Book } from '@/types';

const PER_RUN = 15;
/** Version de la recherche de couvertures : l'augmenter relance les livres restés sans couverture. */
const COVER_V = 2;
const needsCover = (b: Book) => !b.coverChecked || (!b.coverUrl && (b.coverV ?? 1) < COVER_V);
const DELAY = 1200;

/**
 * Complète en arrière-plan les couvertures manquantes ou cassées avec la vraie couverture
 * trouvée en ligne (ISBN d'abord, puis titre + auteur). Chaque livre n'est traité qu'une fois.
 */
export function AutoCovers() {
  const pending = useLibrary((s) => s.books.filter(needsCover).length);
  const running = useRef(false);

  useEffect(() => {
    if (!pending || running.current || !navigator.onLine) return;
    running.current = true;
    let cancelled = false;
    (async () => {
      const queue = useLibrary
        .getState()
        .books.filter(needsCover)
        .slice(0, PER_RUN);
      for (const b of queue) {
        if (cancelled) break;
        try {
          if (b.coverUrl && (await probeImage(b.coverUrl))) {
            useLibrary.getState().patchBook(b.id, { coverChecked: true, coverV: COVER_V });
            continue;
          }
          const candidates = await findCovers(b);
          let found: string | undefined;
          for (const url of candidates.slice(0, 7)) {
            if (await probeImage(url)) {
              found = url;
              break;
            }
          }
          const still = useLibrary.getState().books.find((x) => x.id === b.id);
          if (!still) continue;
          // Ne remplace jamais une couverture choisie entre-temps par l'utilisateur.
          if (still.coverUrl !== b.coverUrl) useLibrary.getState().patchBook(b.id, { coverChecked: true, coverV: COVER_V });
          else useLibrary.getState().patchBook(b.id, found ? { coverUrl: found, coverChecked: true, coverV: COVER_V } : { coverChecked: true, coverV: COVER_V });
        } catch {
          break; // hors ligne ou quota : on réessaiera au prochain lancement
        }
        await new Promise((r) => setTimeout(r, DELAY));
      }
      running.current = false;
    })();
    return () => {
      cancelled = true;
      running.current = false;
    };
  }, [pending]);

  return null;
}

/** Calcule en arrière-plan la couleur de tranche de chaque livre à partir de sa couverture. */
export function SpineColors() {
  const pending = useLibrary((s) => s.books.filter((b) => b.coverUrl && b.spineFor !== b.coverUrl).length);
  const running = useRef(false);

  useEffect(() => {
    if (!pending || running.current) return;
    running.current = true;
    let cancelled = false;
    (async () => {
      const { extractSpineColor } = await import('@/lib/spineColor');
      const queue = useLibrary.getState().books.filter((b) => b.coverUrl && b.spineFor !== b.coverUrl);
      for (const b of queue) {
        if (cancelled) break;
        const color = await extractSpineColor(b.coverUrl!);
        // spineFor est renseigné même en cas d'échec pour ne pas réessayer en boucle.
        useLibrary.getState().patchBook(b.id, { spineColor: color ?? undefined, spineFor: b.coverUrl });
      }
      running.current = false;
    })();
    return () => {
      cancelled = true;
      running.current = false;
    };
  }, [pending]);

  return null;
}

/**
 * Trouve le genre des livres qui n'en ont pas : catégories Google Books (ISBN, puis titre + auteur),
 * sinon indices dans le résumé. Chaque livre n'est traité qu'une fois.
 */
export function AutoGenres() {
  const needs = (b: Book) => !b.genreManual && ((!b.genre && !b.genreChecked) || (!!b.genre && GENERIC_GENRES.has(b.genre) && !b.genreRefined));
  const pending = useLibrary((s) => s.books.filter(needs).length);
  const running = useRef(false);

  useEffect(() => {
    if (!pending || running.current || !navigator.onLine) return;
    running.current = true;
    let cancelled = false;
    (async () => {
      const queue = useLibrary.getState().books.filter(needs).slice(0, 20);
      for (const b of queue) {
        if (cancelled) break;
        const categories: string[] = [];
        const subjects: string[] = [];
        let description = b.description;
        try {
          // Google Books : catégories et résumé
          const q = b.isbn ? `isbn:${b.isbn}` : `intitle:${b.title}${b.authors[0] ? ` inauthor:${b.authors[0]}` : ''}`;
          const res = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=5`);
          if (res.ok) {
            const data = (await res.json()) as { items?: { volumeInfo: { categories?: string[]; description?: string } }[] };
            for (const it of data.items ?? []) {
              categories.push(...(it.volumeInfo.categories ?? []));
              description ??= it.volumeInfo.description;
            }
          }
        } catch {
          /* hors ligne */
        }
        try {
          // Open Library : sujets souvent plus précis (« Roman d'amour », « Roman policier »…)
          const params = b.isbn ? `isbn=${encodeURIComponent(b.isbn)}` : `title=${encodeURIComponent(b.title)}${b.authors[0] ? `&author=${encodeURIComponent(b.authors[0])}` : ''}`;
          const res = await fetch(`https://openlibrary.org/search.json?${params}&limit=3&fields=subject`);
          if (res.ok) {
            const data = (await res.json()) as { docs?: { subject?: string[] }[] };
            for (const d of data.docs ?? []) subjects.push(...(d.subject ?? []));
          }
        } catch {
          /* hors ligne */
        }
        const genre = detectGenre({ categories, subjects, description, title: b.title, subtitle: b.subtitle, publisher: b.publisher, series: b.series });
        const still = useLibrary.getState().books.find((x) => x.id === b.id);
        if (still && !still.genreManual && (still.genre ?? '') === (b.genre ?? '')) {
          // Un genre général n'est remplacé que par un genre plus précis.
          const better = genre && (!b.genre || !GENERIC_GENRES.has(genre)) ? genre : b.genre;
          useLibrary.getState().patchBook(b.id, { genre: better, genreChecked: true, genreRefined: true });
        }
        await new Promise((r) => setTimeout(r, 900));
      }
      running.current = false;
    })();
    return () => {
      cancelled = true;
      running.current = false;
    };
  }, [pending]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}

/** Ajoute le résumé des livres qui n'en ont pas (une seule recherche par livre). */
export function AutoSummaries() {
  // summaryV : version de la recherche ; l'augmenter relance les livres restés sans résumé.
  const SUMMARY_V = 2;
  const needs = (b: Book) => !b.description?.trim() && !!b.title && (b.summaryV ?? (b.summaryChecked ? 1 : 0)) < SUMMARY_V;
  const pending = useLibrary((s) => s.books.filter(needs).length);
  const running = useRef(false);

  useEffect(() => {
    if (!pending || running.current || !navigator.onLine) return;
    running.current = true;
    let cancelled = false;
    (async () => {
      await new Promise((r) => setTimeout(r, 8000)); // après les couvertures et les genres
      const { findSummaryDetailed } = await import('@/lib/summary');
      const queue = useLibrary.getState().books.filter(needs).slice(0, 15);
      for (const b of queue) {
        if (cancelled) break;
        const r = await findSummaryDetailed(b).catch(() => ({ text: undefined, complete: false }));
        const still = useLibrary.getState().books.find((x) => x.id === b.id);
        // Échec réseau ou quota : on ne marque pas le livre, il sera réessayé au prochain lancement.
        if (still && !still.description?.trim() && (r.text || r.complete)) {
          useLibrary.getState().patchBook(b.id, { ...(r.text ? { description: r.text } : {}), summaryChecked: true, summaryV: SUMMARY_V });
        }
        await new Promise((r) => setTimeout(r, 1200));
      }
      running.current = false;
    })();
    return () => {
      cancelled = true;
      running.current = false;
    };
  }, [pending]); // eslint-disable-line react-hooks/exhaustive-deps

  return null;
}
