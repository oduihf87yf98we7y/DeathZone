import React, { useEffect, useRef, useState } from 'react';

interface NewsIntroProps {
  onComplete: () => void;
  onSoundCue: (kind: 'tv_beep' | 'tv_static' | 'tv_cut') => void;
}

const SCRIPT_LINES = [
  'Interrumpimos la programación habitual con una alerta de emergencia nacional.',
  'Los hospitales de la ciudad han colapsado en las últimas horas. No quedan ambulancias ni camas disponibles.',
  'Se confirman múltiples reportes de personas extremadamente violentas e infectadas atacando civiles en la vía pública.',
  'ORDEN OFICIAL: Permanezca dentro de su casa. Cierre puertas y ventanas con seguro, apague las luces y evite hacer ruido.',
  'Reúna lo esencial que tenga a mano: mochila, herramientas, comida y agua potable. El ejército ha perdido contacto con el sector norte...',
];

export const NewsIntro: React.FC<NewsIntroProps> = ({ onComplete, onSoundCue }) => {
  const [lineIdx, setLineIdx] = useState(0);
  const [charIdx, setCharIdx] = useState(0);
  const [stage, setStage] = useState<'broadcast' | 'signal_lost' | 'fade'>('broadcast');
  const [clockSec, setClockSec] = useState(14);
  const finishedRef = useRef(false);

  const finishOnce = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onComplete();
  };

  useEffect(() => {
    onSoundCue('tv_beep');
    const clockTimer = window.setInterval(() => {
      setClockSec((s) => (s + 1) % 60);
    }, 1000);
    return () => window.clearInterval(clockTimer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (stage !== 'broadcast') return;
    const currentLine = SCRIPT_LINES[lineIdx];
    if (charIdx < currentLine.length) {
      const t = window.setTimeout(() => {
        setCharIdx((c) => c + 1);
      }, 28);
      return () => window.clearTimeout(t);
    }

    if (lineIdx < SCRIPT_LINES.length - 1) {
      const t = window.setTimeout(() => {
        onSoundCue('tv_static');
        setLineIdx((l) => l + 1);
        setCharIdx(0);
      }, 1100);
      return () => window.clearTimeout(t);
    }

    // End of broadcast: abrupt signal cut!
    const cutTimer = window.setTimeout(() => {
      onSoundCue('tv_cut');
      setStage('signal_lost');
    }, 1000);
    return () => window.clearTimeout(cutTimer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, lineIdx, charIdx]);

  useEffect(() => {
    if (stage === 'signal_lost') {
      const t = window.setTimeout(() => setStage('fade'), 1150);
      return () => window.clearTimeout(t);
    }
    if (stage === 'fade') {
      const t = window.setTimeout(() => finishOnce(), 650);
      return () => window.clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  const handleSkip = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    if (stage === 'broadcast') {
      onSoundCue('tv_cut');
    }
    finishOnce();
  };

  const displayedText = SCRIPT_LINES[lineIdx].slice(0, charIdx);
  const formattedTime = `00:00:${String(clockSec).padStart(2, '0')}`;

  return (
    <div
      data-testid="news-intro"
      className="pointer-events-auto fixed inset-0 z-50 flex flex-col justify-between overflow-hidden bg-[#04060A] text-white select-none"
    >
      {/* Subtle CRT scanlines */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-25"
        style={{
          backgroundImage:
            'repeating-linear-gradient(0deg, rgba(255,255,255,0.06) 0px, rgba(255,255,255,0.06) 1px, transparent 1px, transparent 3px)',
        }}
      />

      {/* Moving VHS interference bar */}
      <div
        aria-hidden="true"
        className="dz-vhs-band pointer-events-none fixed inset-x-0 h-14 bg-white/10"
      />

      {stage === 'broadcast' && (
        <>
          {/* Top Broadcast Header */}
          <div className="relative z-10 flex items-center justify-between border-b-2 border-red-800/80 bg-[#0A0C12]/95 px-5 py-3 sm:px-8">
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1.5 rounded bg-red-600 px-2.5 py-1 text-xs font-black tracking-widest uppercase">
                <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-white" />
                En vivo
              </span>
              <span className="text-xs font-black tracking-[0.2em] text-zinc-200 uppercase sm:text-sm">
                Canal 04 · Alerta de Emergencia
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="hidden font-mono text-xs text-zinc-400 sm:inline">{formattedTime}</span>
              <button
                type="button"
                data-skip-intro="true"
                onClick={handleSkip}
                className="rounded border border-zinc-600 bg-zinc-900 px-3 py-1 text-xs font-bold tracking-wider text-zinc-200 uppercase transition-colors hover:border-red-500 hover:bg-red-950 hover:text-white"
              >
                Saltar
              </button>
            </div>
          </div>

          {/* Center Stylized Emergency Studio Feed */}
          <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 py-8">
            <div className="relative mb-6 flex w-full max-w-2xl items-center gap-5 rounded border border-zinc-800 bg-[#0C1018]/90 p-4 shadow-[0_0_50px_rgba(0,0,0,0.9)] sm:p-6">
              {/* Stylized TV Anchor Silhouette SVG */}
              <div className="relative h-28 w-24 shrink-0 overflow-hidden rounded border border-red-900/60 bg-gradient-to-b from-slate-800 via-slate-900 to-black sm:h-32 sm:w-28">
                <svg viewBox="0 0 100 120" className="h-full w-full" aria-hidden="true">
                  <rect x="0" y="0" width="100" height="120" fill="#111827" />
                  <rect x="8" y="10" width="84" height="32" fill="#7F1D1D" opacity="0.35" />
                  <circle cx="50" cy="46" r="18" fill="#1E293B" stroke="#64748B" strokeWidth="2" />
                  <path d="M18 118 C20 82, 34 70, 50 70 C66 70, 80 82, 82 118 Z" fill="#0F172A" stroke="#64748B" strokeWidth="2" />
                  <polygon points="46,72 54,72 52,96 50,104 48,96" fill="#991B1B" />
                  {/* Live desk */}
                  <rect x="0" y="102" width="100" height="18" fill="#1F2937" />
                  <rect x="0" y="102" width="100" height="3" fill="#DC2626" />
                </svg>
                <div className="absolute bottom-1 left-1 rounded bg-black/75 px-1 text-[8px] font-mono text-red-400">
                  CAM-01
                </div>
              </div>

              <div className="flex min-w-0 flex-1 flex-col gap-2.5 text-left">
                <div className="inline-flex w-fit items-center gap-2 rounded bg-red-700 px-2.5 py-0.5 text-[11px] font-black tracking-[0.18em] text-white uppercase sm:text-xs">
                  Último Momento
                </div>
                <p className="min-h-[84px] font-mono text-sm leading-relaxed text-zinc-100 sm:min-h-[96px] sm:text-base">
                  {displayedText}
                  <span className="ml-0.5 inline-block h-4 w-2 animate-pulse bg-red-500 align-middle" />
                </p>
                <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500">
                  <span>BOLETÍN {lineIdx + 1}/{SCRIPT_LINES.length}</span>
                  <span className="text-red-400/90">SEÑAL INESTABLE</span>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Red Emergency Ticker */}
          <div className="relative z-10 overflow-hidden border-t-2 border-red-600 bg-red-950/95 py-2">
            <div className="dz-ticker whitespace-nowrap text-xs font-black tracking-[0.16em] text-amber-200 uppercase sm:text-sm">
              ⚠ ALERTA ROJA: HOSPITALES COLAPSADOS · EVITE LAS CALLES · ASEGURE PUERTAS Y VENTANAS · RACIONE AGUA Y ALIMENTOS · NO ENCIENDA LUCES INNECESARIAS · FUERZAS DE EMERGENCIA SIN RESPUESTA EN SECTOR NORTE ⚠
            </div>
          </div>
        </>
      )}

      {stage === 'signal_lost' && (
        <div className="dz-static-burst relative z-20 flex flex-1 flex-col items-center justify-center bg-[#141418] text-center">
          <div className="mb-3 rounded border-2 border-red-500 bg-black/80 px-6 py-3 font-mono text-3xl font-black tracking-[0.22em] text-red-500 uppercase sm:text-5xl">
            Sin Señal
          </div>
          <div className="font-mono text-xs tracking-[0.25em] text-zinc-300 uppercase sm:text-sm">
            Conexión perdida · Transmisión interrumpida
          </div>
        </div>
      )}

      {stage === 'fade' && (
        <div className="fixed inset-0 z-30 bg-black transition-opacity duration-500" />
      )}
    </div>
  );
};
