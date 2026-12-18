import React, { useEffect, useRef } from 'react';

interface WinterBackdropProps {
  enabled?: boolean;
  theme?: 'dark' | 'light';
}

interface Snowflake {
  x: number;
  y: number;
  vx: number;
  radius: number;
  speedY: number;
  driftAmp: number;
  driftFreq: number;
  phase: number;
  alpha: number;
  tint: string;
  isCrystal: boolean;
  rotation: number;
  spin: number;
}

interface TwinkleStar {
  x: number;
  y: number;
  radius: number;
  phase: number;
  speed: number;
}

const FLAKES_COUNT = 105;
const STARS_COUNT = 42;

const DARK_TINTS = ['255, 255, 255', '209, 250, 229', '167, 243, 208', '110, 231, 183'];
const LIGHT_TINTS = ['16, 185, 129', '5, 150, 105', '148, 163, 184', '52, 211, 153'];

function drawCrystalFlake(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  rotation: number,
  alpha: number,
  tint: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.strokeStyle = `rgba(${tint}, ${alpha})`;
  ctx.lineWidth = Math.max(0.85, radius * 0.22);
  ctx.lineCap = 'round';

  for (let arm = 0; arm < 6; arm++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -radius);
    ctx.moveTo(0, -radius * 0.55);
    ctx.lineTo(-radius * 0.28, -radius * 0.78);
    ctx.moveTo(0, -radius * 0.55);
    ctx.lineTo(radius * 0.28, -radius * 0.78);
    ctx.stroke();
  }
  ctx.restore();
}

export const WinterBackdrop: React.FC<WinterBackdropProps> = ({
  enabled = true,
  theme = 'dark',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !enabled) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isLight = theme === 'light';
    const tints = isLight ? LIGHT_TINTS : DARK_TINTS;
    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const pointer = { x: -9999, y: -9999, active: false };

    const makeFlake = (randomY = true): Snowflake => {
      const depth = Math.random();
      const isCrystal = depth > 0.78;
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -18,
        vx: 0,
        radius: isCrystal ? 4.2 + Math.random() * 3.8 : 0.9 + depth * 2.5,
        speedY: 0.4 + depth * 1.25,
        driftAmp: 0.3 + depth * 0.7,
        driftFreq: 0.006 + Math.random() * 0.01,
        phase: Math.random() * Math.PI * 2,
        alpha: isLight
          ? isCrystal
            ? 0.28 + Math.random() * 0.22
            : 0.14 + depth * 0.24
          : isCrystal
          ? 0.45 + Math.random() * 0.4
          : 0.2 + depth * 0.58,
        tint: tints[Math.floor(Math.random() * tints.length)],
        isCrystal,
        rotation: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.016,
      };
    };

    const flakes: Snowflake[] = Array.from({ length: FLAKES_COUNT }, () => makeFlake(true));
    const stars: TwinkleStar[] = Array.from({ length: STARS_COUNT }, () => ({
      x: Math.random() * width,
      y: Math.random() * (height * 0.65),
      radius: 0.6 + Math.random() * 1.1,
      phase: Math.random() * Math.PI * 2,
      speed: 0.015 + Math.random() * 0.025,
    }));

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
      stars.forEach((s) => {
        s.x = Math.random() * width;
        s.y = Math.random() * (height * 0.65);
      });
    };

    const handleMouseMove = (e: MouseEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };

    const handleMouseLeave = () => {
      pointer.active = false;
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mouseleave', handleMouseLeave);

    let rafId = 0;
    let tick = 0;

    const drawAurora = (t: number) => {
      const bands = [
        {
          yBase: height * 0.06,
          amp: 24,
          speed: 0.008,
          color: '16, 185, 129',
          alpha: isLight ? 0.06 : 0.1,
          spread: 170,
        },
        {
          yBase: height * 0.11,
          amp: 30,
          speed: 0.006,
          color: '52, 211, 153',
          alpha: isLight ? 0.045 : 0.08,
          spread: 195,
        },
        {
          yBase: height * 0.08,
          amp: 20,
          speed: 0.01,
          color: '34, 197, 94',
          alpha: isLight ? 0.035 : 0.06,
          spread: 145,
        },
      ];

      for (let b = 0; b < bands.length; b++) {
        const band = bands[b];
        const centerX = width * (0.35 + b * 0.18 + Math.sin(t * band.speed) * 0.14);
        const centerY = band.yBase + Math.cos(t * band.speed * 1.3 + b) * band.amp;
        const grad = ctx.createRadialGradient(centerX, centerY, 10, centerX, centerY, width * 0.45);
        grad.addColorStop(0, `rgba(${band.color}, ${band.alpha})`);
        grad.addColorStop(0.55, `rgba(${band.color}, ${band.alpha * 0.4})`);
        grad.addColorStop(1, isLight ? 'rgba(255, 255, 255, 0)' : 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, Math.min(height, centerY + band.spread * 2));
      }
    };

    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height);
      tick += 1;

      drawAurora(tick);

      if (!isLight) {
        for (const s of stars) {
          const twinkle = prefersReducedMotion
            ? 0.45
            : 0.15 + 0.55 * (0.5 + 0.5 * Math.sin(tick * s.speed + s.phase));
          ctx.fillStyle = `rgba(167, 243, 208, ${twinkle})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];

        if (!prefersReducedMotion) {
          if (pointer.active) {
            const dx = f.x - pointer.x;
            const dy = f.y - pointer.y;
            const distSq = dx * dx + dy * dy;
            const influence = 130;
            if (distSq < influence * influence && distSq > 1) {
              const dist = Math.sqrt(distSq);
              const force = (1 - dist / influence) * 0.55;
              f.vx += (dx / dist) * force;
            }
          }

          f.vx *= 0.94;
          f.y += f.speedY;
          f.x += Math.sin(tick * f.driftFreq + f.phase) * f.driftAmp + f.vx;
          f.rotation += f.spin;

          if (f.y > height + 20) {
            flakes[i] = makeFlake(false);
          }
          if (f.x > width + 20) f.x = -20;
          if (f.x < -20) f.x = width + 20;
        }

        if (f.isCrystal) {
          drawCrystalFlake(ctx, f.x, f.y, f.radius, f.rotation, f.alpha, f.tint);
        } else {
          const glow = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius * 2.5);
          glow.addColorStop(0, `rgba(${f.tint}, ${f.alpha})`);
          glow.addColorStop(0.45, `rgba(${f.tint}, ${f.alpha * 0.55})`);
          glow.addColorStop(1, `rgba(${f.tint}, 0)`);
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.radius * 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseleave', handleMouseLeave);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [enabled, theme]);

  if (!enabled) return null;

  return <canvas ref={canvasRef} className="winter-canvas" aria-hidden="true" />;
};
