import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BookOpen, Maximize2, Minimize2, Pause, Play, Square } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useLibrary } from '@/store/useLibrary';
import { useUI } from '@/store/useUI';
import { useTick } from '@/lib/hooks';
import { formatDuration } from '@/lib/utils';
import { BookCover } from '@/components/books/BookCover';
import type { Book } from '@/types';

export function timerElapsed(t: { elapsedMs: number; runningSince: number | null }) {
  return t.elapsedMs + (t.runningSince ? Date.now() - t.runningSince : 0);
}

/** Minuteur de lecture flottant, persistant entre les pages et les rechargements. */
export function TimerPill() {
  const timer = useLibrary((s) => s.timer);
  const book = useLibrary((s) => s.books.find((b) => b.id === s.timer?.bookId));
  const { pauseTimer, resumeTimer } = useLibrary.getState();
  const setFinish = useUI((s) => s.setTimerFinish);
  const navigate = useNavigate();
  const full = useUI((s) => s.timerFullOpen);
  const setFull = useUI((s) => s.setTimerFull);
  const showFocus = full && !!timer;

  // Vrai plein écran du téléphone (cache les barres d'Android) pendant le minuteur.
  useEffect(() => {
    const el = document.documentElement;
    if (showFocus) {
      if (!document.fullscreenElement && el.requestFullscreen) {
        el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
      }
    } else if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
  }, [showFocus]);
  useTick(1000, !!timer?.runningSince);

  // Plein écran automatique au lancement du minuteur (pas au rechargement de l'app).
  const prevId = useRef(timer?.bookId ?? null);
  useEffect(() => {
    const id = timer?.bookId ?? null;
    if (id && id !== prevId.current) setFull(true);
    if (!id) setFull(false);
    prevId.current = id;
  }, [timer?.bookId, setFull]);

  const finish = () => {
    pauseTimer();
    setFinish(true);
  };

  return (
    <>
    <AnimatePresence>
      {timer && book && full && (
        <TimerFocus
          key="focus"
          book={book}
          timer={timer}
          onToggle={() => (timer.runningSince ? pauseTimer() : resumeTimer())}
          onFinish={finish}
          onClose={() => setFull(false)}
          onOpenBook={() => {
            setFull(false);
            navigate(`/book/${book.id}`);
          }}
        />
      )}
    </AnimatePresence>
    <AnimatePresence>
      {timer && book && !full && (
        <motion.div
          initial={{ y: 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 40, opacity: 0 }}
          className="fixed inset-x-3 bottom-[calc(80px+env(safe-area-inset-bottom))] z-30 mx-auto max-w-md lg:bottom-6 lg:left-auto lg:right-6 lg:mx-0 lg:w-[360px]"
        >
          <div className="flex items-center gap-3 rounded-2xl bg-ink p-2 pr-2.5 text-bg shadow-lift">
            <button type="button" aria-label="Agrandir le minuteur" onClick={() => setFull(true)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
              <BookCover title={book.title} src={book.coverUrl} size="xs" />
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold">{book.title}</p>
                <p className="flex items-center gap-1.5 text-xs tabular-nums opacity-70">
                  {timer.runningSince && <span className="size-1.5 animate-pulse rounded-full bg-accent" />}
                  {formatDuration(timerElapsed(timer))} {timer.runningSince ? '' : '· en pause'}
                </p>
              </div>
              <Maximize2 className="ml-auto size-4 shrink-0 opacity-50" />
            </button>
            <button
              type="button"
              aria-label={timer.runningSince ? 'Pause' : 'Reprendre'}
              onClick={() => (timer.runningSince ? pauseTimer() : resumeTimer())}
              className="flex size-10 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/15 active:scale-90"
            >
              {timer.runningSince ? <Pause className="size-[18px]" fill="currentColor" /> : <Play className="size-[18px]" fill="currentColor" />}
            </button>
            <button
              type="button"
              aria-label="Terminer la session"
              onClick={finish}
              className="flex size-10 items-center justify-center rounded-full bg-accent text-accent-ink transition active:scale-90"
            >
              <Square className="size-4" fill="currentColor" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
    </>
  );
}

type Timer = { elapsedMs: number; runningSince: number | null; startPage: number };

/** Vue plein écran du minuteur : gros chiffres, écran maintenu allumé. */
function TimerFocus({
  book,
  timer,
  onToggle,
  onFinish,
  onClose,
  onOpenBook,
}: {
  book: Book;
  timer: Timer;
  onToggle: () => void;
  onFinish: () => void;
  onClose: () => void;
  onOpenBook: () => void;
}) {
  const running = !!timer.runningSince;
  const elapsed = timerElapsed(timer);
  const total = Math.floor(elapsed / 1000);
  const h = Math.floor(total / 3600);
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  const sec = String(total % 60).padStart(2, '0');

  // Garde l'écran allumé pendant la lecture.
  useEffect(() => {
    if (!running || !('wakeLock' in navigator)) return;
    let lock: { release: () => Promise<void> } | null = null;
    let dead = false;
    const take = () =>
      (navigator as Navigator & { wakeLock: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock
        .request('screen')
        .then((l) => {
          if (dead) l.release().catch(() => {});
          else lock = l;
        })
        .catch(() => {});
    take();
    const onVis = () => document.visibilityState === 'visible' && take();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      dead = true;
      document.removeEventListener('visibilitychange', onVis);
      lock?.release().catch(() => {});
    };
  }, [running]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <motion.div
      role="dialog"
      aria-label="Minuteur de lecture"
      initial={{ opacity: 0, scale: 1.04 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.04 }}
      transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}
      className="fixed inset-0 z-40 flex flex-col isolate overflow-hidden bg-[#15120F] text-white"
    >
      <CoverBackdrop src={book.coverUrl} color={book.spineColor} />
      <div className="relative flex items-center justify-between px-4 pt-[calc(12px+env(safe-area-inset-top))]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Réduire le minuteur"
          className="flex size-11 items-center justify-center rounded-full bg-white/10 active:scale-90"
        >
          <Minimize2 className="size-5" />
        </button>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] opacity-60">Session de lecture</p>
        <button
          type="button"
          onClick={onOpenBook}
          aria-label="Voir la fiche du livre"
          className="flex size-11 items-center justify-center rounded-full bg-white/10 active:scale-90"
        >
          <BookOpen className="size-5" />
        </button>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6">
        <div className="flex flex-col items-center">
          <p
            data-testid="timer-big"
            className={`h-display font-semibold tabular-nums leading-none tracking-tight ${h ? 'text-[56px]' : 'text-[76px]'} ${running ? '' : 'opacity-50'}`}
          >
            {h ? `${h}:${m}:${sec}` : `${m}:${sec}`}
          </p>
          <p className="mt-2 flex items-center gap-1.5 text-sm opacity-70">
            {running ? (
              <>
                <span className="size-2 animate-pulse rounded-full bg-accent" /> En cours · commencé p. {timer.startPage}
              </>
            ) : (
              `En pause · commencé p. ${timer.startPage}`
            )}
          </p>
        </div>

      </div>

      <div className="flex items-center justify-center gap-5 pb-[calc(40px+env(safe-area-inset-bottom))] pt-6">
        <button
          type="button"
          onClick={onToggle}
          aria-label={running ? 'Pause' : 'Reprendre'}
          className="flex size-14 items-center justify-center rounded-full bg-white/15 backdrop-blur transition active:scale-90"
        >
          {running ? <Pause className="size-6" fill="currentColor" /> : <Play className="ml-0.5 size-6" fill="currentColor" />}
        </button>
        <button
          type="button"
          onClick={onFinish}
          className="flex h-14 items-center gap-2 rounded-full bg-accent px-6 text-[15px] font-semibold text-accent-ink transition active:scale-95"
        >
          <Square className="size-4" fill="currentColor" /> Terminer
        </button>
      </div>
    </motion.div>
  );
}

/** Fond : la couverture du livre en cours, floutée et assombrie. */
function CoverBackdrop({ src, color }: { src?: string; color?: string }) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const ok = !!src && loadedSrc === src;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
      <div className="absolute inset-0" style={{ background: color ? `radial-gradient(circle at 50% 30%, ${color}, #15120F 75%)` : undefined }} />
      {src && (
        <img
          src={src}
          alt=""
          data-testid="timer-backdrop"
          ref={(el) => {
            if (el?.complete && el.naturalWidth >= 10 && loadedSrc !== src) setLoadedSrc(src);
          }}
          onLoad={(e) => e.currentTarget.naturalWidth >= 10 && setLoadedSrc(src)}
          className={`absolute inset-0 size-full scale-105 object-cover blur-[3px] transition-opacity duration-700 ${ok ? 'opacity-100' : 'opacity-0'}`}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/35 to-black/65" />
    </div>
  );
}
