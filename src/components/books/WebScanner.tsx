import { CameraOff, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { pickIsbn } from '@/lib/scanner';
import { Input } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { isValidIsbn13, cleanIsbn, isIsbn } from '@/lib/bookApi';

interface DetectorLike {
  detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
}

/** Scanner caméra pour la version web (BarcodeDetector natif, sinon ZXing). */
export function WebScanner({ open, onClose, onResult }: { open: boolean; onClose: () => void; onResult: (isbn: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [typed, setTyped] = useState('');

  useEffect(() => {
    if (!open) return;
    setError(null);
    setReady(false);
    setHint(null);
    let stopped = false;
    let stream: MediaStream | null = null;
    let raf = 0;

    const found = (codes: string[]) => {
      const isbn = pickIsbn(codes);
      if (isbn && !stopped) {
        stopped = true;
        navigator.vibrate?.(60);
        onResult(isbn);
      } else if (codes.length) setHint('Code-barres lu, mais ce n’est pas un ISBN. Visez le code commençant par 978 ou 979.');
    };

    (async () => {
      const video = videoRef.current;
      if (!video) return;
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Caméra indisponible sur cet appareil ou ce navigateur.');
        return;
      }
      const Detector = (window as unknown as { BarcodeDetector?: (new (o: { formats: string[] }) => DetectorLike) & { getSupportedFormats?: () => Promise<string[]> } }).BarcodeDetector;
      // Certains téléphones annoncent BarcodeDetector sans savoir lire les EAN-13 : on vérifie.
      const nativeOk = !!Detector && (await Detector.getSupportedFormats?.().then((f) => f.includes('ean_13')).catch(() => false));
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        });
        if (stopped) return;
        // Mise au point continue et léger zoom : un code-barres net se lit bien mieux.
        const track = stream.getVideoTracks()[0];
        const caps = (track?.getCapabilities?.() ?? {}) as { focusMode?: string[]; zoom?: { min: number; max: number } };
        const adv: Record<string, unknown> = {};
        if (caps.focusMode?.includes('continuous')) adv.focusMode = 'continuous';
        if (caps.zoom) adv.zoom = Math.min(caps.zoom.max, Math.max(caps.zoom.min, 1.6));
        if (Object.keys(adv).length) await track.applyConstraints({ advanced: [adv] } as MediaTrackConstraints).catch(() => {});
        video.srcObject = stream;
        await video.play();
        setReady(true);

        const started = Date.now();
        const detector = nativeOk ? new Detector!({ formats: ['ean_13'] }) : null;
        const { BrowserMultiFormatReader } = await import('@zxing/browser');
        const { DecodeHintType, BarcodeFormat } = await import('@zxing/library');
        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13]);
        hints.set(DecodeHintType.TRY_HARDER, true);
        const zx = new BrowserMultiFormatReader(hints);
        const canvas = document.createElement('canvas');
        let tick = 0;
        const loop = async () => {
          if (stopped) return;
          tick++;
          try {
            if (detector) {
              const res = await detector.detect(video);
              if (res.length) found(res.map((r) => r.rawValue));
            }
            // ZXing : seul lecteur s'il n'y a pas de détecteur natif, sinon renfort après 3 s sans lecture.
            if (!stopped && (!detector || (Date.now() - started > 3000 && tick % 2 === 0)) && video.videoWidth) {
              // Bande centrale (où est le cadre), agrandie : plus rapide et plus fiable.
              const w = video.videoWidth;
              const h = video.videoHeight;
              const cw = Math.round(w * 0.8);
              const ch = Math.round(h * 0.45);
              canvas.width = cw;
              canvas.height = ch;
              canvas.getContext('2d', { willReadFrequently: true })!.drawImage(video, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, cw, ch);
              try {
                found([zx.decodeFromCanvas(canvas).getText()]);
              } catch {
                /* rien lu sur cette image */
              }
            }
          } catch {
            /* image pas encore prête */
          }
          raf = window.setTimeout(loop, detector ? 150 : 120) as unknown as number;
        };
        loop();
      } catch (e) {
        const name = (e as Error).name;
        setError(
          name === 'NotAllowedError'
            ? 'Accès à la caméra refusé. Autorisez-le dans les réglages du navigateur.'
            : name === 'NotFoundError'
              ? 'Aucune caméra détectée.'
              : 'Impossible de démarrer la caméra.',
        );
      }
    })();

    return () => {
      stopped = true;
      clearTimeout(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [open, onResult]);

  const submitTyped = () => {
    const c = cleanIsbn(typed);
    if (!isIsbn(c)) return;
    if (c.length === 13 && !isValidIsbn13(c)) return setHint('Ce numéro contient une erreur : vérifiez les chiffres.');
    setTyped('');
    onResult(c);
  };

  return (
    <Sheet open={open} onClose={onClose} title="Scanner un ISBN" description="Placez le code-barres au dos du livre dans le cadre." size="sm">
      <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-black">
        <video ref={videoRef} playsInline muted className="size-full object-cover" />
        {!error && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="relative h-[38%] w-[78%] rounded-2xl border-2 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]">
              <div className="absolute inset-x-3 top-1/2 h-0.5 -translate-y-1/2 animate-pulse bg-accent" />
            </div>
          </div>
        )}
        {!ready && !error && (
          <div className="absolute inset-0 flex items-center justify-center text-white/80">
            <Loader2 className="size-8 animate-spin" />
          </div>
        )}
        {error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-sm text-white/85">
            <CameraOff className="size-8" />
            {error}
          </div>
        )}
      </div>
      <p className="mt-3 text-center text-xs text-muted">{hint ?? 'La lecture est automatique : tenez le livre à 15 cm, bien éclairé.'}</p>
      <div className="mt-4 flex gap-2">
        <Input
          inputMode="numeric"
          placeholder="Ou tapez les chiffres sous le code-barres"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submitTyped()}
          aria-label="ISBN"
        />
        <Button variant="soft" onClick={submitTyped} disabled={!isIsbn(typed)}>
          OK
        </Button>
      </div>
    </Sheet>
  );
}
