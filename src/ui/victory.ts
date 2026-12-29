import { getCardImageUrl } from '../cards/cardRenderer';
import { Card, DeckStyle } from '../engine/types';
import { CARD_BORDER_RADIUS_PX } from './constants';

export interface VictoryCascadeOptions {
  deckStyle: DeckStyle;
  foundations: Card[][];
  foundationRects: DOMRect[];
  onSkip?: () => void;
}

export function startVictoryCascade(options: VictoryCascadeOptions): () => void {
  const { deckStyle, foundations, foundationRects, onSkip } = options;
  const canvas = document.createElement('canvas');
  canvas.className = 'victory-canvas';
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return () => canvas.remove();
  }

  let animId = 0;
  let stopped = false;
  let graceTimer: number | null = null;

  const images = new Map<string, HTMLImageElement>();
  const spawnQueue: Array<{ card: Card; suitIdx: number }> = [];

  for (let rankIdx = 12; rankIdx >= 0; rankIdx--) {
    for (let suitIdx = 0; suitIdx < 4; suitIdx++) {
      const card = foundations[suitIdx]?.[rankIdx];
      if (!card) continue;
      spawnQueue.push({ card, suitIdx });
      if (!images.has(card.id)) {
        const img = new Image();
        img.src = getCardImageUrl(card, deckStyle);
        images.set(card.id, img);
      }
    }
  }

  interface BouncingCard {
    x: number;
    y: number;
    w: number;
    h: number;
    vx: number;
    vy: number;
    card: Card;
  }

  let spawnIdx = 0;
  const active: BouncingCard[] = [];

  const spawnNext = () => {
    if (spawnIdx >= spawnQueue.length) return;
    const { card, suitIdx } = spawnQueue[spawnIdx];
    const rect = foundationRects[suitIdx];
    const w = rect ? Math.round(rect.width) : 80;
    const h = rect ? Math.round(rect.height) : 112;
    const x = rect ? rect.left : Math.min(canvas.width * 0.55 + suitIdx * 95, canvas.width - w - 10);
    const y = rect ? rect.top : 60;

    active.push({
      x,
      y,
      w,
      h,
      vx: (Math.random() > 0.5 ? 1 : -1) * (3 + Math.random() * 4),
      vy: -2 - Math.random() * 3,
      card
    });
    spawnIdx++;
  };

  let frame = 0;
  const tick = () => {
    frame++;
    if (frame % 10 === 0) spawnNext();

    for (const c of active) {
      c.x += c.vx;
      c.y += c.vy;
      c.vy += 0.45;

      if (c.y + c.h > canvas.height) {
        c.y = canvas.height - c.h;
        c.vy = -c.vy * 0.82;
      }

      const img = images.get(c.card.id);
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(c.x, c.y, c.w, c.h, CARD_BORDER_RADIUS_PX);
        ctx.clip();
        ctx.drawImage(img, c.x, c.y, c.w, c.h);
        ctx.restore();
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(c.x, c.y, c.w, c.h, CARD_BORDER_RADIUS_PX);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#999999';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(c.x, c.y, c.w, c.h, CARD_BORDER_RADIUS_PX);
        ctx.fill();
        ctx.stroke();
      }
    }

    animId = requestAnimationFrame(tick);
  };

  animId = requestAnimationFrame(tick);

  const handleSkip = (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
    stop();
    onSkip?.();
  };

  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (graceTimer !== null) {
      window.clearTimeout(graceTimer);
      graceTimer = null;
    }
    window.removeEventListener('pointerdown', handleSkip, true);
    window.removeEventListener('keydown', handleSkip, true);
    cancelAnimationFrame(animId);
    canvas.remove();
  };

  graceTimer = window.setTimeout(() => {
    graceTimer = null;
    if (stopped) return;
    window.addEventListener('pointerdown', handleSkip, true);
    window.addEventListener('keydown', handleSkip, true);
  }, 150);

  return stop;
}
