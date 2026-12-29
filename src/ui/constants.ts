import { FeltTheme } from '../engine/types';

export const HINT_IDLE_MS = 12000;
export const MOVE_ANIMATION_MS = 180;
export const AUTO_MOVE_DELAY_MS = 70;
export const VICTORY_DIALOG_DELAY_MS = 4000;
export const DEAL_STAGGER_MS = 35;
export const DEAL_ANIMATION_MS = 220;
export const TABLEAU_OVERLAP_RATIO = 0.235;
export const TABLEAU_MIN_OVERLAP_PX = 20;
export const CARD_ASPECT_RATIO = 1.38;
export const CARD_BORDER_RADIUS_PX = 6;
export const SLOT_PADDING_PX = 5;
export const CARD_WIDTH_VW = 0.092;
export const CARD_WIDTH_VH = 0.145;
export const CARD_MAX_WIDTH_PX = 150;

export const FELT_THEMES: Record<FeltTheme, { label: string; bg: string }> = {
  'classic-green': {
    label: 'Verde clásico (Windows 7)',
    bg: 'radial-gradient(ellipse at 50% 40%, #1d7a38 0%, #125c28 60%, #093b18 100%)'
  },
  'forest-green': {
    label: 'Verde bosque',
    bg: 'radial-gradient(ellipse at 50% 40%, #175c34 0%, #0e4023 65%, #072614 100%)'
  },
  'royal-blue': {
    label: 'Azul clásico',
    bg: 'radial-gradient(ellipse at 50% 40%, #1b598a 0%, #103d61 65%, #08233a 100%)'
  }
};
