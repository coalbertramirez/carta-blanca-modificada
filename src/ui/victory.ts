export function startVictoryCascade(): () => void {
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
  const suits = ['♠', '♥', '♣', '♦'];
  const colors = ['#111', '#d62418', '#111', '#d62418'];

  interface BouncingCard {
    x: number;
    y: number;
    vx: number;
    vy: number;
    suit: string;
    color: string;
    rank: string;
  }

  const ranks = ['K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2', 'A'];
  let spawnIdx = 0;
  const active: BouncingCard[] = [];

  const spawnNext = () => {
    if (spawnIdx >= 52) return;
    const suitIdx = spawnIdx % 4;
    const rankIdx = Math.floor(spawnIdx / 4);
    const startX = canvas.width * 0.55 + suitIdx * 95;
    active.push({
      x: Math.min(startX, canvas.width - 90),
      y: 60,
      vx: (Math.random() > 0.5 ? 1 : -1) * (3 + Math.random() * 4),
      vy: -2 - Math.random() * 3,
      suit: suits[suitIdx],
      color: colors[suitIdx],
      rank: ranks[rankIdx]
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
      c.vy += 0.45; // gravity

      if (c.y + 112 > canvas.height) {
        c.y = canvas.height - 112;
        c.vy = -c.vy * 0.82;
      }

      // Draw card trail (classic Windows Solitaire/FreeCell bounce effect)
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#999999';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(c.x, c.y, 80, 112, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = c.color;
      ctx.font = 'bold 16px Segoe UI, Arial, sans-serif';
      ctx.fillText(c.rank, c.x + 8, c.y + 20);
      ctx.font = '18px Segoe UI, Arial, sans-serif';
      ctx.fillText(c.suit, c.x + 8, c.y + 40);
      ctx.font = '32px Segoe UI, Arial, sans-serif';
      ctx.fillText(c.suit, c.x + 28, c.y + 68);
    }

    animId = requestAnimationFrame(tick);
  };

  animId = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(animId);
    canvas.remove();
  };
}
