/**
 * A small canvas confetti burst in the brand colours (acid, crimson, amber, blue, off-white) with a few honey drops. About 3 KB, no dependency.
 * The canvas is a fixed overlay with pointer-events none (it never takes a click and never moves the layout); particles are drawn from the given point,
 * fly up and out, then fall off the bottom of the screen within about 2.5 seconds. The animation frame, the canvas and the resize listener are removed
 * when it ends and by stop() (called when the visitor leaves the page).
 */
export type ConfettiRun = { stop: () => void };

const COLOURS = ["#DAFC69", "#B8143E", "#F5B400", "#4DA3FF", "#F2EFE8"];
type P = { x: number; y: number; vx: number; vy: number; w: number; h: number; rot: number; vr: number; c: string; shape: "rect" | "dot" | "drop"; tilt: number };

export function confettiBurst(origin: { x: number; y: number }, opts: { count?: number; drops?: number } = {}): ConfettiRun {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.setAttribute("data-confetti", "1");
  Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100%", height: "100%", pointerEvents: "none", zIndex: "70" });
  const ctx = canvas.getContext("2d");
  if (!ctx) return { stop() {} };
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let W = 0;
  let H = 0;
  const size = () => {
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  size();
  window.addEventListener("resize", size);
  document.body.appendChild(canvas);

  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  const total = (opts.count ?? 110) + (opts.drops ?? 14);
  const ps: P[] = Array.from({ length: total }, (_, i) => {
    const drop = i >= (opts.count ?? 110);
    const ang = rnd(-165, -15) * (Math.PI / 180); // up and out, in a fan
    const sp = rnd(drop ? 380 : 420, drop ? 760 : 1050);
    return {
      x: origin.x,
      y: origin.y,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp,
      w: drop ? rnd(9, 13) : rnd(6, 11),
      h: drop ? rnd(13, 18) : rnd(8, 15),
      rot: rnd(0, Math.PI * 2),
      vr: rnd(-9, 9),
      c: drop ? "#F5B400" : COLOURS[i % COLOURS.length],
      shape: drop ? "drop" : Math.random() < 0.25 ? "dot" : "rect",
      tilt: rnd(0, Math.PI * 2),
    };
  });

  let raf = 0;
  let last = performance.now();
  const t0 = last;
  let done = false;
  const stop = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", size);
    canvas.remove();
  };

  const G = 1500; // px/s^2
  const frame = (now: number) => {
    if (done) return;
    const dt = Math.min(0.034, (now - last) / 1000);
    last = now;
    const age = (now - t0) / 1000;
    ctx.clearRect(0, 0, W, H);
    let alive = 0;
    for (const p of ps) {
      p.vy += G * dt;
      p.vx *= 1 - 1.1 * dt; // air drag keeps the fan tight
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      p.tilt += 6 * dt;
      if (p.y > H + 40 || p.x < -60 || p.x > W + 60) continue;
      alive++;
      ctx.save();
      ctx.globalAlpha = age > 2.2 ? Math.max(0, 1 - (age - 2.2) / 0.5) : 1;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.c;
      if (p.shape === "rect") {
        ctx.scale(1, Math.abs(Math.cos(p.tilt)) * 0.8 + 0.2); // a flutter: the piece turns edge-on
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      } else if (p.shape === "dot") {
        ctx.beginPath();
        ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // a honey drop: round at the bottom, pointed at the top
        ctx.beginPath();
        ctx.moveTo(0, -p.h / 2);
        ctx.bezierCurveTo(p.w * 0.7, -p.h * 0.05, p.w * 0.7, p.h / 2, 0, p.h / 2);
        ctx.bezierCurveTo(-p.w * 0.7, p.h / 2, -p.w * 0.7, -p.h * 0.05, 0, -p.h / 2);
        ctx.fill();
      }
      ctx.restore();
    }
    if (alive === 0 || age > 3.2) stop();
    else raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return { stop };
}
