'use client';

import { useEffect, useRef } from 'react';

interface Star {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  depth: number;
  color: string;
  twinkleSpeed: number;
  twinklePhase: number;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

const STAR_COLORS = ['#dfe6ff', '#f1f4ff', '#ffffff', '#fffaf2', '#ffeedd'] as const;
const COLOR_WEIGHTS = [0.15, 0.25, 0.4, 0.13, 0.07] as const;
const DENSITY = 1 / 7000;
const PARALLAX_PX = 10;
const CURSOR_RADIUS = 120;

function pickColor(): string {
  let roll = Math.random();
  for (let index = 0; index < STAR_COLORS.length; index += 1) {
    roll -= COLOR_WEIGHTS[index] ?? 0;
    if (roll <= 0) return STAR_COLORS[index] ?? '#ffffff';
  }
  return '#ffffff';
}

function createStars(width: number, height: number): Star[] {
  const count = Math.round(width * height * DENSITY);
  return Array.from({ length: count }, () => {
    const magnitude = Math.pow(Math.random(), 5);

    return {
      x: Math.random() * width,
      y: Math.random() * height,
      radius: 0.3 + magnitude * 0.9,
      alpha: 0.12 + magnitude * 0.7,
      depth: 0.2 + Math.random() * 0.8,
      color: pickColor(),
      twinkleSpeed: 0.3 + Math.random() * 0.9,
      twinklePhase: Math.random() * Math.PI * 2,
    };
  });
}

function drawStar(
  context: CanvasRenderingContext2D,
  star: Star,
  x: number,
  y: number,
  alpha: number,
) {
  context.globalAlpha = alpha;
  context.fillStyle = star.color;
  context.beginPath();
  context.arc(x, y, star.radius, 0, Math.PI * 2);
  context.fill();
}

export function HeroStarfield({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let stars: Star[] = [];
    let shooting: ShootingStar | null = null;
    let nextShootingAt = performance.now() + 9000;
    let frame = 0;
    let visible = true;
    const pointer = { x: 0, y: 0, tx: 0, ty: 0, cx: -9999, cy: -9999 };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      stars = createStars(width, height);
      if (reduceMotion) render(0);
    };

    const render = (time: number) => {
      context.clearRect(0, 0, width, height);
      pointer.x += (pointer.tx - pointer.x) * 0.05;
      pointer.y += (pointer.ty - pointer.y) * 0.05;

      for (const star of stars) {
        const x = star.x - pointer.x * star.depth * PARALLAX_PX;
        const y = star.y - pointer.y * star.depth * PARALLAX_PX;
        const seconds = time / 1000;
        const twinkle = reduceMotion
          ? 1
          : 0.85 +
            0.1 * Math.sin(seconds * star.twinkleSpeed + star.twinklePhase) +
            0.05 * Math.sin(seconds * star.twinkleSpeed * 2.3 + star.twinklePhase * 1.7);
        const distance = Math.hypot(x - pointer.cx, y - pointer.cy);
        const boost = distance < CURSOR_RADIUS ? 1 + (1 - distance / CURSOR_RADIUS) * 0.35 : 1;
        drawStar(context, star, x, y, Math.min(1, star.alpha * twinkle * boost));
      }

      if (!reduceMotion) {
        if (!shooting && time > nextShootingAt) {
          const angle = Math.PI * (0.78 + Math.random() * 0.08);
          const speed = 9 + Math.random() * 5;
          shooting = {
            x: width * (0.35 + Math.random() * 0.6),
            y: height * Math.random() * 0.35,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 1,
          };
          nextShootingAt = time + 18000 + Math.random() * 17000;
        }

        if (shooting) {
          const tailX = shooting.x - shooting.vx * 6;
          const tailY = shooting.y - shooting.vy * 6;
          const trail = context.createLinearGradient(shooting.x, shooting.y, tailX, tailY);
          trail.addColorStop(0, 'rgba(255,255,255,0.6)');
          trail.addColorStop(1, 'rgba(255,255,255,0)');
          context.globalAlpha = shooting.life;
          context.strokeStyle = trail;
          context.lineWidth = 0.8;
          context.lineCap = 'round';
          context.beginPath();
          context.moveTo(shooting.x, shooting.y);
          context.lineTo(tailX, tailY);
          context.stroke();
          shooting.x += shooting.vx;
          shooting.y += shooting.vy;
          shooting.life -= 0.018;
          if (shooting.life <= 0) shooting = null;
        }
      }

      context.globalAlpha = 1;
    };

    const loop = (time: number) => {
      render(time);
      if (visible) frame = requestAnimationFrame(loop);
    };

    const onPointerMove = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.cx = event.clientX - rect.left;
      pointer.cy = event.clientY - rect.top;
      pointer.tx = (pointer.cx / rect.width - 0.5) * 2;
      pointer.ty = (pointer.cy / rect.height - 0.5) * 2;
    };
    const onPointerLeave = () => {
      pointer.cx = -9999;
      pointer.cy = -9999;
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    resize();

    if (reduceMotion) {
      return () => resizeObserver.disconnect();
    }

    const visibilityObserver = new IntersectionObserver(([entry]) => {
      const nowVisible = entry?.isIntersecting ?? false;
      if (nowVisible && !visible) frame = requestAnimationFrame(loop);
      visible = nowVisible;
    });
    visibilityObserver.observe(canvas);

    window.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerleave', onPointerLeave);
    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      visibilityObserver.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" className={className} />;
}
