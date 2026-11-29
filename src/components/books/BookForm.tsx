import { Camera, ImagePlus, Link2, Search, Trash2 } from 'lucide-react';
import { CoverCropper } from './CoverCropper';
import { CoverScan, type ScanState } from './CoverScan';
import { openAmazonSearch, recognizeCover, scoreMatch, tokens } from '@/lib/coverOcr';
import { searchBooks } from '@/lib/bookApi';
import { readAmazonLink } from '@/lib/amazon';
import { findSummary } from '@/lib/summary';
import { Loader2, Wand2 } from 'lucide-react';
import type { BookSearchResult } from '@/lib/bookApi';
import { CoverPicker } from './CoverPicker';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Book, ReadingStatus } from '@/types';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { Rating } from '@/components/ui/Rating';
import { BookCover } from './BookCover';
import { GENRES, STATUS_META, STATUS_ORDER } from '@/lib/constants';
import { bookFormSchema, fieldErrors } from '@/lib/schemas';
import { isoToDayKey, toDayKey, fromDayKey } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { toast } from '@/components/ui/Toast';
import { useLibrary, type NewBook } from '@/store/useLibrary';
import { Plus } from 'lucide-react';

export type BookDraft = Partial<Book>;

interface Props {
  initial: BookDraft;
  submitLabel: string;
  onSubmit: (data: NewBook) => void;
  onCancel?: () => void;
  formId?: string;
}

const dayToIso = (day?: string) => {
  if (!day) return undefined;
  const d = fromDayKey(day);
  d.setHours(12);
  return d.toISOString();
};

