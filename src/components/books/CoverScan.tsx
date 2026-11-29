import { Check, Loader2, ScanText, Sparkles, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { Button } from '@/components/ui/Button';
import type { BookSearchResult } from '@/lib/bookApi';

export type ScanState =
  | { phase: 'idle' }
  | { phase: 'reading' }
  | { phase: 'found'; book: BookSearchResult }
  | { phase: 'genre'; genre: string }
  | { phase: 'none' };

interface Props {
  state: ScanState;
  onAccept: (b: BookSearchResult) => void;
  onDismiss: () => void;
}

/** Résultat de la lecture de la photo de couverture, sous l'aperçu. */
export function CoverScan({ state, onAccept, onDismiss }: Props) {
  return (
    <AnimatePresence initial={false}>
      {state.phase !== 'idle' && (
        <motion.div
          key={state.phase}
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          className="rounded-2xl border border-line bg-surface-2/60 p-3.5"
          role="status"
        >
          {state.phase === 'reading' && (
            <div className="flex items-center gap-3 text-sm">
              <Loader2 className="size-5 shrink-0 animate-spin text-accent" />
              <div>
                <p className="font-medium">Lecture de la couverture…</p>
                <p className="text-xs text-muted">Recherche du titre, de l’auteur et du genre. La première fois peut prendre quelques secondes.</p>
              </div>
            </div>
          )}

          {state.phase === 'found' && (
            <div className="flex gap-3">
              {state.book.coverUrl ? (
                <img src={state.book.coverUrl} alt="" referrerPolicy="no-referrer" className="h-20 w-[54px] shrink-0 rounded-md bg-surface-3 object-cover shadow-cover" />
              ) : (
                <div className="flex h-20 w-[54px] shrink-0 items-center justify-center rounded-md bg-surface-3">
                  <Sparkles className="size-5 text-muted" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium uppercase tracking-wide text-accent">C’est ce livre ?</p>
                <p className="mt-0.5 line-clamp-2 font-semibold leading-snug">{state.book.title}</p>
                <p className="truncate text-sm text-muted">{state.book.authors.join(', ') || 'Auteur inconnu'}</p>
                {state.book.genre && <span className="mt-1 inline-block rounded-full bg-accent/12 px-2 py-0.5 text-xs font-medium text-accent">{state.book.genre}</span>}
                <div className="mt-2.5 flex gap-2">
                  <Button size="sm" icon={<Check className="size-4" />} onClick={() => onAccept(state.book)}>
                    Oui, remplir
                  </Button>
                  <Button size="sm" variant="ghost" onClick={onDismiss}>
                    Non
                  </Button>
                </div>
              </div>
            </div>
          )}

          {(state.phase === 'genre' || state.phase === 'none') && (
            <div className="flex items-start gap-3 text-sm">
              <ScanText className="mt-0.5 size-5 shrink-0 text-muted" />
              <div className="min-w-0 flex-1">
                {state.phase === 'genre' ? (
                  <p>
                    Genre détecté sur la couverture : <b>{state.genre}</b>. Indiquez le titre, le reste sera complété.
                  </p>
                ) : (
                  <p className="text-muted">Couverture non reconnue. Indiquez le titre : le genre sera trouvé automatiquement après l’enregistrement.</p>
                )}
              </div>
              <button type="button" onClick={onDismiss} aria-label="Fermer" className="text-muted">
                <X className="size-4" />
              </button>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
