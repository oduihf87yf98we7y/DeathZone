import React from 'react';
import { ItemId } from '../game/types';
import { ITEM_DEFS } from '../game/rules';

export const ItemIcon: React.FC<{ itemId: ItemId; size?: number }> = ({ itemId, size = 28 }) => {
  const def = ITEM_DEFS[itemId];

  const renderShape = (): React.ReactNode => {
    switch (itemId) {
      // ---- VALUABLES ----
      case 'wallet':
        return (
          <g stroke="#181320" strokeWidth="2.4" strokeLinejoin="round">
            <rect x="5" y="8" width="22" height="16" rx="4" fill={def.color} />
            <rect x="17" y="13" width="10" height="6" rx="2" fill={def.accent} />
            <circle cx="20" cy="16" r="1.5" fill="#181320" />
          </g>
        );
      case 'phone':
        return (
          <g stroke="#181320" strokeWidth="2.4" strokeLinejoin="round">
            <rect x="9" y="4" width="14" height="24" rx="3" fill={def.color} />
            <rect x="11" y="7" width="10" height="16" rx="1" fill={def.accent} />
            <line x1="13" y1="9" x2="17" y2="13" stroke="#FFF" strokeWidth="2" strokeLinecap="round" />
          </g>
        );
      case 'coins':
        return (
          <g stroke="#181320" strokeWidth="2.3">
            <circle cx="13" cy="18" r="8" fill={def.color} />
            <circle cx="19" cy="13" r="8" fill={def.accent} />
            <circle cx="19" cy="13" r="4" fill={def.color} />
          </g>
        );

      // ---- 25 TOOLS ----
      case 'flashlight':
        return (
          <g stroke="#181320" strokeWidth="2.3" strokeLinejoin="round">
            <rect x="5" y="13" width="14" height="7" rx="2" fill={def.color} />
            <polygon points="19,11 26,9 26,24 19,22" fill="#334155" />
            <rect x="25" y="11" width="3" height="11" fill={def.accent} />
          </g>
        );
      case 'axe':
      case 'reinforced_axe':
        return (
          <g stroke="#181320" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round">
            <rect x="7" y="14" width="19" height="5" rx="2" transform="rotate(-35 16 16)" fill="#78350F" />
            <path d="M17 5 L26 9 L22 18 L15 12 Z" fill={itemId === 'reinforced_axe' ? '#FBBF24' : '#CBD5E1'} />
          </g>
        );
      case 'pocket_knife':
      case 'swiss_knife':
        return (
          <g stroke="#181320" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round">
            <rect x="5" y="16" width="14" height="7" rx="3" fill={itemId === 'swiss_knife' ? '#DC2626' : '#475569'} />
            <path d="M17 17 L27 7 L24 19 Z" fill="#E2E8F0" />
            {itemId === 'swiss_knife' && <path d="M11 18 v3 M9.5 19.5 h3" stroke="#FFF" strokeWidth="1.8" />}
          </g>
        );
      case 'hammer':
        return (
          <g stroke="#181320" strokeWidth="2.3" strokeLinejoin="round">
            <rect x="14" y="11" width="5" height="16" rx="2" fill="#92400E" />
            <path d="M7 7 H24 L26 12 H7 Z" fill="#64748B" />
          </g>
        );
      case 'flat_screwdriver':
      case 'phillips_screwdriver':
        return (
          <g stroke="#181320" strokeWidth="2.2" strokeLinecap="round">
            <line x1="16" y1="5" x2="16" y2="16" stroke="#CBD5E1" strokeWidth="3.2" />
            <rect x="12" y="15" width="8" height="12" rx="3" fill={def.color} />
            {itemId === 'phillips_screwdriver' && <path d="M14 5 h4 M16 3 v4" stroke="#181320" strokeWidth="1.8" />}
          </g>
        );
      case 'wrench':
      case 'adjustable_wrench':
      case 'lug_wrench':
        return (
          <g stroke="#181320" strokeWidth="2.3" strokeLinejoin="round">
            <rect x="13" y="11" width="6" height="16" rx="2" fill={def.color} />
            <path d="M10 6 A6 6 0 1 1 22 6 L19 11 H13 Z" fill={def.accent} />
            {itemId === 'lug_wrench' && <rect x="7" y="14" width="18" height="4" rx="1" fill={def.color} />}
          </g>
        );
      case 'crowbar':
        return (
          <g stroke="#181320" strokeWidth="2.3" strokeLinecap="round">
            <path d="M9 26 L21 9 Q24 5 26 9" fill="none" stroke={def.color} strokeWidth="5" />
            <path d="M9 26 L21 9 Q24 5 26 9" fill="none" stroke="#181320" strokeWidth="1.5" />
          </g>
        );
      case 'pliers':
        return (
          <g stroke="#181320" strokeWidth="2.3" strokeLinecap="round">
            <path d="M11 25 L16 14 L21 25" fill="none" stroke={def.color} strokeWidth="4" />
            <path d="M14 14 L13 6 M18 14 L19 6" stroke="#94A3B8" strokeWidth="3.5" />
          </g>
        );
      case 'hand_saw':
      case 'hacksaw':
        return (
          <g stroke="#181320" strokeWidth="2.2" strokeLinejoin="round">
            <rect x="5" y="10" width="6" height="11" rx="2" fill={def.color} />
            <polygon points="11,11 27,13 27,19 11,19" fill={def.accent} />
          </g>
        );
      case 'shovel':
        return (
          <g stroke="#181320" strokeWidth="2.2" strokeLinejoin="round">
            <line x1="16" y1="5" x2="16" y2="17" stroke="#78350F" strokeWidth="4" />
            <path d="M11 16 H21 L19 26 L16 28 L13 26 Z" fill="#94A3B8" />
          </g>
        );
      case 'pickaxe':
        return (
          <g stroke="#181320" strokeWidth="2.3" strokeLinejoin="round">
            <rect x="14" y="10" width="4" height="17" rx="2" fill="#78350F" />
            <path d="M5 12 Q16 5 27 12 L24 14 Q16 10 8 14 Z" fill="#64748B" />
          </g>
        );
      case 'scissors':
        return (
          <g stroke="#181320" strokeWidth="2.2" strokeLinecap="round">
            <line x1="11" y1="21" x2="24" y2="6" stroke="#E2E8F0" strokeWidth="3" />
            <line x1="21" y1="21" x2="8" y2="6" stroke="#CBD5E1" strokeWidth="3" />
            <circle cx="10" cy="23" r="4" fill={def.color} />
            <circle cx="22" cy="23" r="4" fill={def.color} />
          </g>
        );
      case 'utility_knife':
        return (
          <g stroke="#181320" strokeWidth="2.2" strokeLinejoin="round">
            <rect x="6" y="13" width="16" height="8" rx="3" fill={def.color} />
            <polygon points="22,14 28,14 25,19 22,19" fill="#E2E8F0" />
          </g>
        );
      case 'tape_measure':
        return (
          <g stroke="#181320" strokeWidth="2.3">
            <circle cx="15" cy="16" r="9" fill={def.color} />
            <circle cx="15" cy="16" r="4" fill="#1E293B" />
            <rect x="20" y="21" width="7" height="4" rx="1" fill="#FDE047" />
          </g>
        );
      case 'spirit_level':
        return (
          <g stroke="#181320" strokeWidth="2.2">
            <rect x="4" y="12" width="24" height="8" rx="2" fill={def.color} />
            <rect x="12" y="13" width="8" height="6" fill={def.accent} />
            <circle cx="16" cy="16" r="1.8" fill="#181320" />
          </g>
        );
      case 'welder':
        return (
          <g stroke="#181320" strokeWidth="2.2" strokeLinejoin="round">
            <rect x="6" y="10" width="16" height="14" rx="3" fill={def.color} />
            <circle cx="24" cy="12" r="4" fill="#38BDF8" />
            <circle cx="24" cy="12" r="2" fill="#FFF" stroke="none" />
          </g>
        );
      case 'multimeter':
        return (
          <g stroke="#181320" strokeWidth="2.2" strokeLinejoin="round">
            <rect x="8" y="5" width="16" height="22" rx="3" fill={def.color} />
            <rect x="11" y="8" width="10" height="6" fill="#A7F3D0" />
            <circle cx="16" cy="20" r="4" fill="#334155" />
          </g>
        );
      case 'whistle':
        return (
          <g stroke="#181320" strokeWidth="2.2">
            <circle cx="12" cy="17" r="7" fill={def.color} />
            <rect x="14" y="12" width="13" height="6" rx="2" fill={def.accent} />
          </g>
        );
      case 'lighter':
        return (
          <g stroke="#181320" strokeWidth="2.2" strokeLinejoin="round">
            <rect x="10" y="13" width="12" height="14" rx="3" fill={def.color} />
            <rect x="11" y="9" width="10" height="4" fill="#CBD5E1" />
            <path d="M16 3 C19 6 19 10 16 10 C13 10 13 6 16 3 Z" fill="#FDE047" />
          </g>
        );
      case 'matches':
        return (
          <g stroke="#181320" strokeWidth="2.2" strokeLinejoin="round">
            <rect x="7" y="11" width="18" height="15" rx="2" fill={def.color} />
            <rect x="9" y="15" width="14" height="7" fill="#FDE68A" />
            <line x1="16" y1="6" x2="16" y2="12" stroke="#D97706" strokeWidth="2.5" />
            <circle cx="16" cy="5.5" r="2.5" fill="#DC2626" />
          </g>
        );

      // ---- WEAPONS & AMMO ----
      case 'spiked_bat':
        return (
          <g stroke="#181320" strokeWidth="2.4" strokeLinecap="round">
            <path d="M6 25 L23 7 L26 10 L9 27 Z" fill="#A16207" />
            <circle cx="21" cy="9" r="1.5" fill="#E2E8F0" />
            <circle cx="24" cy="12" r="1.5" fill="#E2E8F0" />
          </g>
        );
      case 'sledgehammer':
        return (
          <g stroke="#0F0D12" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="7" y1="26" x2="22" y2="11" stroke="#5C4033" strokeWidth="3.8" />
            <path d="M16 5 L27 16 L22 21 L11 10 Z" fill="#52525B" />
            <line x1="16" y1="6" x2="26" y2="16" stroke="#991B1B" strokeWidth="1.8" />
          </g>
        );
      case 'pistol':
        return (
          <g stroke="#181320" strokeWidth="2.4" strokeLinejoin="round">
            <path d="M6 10 H26 V16 H14 L11 25 H6 Z" fill="#3F3F46" />
            <line x1="9" y1="12" x2="22" y2="12" stroke="#E2E8F0" strokeWidth="1.8" />
          </g>
        );
      case 'rifle':
        return (
          <g stroke="#181320" strokeWidth="2.3" strokeLinejoin="round">
            <path d="M4 17 L13 15 H28 V18 H18 L15 24 H11 L13 18 L5 21 Z" fill="#365314" />
            <rect x="13" y="11" width="9" height="3" rx="1" fill="#1E293B" />
          </g>
        );
      case 'crossbow':
        return (
          <g stroke="#181320" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round">
            <path d="M7 22 L24 8" stroke="#78350F" strokeWidth="4" />
            <path d="M14 5 Q26 16 19 26" fill="none" stroke="#181320" strokeWidth="3" />
            <line x1="14" y1="6" x2="19" y2="25" stroke="#F59E0B" strokeWidth="2" />
          </g>
        );
      case 'molotov':
        return (
          <g stroke="#181320" strokeWidth="2.3" strokeLinejoin="round">
            <rect x="11" y="13" width="10" height="14" rx="3" fill="#EA580C" />
            <rect x="14" y="8" width="4" height="5" fill="#FDE047" />
            <path d="M16 3 C19 6 19 9 16 9 C13 9 13 6 16 3 Z" fill="#EF4444" />
          </g>
        );
      case 'ammo':
      case 'rifle_ammo':
        return (
          <g stroke="#181320" strokeWidth="2.2" strokeLinejoin="round">
            <rect x="8" y="10" width="6" height="16" rx="2" fill={def.color} />
            <path d="M8 10 L11 4 L14 10 Z" fill={def.accent} />
            <rect x="18" y="10" width="6" height="16" rx="2" fill={def.color} />
            <path d="M18 10 L21 4 L24 10 Z" fill={def.accent} />
          </g>
        );
      case 'arrows':
        return (
          <g stroke="#181320" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="7" y1="25" x2="24" y2="8" stroke="#92400E" strokeWidth="3" />
            <polygon points="25,7 19,8 24,13" fill="#E2E8F0" />
            <line x1="10" y1="26" x2="26" y2="10" stroke="#92400E" strokeWidth="2.5" />
          </g>
        );

      // ---- MEDICAL ----
      case 'medkit':
        return (
          <g stroke="#181320" strokeWidth="2.4" strokeLinejoin="round">
            <rect x="11" y="5" width="10" height="4" rx="1" fill="#94A3B8" />
            <rect x="5" y="9" width="22" height="17" rx="4" fill="#FFFFFF" />
            <rect x="14" y="12" width="4" height="11" fill="#EF4444" stroke="none" />
            <rect x="10.5" y="15.5" width="11" height="4" fill="#EF4444" stroke="none" />
          </g>
        );
      case 'bandage':
        return (
          <g stroke="#181320" strokeWidth="2.3" strokeLinejoin="round">
            <circle cx="16" cy="16" r="10" fill="#F8FAFC" />
            <circle cx="16" cy="16" r="4" fill="#CBD5E1" />
            <rect x="19" y="19" width="8" height="5" rx="2" fill="#F87171" />
          </g>
        );

      // ---- GEAR & STRUCTURES ----
      case 'backpack':
        return (
          <g stroke="#181320" strokeWidth="2.4" strokeLinejoin="round">
            <rect x="7" y="7" width="18" height="20" rx="5" fill="#15803D" />
            <rect x="10" y="15" width="12" height="8" rx="3" fill="#22C55E" />
            <rect x="14" y="12" width="4" height="4" rx="1" fill="#FBBF24" />
          </g>
        );
      case 'wood_fence':
      case 'barbed_barricade':
        return (
          <g stroke="#181320" strokeWidth="2.3" strokeLinejoin="round">
            <rect x="5" y="12" width="22" height="8" rx="2" fill={def.color} />
            <rect x="7" y="6" width="6" height="20" rx="2" fill={def.accent} />
            <rect x="19" y="6" width="6" height="20" rx="2" fill={def.accent} />
          </g>
        );
      case 'reinforced_wall':
        return (
          <g stroke="#181320" strokeWidth="2.3" strokeLinejoin="round">
            <rect x="4" y="7" width="24" height="18" rx="3" fill="#475569" />
            <circle cx="9" cy="12" r="2" fill="#CBD5E1" stroke="none" />
            <circle cx="23" cy="12" r="2" fill="#CBD5E1" stroke="none" />
            <circle cx="9" cy="20" r="2" fill="#CBD5E1" stroke="none" />
            <circle cx="23" cy="20" r="2" fill="#CBD5E1" stroke="none" />
          </g>
        );
      case 'shelter_roof':
        return (
          <g stroke="#181320" strokeWidth="2.4" strokeLinejoin="round">
            <polygon points="4,19 16,7 28,19" fill="#64748B" />
            <rect x="6" y="19" width="20" height="6" rx="1" fill="#94A3B8" />
          </g>
        );
      case 'campfire':
        return (
          <g stroke="#181320" strokeWidth="2.3" strokeLinejoin="round">
            <rect x="6" y="21" width="20" height="5" rx="2" fill="#78350F" />
            <path d="M16 5 C22 12 22 21 16 21 C10 21 10 12 16 5 Z" fill="#F97316" />
            <path d="M16 11 C19 15 19 20 16 20 C13 20 13 15 16 11 Z" fill="#FDE047" stroke="none" />
          </g>
        );
      case 'trench':
        return (
          <g stroke="#181320" strokeWidth="2.3">
            <rect x="4" y="11" width="24" height="12" rx="4" fill="#292524" />
            <line x1="8" y1="15" x2="24" y2="15" stroke="#78350F" strokeWidth="3" />
          </g>
        );
      case 'water_tabs':
        return (
          <g stroke="#181320" strokeWidth="2.2" strokeLinejoin="round">
            <rect x="5" y="9" width="22" height="14" rx="4" fill="#E2E8F0" />
            <circle cx="11" cy="16" r="3" fill="#38BDF8" />
            <circle cx="21" cy="16" r="3" fill="#38BDF8" />
            <line x1="16" y1="11" x2="16" y2="21" stroke="#64748B" strokeWidth="1.6" />
          </g>
        );
      case 'dirty_water':
        return (
          <g stroke="#181320" strokeWidth="2.2" strokeLinejoin="round">
            <path d="M16 4 C22 13 25 18 25 21 A9 9 0 0 1 7 21 C7 18 10 13 16 4 Z" fill="#785B32" />
            <circle cx="13" cy="20" r="2.2" fill="#A16207" stroke="none" />
            <circle cx="19" cy="22" r="1.5" fill="#451A03" stroke="none" />
          </g>
        );
      case 'purified_water':
        return (
          <g stroke="#181320" strokeWidth="2.2" strokeLinejoin="round">
            <path d="M16 4 C22 13 25 18 25 21 A9 9 0 0 1 7 21 C7 18 10 13 16 4 Z" fill="#38BDF8" />
            <ellipse cx="12.5" cy="18.5" rx="2.4" ry="4" transform="rotate(-18 12.5 18.5)" fill="#E0F2FE" stroke="none" />
          </g>
        );
      case 'brick_wall':
        return (
          <g stroke="#181320" strokeWidth="2.2" strokeLinejoin="round">
            <rect x="4" y="7" width="24" height="18" rx="3" fill="#9A3412" />
            <line x1="4" y1="13" x2="28" y2="13" stroke="#FED7AA" strokeWidth="1.8" />
            <line x1="4" y1="19" x2="28" y2="19" stroke="#FED7AA" strokeWidth="1.8" />
            <line x1="16" y1="7" x2="16" y2="13" stroke="#FED7AA" strokeWidth="1.8" />
            <line x1="11" y1="13" x2="11" y2="19" stroke="#FED7AA" strokeWidth="1.8" />
            <line x1="21" y1="13" x2="21" y2="19" stroke="#FED7AA" strokeWidth="1.8" />
          </g>
        );
      case 'wood_door':
        return (
          <g stroke="#181320" strokeWidth="2.3" strokeLinejoin="round">
            <rect x="8" y="4" width="16" height="24" rx="2" fill="#92400E" />
            <rect x="11" y="7" width="10" height="7" rx="1" fill="#B45309" />
            <circle cx="20" cy="17" r="2" fill="#FACC15" />
          </g>
        );
      case 'metal_gate_struct':
        return (
          <g stroke="#181320" strokeWidth="2.3" strokeLinejoin="round">
            <rect x="4" y="6" width="24" height="20" rx="2" fill="#334155" />
            <line x1="10" y1="6" x2="10" y2="26" stroke="#94A3B8" strokeWidth="2.4" />
            <line x1="16" y1="6" x2="16" y2="26" stroke="#94A3B8" strokeWidth="2.4" />
            <line x1="22" y1="6" x2="22" y2="26" stroke="#94A3B8" strokeWidth="2.4" />
          </g>
        );
      case 'wire_fence':
        return (
          <g stroke="#181320" strokeWidth="2.2">
            <rect x="5" y="7" width="22" height="18" rx="2" fill="rgba(148,163,184,0.35)" />
            <path d="M5 13 L27 13 M5 19 L27 19 M11 7 L11 25 M21 7 L21 25" stroke="#CBD5E1" strokeWidth="1.8" />
          </g>
        );
      case 'storage_chest':
        return (
          <g stroke="#181320" strokeWidth="2.3" strokeLinejoin="round">
            <rect x="5" y="9" width="22" height="16" rx="3" fill="#78350F" />
            <line x1="5" y1="15" x2="27" y2="15" stroke="#181320" strokeWidth="2.2" />
            <rect x="13" y="13" width="6" height="6" rx="1" fill="#FACC15" />
          </g>
        );
      case 'lantern_tower':
        return (
          <g stroke="#181320" strokeWidth="2.2" strokeLinejoin="round">
            <rect x="13" y="17" width="6" height="11" rx="1" fill="#334155" />
            <rect x="10" y="6" width="12" height="12" rx="3" fill="#FEF08A" />
            <path d="M8 6 H24" stroke="#181320" strokeWidth="3" strokeLinecap="round" />
          </g>
        );

      default: {
        // B. FOOD (25 items)
        if (def.category === 'food') {
          if (def.requiresCanOpener) {
            return (
              <g stroke="#181320" strokeWidth="2.3" strokeLinejoin="round">
                <rect x="8" y="7" width="16" height="19" rx="3" fill={def.color} />
                <ellipse cx="16" cy="7" rx="8" ry="3" fill="#CBD5E1" />
                <rect x="10" y="13" width="12" height="6" rx="1" fill={def.accent} />
              </g>
            );
          }
          if (itemId === 'apple' || itemId === 'orange') {
            return (
              <g stroke="#181320" strokeWidth="2.3">
                <circle cx="16" cy="17" r="9" fill={def.color} />
                <path d="M16 8 Q20 4 22 7" fill="none" stroke="#16A34A" strokeWidth="2.6" />
              </g>
            );
          }
          if (itemId === 'banana') {
            return (
              <g stroke="#181320" strokeWidth="2.3" strokeLinecap="round">
                <path d="M7 22 Q18 24 25 8 Q21 15 8 19 Z" fill={def.color} />
              </g>
            );
          }
          if (itemId === 'raw_meat' || itemId === 'cooked_meat') {
            return (
              <g stroke="#181320" strokeWidth="2.3">
                <ellipse cx="16" cy="16" rx="10" ry="8" fill={def.color} />
                <circle cx="12" cy="15" r="3" fill={def.accent} stroke="none" />
              </g>
            );
          }
          if (itemId === 'jam_jar' || itemId === 'peanut_butter') {
            return (
              <g stroke="#181320" strokeWidth="2.3">
                <rect x="10" y="5" width="12" height="4" rx="1" fill="#CBD5E1" />
                <rect x="8" y="9" width="16" height="17" rx="4" fill={def.color} />
                <rect x="10" y="14" width="12" height="6" fill={def.accent} />
              </g>
            );
          }
          return (
            <g stroke="#181320" strokeWidth="2.3" strokeLinejoin="round">
              <rect x="6" y="9" width="20" height="15" rx="4" fill={def.color} />
              <rect x="9" y="13" width="14" height="6" rx="2" fill={def.accent} />
              <circle cx="10" cy="11" r="1.5" fill="#FFF" stroke="none" />
            </g>
          );
        }

        // C. DRINK (25 items)
        if (def.category === 'drink') {
          if (itemId === 'cola_soda' || itemId === 'lemon_soda' || itemId === 'canned_beer' || itemId === 'energy_drink') {
            return (
              <g stroke="#181320" strokeWidth="2.3">
                <rect x="9" y="6" width="14" height="20" rx="3" fill={def.color} />
                <rect x="11" y="11" width="10" height="7" fill={def.accent} />
              </g>
            );
          }
          if (itemId === 'water_jug') {
            return (
              <g stroke="#181320" strokeWidth="2.3" strokeLinejoin="round">
                <rect x="12" y="4" width="8" height="4" fill="#1D4ED8" />
                <rect x="6" y="8" width="20" height="19" rx="4" fill={def.color} />
                <rect x="10" y="13" width="12" height="8" rx="2" fill={def.accent} />
              </g>
            );
          }
          if (itemId === 'instant_coffee' || itemId === 'tea_bags' || itemId === 'broth_cubes') {
            return (
              <g stroke="#181320" strokeWidth="2.3" strokeLinejoin="round">
                <rect x="7" y="8" width="18" height="16" rx="3" fill={def.color} />
                <rect x="10" y="12" width="12" height="7" fill={def.accent} />
              </g>
            );
          }
          return (
            <g stroke="#181320" strokeWidth="2.3" strokeLinejoin="round">
              <rect x="12" y="4" width="8" height="4" rx="1" fill="#1E293B" />
              <rect x="9" y="8" width="14" height="19" rx="4" fill={def.color} />
              <rect x="11" y="13" width="10" height="8" rx="1" fill={def.accent} />
            </g>
          );
        }

        // D. CONSTRUCTION (25 items)
        if (def.category === 'construction') {
          if (itemId === 'wood_logs' || itemId === 'wood_planks' || itemId === 'reinforced_beams') {
            return (
              <g stroke="#181320" strokeWidth="2.3" strokeLinejoin="round">
                <rect x="5" y="14" width="22" height="9" rx="3" fill={def.color} />
                <rect x="6" y="7" width="19" height="8" rx="3" fill={def.accent} />
              </g>
            );
          }
          if (itemId === 'nails' || itemId === 'screws' || itemId === 'nuts_washers') {
            return (
              <g stroke="#181320" strokeWidth="2.2" strokeLinecap="round">
                <line x1="10" y1="8" x2="10" y2="24" stroke={def.color} strokeWidth="3.5" />
                <line x1="7" y1="8" x2="13" y2="8" stroke={def.accent} strokeWidth="3.5" />
                <line x1="21" y1="8" x2="21" y2="24" stroke={def.color} strokeWidth="3.5" />
                <line x1="18" y1="8" x2="24" y2="8" stroke={def.accent} strokeWidth="3.5" />
              </g>
            );
          }
          if (itemId === 'electrical_tape' || itemId === 'duct_tape' || itemId === 'rope' || itemId === 'barbed_wire') {
            return (
              <g stroke="#181320" strokeWidth="2.2" fill="none">
                <circle cx="16" cy="16" r="9" stroke={def.color} strokeWidth="6" />
                <circle cx="16" cy="16" r="9" stroke="#181320" strokeWidth="2" />
                <circle cx="16" cy="16" r="4" stroke="#181320" strokeWidth="2" />
              </g>
            );
          }
          if (itemId === 'padlock') {
            return (
              <g stroke="#181320" strokeWidth="2.3">
                <path d="M11 14 V10 A5 5 0 0 1 21 10 V14" fill="none" stroke="#CBD5E1" strokeWidth="3" />
                <rect x="8" y="13" width="16" height="13" rx="3" fill={def.color} />
              </g>
            );
          }
          return (
            <g stroke="#181320" strokeWidth="2.3" strokeLinejoin="round">
              <rect x="5" y="8" width="22" height="16" rx="3" fill={def.color} />
              <rect x="9" y="12" width="14" height="8" rx="1" fill={def.accent} />
            </g>
          );
        }

        // E. CRAFTING (25 items)
        if (itemId === 'batteries' || itemId === 'car_battery') {
          return (
            <g stroke="#181320" strokeWidth="2.2" strokeLinejoin="round">
              <rect x="7" y="9" width="18" height="17" rx="3" fill={def.color} />
              <rect x="10" y="6" width="4" height="3" fill={def.accent} />
              <rect x="18" y="6" width="4" height="3" fill={def.accent} />
              <rect x="10" y="14" width="12" height="6" fill={def.accent} />
            </g>
          );
        }
        if (itemId === 'gasoline' || itemId === 'motor_oil' || itemId === 'ethyl_alcohol' || itemId === 'industrial_glue') {
          return (
            <g stroke="#181320" strokeWidth="2.3" strokeLinejoin="round">
              <rect x="8" y="9" width="16" height="18" rx="3" fill={def.color} />
              <rect x="10" y="5" width="6" height="4" fill="#181320" />
              <rect x="11" y="14" width="10" height="6" fill={def.accent} />
            </g>
          );
        }
        if (itemId === 'gears' || itemId === 'metal_springs' || itemId === 'carbon_filter') {
          return (
            <g stroke="#181320" strokeWidth="2.3">
              <circle cx="16" cy="16" r="9" fill={def.color} />
              <circle cx="16" cy="16" r="4" fill={def.accent} />
            </g>
          );
        }
        return (
          <g stroke="#181320" strokeWidth="2.3" strokeLinejoin="round">
            <polygon points="6,22 10,8 23,7 26,21 15,26" fill={def.color} />
            <circle cx="16" cy="16" r="4" fill={def.accent} />
          </g>
        );
      }
    }
  };

  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className="shrink-0 select-none" aria-hidden="true">
      {renderShape()}
    </svg>
  );
};
