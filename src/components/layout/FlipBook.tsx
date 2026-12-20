import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { shade } from '@/lib/spineColor';

/** Lignes de « texte » pseudo-aléatoires, stables pour un numéro de page donné. */
function pageLines(n: number) {
  let seed = (n + 1) * 2654435761;
  const rnd = () => {
    seed = (seed ^ (seed >>> 13)) * 1274126177;
    seed ^= seed >>> 16;
    return ((seed >>> 0) % 1000) / 1000;
  };
  const lines: { w: number; indent: boolean }[] = [];
  let para = 0;
  for (let i = 0; i < 13; i++) {
    const end = para > 2 && rnd() < 0.3;
    lines.push({ w: end ? 30 + rnd() * 40 : 88 + rnd() * 12, indent: para === 0 });
    para = end ? 0 : para + 1;
  }
  return lines;
}

function Page({ n, side, title, author }: { n: number; side: 'left' | 'right'; title: string; author: string }) {
  const lines = pageLines(n);
  return (
    <div
      className="absolute inset-0 flex flex-col px-[9%] pb-[8%] pt-[7%]"
      style={{
        background:
          side === 'left'
            ? 'linear-gradient(to left, rgba(0,0,0,0.16), rgba(0,0,0,0) 14%), #F3EBDC'
            : 'linear-gradient(to right, rgba(0,0,0,0.16), rgba(0,0,0,0) 14%), #F3EBDC',
      }}
    >
      <p className="mb-[6%] truncate text-center text-[5px] uppercase tracking-[0.18em] text-[#8A7A63]">
        {side === 'left' ? title : author}
      </p>
      <div className="flex flex-1 flex-col justify-between">
        {lines.map((l, i) => (
          <span
            key={i}
            className="block h-[2px] rounded-full bg-[#5B4E3E]/30"
            style={{ width: `${l.w - (l.indent ? 8 : 0)}%`, marginLeft: l.indent ? '8%' : 0 }}
          />
        ))}
      </div>
    </div>
  );
}

type Flip = { id: number; dir: 1 | -1; from: number };

/**
 * Livre ouvert dont les pages se tournent : automatiquement pendant la lecture,
 * ou au doigt (glisser, ou toucher la page de gauche / de droite).
 */
export function FlipBook({
  title,
  author,
  color,
  running,
  intervalMs = 6000,
}: {
  title: string;
  author: string;
  color?: string;
  running: boolean;
  intervalMs?: number;
}) {
  const reduce = useReducedMotion();
  const [spread, setSpread] = useState(0);
  const [flip, setFlip] = useState<Flip | null>(null);
  const flipping = useRef(false);
  const spreadRef = useRef(0);
  const ids = useRef(0);

  const turn = useCallback((dir: 1 | -1) => {
    if (flipping.current) return;
    const from = spreadRef.current;
    if (dir === -1 && from === 0) return;
    flipping.current = true;
    spreadRef.current = from + dir;
    setSpread(from + dir);
    setFlip({ id: ++ids.current, dir, from });
  }, []);

  // Tourne une page de temps en temps pendant que le minuteur tourne.
  useEffect(() => {
    if (!running || reduce) return;
    const id = setInterval(() => turn(1), intervalMs);
    return () => clearInterval(id);
  }, [running, reduce, intervalMs, turn]);

  // Glisser / toucher
  const start = useRef<{ x: number; y: number } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const onDown = (e: React.PointerEvent) => {
    start.current = { x: e.clientX, y: e.clientY };
  };
  const onUp = (e: React.PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy)) return turn(dx < 0 ? 1 : -1);
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10) {
      const r = boxRef.current?.getBoundingClientRect();
      if (r) turn(e.clientX > r.left + r.width / 2 ? 1 : -1);
    }
  };

  const cover = color ?? '#6B2A3A';
  const leftN = flip && flip.dir === 1 ? flip.from * 2 : spread * 2;
  const rightN = flip && flip.dir === -1 ? flip.from * 2 + 1 : spread * 2 + 1;
  const pageProps = { title, author };

  return (
    <div
      ref={boxRef}
      role="button"
      tabIndex={0}
      aria-label="Livre : glisser ou toucher pour tourner les pages"
      data-testid="flipbook"
      data-spread={spread}
      onPointerDown={onDown}
      onPointerUp={onUp}
      onPointerCancel={() => (start.current = null)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') turn(1);
        if (e.key === 'ArrowLeft') turn(-1);
      }}
      className="relative aspect-[1.5/1] w-[min(64vw,270px)] touch-none select-none outline-none"
      style={{ perspective: 1400 }}
    >
      {/* Couverture (dépasse sous les pages) */}
      <div
        className="absolute -inset-x-[3%] -inset-y-[4%] rounded-[10px]"
        style={{
          background: `linear-gradient(to right, ${shade(cover, -0.15)}, ${cover} 48%, ${shade(cover, -0.35)} 50%, ${cover} 52%, ${shade(cover, -0.15)})`,
          boxShadow: '0 30px 60px -20px rgba(0,0,0,0.7)',
        }}
      />
      {/* Tranche des pages (épaisseur) */}
      <div className="absolute inset-0 translate-y-[3px] rounded-[4px] bg-[#D9CDB6]" />
      <div className="absolute inset-0 translate-y-[1.5px] rounded-[4px] bg-[#E6DBC6]" />

      <div className="absolute inset-0 overflow-hidden rounded-[4px]">
        <div className="absolute inset-y-0 left-0 w-1/2">
          <Page n={leftN} side="left" {...pageProps} />
        </div>
        <div className="absolute inset-y-0 right-0 w-1/2">
          <Page n={rightN} side="right" {...pageProps} />
        </div>
        <div className="pointer-events-none absolute inset-y-0 left-1/2 w-[3px] -translate-x-1/2 bg-black/20 blur-[1px]" />
      </div>

      {/* Feuille qui tourne */}
      {flip && (
        <motion.div
          key={flip.id}
          className="absolute inset-y-0 left-1/2 w-1/2"
          style={{ transformOrigin: 'left center', transformStyle: 'preserve-3d' }}
          initial={{ rotateY: flip.dir === 1 ? 0 : -180 }}
          animate={{ rotateY: flip.dir === 1 ? -180 : 0 }}
          transition={{ duration: 0.9, ease: [0.45, 0.05, 0.25, 1] }}
          onAnimationComplete={() => {
            flipping.current = false;
            setFlip(null);
          }}
        >
          <div className="absolute inset-0 overflow-hidden rounded-r-[4px]" style={{ backfaceVisibility: 'hidden' }}>
            <Page n={flip.dir === 1 ? flip.from * 2 + 1 : spread * 2 + 1} side="right" {...pageProps} />
            <motion.div
              className="absolute inset-0 bg-gradient-to-r from-black/0 to-black/25"
              initial={{ opacity: flip.dir === 1 ? 0 : 1 }}
              animate={{ opacity: flip.dir === 1 ? 1 : 0 }}
              transition={{ duration: 0.9 }}
            />
          </div>
          <div
            className="absolute inset-0 overflow-hidden rounded-l-[4px]"
            style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
          >
            <Page n={flip.dir === 1 ? spread * 2 : flip.from * 2} side="left" {...pageProps} />
          </div>
        </motion.div>
      )}
    </div>
  );
}
