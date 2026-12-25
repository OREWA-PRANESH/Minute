// The night city behind Minute's pages, drawn in code so there is no picture to load.

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
interface Window { x: number; y: number; w: number; h: number; on: boolean; color: string }

/** The colours of one shot: the sky from top to bottom, the sun or moon, its glow, and three rows of buildings. */
export interface Look { seed: number; sky: string[]; disc: string; glow: string; discAt: [number, number]; haze: string; rows: [string, string, string] }
export const SUNSET: Look = { seed: 41, sky: ['#0b1030', '#2a2360', '#7a3a78', '#d9656a', '#ffb067'], disc: '#ffe3a8', glow: '255 200 130', discAt: [0.6, 10], haze: '214 104 122', rows: ['#6b3566', '#352048', '#141326'] };
export const NIGHT: Look = { seed: 977, sky: ['#050d24', '#0c2447', '#155069', '#2f8a8c', '#8fd3b6'], disc: '#eafff4', glow: '170 240 220', discAt: [0.74, 40], haze: '70 160 160', rows: ['#1d5566', '#12324a', '#0a1526'] };
export const DAWN: Look = { seed: 5077, sky: ['#3b2a78', '#7b4fb0', '#d277b8', '#ff9fa0', '#ffe0a0'], disc: '#fff6d8', glow: '255 226 180', discAt: [0.42, 16], haze: '255 160 170', rows: ['#a0579c', '#5b3480', '#22163f'] };

/** Draws the city and keeps it fitted. Call the result to draw another look on the same canvas. */
export function drawScene(canvas: HTMLCanvasElement, horizon = 0.72, look = SUNSET) {
  const ctx = canvas.getContext('2d')!;
  let windows: Window[] = [];
  const paintWindow = (w: Window) => { ctx.fillStyle = w.on ? w.color : '#10131f'; ctx.fillRect(w.x, w.y, w.w, w.h); };

  const draw = () => {
    const width = canvas.clientWidth, height = canvas.clientHeight, ratio = Math.min(2, devicePixelRatio);
    if (!width || !height) return;
    canvas.width = width * ratio; canvas.height = height * ratio;
    ctx.scale(ratio, ratio);
    const random = seeded(look.seed);
    const base = height * horizon, unit = Math.max(height, 260) / 100;

    const sky = ctx.createLinearGradient(0, 0, 0, base);
    look.sky.forEach((color, i) => sky.addColorStop([0, 0.4, 0.68, 0.86, 1][i], color));
    ctx.fillStyle = sky; ctx.fillRect(0, 0, width, height);
    for (let i = 0; i < width / 11; i++) { ctx.fillStyle = `rgb(255 255 255 / ${0.15 + random() * 0.55})`; const s = random() < 0.12 ? 2 : 1; ctx.fillRect(random() * width, random() * base * 0.5, s, s); }
    const sunX = width * look.discAt[0], sunY = base - unit * look.discAt[1], sunR = unit * 9;
    const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, unit * 52);
    glow.addColorStop(0, `rgb(${look.glow} / .75)`); glow.addColorStop(1, `rgb(${look.glow} / 0)`);
    ctx.fillStyle = glow; ctx.fillRect(0, 0, width, base);
    ctx.fillStyle = look.disc; ctx.beginPath(); ctx.arc(sunX, sunY, sunR, 0, 7); ctx.fill();
    // Thin clouds crossing the sun
    for (let i = 0; i < 9; i++) { ctx.fillStyle = `rgb(74 38 92 / ${0.2 + random() * 0.3})`; ctx.beginPath(); ctx.ellipse(random() * width, base * (0.55 + random() * 0.32), unit * (14 + random() * 34), unit * (0.4 + random() * 0.9), 0, 0, 7); ctx.fill(); }

    // Three rows of buildings, nearest last
    windows = [];
    const rows: [string, number, number, number][] = [[look.rows[0], 10, 26, 0], [look.rows[1], 14, 36, 0.1], [look.rows[2], 9, 30, 0.36]];
    rows.forEach(([color, low, high, lit], row) => {
      const foot = base + unit * row * 5;
      let x = -unit * 4;
      while (x < width) {
        const w = unit * (7 + random() * 12), h = unit * (low + random() ** 1.6 * (high - low));
        ctx.fillStyle = color;
        ctx.fillRect(x, foot - h, w + 1, height);
        const roof = random();
        if (roof < 0.3) ctx.fillRect(x + w * 0.45, foot - h - unit * 5, unit * 0.4, unit * 5);
        else if (roof < 0.55) ctx.fillRect(x + w * 0.2, foot - h - unit * 2, w * 0.35, unit * 2);
        if (lit) for (let wy = foot - h + unit * 2; wy < height - unit * 2; wy += unit * 2.7) for (let wx = x + unit * 1.2; wx < x + w - unit * 1.8; wx += unit * 2.2) {
          const on = random() < lit;
          if (!on && row < 2) continue;
          const win = { x: wx, y: wy, w: unit * 1.05, h: unit * 1.45, on, color: ['#ffd84a', '#ffbe63', '#fff0b8', '#8fd0e8'][Math.floor(random() ** 1.5 * 4)] };
          if (row === 2) windows.push(win);
          paintWindow(win);
        }
        x += w + (random() < 0.3 ? unit * 1.5 : 0);
      }
      const haze = ctx.createLinearGradient(0, foot - unit * 14, 0, foot + unit * 6);
      haze.addColorStop(0, `rgb(${look.haze} / 0)`); haze.addColorStop(1, `rgb(${look.haze} / ${[0.34, 0.16, 0][row]})`);
      ctx.fillStyle = haze; ctx.fillRect(0, foot - unit * 14, width, unit * 20);
    });
  };

  new ResizeObserver(draw).observe(canvas);
  // Somebody in the city turns a light on or off now and then.
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) setInterval(() => {
    const w = windows[Math.floor(Math.random() * windows.length)];
    if (w && !document.hidden) { w.on = !w.on; paintWindow(w); }
  }, 700);
  return (next: Look) => { look = next; draw(); };
}
