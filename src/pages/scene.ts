// The night city behind Minute's pages, drawn in code so there is no picture to load.

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
interface Window { x: number; y: number; w: number; h: number; on: boolean; color: string }

export function drawScene(canvas: HTMLCanvasElement, horizon = 0.72) {
  const ctx = canvas.getContext('2d')!;
  let windows: Window[] = [];
  const paintWindow = (w: Window) => { ctx.fillStyle = w.on ? w.color : '#10131f'; ctx.fillRect(w.x, w.y, w.w, w.h); };

  const draw = () => {
    const width = canvas.clientWidth, height = canvas.clientHeight, ratio = Math.min(2, devicePixelRatio);
    if (!width || !height) return;
    canvas.width = width * ratio; canvas.height = height * ratio;
    ctx.scale(ratio, ratio);
    const random = seeded(41);
    const base = height * horizon, unit = Math.max(height, 260) / 100;

    const sky = ctx.createLinearGradient(0, 0, 0, base);
    for (const [at, color] of [[0, '#0b1030'], [0.4, '#2a2360'], [0.68, '#7a3a78'], [0.86, '#d9656a'], [1, '#ffb067']] as const) sky.addColorStop(at, color);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, width, height);
    for (let i = 0; i < width / 11; i++) { ctx.fillStyle = `rgb(255 255 255 / ${0.15 + random() * 0.55})`; const s = random() < 0.12 ? 2 : 1; ctx.fillRect(random() * width, random() * base * 0.5, s, s); }
    const sunX = width * 0.6, sunR = unit * 9;
    const glow = ctx.createRadialGradient(sunX, base - unit * 9, 0, sunX, base - unit * 9, unit * 52);
    glow.addColorStop(0, 'rgb(255 214 140 / .75)'); glow.addColorStop(1, 'rgb(255 160 110 / 0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, width, base);
    ctx.fillStyle = '#ffe3a8'; ctx.beginPath(); ctx.arc(sunX, base - unit * 10, sunR, 0, 7); ctx.fill();
    // Thin clouds crossing the sun
    for (let i = 0; i < 9; i++) { ctx.fillStyle = `rgb(74 38 92 / ${0.2 + random() * 0.3})`; ctx.beginPath(); ctx.ellipse(random() * width, base * (0.55 + random() * 0.32), unit * (14 + random() * 34), unit * (0.4 + random() * 0.9), 0, 0, 7); ctx.fill(); }

    // Three rows of buildings, nearest last
    windows = [];
    const rows: [string, number, number, number][] = [['#6b3566', 10, 26, 0], ['#352048', 14, 36, 0.1], ['#141326', 9, 30, 0.36]];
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
      haze.addColorStop(0, 'rgb(255 150 120 / 0)'); haze.addColorStop(1, `rgb(214 104 122 / ${[0.34, 0.16, 0][row]})`);
      ctx.fillStyle = haze; ctx.fillRect(0, foot - unit * 14, width, unit * 20);
    });
  };

  new ResizeObserver(draw).observe(canvas);
  // Somebody in the city turns a light on or off now and then.
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) setInterval(() => {
    const w = windows[Math.floor(Math.random() * windows.length)];
    if (w && !document.hidden) { w.on = !w.on; paintWindow(w); }
  }, 700);
}
