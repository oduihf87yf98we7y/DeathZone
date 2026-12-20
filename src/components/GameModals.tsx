import React, { useState } from 'react';
import { HudSnapshot } from '../game/engine';
import {
  canCraftRecipe,
  canExecuteTrade,
  canRepairSlot,
  countItem,
  getRepairCost,
  ITEM_DEFS,
  MACRO_REGIONS,
  RECIPE_DEFS,
  TRADE_OFFERS,
} from '../game/rules';
import { ItemIcon } from './ItemIcon';
import { ItemId, SurvivorOrder } from '../game/types';

interface ModalProps {
  hud: HudSnapshot;
  onClose: () => void;
  onSwapSlot: (fromArea: 'hotbar' | 'backpack', fromIdx: number, toArea: 'hotbar' | 'backpack', toIdx: number) => void;
  onUseSlot: (area: 'hotbar' | 'backpack', idx: number) => void;
  onRepairSlot?: (area: 'hotbar' | 'backpack', idx: number) => void;
  onCraft: (recipeId: string) => void;
  onTrade: (tradeId: string) => void;
  onSetSurvivorOrder?: (id: string, order: SurvivorOrder) => void;
}

export const InventoryModal: React.FC<ModalProps> = ({ hud, onClose, onSwapSlot, onUseSlot, onRepairSlot }) => {
  const [selected, setSelected] = useState<{ area: 'hotbar' | 'backpack'; idx: number } | null>(null);
  const playerInv = { hotbar: hud.hotbar, backpack: hud.backpack, hasBackpack: hud.hasBackpack };

  const handleSlotClick = (area: 'hotbar' | 'backpack', idx: number) => {
    if (!selected) {
      const arr = area === 'hotbar' ? hud.hotbar : hud.backpack;
      if (arr[idx]) setSelected({ area, idx });
      return;
    }
    if (selected.area === area && selected.idx === idx) {
      setSelected(null);
      return;
    }
    onSwapSlot(selected.area, selected.idx, area, idx);
    setSelected(null);
  };

  const selectedSlot = selected ? (selected.area === 'hotbar' ? hud.hotbar[selected.idx] : hud.backpack[selected.idx]) : null;
  const selectedDef = selectedSlot ? ITEM_DEFS[selectedSlot.itemId] : null;

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-black/88 p-4">
      <div
        role="dialog"
        aria-label="Mochila e Inventario"
        className="dz-horror-panel w-full max-w-2xl rounded-md p-5 text-zinc-200"
      >
        <div className="mb-4 flex items-center justify-between border-b border-red-950/70 pb-3">
          <div>
            <h2 className="text-lg font-black tracking-[0.14em] text-zinc-100 uppercase">Mochila de Supervivencia</h2>
            <p className="text-xs font-medium text-zinc-500">
              Selecciona un objeto y pulsa otra ranura para moverlo o apilarlo.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-sm border border-zinc-700 bg-[#17151A] px-3 py-1.5 text-xs font-bold tracking-wider text-zinc-300 uppercase hover:border-red-700 hover:text-white"
          >
            Cerrar [ESC]
          </button>
        </div>

        <div className="mb-4">
          <div className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-zinc-500">Mochila (18 ranuras)</div>
          <div className="grid grid-cols-6 gap-2 sm:grid-cols-9">
            {hud.backpack.map((slot, idx) => {
              const isSel = selected?.area === 'backpack' && selected.idx === idx;
              return (
                <button
                  key={`bp_${idx}`}
                  type="button"
                  onClick={() => handleSlotClick('backpack', idx)}
                  aria-label={slot ? `${ITEM_DEFS[slot.itemId].name} x${slot.count}` : `Ranura mochila ${idx + 1} vacía`}
                  className={`relative flex h-14 items-center justify-center rounded-sm border transition-all ${
                    isSel
                      ? 'scale-[1.03] border-red-600 bg-[#2E1115] shadow-[0_0_12px_rgba(153,27,27,0.45)]'
                      : 'border-zinc-700/80 bg-[#141317] hover:border-zinc-500 hover:bg-[#1C1A1F]'
                  }`}
                >
                  {slot && <ItemIcon itemId={slot.itemId} size={30} />}
                  {slot && slot.count > 1 && (
                    <span className="absolute right-1 bottom-0.5 text-xs font-black tabular-nums text-zinc-200">
                      {slot.count}
                    </span>
                  )}
                  {slot && slot.maxDurability && slot.durability !== undefined && (
                    <div className="absolute right-1 bottom-1 left-1 h-1 overflow-hidden rounded-sm bg-black/80">
                      <div
                        className={
                          slot.durability <= 0
                            ? 'h-full bg-[#991B1B]'
                            : slot.durability / slot.maxDurability < 0.4
                              ? 'h-full bg-[#8C6228]'
                              : 'h-full bg-[#4A7C59]'
                        }
                        style={{ width: `${Math.max(4, Math.round((slot.durability / slot.maxDurability) * 100))}%` }}
                      />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mb-4">
          <div className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-zinc-500">Barra Rápida (Hotbar 1–9)</div>
          <div className="grid grid-cols-9 gap-2">
            {hud.hotbar.map((slot, idx) => {
              const isSel = selected?.area === 'hotbar' && selected.idx === idx;
              return (
                <button
                  key={`hb_${idx}`}
                  type="button"
                  onClick={() => handleSlotClick('hotbar', idx)}
                  aria-label={slot ? `${ITEM_DEFS[slot.itemId].name} x${slot.count}` : `Hotbar ${idx + 1} vacía`}
                  className={`relative flex h-14 items-center justify-center rounded-sm border transition-all ${
                    isSel
                      ? 'border-red-600 bg-[#2E1115] shadow-[0_0_12px_rgba(153,27,27,0.45)]'
                      : 'border-zinc-700/80 bg-[#121114] hover:border-zinc-500 hover:bg-[#1A181D]'
                  }`}
                >
                  <span className="absolute top-0.5 left-1 text-[10px] font-bold text-zinc-500">{idx + 1}</span>
                  {slot && <ItemIcon itemId={slot.itemId} size={28} />}
                  {slot && slot.count > 1 && (
                    <span className="absolute right-1 bottom-0.5 text-xs font-black tabular-nums text-zinc-200">{slot.count}</span>
                  )}
                  {slot && slot.maxDurability && slot.durability !== undefined && (
                    <div className="absolute right-1 bottom-1 left-1 h-1 overflow-hidden rounded-sm bg-black/80">
                      <div
                        className={
                          slot.durability <= 0
                            ? 'h-full bg-[#991B1B]'
                            : slot.durability / slot.maxDurability < 0.4
                              ? 'h-full bg-[#8C6228]'
                              : 'h-full bg-[#4A7C59]'
                        }
                        style={{ width: `${Math.max(4, Math.round((slot.durability / slot.maxDurability) * 100))}%` }}
                      />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {selectedDef && selectedSlot && selected && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-sm border border-zinc-700/90 bg-[#0A090D] p-3">
            <div>
              <div className="text-sm font-black tracking-wide text-zinc-100">{selectedDef.name}</div>
              <div className="text-xs font-medium text-zinc-400">{selectedDef.description}</div>
              {selectedSlot.maxDurability && selectedSlot.durability !== undefined && (
                <div className="mt-1 text-[11px] font-bold text-zinc-300">
                  Durabilidad: {selectedSlot.durability}/{selectedSlot.maxDurability}
                  {selectedSlot.durability <= 0 && <span className="ml-1.5 text-red-500">(ROTA)</span>}
                  {selectedSlot.durability < selectedSlot.maxDurability && (
                    <span className="ml-2 text-zinc-500">
                      Reparar: {getRepairCost(selectedSlot.itemId).map((c) => `${c.count}x ${ITEM_DEFS[c.itemId].name}`).join(' + ')}
                    </span>
                  )}
                </div>
              )}
            </div>
            <div className="flex shrink-0 gap-2">
              {onRepairSlot &&
                selectedSlot.maxDurability &&
                selectedSlot.durability !== undefined &&
                selectedSlot.durability < selectedSlot.maxDurability && (
                  <button
                    type="button"
                    disabled={!canRepairSlot(playerInv, selectedSlot)}
                    onClick={() => {
                      onRepairSlot(selected.area, selected.idx);
                      setSelected(null);
                    }}
                    className={`rounded-sm border px-3.5 py-1.5 text-xs font-black uppercase tracking-wider ${
                      canRepairSlot(playerInv, selectedSlot)
                        ? 'border-zinc-500 bg-[#2B251F] text-zinc-100 hover:border-red-600 hover:bg-[#381B1D]'
                        : 'cursor-not-allowed border-zinc-800 bg-[#121114] text-zinc-600'
                    }`}
                  >
                    Reparar
                  </button>
                )}
              {(selectedDef.category === 'food' ||
                selectedDef.category === 'drink' ||
                selectedDef.category === 'medical' ||
                selectedDef.id === 'batteries' ||
                selectedDef.id === 'water_tabs' ||
                selectedDef.id === 'carbon_filter' ||
                selectedDef.id === 'cloth_scraps' ||
                selectedDef.id === 'needle_thread' ||
                selectedDef.id === 'ethyl_alcohol' ||
                (selectedDef.id === 'backpack' && !hud.hasBackpack)) && (
                <button
                  type="button"
                  onClick={() => {
                    onUseSlot(selected.area, selected.idx);
                    setSelected(null);
                  }}
                  className="rounded-sm border border-emerald-800 bg-[#14291E] px-4 py-1.5 text-xs font-black tracking-wider text-emerald-200 uppercase hover:border-emerald-500 hover:bg-[#1B3829]"
                >
                  Usar ahora
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const CraftingModal: React.FC<Pick<ModalProps, 'hud' | 'onClose' | 'onCraft'>> = ({
  hud,
  onClose,
  onCraft,
}) => {
  const [filter, setFilter] = useState<'all' | 'base' | 'weapons' | 'survival' | 'kitchen'>('all');
  const unlockedSet = new Set(hud.unlockedRecipes);
  const playerInv = { hotbar: hud.hotbar, backpack: hud.backpack, hasBackpack: hud.hasBackpack };

  const visibleRecipes = RECIPE_DEFS.filter((r) => filter === 'all' || r.category === filter);

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-black/88 p-4">
      <div
        role="dialog"
        aria-label="Fabricación y Planos de Herrería"
        className="dz-horror-panel flex max-h-[85vh] w-full max-w-3xl flex-col rounded-md p-5 text-zinc-200"
      >
        <div className="mb-4 flex items-center justify-between border-b border-red-950/70 pb-3">
          <div>
            <h2 className="text-lg font-black tracking-[0.14em] text-zinc-100 uppercase">Taller y Planos de Herrería</h2>
            <p className="text-xs font-medium text-zinc-500">
              Encuentra las Herrerías para desbloquear planos permanentes.{' '}
              <span className={hud.nearFire ? 'font-bold text-orange-400' : 'text-zinc-500'}>
                {hud.nearFire ? 'Fogata encendida cerca: cocina lista.' : 'Cocina requiere fogata encendida.'}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-sm border border-zinc-700 bg-[#17151A] px-3 py-1.5 text-xs font-bold tracking-wider text-zinc-300 uppercase hover:border-red-700 hover:text-white"
          >
            Cerrar [ESC]
          </button>
        </div>

        <div className="mb-3 flex flex-wrap gap-2">
          {(
            [
              ['all', 'Todos'],
              ['base', 'Construcción'],
              ['weapons', 'Armas y Munición'],
              ['survival', 'Supervivencia'],
              ['kitchen', 'Cocina / Agua'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`rounded-sm border px-3 py-1 text-[11px] font-bold tracking-wider uppercase ${
                filter === id
                  ? 'border-red-700 bg-[#2E1115] text-zinc-100'
                  : 'border-zinc-700 bg-[#121114] text-zinc-400 hover:border-zinc-500 hover:text-zinc-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
          {visibleRecipes.map((r) => {
            const isUnlocked = !r.requiresBlueprint || unlockedSet.has(r.id);
            const fireOk = !r.requiresFire || hud.nearFire;
            const craftable = canCraftRecipe(playerInv, r, unlockedSet, hud.nearFire);
            return (
              <div
                key={r.id}
                className={`flex flex-col justify-between rounded-sm border p-3 ${
                  isUnlocked
                    ? 'border-zinc-700/85 bg-[#100F13]'
                    : 'border-zinc-800/80 bg-[#0B0A0D] opacity-70'
                }`}
              >
                <div className="mb-2 flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-sm border border-zinc-700 bg-[#1A181D]">
                    <ItemIcon itemId={r.resultId} size={28} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-bold text-zinc-100">{r.name}</span>
                      {!isUnlocked ? (
                        <span className="shrink-0 text-[10px] font-bold tracking-wider text-red-400/80 uppercase">Bloqueado</span>
                      ) : r.requiresFire ? (
                        <span
                          className={`shrink-0 text-[10px] font-bold tracking-wider uppercase ${
                            hud.nearFire ? 'text-emerald-400' : 'text-orange-400/80'
                          }`}
                        >
                          {hud.nearFire ? 'Fuego listo' : 'Sin fuego'}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-[11px] font-medium text-zinc-500">{ITEM_DEFS[r.resultId].description}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-zinc-800 pt-2">
                  <div className="flex flex-wrap gap-2 text-[11px] font-semibold tabular-nums">
                    {r.ingredients.map((ing) => {
                      const have = countItem(playerInv, ing.itemId);
                      const ok = have >= ing.count;
                      return (
                        <span key={ing.itemId} className={ok ? 'text-emerald-400/90' : 'text-red-400/85'}>
                          {ITEM_DEFS[ing.itemId].name}: {have}/{ing.count}
                        </span>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    disabled={!craftable}
                    onClick={() => onCraft(r.id)}
                    className={`shrink-0 rounded-sm border px-3 py-1 text-[10px] font-black tracking-wider uppercase ${
                      craftable
                        ? 'border-emerald-800 bg-[#14291E] text-emerald-200 hover:border-emerald-500 hover:bg-[#1B3829]'
                        : 'cursor-not-allowed border-zinc-800 bg-[#141317] text-zinc-600'
                    }`}
                  >
                    {!isUnlocked ? 'Plano' : !fireOk ? 'Fuego' : 'Fabricar'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const TacticalMapModal: React.FC<Pick<ModalProps, 'hud' | 'onClose'>> = ({ hud, onClose }) => {
  const discoveredCount = hud.zones.filter((z) => z.discovered).length;

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-black/90 p-4">
      <div
        role="dialog"
        aria-label="Mapa Táctico del Mundo"
        className="dz-horror-panel w-full max-w-4xl rounded-md p-5 text-zinc-200"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-red-950/70 pb-3">
          <div>
            <h2 className="text-lg font-black tracking-[0.14em] text-zinc-100 uppercase">
              Mapa Táctico — Niebla ({discoveredCount}/16)
            </h2>
            <p className="text-xs font-medium text-zinc-500">
              Ubicación: {hud.macroName} · {hud.zoneName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-sm border border-zinc-700 bg-[#17151A] px-3 py-1.5 text-xs font-bold tracking-wider text-zinc-300 uppercase hover:border-red-700 hover:text-white"
          >
            Cerrar [M]
          </button>
        </div>

        <div className="mb-3 grid grid-cols-2 gap-2 text-xs font-bold sm:grid-cols-4">
          {(['NW', 'NE', 'SW', 'SE'] as const).map((mId) => {
            const m = MACRO_REGIONS[mId];
            const regionDiscovered = hud.zones.some((z) => z.macroId === mId && z.discovered);
            return (
              <div
                key={m.id}
                className={`rounded-sm border px-2.5 py-1.5 ${
                  regionDiscovered
                    ? 'border-zinc-700 bg-[#131216] text-zinc-200'
                    : 'border-zinc-800 bg-[#0A090C] text-zinc-600'
                }`}
              >
                <div className="font-black uppercase tracking-wider">{regionDiscovered ? m.name : 'Región Oculta'}</div>
                <div className="text-[10px] font-medium text-zinc-500">
                  {regionDiscovered ? m.subtitle : 'Sin explorar'}
                </div>
              </div>
            );
          })}
        </div>

        <div className="relative grid grid-cols-4 gap-2 rounded-sm border border-red-950/70 bg-[#060608] p-2.5">
          {hud.zones.map((z) => {
            if (!z.discovered) {
              return (
                <div
                  key={z.id}
                  className="relative flex min-h-[82px] flex-col items-center justify-center rounded-sm border border-zinc-900 bg-[#0A090C] p-2.5 text-center text-xs text-zinc-600"
                >
                  <span className="font-black tracking-widest text-zinc-700">???</span>
                  <span className="mt-1 text-[10px] font-medium text-zinc-700">Sin explorar</span>
                </div>
              );
            }

            const pct = Math.min(100, Math.round((z.zombiesKilled / z.targetKills) * 100));
            const isPlayerHere = z.name === hud.zoneName;
            const isBaseHere =
              hud.baseX >= z.x && hud.baseX < z.x + z.width && hud.baseY >= z.y && hud.baseY < z.y + z.height;

            return (
              <div
                key={z.id}
                className={`relative flex min-h-[82px] flex-col justify-between rounded-sm border p-2.5 text-xs ${
                  z.cleared
                    ? 'border-emerald-900 bg-[#0D1C15] text-emerald-100'
                    : 'border-zinc-700/80 bg-[#141216] text-zinc-200'
                } ${isPlayerHere ? 'ring-2 ring-red-700' : ''}`}
              >
                <div className="mb-1 flex items-start justify-between gap-1">
                  <span className="font-bold leading-tight">{z.name}</span>
                  <span className="shrink-0 text-[10px] font-semibold text-zinc-500">N{z.dangerLevel}</span>
                </div>

                <div className="mb-1.5 text-[10px] font-medium text-zinc-400">
                  {z.cleared ? 'SEGURA' : `${z.zombiesKilled}/${z.targetKills} (${pct}%)`}
                </div>

                <div className="h-1 w-full overflow-hidden rounded-sm bg-black/80">
                  <div
                    className={z.cleared ? 'h-full bg-[#4A7C59]' : 'h-full bg-[#8F1D22]'}
                    style={{ width: `${z.cleared ? 100 : pct}%` }}
                  />
                </div>

                <div className="mt-1.5 flex flex-wrap gap-2 text-[9px] font-bold tracking-wider uppercase">
                  {z.blacksmithDiscovered && (
                    <span className="text-zinc-300">
                      {z.blueprintClaimed ? 'Herrería OK' : 'Herrería'}
                    </span>
                  )}
                  {isBaseHere && <span className="text-sky-400/85">Refugio</span>}
                  {isPlayerHere && <span className="text-red-400">Tú</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const CommunityModal: React.FC<Pick<ModalProps, 'hud' | 'onClose' | 'onTrade' | 'onSetSurvivorOrder'>> = ({
  hud,
  onClose,
  onTrade,
  onSetSurvivorOrder,
}) => {
  const recruited = hud.survivors.filter((s) => s.recruited);
  const playerInv = { hotbar: hud.hotbar, backpack: hud.backpack, hasBackpack: hud.hasBackpack };

  const formatItems = (list: Array<{ itemId: ItemId; count: number }>) =>
    list.map((x) => `${x.count}x ${ITEM_DEFS[x.itemId].name}`).join(' + ');

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-black/88 p-4">
      <div
        role="dialog"
        aria-label="Comunidad y Comercio Tycoon"
        className="dz-horror-panel flex max-h-[85vh] w-full max-w-3xl flex-col rounded-md p-5 text-zinc-200"
      >
        <div className="mb-4 flex items-center justify-between border-b border-red-950/70 pb-3">
          <div>
            <h2 className="text-lg font-black tracking-[0.14em] text-zinc-100 uppercase">Comunidad y Comercio</h2>
            <p className="text-xs font-medium text-zinc-500">
              Zonas seguras: {hud.stats.zonesCleared}/16 · Supervivientes: {recruited.length} · Madera: {hud.communityWoodStored}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-sm border border-zinc-700 bg-[#17151A] px-3 py-1.5 text-xs font-bold tracking-wider text-zinc-300 uppercase hover:border-red-700 hover:text-white"
          >
            Cerrar [ESC]
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 overflow-y-auto md:grid-cols-2">
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-zinc-500">
              Supervivientes ({recruited.length})
            </h3>
            {recruited.length === 0 ? (
              <div className="rounded-sm border border-dashed border-zinc-700 bg-[#0B0A0D] p-4 text-xs font-medium text-zinc-500">
                Aún no has rescatado supervivientes. Explora casas y hospitales para encontrar aliados.
              </div>
            ) : (
              <div className="space-y-2">
                {recruited.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-col gap-2 rounded-sm border border-zinc-700/85 bg-[#100F13] px-3 py-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-bold text-zinc-100">{s.name}</span>
                        <span className="ml-2 text-[11px] font-medium text-zinc-500">({s.role})</span>
                      </div>
                      <span className="text-[10px] font-bold tracking-wider text-emerald-400/90 uppercase">
                        {s.aiOrder === 'follow'
                          ? 'Siguiendo'
                          : s.aiOrder === 'work'
                            ? 'Trabajando'
                            : s.aiOrder === 'attack'
                              ? 'Cazando'
                              : 'Defendiendo'}
                      </span>
                    </div>
                    {onSetSurvivorOrder && (
                      <div className="grid grid-cols-4 gap-1">
                        {(
                          [
                            ['follow', 'Seguir'],
                            ['work', 'Trabajar'],
                            ['defend', 'Base'],
                            ['attack', 'Atacar'],
                          ] as const
                        ).map(([ord, lbl]) => (
                          <button
                            key={ord}
                            type="button"
                            onClick={() => onSetSurvivorOrder(s.id, ord)}
                            className={`rounded-sm border px-1.5 py-1 text-[10px] font-bold tracking-wide uppercase ${
                              s.aiOrder === ord
                                ? 'border-red-700 bg-[#2E1115] text-zinc-100'
                                : 'border-zinc-700 bg-[#17151A] text-zinc-400 hover:border-zinc-500 hover:text-zinc-200'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-zinc-500">
              Rutas de Trueque
            </h3>
            <div className="space-y-2.5">
              {TRADE_OFFERS.map((offer) => {
                const unlocked = hud.stats.zonesCleared >= offer.minClearedZones;
                const canDo = canExecuteTrade(playerInv, offer, hud.stats.zonesCleared);
                return (
                  <div
                    key={offer.id}
                    className={`rounded-sm border p-3 text-xs ${
                      unlocked
                        ? 'border-zinc-700/85 bg-[#100F13]'
                        : 'border-zinc-800/80 bg-[#0B0A0D] opacity-70'
                    }`}
                  >
                    <div className="font-bold text-zinc-100">{offer.title}</div>
                    <div className="mb-2 text-[10px] font-medium text-zinc-500">
                      {offer.regionName} · Requiere {offer.minClearedZones} zona(s) segura(s)
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-red-400/90">Entregar: {formatItems(offer.give)}</div>
                        <div className="font-semibold text-emerald-400/90">Recibir: {formatItems(offer.receive)}</div>
                      </div>
                      <button
                        type="button"
                        disabled={!canDo}
                        onClick={() => onTrade(offer.id)}
                        className={`shrink-0 rounded-sm border px-3 py-1.5 text-[10px] font-black tracking-wider uppercase ${
                          canDo
                            ? 'border-red-700 bg-[#2E1115] text-zinc-100 hover:border-red-500 hover:bg-[#40161B]'
                            : 'cursor-not-allowed border-zinc-800 bg-[#141317] text-zinc-600'
                        }`}
                      >
                        Trueque
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
