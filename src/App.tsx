import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Backpack, Pause, Flashlight, Hand, Crosshair, Map as MapIcon, Hammer, Users, Eye, ArrowUp, Footprints, Zap } from 'lucide-react';
import { GameEngine, HudSnapshot, SaveManager } from './game/engine';
import { ITEM_DEFS } from './game/rules';
import { ItemIcon } from './components/ItemIcon';
import { CommunityModal, CraftingModal, InventoryModal, TacticalMapModal } from './components/GameModals';
import { NewsIntro } from './components/NewsIntro';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstall';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const hpBarRef = useRef<HTMLDivElement | null>(null);
  const staminaBarRef = useRef<HTMLDivElement | null>(null);
  const hungerBarRef = useRef<HTMLDivElement | null>(null);
  const thirstBarRef = useRef<HTMLDivElement | null>(null);

  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyPointerIdRef = useRef<number | null>(null);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [hasSave, setHasSave] = useState<boolean>(() => SaveManager.hasSave());
  const [showControls, setShowControls] = useState(false);
  const [showIntro, setShowIntro] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(false);
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  useEffect(() => {
    const updateTouch = () => {
      const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      setIsTouchDevice(hasTouch || window.innerWidth <= 900);
    };
    updateTouch();
    window.addEventListener('resize', updateTouch);
    return () => window.removeEventListener('resize', updateTouch);
  }, []);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    document.body.dataset.state = 'title';
    const engine = new GameEngine(mount, (snap) => {
      setHud(snap);
    });
    engineRef.current = engine;
    engine.hpBarEl = hpBarRef.current;
    engine.staminaBarEl = staminaBarRef.current;
    engine.hungerBarEl = hungerBarRef.current;
    engine.thirstBarEl = thirstBarRef.current;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startNewGame(false);
    }

    engine.startLoop();

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.setMinimapCanvas(minimapRef.current);
    eng.hpBarEl = hpBarRef.current;
    eng.staminaBarEl = staminaBarRef.current;
    eng.hungerBarEl = hungerBarRef.current;
    eng.thirstBarEl = thirstBarRef.current;
  });

  const phase = hud?.phase ?? 'title';
  const overlay = hud?.overlay ?? 'none';

  useEffect(() => {
    if (phase !== 'playing' || overlay !== 'none') {
      joyPointerIdRef.current = null;
      setJoyKnob({ x: 0, y: 0, active: false });
      engineRef.current?.setVirtualMove(0, 0);
    }
  }, [phase, overlay]);

  const handleNewGame = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    setShowControls(false);
    // Stop menu horror drone and launch TV emergency news broadcast intro
    engineRef.current?.stopHorrorAmbience();
    if (phase === 'gameover') {
      engineRef.current?.startNewGame();
      setHasSave(SaveManager.hasSave());
      return;
    }
    setShowIntro(true);
  };

  const handleIntroComplete = () => {
    setShowIntro(false);
    engineRef.current?.startNewGame();
    setHasSave(SaveManager.hasSave());
  };

  const handleMenuHover = () => {
    engineRef.current?.playHoverStatic();
  };

  const handleContinue = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    engineRef.current?.enableHorrorAmbience();
    setShowControls(false);
    engineRef.current?.continueGame();
  };

  const formatClock = (t: number) => {
    const totalHours = Math.floor(t * 24);
    const hh = String(totalHours % 24).padStart(2, '0');
    const isNight = totalHours < 6 || totalHours >= 19;
    return `${hh}:00 · ${isNight ? 'Noche' : 'Día'}`;
  };

  const selectedSlot = hud?.hotbar[hud.selectedHotbar] ?? null;
  const selectedIsBroken = Boolean(
    selectedSlot &&
      selectedSlot.maxDurability !== undefined &&
      selectedSlot.durability !== undefined &&
      selectedSlot.durability <= 0
  );

  // Virtual Joystick pointer handlers
  const updateJoystick = (clientX: number, clientY: number) => {
    const base = joyBaseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = rect.width * 0.4;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR && dist > 0) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setJoyKnob({ x: dx, y: dy, active: true });
    engineRef.current?.setVirtualMove(dx / maxR, dy / maxR);
  };

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    joyPointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if browser blocks capture
    }
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    e.preventDefault();
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    joyPointerIdRef.current = null;
    setJoyKnob({ x: 0, y: 0, active: false });
    engineRef.current?.setVirtualMove(0, 0);
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#070609]">
      <OfflineIndicator />
      {/* Isolated Three.js WebGL Viewport Container */}
      <div
        ref={canvasMountRef}
        className="dz-horror-canvas absolute inset-0 cursor-crosshair"
      />

      {/* EMERGENCY TV NEWS INTRO CUTSCENE */}
      {showIntro && (
        <NewsIntro
          onComplete={handleIntroComplete}
          onSoundCue={(kind) => engineRef.current?.playSoundCue(kind)}
        />
      )}

      {/* HORROR TITLE SCREEN OVERLAY */}
      {phase === 'title' && !showIntro && (
        <div
          onPointerDown={() => engineRef.current?.enableHorrorAmbience()}
          className="pointer-events-auto fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-12"
          style={{
            background:
              'radial-gradient(circle at 50% 48%, rgba(8, 5, 10, 0.0) 0%, rgba(18, 6, 10, 0.24) 55%, rgba(5, 2, 6, 0.72) 100%)',
          }}
        >

          {/* Top Bar: Minimal Mute Toggle */}
          <div className="relative z-10 flex w-full items-center justify-end">
            <button
              type="button"
              aria-label={hud?.muted ? 'Activar sonido' : 'Silenciar sonido'}
              onClick={(e) => {
                e.stopPropagation();
                e.currentTarget.blur();
                engineRef.current?.enableHorrorAmbience();
                engineRef.current?.toggleMute();
              }}
              className="flex items-center gap-1.5 rounded border border-zinc-700/80 bg-[#0D0A12]/90 px-3 py-1.5 text-xs font-bold tracking-wider text-zinc-300 uppercase transition-colors hover:border-red-700 hover:text-white"
            >
              {hud?.muted ? <VolumeX className="h-3.5 w-3.5 text-red-500" /> : <Volume2 className="h-3.5 w-3.5 text-red-400" />}
              <span>{hud?.muted ? 'Mudo' : 'Audio'}</span>
            </button>
          </div>

          {/* Centerpiece Distressed Horror Title + Minimal Dark Menu */}
          <div className="relative z-10 flex flex-col items-center justify-center gap-7 text-center">
            <div className="relative select-none">
              {/* Glitch crimson duplicate layer */}
              <div
                aria-hidden="true"
                className="dz-title-glitch pointer-events-none absolute inset-0 text-6xl font-black tracking-[0.18em] text-red-700 sm:text-8xl"
                style={{ fontFamily: 'Impact, "Arial Black", system-ui, sans-serif' }}
              >
                DEATHZONE
              </div>

              {/* Main distressed title */}
              <h1
                className="dz-title-flicker relative text-6xl font-black tracking-[0.18em] text-zinc-100 sm:text-8xl"
                style={{
                  fontFamily: 'Impact, "Arial Black", system-ui, sans-serif',
                  textShadow:
                    '0 2px 0 #7f1d1d, 0 5px 0 #450a0a, 0 0 28px rgba(185, 28, 28, 0.72), 0 0 60px rgba(0,0,0,0.95)',
                  WebkitTextStroke: '1.5px #18080c',
                }}
              >
                DEATHZONE
              </h1>

              {/* Scratched bloodline SVG accent */}
              <svg
                viewBox="0 0 420 22"
                className="mx-auto mt-1 h-5 w-72 sm:w-96"
                aria-hidden="true"
              >
                <path
                  d="M6 11 L95 9 L142 13 L210 8 L282 14 L348 10 L414 12"
                  stroke="#991B1B"
                  strokeWidth="3"
                  strokeLinecap="round"
                  fill="none"
                />
                <path
                  d="M118 11 L115 19 M238 11 L241 20 M292 13 L290 21 M172 10 L170 16"
                  stroke="#7F1D1D"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </div>

            <div className="flex w-full max-w-[260px] flex-col gap-3">
              {hasSave && (
                <button
                  type="button"
                  onMouseEnter={handleMenuHover}
                  onClick={handleContinue}
                  className="dz-menu-btn w-full rounded border border-red-900/90 bg-[#14080D]/95 px-6 py-3 text-sm font-black tracking-[0.22em] text-zinc-100 uppercase shadow-[0_6px_18px_rgba(0,0,0,0.9)] transition-all hover:border-red-500 hover:bg-red-950/90 active:translate-y-px"
                >
                  Continuar
                </button>
              )}
              <button
                type="button"
                data-start="true"
                onMouseEnter={handleMenuHover}
                onClick={handleNewGame}
                className="dz-menu-btn w-full rounded border border-zinc-700/90 bg-[#0D0912]/95 px-6 py-3 text-sm font-black tracking-[0.22em] text-red-500 uppercase shadow-[0_6px_18px_rgba(0,0,0,0.9)] transition-all hover:border-red-500 hover:bg-[#1F0B10] hover:text-red-200 active:translate-y-px"
              >
                Nueva Partida
              </button>
              <button
                type="button"
                onMouseEnter={handleMenuHover}
                onClick={(e) => {
                  e.stopPropagation();
                  setShowControls((v) => !v);
                }}
                className="dz-menu-btn w-full rounded border border-zinc-800/90 bg-[#07050A]/90 px-6 py-2.5 text-xs font-bold tracking-[0.24em] text-zinc-400 uppercase transition-all hover:border-zinc-500 hover:text-zinc-200"
              >
                Controles
              </button>
              <PWAInstallButton onHover={handleMenuHover} />
            </div>

            {showControls && (
              <div
                role="region"
                aria-label="Guía de Controles"
                className="w-full max-w-md rounded border border-zinc-700 bg-[#0B0810]/95 p-4 text-left text-xs text-zinc-300 shadow-[0_12px_32px_rgba(0,0,0,0.9)]"
              >
                <div className="mb-2 flex items-center justify-between border-b border-zinc-800 pb-1.5">
                  <span className="font-black tracking-widest text-red-400 uppercase">Controles</span>
                  <button
                    type="button"
                    onClick={() => setShowControls(false)}
                    className="rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[11px] font-bold text-zinc-300 hover:border-red-600 hover:text-white"
                  >
                    Cerrar
                  </button>
                </div>
                <ul className="space-y-1.5 text-[11px] font-medium text-zinc-300">
                  <li><span className="font-black text-zinc-100">WASD / Flechas:</span> Moverse · <span className="font-black text-zinc-100">Shift:</span> Correr (Estamina)</li>
                  <li><span className="font-black text-zinc-100">Espacio:</span> Saltar a cajas, andamios y techos bajos</li>
                  <li><span className="font-black text-zinc-100">C / Ctrl:</span> Agacharse (sigilo y conductos bajos)</li>
                  <li><span className="font-black text-zinc-100">Clic Izq:</span> Atacar, usar mazo (romper muros) o herramienta</li>
                  <li><span className="font-black text-zinc-100">Clic Der:</span> Empujar zombies cercanos / cambiar modo (<span className="font-black text-zinc-100">F / R</span>)</li>
                  <li><span className="font-black text-zinc-100">E:</span> Abrir puertas, cofres elevados, agua o rescatar</li>
                  <li><span className="font-black text-zinc-100">V:</span> 3ra / 1ra persona · <span className="font-black text-zinc-100">I / K / T / M:</span> Mochila, Planos, Comunidad y Mapa</li>
                  <li><span className="font-black text-zinc-100">1–9 / Rueda:</span> Ranura · <span className="font-black text-zinc-100">ESC:</span> Pausa</li>
                  <li><span className="font-black text-red-300">Móvil / Táctil:</span> Joystick izquierdo (borde = correr) y arco táctil a la derecha</li>
                </ul>
              </div>
            )}
          </div>

          <div className="relative z-10 text-center text-[11px] font-semibold tracking-[0.22em] text-zinc-500 uppercase">
            Sobrevive a la oscuridad
          </div>
        </div>
      )}

      {/* ACTIVE PLAYING HUD */}
      {phase === 'playing' && hud && (
        <div
          className={`pointer-events-none fixed inset-0 z-10 flex flex-col justify-between ${
            isTouchDevice ? 'p-2.5' : 'p-4'
          }`}
        >
          {/* Top Row: Left Vitality & Zone + Right Minimap & Quick Actions */}
          <div className="flex items-start justify-between gap-2">
            {/* Top-Left Vitality Cluster (Dark Survival Horror Dossier) */}
            <div
              className={`dz-horror-panel pointer-events-auto flex flex-col gap-1.5 rounded-md text-zinc-200 ${
                isTouchDevice ? 'p-2' : 'p-3 gap-2'
              }`}
            >
              <div className="flex items-center justify-between gap-3 border-b border-red-950/70 pb-1">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-500">{hud.macroName}</div>
                  <div className={`${isTouchDevice ? 'text-xs' : 'text-sm'} font-black tracking-wide text-zinc-100 leading-tight`}>{hud.zoneName}</div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] font-bold tracking-wider text-red-400/90 tabular-nums uppercase">Día {hud.dayCount}</div>
                  <div className="text-[10px] font-semibold text-zinc-400 tabular-nums">{formatClock(hud.timeOfDay)}</div>
                </div>
              </div>

              {/* Bars */}
              <div className={`${isTouchDevice ? 'w-36 space-y-1 text-[10px]' : 'w-52 space-y-1.5 text-[11px]'} font-bold tracking-wider uppercase tabular-nums`}>
                <div>
                  <div className="mb-0.5 flex justify-between text-zinc-300">
                    <span>VIDA</span>
                    <span className={hud.hp < 35 ? 'text-red-500' : 'text-zinc-300'}>{hud.hp}/{hud.maxHp}</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-sm border border-zinc-700/80 bg-[#0A090C]">
                    <div
                      ref={hpBarRef}
                      className="h-full bg-gradient-to-r from-[#5C1216] via-[#8F1D22] to-[#B91C1C]"
                      style={{ width: `${hud.hp}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-0.5 flex justify-between text-zinc-300">
                    <span>ESTAMINA</span>
                    <span className={hud.exhausted ? 'text-red-400' : 'text-zinc-400'}>{hud.stamina}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-sm border border-zinc-700/80 bg-[#0A090C]">
                    <div
                      ref={staminaBarRef}
                      className={`h-full ${hud.exhausted ? 'bg-[#6E1F25]' : 'bg-gradient-to-r from-[#6B6452] via-[#8E856B] to-[#ABA287]'}`}
                      style={{ width: `${Math.max(0, Math.min(100, (hud.stamina / Math.max(1, hud.maxStamina)) * 100))}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-0.5 flex justify-between text-zinc-400">
                    <span>HAMBRE</span>
                    <span>{hud.hunger}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-sm border border-zinc-800 bg-[#0A090C]">
                    <div
                      ref={hungerBarRef}
                      className="h-full bg-[#7A5428]"
                      style={{ width: `${hud.hunger}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-0.5 flex justify-between text-zinc-400">
                    <span>AGUA</span>
                    <span>{hud.thirst}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-sm border border-zinc-800 bg-[#0A090C]">
                    <div
                      ref={thirstBarRef}
                      className="h-full bg-[#2E556B]"
                      style={{ width: `${hud.thirst}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5 text-[10px] font-bold tracking-wide uppercase">
                <span className={hud.zoneCleared ? 'text-emerald-400/90' : 'text-red-400/90'}>
                  {hud.zoneCleared
                    ? 'Zona Segura'
                    : `Infectados: ${hud.zoneKills}/${hud.zoneTargetKills}`}
                </span>
                {!isTouchDevice && (
                  <span className="text-zinc-500">
                    {hud.hasBackpack ? 'Mochila' : 'Sin mochila'}
                  </span>
                )}
              </div>

              {(hud.bleeding ||
                hud.sick ||
                hud.stress > 15 ||
                hud.exhausted ||
                hud.isCrouching ||
                hud.isSprinting ||
                hud.elevationM > 0.25 ||
                hud.flashlightBattery > 0 ||
                hud.flashlightOn ||
                selectedSlot?.itemId === 'flashlight' ||
                hud.nearFire ||
                hud.inStealthBush ||
                hud.waterState === 'shallow' ||
                hud.waterState === 'ford') && (
                <div className="flex flex-wrap gap-1 pt-0.5 text-[9px] font-bold tracking-wider uppercase">
                  {hud.bleeding && (
                    <span className="rounded-sm border border-red-700 bg-[#3B0D10] px-1.5 py-0.5 text-red-200">
                      Sangrado
                    </span>
                  )}
                  {hud.sick && (
                    <span className="rounded-sm border border-lime-800 bg-[#1B2612] px-1.5 py-0.5 text-lime-200">
                      Enfermo
                    </span>
                  )}
                  {hud.stress > 15 && (
                    <span className="rounded-sm border border-zinc-600 bg-[#1C1621] px-1.5 py-0.5 text-zinc-200">
                      Estrés {Math.round(hud.stress)}%
                    </span>
                  )}
                  {(hud.flashlightBattery > 0 || hud.flashlightOn || selectedSlot?.itemId === 'flashlight') && (
                    <span
                      className={`rounded-sm border px-1.5 py-0.5 ${
                        hud.flashlightOn
                          ? 'border-zinc-400 bg-[#2B2926] text-zinc-100'
                          : 'border-zinc-700 bg-[#141316] text-zinc-400'
                      }`}
                    >
                      Linterna {Math.round(hud.flashlightBattery)}%
                    </span>
                  )}
                  {hud.nearFire && (
                    <span className="rounded-sm border border-orange-900 bg-[#2B170C] px-1.5 py-0.5 text-orange-200">
                      Fuego cerca
                    </span>
                  )}
                  {hud.inStealthBush && (
                    <span className="rounded-sm border border-emerald-800 bg-[#112119] px-1.5 py-0.5 text-emerald-200">
                      Oculto
                    </span>
                  )}
                  {(hud.waterState === 'shallow' || hud.waterState === 'ford') && (
                    <span className="rounded-sm border border-sky-900 bg-[#101F28] px-1.5 py-0.5 text-sky-200">
                      {hud.waterState === 'ford' ? 'Vado' : 'Agua baja'}
                    </span>
                  )}
                  {hud.isCrouching && (
                    <span className="rounded-sm border border-zinc-500 bg-[#191A1D] px-1.5 py-0.5 text-zinc-200">
                      Agachado
                    </span>
                  )}
                  {hud.isSprinting && (
                    <span className="rounded-sm border border-amber-800/80 bg-[#231B11] px-1.5 py-0.5 text-amber-200">
                      Corriendo
                    </span>
                  )}
                  {hud.exhausted && (
                    <span className="rounded-sm border border-red-800 bg-[#2C0F12] px-1.5 py-0.5 text-red-200">
                      Agotado
                    </span>
                  )}
                  {hud.elevationM > 0.25 && (
                    <span className="rounded-sm border border-zinc-600 bg-[#18171A] px-1.5 py-0.5 text-zinc-300">
                      Altura {hud.elevationM.toFixed(1)}m
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Subtle Dark Toast Notification (NO yellow alarm banner!) */}
            {hud.toastMessage && (
              <div className="max-w-md rounded-sm border border-red-900/70 bg-[#0B090D]/92 px-3.5 py-1.5 text-center text-[11px] font-semibold tracking-wide text-zinc-200 shadow-[0_6px_20px_rgba(0,0,0,0.85)]">
                {hud.toastMessage}
              </div>
            )}

            {/* Top-Right Minimap & Compact Action Controls */}
            {isTouchDevice ? (
              <div className="pointer-events-auto flex flex-col items-end gap-1.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Linterna"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      engineRef.current?.triggerFlashlightToggle();
                    }}
                    className={`flex h-9 w-9 touch-none select-none items-center justify-center rounded-sm border shadow-lg ${
                      hud.flashlightOn
                        ? 'border-zinc-300 bg-zinc-200/85 text-[#09080B]'
                        : 'border-zinc-700 bg-[#0E0D11]/90 text-zinc-300'
                    }`}
                  >
                    <Flashlight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Mochila"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.setOverlay('inventory');
                    }}
                    className="flex h-9 w-9 touch-none select-none items-center justify-center rounded-sm border border-zinc-700 bg-[#0E0D11]/90 text-zinc-200 shadow-lg hover:border-red-700"
                  >
                    <Backpack className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Planos"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.setOverlay('crafting');
                    }}
                    className="flex h-9 w-9 touch-none select-none items-center justify-center rounded-sm border border-zinc-700 bg-[#0E0D11]/90 text-zinc-200 shadow-lg hover:border-red-700"
                  >
                    <Hammer className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Pausa"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.togglePause();
                    }}
                    className="flex h-9 w-9 touch-none select-none items-center justify-center rounded-sm border border-red-900 bg-[#280E12]/90 text-red-200 shadow-lg hover:border-red-600"
                  >
                    <Pause className="h-4 w-4" />
                  </button>
                </div>
                <div className="overflow-hidden rounded-sm border border-[#5A1E22] bg-[#070709] shadow-[0_8px_24px_rgba(0,0,0,0.85)]">
                  <canvas ref={minimapRef} width={96} height={96} className="block" />
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Grupo"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.setOverlay('community');
                    }}
                    className="flex h-7 w-7 items-center justify-center rounded-sm border border-zinc-700 bg-[#0E0D11]/90 text-zinc-300"
                  >
                    <Users className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Mapa"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.setOverlay('map');
                    }}
                    className="flex h-7 w-7 items-center justify-center rounded-sm border border-zinc-700 bg-[#0E0D11]/90 text-zinc-300"
                  >
                    <MapIcon className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Cambiar cámara"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.toggleCameraMode();
                    }}
                    className="flex h-7 w-7 items-center justify-center rounded-sm border border-zinc-700 bg-[#0E0D11]/90 text-zinc-300"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={hud.muted ? 'Activar sonido' : 'Silenciar sonido'}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.toggleMute();
                    }}
                    className="flex h-7 w-7 items-center justify-center rounded-sm border border-zinc-700 bg-[#0E0D11]/90 text-zinc-300"
                  >
                    {hud.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
            ) : (
              <div className="pointer-events-auto flex flex-col items-end gap-2">
                <div className="overflow-hidden rounded-sm border border-[#5A1E22] bg-[#070709] shadow-[0_10px_28px_rgba(0,0,0,0.9)]">
                  <canvas ref={minimapRef} width={144} height={144} className="block" />
                </div>
                <div className="grid w-[150px] grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.setOverlay('inventory');
                    }}
                    className="rounded-sm border border-zinc-700/90 bg-[#0E0D11]/92 px-2 py-1 text-[10px] font-bold tracking-wider text-zinc-200 uppercase shadow-md transition-colors hover:border-red-700 hover:bg-[#1E1013] hover:text-white"
                  >
                    Mochila [I]
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.setOverlay('crafting');
                    }}
                    className="rounded-sm border border-zinc-700/90 bg-[#0E0D11]/92 px-2 py-1 text-[10px] font-bold tracking-wider text-zinc-200 uppercase shadow-md transition-colors hover:border-red-700 hover:bg-[#1E1013] hover:text-white"
                  >
                    Planos [C]
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.setOverlay('community');
                    }}
                    className="rounded-sm border border-zinc-700/90 bg-[#0E0D11]/92 px-2 py-1 text-[10px] font-bold tracking-wider text-zinc-200 uppercase shadow-md transition-colors hover:border-red-700 hover:bg-[#1E1013] hover:text-white"
                  >
                    Grupo [T]
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.setOverlay('map');
                    }}
                    className="rounded-sm border border-zinc-700/90 bg-[#0E0D11]/92 px-2 py-1 text-[10px] font-bold tracking-wider text-zinc-200 uppercase shadow-md transition-colors hover:border-red-700 hover:bg-[#1E1013] hover:text-white"
                  >
                    Mapa [M]
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.toggleCameraMode();
                    }}
                    className="col-span-2 rounded-sm border border-zinc-700/90 bg-[#0E0D11]/92 px-2 py-1 text-[10px] font-bold tracking-wider text-zinc-200 uppercase shadow-md transition-colors hover:border-red-700 hover:bg-[#1E1013] hover:text-white"
                  >
                    {hud.cameraMode === 'first' ? 'Vista: 1ra [V]' : 'Vista: 3ra [V]'}
                  </button>
                  <button
                    type="button"
                    aria-label={hud.muted ? 'Activar sonido' : 'Silenciar sonido'}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.toggleMute();
                    }}
                    className="rounded-sm border border-zinc-700/90 bg-[#0E0D11]/92 px-2 py-1 text-[10px] font-bold tracking-wider text-zinc-300 uppercase shadow-md transition-colors hover:border-zinc-400 hover:text-white"
                  >
                    {hud.muted ? 'Mudo' : 'Audio'}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.togglePause();
                    }}
                    className="rounded-sm border border-red-900 bg-[#260D11]/92 px-2 py-1 text-[10px] font-bold tracking-wider text-red-200 uppercase shadow-md transition-colors hover:border-red-600 hover:bg-[#3A1318]"
                  >
                    Pausa [ESC]
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Mobile Touch Controls (auto-detected touch or <= 900px; hidden on desktop) */}
          {isTouchDevice && overlay === 'none' && (
            <div className="pointer-events-none fixed inset-x-0 bottom-20 z-20 flex items-end justify-between px-4 select-none">
              {/* Virtual 360° Joystick (Bottom-Left; edge push = auto-sprint) */}
              <div
                ref={joyBaseRef}
                role="presentation"
                data-testid="mobile-joystick"
                onPointerDown={handleJoyDown}
                onPointerMove={handleJoyMove}
                onPointerUp={handleJoyUp}
                onPointerCancel={handleJoyUp}
                className={`pointer-events-auto relative flex h-28 w-28 touch-none select-none items-center justify-center rounded-full border-2 bg-black/40 backdrop-blur-[1px] transition-colors ${
                  joyKnob.active && Math.hypot(joyKnob.x, joyKnob.y) > 36
                    ? 'border-amber-600/80'
                    : 'border-zinc-500/45'
                }`}
              >
                <div
                  className={`h-11 w-11 rounded-full border-2 transition-colors ${
                    joyKnob.active ? 'border-red-500/90 bg-red-950/75' : 'border-zinc-500/60 bg-zinc-800/45'
                  }`}
                  style={{
                    transform: `translate3d(${joyKnob.x}px, ${joyKnob.y}px, 0)`,
                  }}
                />
              </div>

              {/* Ergonomic Right-Thumb Arc (Atacar largest + Interactuar + Saltar + Agacharse + Correr) */}
              <div className="pointer-events-auto relative h-40 w-44 touch-none select-none">
                {/* Small Sprint toggle on top-outer edge */}
                <button
                  type="button"
                  aria-label="Correr"
                  data-testid="mobile-btn-sprint"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    engineRef.current?.toggleSprint();
                  }}
                  className={`absolute top-1 right-0 flex h-10 w-10 touch-none select-none items-center justify-center rounded-full border-2 text-[8px] font-black shadow-lg active:scale-95 ${
                    hud.isSprinting
                      ? 'border-amber-500 bg-[#3B2A12]/90 text-amber-100'
                      : 'border-zinc-600/70 bg-black/65 text-zinc-300'
                  }`}
                >
                  <Zap className="h-4 w-4" />
                </button>

                {/* Jump (Espacio) upper arc */}
                <button
                  type="button"
                  aria-label="Saltar"
                  data-testid="mobile-btn-jump"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    engineRef.current?.triggerJump();
                  }}
                  className="absolute top-0 left-12 flex h-12 w-12 touch-none select-none flex-col items-center justify-center rounded-full border-2 border-zinc-500/75 bg-[#121116]/80 text-[8px] font-black text-zinc-200 uppercase shadow-lg active:scale-95"
                >
                  <ArrowUp className="h-4 w-4" />
                  <span>Saltar</span>
                </button>

                {/* Interactuar [E] (prominent when near interactable) */}
                <button
                  type="button"
                  aria-label="Interactuar"
                  data-testid="mobile-btn-interact"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    engineRef.current?.triggerInteract();
                  }}
                  className={`absolute top-14 left-0 flex h-13 w-13 touch-none select-none flex-col items-center justify-center rounded-full border-2 text-[8px] font-black shadow-lg active:scale-95 transition-opacity ${
                    hud.canInteract
                      ? 'border-red-500 bg-[#401116]/92 text-zinc-100 opacity-100'
                      : 'border-zinc-700/70 bg-black/55 text-zinc-400 opacity-65'
                  }`}
                >
                  <Hand className="h-4 w-4" />
                  <span>[E]</span>
                </button>

                {/* Crouch / Sigilo toggle (lower-left of arc) */}
                <button
                  type="button"
                  aria-label="Agacharse"
                  data-testid="mobile-btn-crouch"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    engineRef.current?.toggleCrouch();
                  }}
                  className={`absolute bottom-0 left-12 flex h-12 w-12 touch-none select-none flex-col items-center justify-center rounded-full border-2 text-[7px] font-black uppercase shadow-lg active:scale-95 ${
                    hud.isCrouching
                      ? 'border-zinc-300 bg-zinc-700/85 text-white'
                      : 'border-zinc-600/70 bg-black/65 text-zinc-300'
                  }`}
                >
                  <Footprints className="h-4 w-4" />
                  <span>Sigilo</span>
                </button>

                {/* Primary Attack / Mazo (Largest anchor button) */}
                <button
                  type="button"
                  aria-label="Atacar o usar"
                  data-testid="mobile-btn-attack"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    engineRef.current?.triggerPrimaryAction();
                  }}
                  className="absolute right-0 bottom-2 flex h-20 w-20 touch-none select-none flex-col items-center justify-center rounded-full border-2 border-red-800/95 bg-[#4A0F14]/90 text-[10px] font-black tracking-wide text-zinc-100 uppercase shadow-[0_6px_22px_rgba(0,0,0,0.85)] active:scale-95"
                >
                  <Crosshair className="h-6 w-6" />
                  <span>Atacar</span>
                </button>
              </div>
            </div>
          )}

          {/* Subtle First-Person Crosshair */}
          {hud.cameraMode === 'first' && overlay === 'none' && (
            <div
              aria-hidden="true"
              className="pointer-events-none fixed top-1/2 left-1/2 z-10 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-black/80 bg-zinc-200/80"
            />
          )}

          {/* Clean Dark Bottom-Center Hotbar & Active Interact Prompt */}
          <div className="flex flex-col items-center gap-1.5">
            {hud.interactPrompt && overlay === 'none' && (
              <div className="rounded-sm border border-red-800/80 bg-[#0B090D]/92 px-3 py-1 text-xs font-bold tracking-wide text-zinc-100 shadow-[0_6px_18px_rgba(0,0,0,0.85)]">
                {hud.interactPrompt}
              </div>
            )}
            <div className="flex items-center gap-1.5 rounded-sm border border-zinc-700/80 bg-[#0B090D]/92 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-zinc-200 shadow-lg">
              <span>{selectedSlot ? ITEM_DEFS[selectedSlot.itemId].name : 'Puño limpio'}</span>
              {selectedIsBroken && (
                <span className="rounded-sm border border-red-800 bg-red-950 px-1 py-0 text-[9px] font-black text-red-300 uppercase">
                  Rota
                </span>
              )}
            </div>
            <div
              className={`dz-horror-panel pointer-events-auto flex max-w-full items-center overflow-x-auto rounded-md ${
                isTouchDevice ? 'gap-1 p-1' : 'gap-1.5 p-2'
              }`}
            >
              {hud.hotbar.map((slot, idx) => {
                const active = hud.selectedHotbar === idx;
                const hasDur = Boolean(
                  slot && slot.maxDurability !== undefined && slot.maxDurability > 0 && slot.durability !== undefined
                );
                const durPct = hasDur && slot ? Math.max(0, Math.min(100, (slot.durability! / slot.maxDurability!) * 100)) : 100;
                const broken = hasDur && durPct <= 0;
                return (
                  <button
                    key={`slot_${idx}`}
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.selectHotbar(idx);
                    }}
                    aria-label={
                      slot
                        ? `${ITEM_DEFS[slot.itemId].name} x${slot.count}${broken ? ' (rota)' : ''}`
                        : `Ranura ${idx + 1} vacía`
                    }
                    className={`relative flex shrink-0 items-center justify-center rounded-sm border transition-all ${
                      isTouchDevice ? 'h-9 w-9' : 'h-12 w-12'
                    } ${
                      broken
                        ? 'border-red-800 bg-[#260C0E] opacity-80'
                        : active
                          ? '-translate-y-0.5 border-red-600 bg-[#2D1014] shadow-[0_0_12px_rgba(153,27,27,0.45)]'
                          : 'border-zinc-700/80 bg-[#141317] hover:border-zinc-500 hover:bg-[#1C1A1F]'
                    }`}
                  >
                    <span className="absolute top-0.5 left-1 text-[9px] font-bold text-zinc-500">{idx + 1}</span>
                    {slot && <ItemIcon itemId={slot.itemId} size={isTouchDevice ? 20 : 26} />}
                    {slot && slot.count > 1 && (
                      <span className="absolute right-1 bottom-1 text-[10px] font-black tabular-nums text-zinc-200">
                        {slot.count}
                      </span>
                    )}
                    {hasDur && (
                      <div className="pointer-events-none absolute right-1 bottom-0.5 left-1 h-1 overflow-hidden rounded-sm bg-black/80">
                        <div
                          className={
                            durPct > 50 ? 'h-full bg-[#4A7C59]' : durPct > 20 ? 'h-full bg-[#8C6228]' : 'h-full bg-[#991B1B]'
                          }
                          style={{ width: `${durPct}%` }}
                        />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* IN-GAME OVERLAYS */}
      {phase === 'playing' && hud && overlay === 'inventory' && (
        <InventoryModal
          hud={hud}
          onClose={() => engineRef.current?.setOverlay('none')}
          onSwapSlot={(fa, fi, ta, ti) => engineRef.current?.swapSlots(fa, fi, ta, ti)}
          onUseSlot={(a, i) => engineRef.current?.useSlotItem(a, i)}
          onRepairSlot={(a, i) => engineRef.current?.repairSlotItem(a, i)}
          onCraft={(id) => engineRef.current?.handleCraft(id)}
          onTrade={(id) => engineRef.current?.handleTrade(id)}
        />
      )}
      {phase === 'playing' && hud && overlay === 'crafting' && (
        <CraftingModal
          hud={hud}
          onClose={() => engineRef.current?.setOverlay('none')}
          onCraft={(id) => engineRef.current?.handleCraft(id)}
        />
      )}
      {phase === 'playing' && hud && overlay === 'map' && (
        <TacticalMapModal hud={hud} onClose={() => engineRef.current?.setOverlay('none')} />
      )}
      {phase === 'playing' && hud && overlay === 'community' && (
        <CommunityModal
          hud={hud}
          onClose={() => engineRef.current?.setOverlay('none')}
          onTrade={(id) => engineRef.current?.handleTrade(id)}
          onSetSurvivorOrder={(id, o) => engineRef.current?.setSurvivorOrder(id, o)}
        />
      )}

      {/* PAUSE MODAL */}
      {phase === 'paused' && hud && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/88 p-4">
          <div
            role="dialog"
            aria-label="Menú de Pausa"
            className="dz-horror-panel w-full max-w-md rounded-md p-6 text-zinc-200"
          >
            <h2 className="mb-4 text-center text-xl font-black tracking-[0.2em] text-zinc-100 uppercase">Pausa</h2>
            <div className="mb-5 grid grid-cols-2 gap-2.5 rounded-sm border border-zinc-800 bg-[#09080B] p-3 text-xs font-semibold text-zinc-300 tabular-nums">
              <div>Días sobrevividos: {hud.stats.daysSurvived}</div>
              <div>Infectados caídos: {hud.stats.zombiesKilled}</div>
              <div>Zonas seguras: {hud.stats.zonesCleared}/16</div>
              <div>Supervivientes: {hud.stats.survivorsRecruited}</div>
              <div>Planos hallados: {hud.stats.blueprintsUnlocked}</div>
              <div>Objetos creados: {hud.stats.itemsCrafted}</div>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="w-full rounded-sm border border-emerald-900 bg-[#13241B] py-2.5 text-xs font-black tracking-[0.2em] text-emerald-200 uppercase hover:border-emerald-600 hover:bg-[#193024]"
              >
                Reanudar
              </button>
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.saveGame(true);
                  setHasSave(true);
                }}
                className="w-full rounded-sm border border-zinc-700 bg-[#1A181D] py-2.5 text-xs font-black tracking-[0.2em] text-zinc-200 uppercase hover:border-red-700 hover:bg-[#261215]"
              >
                Guardar Partida
              </button>
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.returnToTitle();
                  setHasSave(SaveManager.hasSave());
                }}
                className="w-full rounded-sm border border-zinc-800 bg-[#0E0D11] py-2.5 text-xs font-bold tracking-[0.2em] text-zinc-400 uppercase hover:border-zinc-500 hover:text-zinc-200"
              >
                Volver al Menú
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER MODAL */}
      {phase === 'gameover' && hud && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/92 p-4">
          <div
            role="dialog"
            aria-label="Fin de la Partida"
            className="dz-horror-panel w-full max-w-md rounded-md p-6 text-zinc-200"
          >
            <h2 className="mb-1 text-center text-2xl font-black tracking-[0.16em] text-red-500 uppercase">Has Caído en DEATHZONE</h2>
            <p className="mb-4 text-center text-xs font-semibold text-zinc-500">
              Resumen de supervivencia en {hud.zoneName}
            </p>
            <div className="mb-5 grid grid-cols-2 gap-2.5 rounded-sm border border-red-950/80 bg-[#09080B] p-3 text-xs font-semibold text-zinc-300 tabular-nums">
              <div>Días: {hud.stats.daysSurvived}</div>
              <div>Infectados caídos: {hud.stats.zombiesKilled}</div>
              <div>Zonas seguras: {hud.stats.zonesCleared}/16</div>
              <div>Supervivientes: {hud.stats.survivorsRecruited}</div>
            </div>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={handleNewGame}
                className="w-full rounded-sm border border-red-800 bg-[#3B1014] py-2.5 text-xs font-black tracking-[0.22em] text-zinc-100 uppercase hover:border-red-500 hover:bg-[#4F151A]"
              >
                Reintentar
              </button>
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.returnToTitle();
                  setHasSave(SaveManager.hasSave());
                }}
                className="w-full rounded-sm border border-zinc-800 bg-[#0E0D11] py-2.5 text-xs font-bold tracking-[0.2em] text-zinc-400 uppercase hover:border-zinc-500 hover:text-zinc-200"
              >
                Volver al Menú
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
