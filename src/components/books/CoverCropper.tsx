import { Check, RotateCw, ZoomIn } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { toast } from '@/components/ui/Toast';

interface Props {
  file: File | null;
  onCancel: () => void;
  onDone: (dataUrl: string) => void;
}

const OUT_W = 600;
const OUT_H = 900;
const MAX_ZOOM = 4;

/**
 * Recadrage de la photo de couverture au format livre (2:3).
 * Glisser pour déplacer, pincer (ou curseur) pour zoomer, bouton pour pivoter.
 */
export function CoverCropper({ file, onCancel, onDone }: Props) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [rot, setRot] = useState(0); // 0, 90, 180, 270
  const [zoom, setZoom] = useState(1); // 1 = la photo couvre juste le cadre
  const [pos, setPos] = useState({ x: 0, y: 0 }); // décalage du centre de la photo (px écran)
  const boxRef = useRef<HTMLDivElement>(null);
  const [frameW, setFrameW] = useState(240);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);

  useEffect(() => {
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      toast.error('Image trop volumineuse (25 Mo maximum).');
      onCancel();
      return;
    }
    const url = URL.createObjectURL(file);
    const i = new Image();
    i.onload = () => {
      setImg(i);
      setRot(0);
      setZoom(1);
      setPos({ x: 0, y: 0 });
    };
    i.onerror = () => {
      toast.error('Impossible de lire cette photo.');
      onCancel();
    };
    i.src = url;
    return () => {
      URL.revokeObjectURL(url);
      setImg(null);
    };
  }, [file]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const measure = () => {
      const w = boxRef.current?.clientWidth ?? 300;
      const maxH = Math.min(window.innerHeight * 0.52, 480);
      setFrameW(Math.round(Math.min(w * 0.78, (maxH / 3) * 2)));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [img]);

  const frameH = Math.round(frameW * 1.5);
  const turned = rot % 180 !== 0;
  const iw = img ? (turned ? img.naturalHeight : img.naturalWidth) : 1;
  const ih = img ? (turned ? img.naturalWidth : img.naturalHeight) : 1;
  const base = Math.max(frameW / iw, frameH / ih);
  const scale = base * zoom;
  const dispW = iw * scale;
  const dispH = ih * scale;

  const clamp = (p: { x: number; y: number }, s = scale) => {
    const mx = Math.max(0, (iw * s - frameW) / 2);
    const my = Math.max(0, (ih * s - frameH) / 2);
    return { x: Math.min(mx, Math.max(-mx, p.x)), y: Math.min(my, Math.max(-my, p.y)) };
  };

  const setZoomClamped = (z: number) => {
    const nz = Math.min(MAX_ZOOM, Math.max(1, z));
    setZoom(nz);
    setPos((p) => clamp(p, base * nz));
  };

  const onDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom };
    }
  };
  const onMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, cur);
    if (pointers.current.size >= 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      setZoomClamped(pinch.current.zoom * (d / pinch.current.dist));
    } else if (pointers.current.size === 1) {
      setPos((p) => clamp({ x: p.x + cur.x - prev.x, y: p.y + cur.y - prev.y }));
    }
  };
  const onUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
  };

  const done = () => {
    if (!img) return;
    const canvas = document.createElement('canvas');
    canvas.width = OUT_W;
    canvas.height = OUT_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return toast.error('Traitement de l’image impossible.');
    const k = OUT_W / frameW;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, OUT_W, OUT_H);
    ctx.translate(OUT_W / 2 + pos.x * k, OUT_H / 2 + pos.y * k);
    ctx.rotate((rot * Math.PI) / 180);
    const s = scale * k;
    ctx.drawImage(img, (-img.naturalWidth * s) / 2, (-img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s);
    onDone(canvas.toDataURL('image/jpeg', 0.84));
  };

  return (
    <Sheet
      open={!!file}
      onClose={onCancel}
      title="Cadrer la couverture"
      description="Glissez pour placer, pincez pour zoomer"
      size="md"
      footer={
        <div className="flex gap-2">
          <Button variant="ghost" block onClick={onCancel}>
            Annuler
          </Button>
          <Button block icon={<Check className="size-4" />} onClick={done} disabled={!img}>
            Utiliser
          </Button>
        </div>
      }
    >
      <div ref={boxRef} className="flex flex-col items-center gap-4">
        <div
          className="relative touch-none select-none overflow-hidden rounded-xl bg-black/80"
          style={{ width: frameW + 48, height: frameH + 48 }}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onWheel={(e) => setZoomClamped(zoom * (e.deltaY < 0 ? 1.08 : 0.92))}
        >
          {img && (
            <img
              src={img.src}
              alt=""
              draggable={false}
              className="pointer-events-none absolute left-1/2 top-1/2 max-w-none"
              style={{
                width: (turned ? dispH : dispW) + 'px',
                height: (turned ? dispW : dispH) + 'px',
                transform: `translate(-50%, -50%) translate(${pos.x}px, ${pos.y}px) rotate(${rot}deg)`,
              }}
            />
          )}
          {/* Cadre au format livre ; l'extérieur est assombri */}
          <div
            className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-[6px] ring-2 ring-white/90"
            style={{ width: frameW, height: frameH, boxShadow: '0 0 0 999px rgba(0,0,0,.55)' }}
          >
            <div className="absolute inset-y-0 left-1/3 w-px bg-white/25" />
            <div className="absolute inset-y-0 left-2/3 w-px bg-white/25" />
            <div className="absolute inset-x-0 top-1/3 h-px bg-white/25" />
            <div className="absolute inset-x-0 top-2/3 h-px bg-white/25" />
          </div>
        </div>

        <div className="flex w-full max-w-xs items-center gap-3">
          <ZoomIn className="size-4 shrink-0 text-muted" />
          <input
            type="range"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            onChange={(e) => setZoomClamped(Number(e.target.value))}
            className="h-1 w-full accent-[rgb(var(--accent))]"
            aria-label="Zoom"
          />
          <Button
            variant="ghost"
            size="sm"
            icon={<RotateCw className="size-4" />}
            onClick={() => {
              setRot((r) => (r + 90) % 360);
              setZoom(1);
              setPos({ x: 0, y: 0 });
            }}
            aria-label="Pivoter"
          />
        </div>
      </div>
    </Sheet>
  );
}
