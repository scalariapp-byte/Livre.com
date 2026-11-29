import { Check, ExternalLink, Loader2, ScanText, Search, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/Field';
import { AnimatePresence, motion } from 'framer-motion';
import { Button } from '@/components/ui/Button';
import type { BookSearchResult } from '@/lib/bookApi';

export type ScanState =
  | { phase: 'idle' }
  | { phase: 'reading' }
  | { phase: 'found'; book: BookSearchResult; query?: string }
  | { phase: 'genre'; genre: string; query: string }
  | { phase: 'none'; query: string }
  | { phase: 'searching'; query: string };

interface Props {
  state: ScanState;
  onAccept: (b: BookSearchResult) => void;
  onDismiss: () => void;
  /** Relance la recherche dans l'app avec un texte corrigé. */
  onSearch: (query: string) => void;
  /** Ouvre la recherche Amazon. */
  onAmazon: (query: string) => void;
}

/** Résultat de la lecture de la photo de couverture, sous l'aperçu. */
export function CoverScan({ state, onAccept, onDismiss, onSearch, onAmazon }: Props) {
  const initialQuery = ('query' in state && state.query) || '';
  const [q, setQ] = useState(initialQuery);
  const [amazonOpened, setAmazonOpened] = useState(false);
  const [amazonQuery, setAmazonQuery] = useState('');
  useEffect(() => setQ(initialQuery), [initialQuery]);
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
          {(state.phase === 'reading' || state.phase === 'searching') && (
            <div className="flex items-center gap-3 text-sm">
              <Loader2 className="size-5 shrink-0 animate-spin text-accent" />
              <div>
                <p className="font-medium">{state.phase === 'reading' ? 'Lecture de la couverture…' : 'Recherche du livre…'}</p>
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
                    Livre non trouvé, mais genre détecté sur la couverture : <b>{state.genre}</b>.
                  </p>
                ) : (
                  <p className="text-muted">Livre non trouvé automatiquement. Corrigez le titre lu si besoin, puis relancez ou cherchez sur Amazon.</p>
                )}
                <div className="mt-2.5 flex flex-col gap-2">
                  <Input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter') return;
                      e.preventDefault(); // ne pas enregistrer le livre
                      if (q.trim()) onSearch(q.trim());
                    }}
                    placeholder="Titre, auteur ou lien Amazon"
                    aria-label="Texte à rechercher"
                  />
                  {amazonOpened && (
                    <p className="rounded-xl bg-accent/10 px-3 py-2 text-xs leading-relaxed text-ink-2">
                      Sur Amazon, ouvrez la fiche du livre → <b>Partager</b> → <b>Copier le lien</b>. Revenez ici, collez le lien dans le champ puis touchez <b>Rechercher</b> : le livre sera rempli.
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="soft" icon={<Search className="size-4" />} disabled={!q.trim()} onClick={() => onSearch(q.trim())}>
                      Rechercher
                    </Button>
                    <Button size="sm" variant="outline" icon={<ExternalLink className="size-4" />} disabled={!q.trim() && !amazonOpened} onClick={() => {
                        const query = q.trim() && !/https?:\/\//.test(q) ? q.trim() : amazonQuery;
                        setAmazonQuery(query);
                        setAmazonOpened(true);
                        setQ('');
                        onAmazon(query);
                      }}
                    >
                      Chercher sur Amazon
                    </Button>
                  </div>
                </div>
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
