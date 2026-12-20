import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Pause, Play, Square } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useLibrary } from '@/store/useLibrary';
import { useUI } from '@/store/useUI';
import { useTick } from '@/lib/hooks';
import { timerElapsed } from '@/components/layout/TimerPill';

/** Garde l'écran allumé tant que `on` est vrai (si le téléphone le permet). */
function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    type Lock = { release: () => Promise<void> };
    const wl = (navigator as Navigator & { wakeLock: { request: (t: 'screen') => Promise<Lock> } }).wakeLock;
    let lock: Lock | null = null;
    let dead = false;
    const take = () =>
      wl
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
  }, [on]);
}

/** Chrono de lecture affiché en grand sur l'Accueil, avec la couverture du livre en fond. */
export function ReadingChrono() {
  const timer = useLibrary((s) => s.timer);
  const book = useLibrary((s) => s.books.find((b) => b.id === s.timer?.bookId));
  const { pauseTimer, resumeTimer } = useLibrary.getState();
  const setFinish = useUI((s) => s.setTimerFinish);
  const navigate = useNavigate();
  const running = !!timer?.runningSince;
  useTick(1000, running);
  useWakeLock(running);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const imgOk = !!book?.coverUrl && loadedSrc === book.coverUrl;

  return (
    <AnimatePresence initial={false}>
      {timer && book && (
        <motion.section
          key="chrono"
          data-testid="reading-chrono"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
          className="overflow-hidden"
        >
          <div className="relative mb-4 isolate overflow-hidden rounded-3xl bg-[#15120F] text-white shadow-lift">
            {/* Fond : la couverture du livre */}
            <div
              aria-hidden
              className="absolute inset-0 -z-30"
              style={{ background: `radial-gradient(circle at 50% 20%, ${book.spineColor ?? '#4A3B30'}, #15120F 80%)` }}
            />
            {book.coverUrl && (
              <img
                src={book.coverUrl}
                alt=""
                aria-hidden
                data-testid="chrono-cover"
                ref={(el) => {
                  if (el?.complete && el.naturalWidth >= 10 && loadedSrc !== book.coverUrl) setLoadedSrc(book.coverUrl!);
                }}
                onLoad={(e) => e.currentTarget.naturalWidth >= 10 && setLoadedSrc(book.coverUrl!)}
                className={`absolute inset-0 -z-10 size-full object-contain py-3 transition-opacity duration-700 ${imgOk ? 'opacity-100' : 'opacity-0'}`}
              />
            )}
            {/* Remplissage des côtés : la même couverture, floutée */}
            {book.coverUrl && imgOk && (
              <img
                src={book.coverUrl}
                alt=""
                aria-hidden
                className="absolute inset-0 -z-20 size-full scale-125 object-cover opacity-70 blur-2xl"
              />
            )}
            <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-black/30 via-black/40 to-black/75" />

            <div className="flex min-h-[340px] flex-col px-5 pb-5 pt-4 sm:min-h-[380px]">
              <button type="button" onClick={() => navigate(`/book/${book.id}`)} className="text-left">
                <p className="flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-[0.18em] text-white/75">
                  {running && <span className="size-1.5 animate-pulse rounded-full bg-accent" />}
                  {running ? 'Lecture en cours' : 'En pause'}
                </p>
                <p className="h-display mt-1 line-clamp-2 text-xl font-semibold leading-tight drop-shadow">{book.title}</p>
                {book.authors.length > 0 && <p className="truncate text-sm text-white/75 drop-shadow">{book.authors.join(', ')}</p>}
              </button>

              <div className="flex flex-1 flex-col items-center justify-center py-4">
                <p
                  data-testid="chrono-time"
                  className={`h-display font-semibold tabular-nums leading-none tracking-tight drop-shadow-lg transition-opacity ${
                    timerElapsed(timer) >= 3600_000 ? 'text-[58px]' : 'text-[80px]'
                  } ${running ? '' : 'opacity-60'}`}
                >
                  {formatChrono(timerElapsed(timer))}
                </p>
                <p className="mt-2 text-xs text-white/70">Commencé page {timer.startPage}</p>
              </div>

              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  aria-label={running ? 'Pause' : 'Reprendre'}
                  onClick={() => (running ? pauseTimer() : resumeTimer())}
                  className="flex size-14 items-center justify-center rounded-full bg-white/15 backdrop-blur transition active:scale-90"
                >
                  {running ? <Pause className="size-6" fill="currentColor" /> : <Play className="ml-0.5 size-6" fill="currentColor" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    pauseTimer();
                    setFinish(true);
                  }}
                  className="flex h-14 items-center gap-2 rounded-full bg-accent px-6 font-semibold text-accent-ink transition active:scale-95"
                >
                  <Square className="size-4" fill="currentColor" /> Terminer
                </button>
              </div>
            </div>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}

function formatChrono(ms: number) {
  const t = Math.floor(ms / 1000);
  const h = Math.floor(t / 3600);
  const m = String(Math.floor((t % 3600) / 60)).padStart(2, '0');
  const s = String(t % 60).padStart(2, '0');
  return h ? `${h}:${m}:${s}` : `${m}:${s}`;
}