export function BookForm({ initial, submitLabel, onSubmit, onCancel, formId = 'book-form' }: Props) {
  const [v, setV] = useState({
    title: initial.title ?? '',
    authors: (initial.authors ?? []).join(', '),
    genre: initial.genre ?? '',
    pageCount: initial.pageCount ? String(initial.pageCount) : '',
    currentPage: String(initial.currentPage ?? 0),
    status: (initial.status ?? 'toread') as ReadingStatus,
    description: initial.description ?? '',
    coverUrl: initial.coverUrl ?? '',
    isbn: initial.isbn ?? '',
    publisher: initial.publisher ?? '',
    publishedYear: initial.publishedYear ?? '',
    rating: initial.rating,
    startedAt: isoToDayKey(initial.startedAt) ?? '',
    finishedAt: isoToDayKey(initial.finishedAt) ?? '',
    priority: initial.priority,
    price: initial.price !== undefined ? String(initial.price) : '',
    purchaseUrl: initial.purchaseUrl ?? '',
    series: initial.series ?? '',
    seriesIndex: initial.seriesIndex ? String(initial.seriesIndex) : '',
    shelfIds: initial.shelfIds ?? ([] as string[]),
  });
  const shelves = useLibrary((s) => s.shelves);
  // Genres proposés : la liste de l'app + ceux créés par l'utilisateur sur ses livres.
  const usedGenres = useLibrary((s) => s.books.map((b) => b.genre).filter(Boolean).join('|'));
  const allGenres = [...new Set([...GENRES, ...usedGenres.split('|').filter(Boolean)])];
  const addShelf = useLibrary((s) => s.addShelf);
  const allSeries = useLibrary((s) => [...new Set(s.books.map((b) => b.series).filter(Boolean))] as string[]);
  const [newShelf, setNewShelf] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  /** L'utilisateur a choisi lui-même la couverture : pas de remplacement automatique. */
  const [coverTouched, setCoverTouched] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showUrl, setShowUrl] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [scan, setScan] = useState<ScanState>({ phase: 'idle' });
  const scanId = useRef(0);
  // Résumé arrivé après l'ouverture du formulaire (recherche en arrière-plan) : on l'ajoute s'il est vide.
  useEffect(() => {
    if (initial.description) setV((s) => (s.description.trim() ? s : { ...s, description: initial.description! }));
  }, [initial.description]);
  useEffect(() => {
    if (initial.coverUrl) setV((s) => (s.coverUrl ? s : { ...s, coverUrl: initial.coverUrl! }));
  }, [initial.coverUrl]);
  const [summaryState, setSummaryState] = useState<'idle' | 'loading' | 'none'>('idle');

  /** Cherche et pré-remplit le résumé (sans écraser un texte déjà saisi). */
  const fetchSummary = async (ref: { title: string; authors: string[]; isbn?: string }, manual = false) => {
    if (!ref.title.trim()) return manual && toast.info('Indiquez d’abord le titre');
    setSummaryState('loading');
    const d = await findSummary(ref).catch(() => undefined);
    if (d) {
      setV((s) => (s.description.trim() ? s : { ...s, description: d }));
      setSummaryState('idle');
    } else {
      setSummaryState(manual ? 'none' : 'idle');
    }
  };

  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) => {
    setV((s) => ({ ...s, [k]: val }));
    if (errors[k as string]) setErrors((e) => ({ ...e, [k]: '' }));
  };

  const onFile = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) return toast.error('Le fichier sélectionné n’est pas une image.');
    setCropFile(file);
  };

  /** Lit la photo de couverture pour retrouver le livre (titre, auteur, genre…). */
  const runScan = async (image: string) => {
    const id = ++scanId.current;
    setScan({ phase: 'reading' });
    try {
      const m = await recognizeCover(image);
      if (id !== scanId.current) return;
      if (m.book) return setScan({ phase: 'found', book: m.book, query: m.query });
      if (m.genreHint) {
        setV((s) => (s.genre ? s : { ...s, genre: m.genreHint! }));
        return setScan({ phase: 'genre', genre: m.genreHint, query: m.query });
      }
      setScan({ phase: 'none', query: m.query });
    } catch {
      if (id === scanId.current) setScan({ phase: 'none', query: '' });
    }
  };

  /** Nouvelle recherche avec le texte corrigé par l'utilisateur. */
  const searchAgain = async (query: string) => {
    const id = ++scanId.current;
    setScan({ phase: 'searching', query });
    try {
      // Lien Amazon collé : on en tire l'ISBN (et le titre en secours).
      const amz = await readAmazonLink(query);
      if (id !== scanId.current) return;
      if (amz) {
        const found = amz.isbn ? (await searchBooks(amz.isbn).catch(() => []))[0] : undefined;
        if (id !== scanId.current) return;
        if (found) return setScan({ phase: 'found', book: { ...found, isbn: found.isbn ?? amz.isbn }, query });
        if (amz.title || amz.isbn) {
          setV((s) => ({ ...s, title: s.title.trim() ? s.title : amz.title ?? s.title, isbn: s.isbn || amz.isbn || '' }));
          setScan({ phase: 'idle' });
          return toast.success('Lien Amazon lu', { description: 'Titre et ISBN remplis ; le genre sera trouvé après l’enregistrement.' });
        }
        setScan({ phase: 'none', query });
        return toast.info('Ce lien ne contient pas de livre', { description: 'Ouvrez la fiche du livre sur Amazon, puis copiez son lien.' });
      }
      const results = await searchBooks(query);
      if (id !== scanId.current) return;
      const words = tokens(query);
      const best = [...results].sort((a, b) => scoreMatch(b, words) - scoreMatch(a, words))[0];
      setScan(best ? { phase: 'found', book: best, query } : { phase: 'none', query });
      if (!best) toast.info('Toujours rien', { description: 'Essayez « Chercher sur Amazon ».' });
    } catch {
      if (id === scanId.current) setScan({ phase: 'none', query });
    }
  };

  const acceptScan = (r: BookSearchResult) => {
    setV((s) => ({
      ...s,
      title: s.title.trim() ? s.title : r.title,
      authors: s.authors.trim() ? s.authors : r.authors.join(', '),
      genre: s.genre || r.genre || '',
      pageCount: s.pageCount && s.pageCount !== '0' ? s.pageCount : r.pageCount ? String(r.pageCount) : s.pageCount,
      isbn: s.isbn || r.isbn || '',
      publisher: s.publisher || r.publisher || '',
      publishedYear: s.publishedYear || r.publishedYear || '',
      description: s.description || r.description || '',
    }));
    setErrors({});
    setScan({ phase: 'idle' });
    if (!r.description && !v.description.trim()) fetchSummary({ title: v.title.trim() || r.title, authors: v.authors.trim() ? v.authors.split(',').map((a) => a.trim()) : r.authors, isbn: v.isbn || r.isbn });
    toast.success('Livre reconnu', { description: r.genre ? `Genre : ${r.genre}` : r.title });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = bookFormSchema.safeParse({
      ...v,
      pageCount: v.pageCount || 0,
      currentPage: v.currentPage || 0,
      startedAt: v.startedAt || undefined,
      finishedAt: v.finishedAt || undefined,
      coverUrl: v.coverUrl || undefined,
      isbn: v.isbn || undefined,
      publishedYear: v.publishedYear || undefined,
      purchaseUrl: v.purchaseUrl || undefined,
      series: v.series || undefined,
    });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      toast.error('Vérifiez les champs signalés');
      requestAnimationFrame(() => {
        const el = document.querySelector<HTMLElement>(`#${formId} [aria-invalid="true"]`);
        el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        el?.focus({ preventScroll: true });
      });
      return;
    }
    const d = parsed.data;
    const status = d.status;
    onSubmit({
      title: d.title,
      authors: d.authors.split(/[,;]/).map((a) => a.trim()).filter(Boolean),
      genre: d.genre || undefined,
      pageCount: d.pageCount,
      currentPage: status === 'reading' ? d.currentPage : status === 'finished' ? d.pageCount : 0,
      status,
      description: d.description?.trim() || undefined,
      coverUrl: d.coverUrl || undefined,
      isbn: d.isbn?.replace(/[\s-]/g, '') || undefined,
      publisher: d.publisher || undefined,
      publishedYear: d.publishedYear || undefined,
      rating: status === 'finished' || status === 'abandoned' ? d.rating : initial.rating,
      startedAt:
        status === 'reading' || status === 'finished' || status === 'abandoned' ? dayToIso(d.startedAt) ?? initial.startedAt : undefined,
      finishedAt: status === 'finished' ? dayToIso(d.finishedAt) ?? initial.finishedAt : undefined,
      priority: d.priority,
      price: d.price,
      purchaseUrl: d.purchaseUrl || undefined,
      series: d.series || undefined,
      seriesIndex: d.series ? d.seriesIndex : undefined,
      shelfIds: v.shelfIds,
      ...(coverTouched ? { coverChecked: true } : {}),
      ...((d.genre || '') !== (initial.genre ?? '') ? { genreManual: true } : {}),
      subtitle: initial.subtitle,
      language: initial.language,
    });
  };

  const isReading = v.status === 'reading';
  const isFinished = v.status === 'finished';
  const showDates = isReading || isFinished || v.status === 'abandoned';

  return (
    <form id={formId} onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <CoverPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        book={{ title: v.title, authors: v.authors.split(',').map((a) => a.trim()).filter(Boolean), isbn: v.isbn || undefined, coverUrl: v.coverUrl || undefined }}
        onPick={(url) => {
          set('coverUrl', url ?? '');
          setCoverTouched(true);
        }}
      />
      <CoverCropper
        file={cropFile}
        onCancel={() => setCropFile(null)}
        onDone={(url) => {
          set('coverUrl', url);
          setCoverTouched(true);
          setCropFile(null);
          if (!v.title.trim() || !v.genre) runScan(url);
        }}
      />
      <div className="flex gap-4">
        <div className="relative">
          <BookCover title={v.title || 'Nouveau livre'} author={v.authors.split(',')[0]} src={v.coverUrl || undefined} size="lg" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col justify-end gap-2">
          <p className="label">Couverture</p>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => (onFile(e.target.files?.[0]), (e.target.value = ''))} />
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => (onFile(e.target.files?.[0]), (e.target.value = ''))} />
          <Button variant="soft" size="sm" icon={<Camera className="size-4" />} onClick={() => cameraRef.current?.click()}>
            Prendre en photo
          </Button>
          <Button variant="outline" size="sm" icon={<Search className="size-4" />} onClick={() => (v.title.trim() || v.isbn.trim() ? setPickerOpen(true) : toast.info('Indiquez d’abord le titre ou l’ISBN'))}>
            Trouver la couverture
          </Button>
          <Button variant="outline" size="sm" icon={<ImagePlus className="size-4" />} onClick={() => fileRef.current?.click()}>
            Importer une image
          </Button>
          <Button variant="ghost" size="sm" icon={<Link2 className="size-4" />} onClick={() => setShowUrl((s) => !s)}>
            Depuis une URL
          </Button>
          {v.coverUrl && (
            <Button variant="ghost" size="sm" icon={<Trash2 className="size-4" />} onClick={() => set('coverUrl', '')} className="text-danger hover:text-danger">
              Retirer
            </Button>
          )}
        </div>
      </div>
      <CoverScan
        state={scan}
        onAccept={acceptScan}
        onDismiss={() => setScan(scan.phase === 'found' ? { phase: 'none', query: scan.query ?? scan.book.title } : { phase: 'idle' })}
        onSearch={searchAgain}
        onAmazon={(q) => openAmazonSearch(q).catch(() => toast.error('Ouverture impossible'))}
      />
      {showUrl && (
        <Field label="URL de la couverture" error={errors.coverUrl}>
          {(id) => (
            <Input id={id} placeholder="https://…" value={v.coverUrl.startsWith('data:') ? '' : v.coverUrl} onChange={(e) => set('coverUrl', e.target.value)} invalid={!!errors.coverUrl} />
          )}
        </Field>
      )}

      <Field label="Titre" error={errors.title}>
        {(id) => <Input id={id} value={v.title} onChange={(e) => set('title', e.target.value)} invalid={!!errors.title} placeholder="Ex. Le Petit Prince" data-autofocus />}
      </Field>
      <Field label="Auteur(s)" hint="Séparez plusieurs auteurs par une virgule" error={errors.authors}>
        {(id) => <Input id={id} value={v.authors} onChange={(e) => set('authors', e.target.value)} placeholder="Ex. Antoine de Saint-Exupéry" />}
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Genre" error={errors.genre}>
          {(id) => (
            <>
              <Input id={id} list="genres" value={v.genre} onChange={(e) => set('genre', e.target.value)} placeholder="Choisir…" />
              <datalist id="genres">
                {allGenres.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
            </>
          )}
        </Field>
        <Field label="Pages" error={errors.pageCount}>
          {(id) => <Input id={id} type="number" inputMode="numeric" min={0} value={v.pageCount} onChange={(e) => set('pageCount', e.target.value)} invalid={!!errors.pageCount} placeholder="0" />}
        </Field>
      </div>

      <div className="grid grid-cols-[1fr_96px] gap-3">
        <Field label="Série / saga" error={errors.series} optional>
          {(id) => (
            <>
              <Input id={id} list="series-list" value={v.series} onChange={(e) => set('series', e.target.value)} placeholder="Ex. Seasons" />
              <datalist id="series-list">
                {allSeries.map((x) => (
                  <option key={x} value={x} />
                ))}
              </datalist>
            </>
          )}
        </Field>
        <Field label="Tome" error={errors.seriesIndex}>
          {(id) => <Input id={id} type="number" inputMode="numeric" min={1} value={v.seriesIndex} onChange={(e) => set('seriesIndex', e.target.value)} placeholder="n°" disabled={!v.series} invalid={!!errors.seriesIndex} />}
        </Field>
      </div>

      <div>
        <p className="mb-2 text-[13px] font-medium text-ink-2">Mes collections</p>
        <div className="flex flex-wrap gap-2">
          {shelves.map((sh) => {
            const on = v.shelfIds.includes(sh.id);
            return (
              <button
                key={sh.id}
                type="button"
                aria-pressed={on}
                onClick={() => set('shelfIds', on ? v.shelfIds.filter((x) => x !== sh.id) : [...v.shelfIds, sh.id])}
                className={cn('h-9 rounded-full border px-3.5 text-[13px] font-medium transition active:scale-95', on ? 'border-accent bg-accent/10 text-accent' : 'border-line text-ink-2')}
              >
                {sh.emoji ? `${sh.emoji} ` : ''}
                {sh.name}
              </button>
            );
          })}
          <div className="flex h-9 items-center rounded-full border border-dashed border-line pl-3 pr-1">
            <input
              value={newShelf}
              onChange={(e) => setNewShelf(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (newShelf.trim()) {
                    const id = addShelf(newShelf);
                    set('shelfIds', [...v.shelfIds, id]);
                    setNewShelf('');
                  }
                }
              }}
              placeholder="Nouvelle collection"
              aria-label="Nouvelle collection"
              className="w-36 bg-transparent text-[13px] outline-none placeholder:text-muted"
              maxLength={60}
            />
            <button
              type="button"
              aria-label="Créer la collection"
              disabled={!newShelf.trim()}
              onClick={() => {
                const id = addShelf(newShelf);
                set('shelfIds', [...v.shelfIds, id]);
                setNewShelf('');
              }}
              className="flex size-7 items-center justify-center rounded-full text-accent disabled:opacity-30"
            >
              <Plus className="size-4" />
            </button>
          </div>
        </div>
      </div>

      <div>
        <p className="mb-2 text-[13px] font-medium text-ink-2">Statut</p>
        <div className="flex flex-wrap gap-2">
          {STATUS_ORDER.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => set('status', s)}
              aria-pressed={v.status === s}
              className={cn(
                'h-9 rounded-full border px-3.5 text-[13px] font-medium transition active:scale-95',
                v.status === s ? 'border-accent bg-accent/10 text-accent' : 'border-line text-ink-2 hover:border-ink/30',
              )}
            >
              {STATUS_META[s].label}
            </button>
          ))}
        </div>
      </div>

      {isReading && (
        <Field label="Page actuelle" error={errors.currentPage}>
          {(id) => <Input id={id} type="number" inputMode="numeric" min={0} value={v.currentPage} onChange={(e) => set('currentPage', e.target.value)} invalid={!!errors.currentPage} />}
        </Field>
      )}

      {showDates && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Début" error={errors.startedAt} optional>
            {(id) => <Input id={id} type="date" max={toDayKey()} value={v.startedAt} onChange={(e) => set('startedAt', e.target.value)} />}
          </Field>
          {isFinished && (
            <Field label="Fin" error={errors.finishedAt} optional>
              {(id) => <Input id={id} type="date" max={toDayKey()} value={v.finishedAt} onChange={(e) => set('finishedAt', e.target.value)} invalid={!!errors.finishedAt} />}
            </Field>
          )}
        </div>
      )}

      {(isFinished || v.status === 'abandoned') && (
        <div>
          <p className="mb-2 text-[13px] font-medium text-ink-2">Ma note</p>
          <Rating value={v.rating} onChange={(r) => set('rating', r)} size={28} />
        </div>
      )}

      {(v.status === 'wishlist' || v.status === 'toread') && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Priorité">
            {(id) => (
              <Select id={id} value={v.priority ?? ''} onChange={(e) => set('priority', e.target.value ? (Number(e.target.value) as 1 | 2 | 3) : undefined)}>
                <option value="">Aucune</option>
                <option value="1">Haute</option>
                <option value="2">Moyenne</option>
                <option value="3">Basse</option>
              </Select>
            )}
          </Field>
          {v.status === 'wishlist' && (
            <Field label="Prix (€)" error={errors.price} optional>
              {(id) => <Input id={id} inputMode="decimal" value={v.price} onChange={(e) => set('price', e.target.value)} invalid={!!errors.price} placeholder="0,00" />}
            </Field>
          )}
        </div>
      )}
      {v.status === 'wishlist' && (
        <Field label="Lien d'achat" error={errors.purchaseUrl} optional>
          {(id) => <Input id={id} type="url" value={v.purchaseUrl} onChange={(e) => set('purchaseUrl', e.target.value)} invalid={!!errors.purchaseUrl} placeholder="https://" />}
        </Field>
      )}

      <Field label="Résumé" error={errors.description} optional>
        {(id) => (
          <div className="relative">
            <Textarea id={id} value={v.description} onChange={(e) => set('description', e.target.value)} placeholder={summaryState === 'loading' ? 'Recherche du résumé…' : 'Résumé, 4e de couverture…'} />
            {summaryState === 'loading' && <Loader2 className="absolute right-3 top-3 size-4 animate-spin text-muted" />}
          </div>
        )}
      </Field>
      {!v.description.trim() && summaryState !== 'loading' && (
        <div className="-mt-3 flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            icon={<Wand2 className="size-4" />}
            onClick={() => fetchSummary({ title: v.title, authors: v.authors.split(',').map((a) => a.trim()).filter(Boolean), isbn: v.isbn || undefined }, true)}
          >
            Trouver le résumé
          </Button>
          {summaryState === 'none' && <span className="text-xs text-muted">Aucun résumé trouvé en ligne.</span>}
        </div>
      )}

      <details className="group rounded-2xl border border-line/80 px-4 py-3 [&_summary::-webkit-details-marker]:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium text-ink-2">
          Informations d'édition
          <span className="text-muted transition group-open:rotate-45">+</span>
        </summary>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Field label="ISBN" error={errors.isbn} className="col-span-2">
            {(id) => <Input id={id} inputMode="numeric" value={v.isbn} onChange={(e) => set('isbn', e.target.value)} invalid={!!errors.isbn} />}
          </Field>
          <Field label="Éditeur">{(id) => <Input id={id} value={v.publisher} onChange={(e) => set('publisher', e.target.value)} />}</Field>
          <Field label="Année" error={errors.publishedYear}>
            {(id) => <Input id={id} inputMode="numeric" value={v.publishedYear} onChange={(e) => set('publishedYear', e.target.value)} invalid={!!errors.publishedYear} />}
          </Field>
        </div>
      </details>

      <div className="flex gap-2 pt-1">
        {onCancel && (
          <Button variant="outline" size="lg" onClick={onCancel} className="flex-1">
            Annuler
          </Button>
        )}
        <Button type="submit" size="lg" className="flex-[2]">
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
