"use client";

import { type RefObject, useEffect, useRef } from "react";

const COLORS = {
  emerald: "#34D399",
  mint: "#6EE7B7",
  pale: "#A7F3D0",
} as const;

const LERP = 0.11;
const SETTLE_MS = 100;
const EPSILON = 0.002;

type Props = {
  className?: string;
  emphasis?: "preview" | "balanced";
  /** Hero section — pointer events attach here (background stays non-interactive). */
  eventTargetRef: RefObject<HTMLElement | null>;
};

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

export default function CursorAuroraBackground({
  className = "",
  emphasis = "preview",
  eventTargetRef,
}: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);
  const lastMoveRef = useRef(0);

  const targetRef = useRef({ x: 0.68, y: 0.42 });
  const smoothRef = useRef({ x: 0.68, y: 0.42 });
  const wavePhaseRef = useRef(0);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const eventTarget = eventTargetRef.current;
    if (!root || !canvas || !eventTarget) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

    if (reducedMotion || !finePointer) {
      return;
    }

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;

    const resize = () => {
      const rect = root.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawWaves = (sx: number, sy: number) => {
      const previewBias = emphasis === "preview" ? 1 : 0.75;
      const rows = 4;
      const baseAmp = height * 0.028;

      for (let i = 0; i < rows; i += 1) {
        const rowY = height * (0.22 + i * 0.16) + sy * height * 0.04;
        const amp = baseAmp * (0.85 + i * 0.12) * (1 + sx * 0.35 * previewBias);
        const phase = wavePhaseRef.current + sx * Math.PI * 0.85 + i * 0.7;

        ctx.beginPath();
        const steps = Math.max(24, Math.floor(width / 28));
        for (let s = 0; s <= steps; s += 1) {
          const t = s / steps;
          const x = t * width;
          const nx = t - 0.5;
          const curve =
            Math.sin(t * Math.PI * 2 + phase) * amp +
            Math.sin(t * Math.PI * 4 + phase * 0.6) * amp * 0.35;
          const cursorLift = Math.exp(-((t - sx) ** 2) / 0.08) * sy * amp * 0.9;
          const y = rowY + curve + cursorLift;

          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }

        const rightWeight = lerp(0.55, 1.15, sx) * previewBias;
        const readDamp = sx < 0.35 ? 0.55 : 1;
        const alpha = (0.1 + i * 0.035) * rightWeight * readDamp;

        ctx.strokeStyle = i % 2 === 0 ? COLORS.mint : COLORS.emerald;
        ctx.globalAlpha = Math.min(0.32, alpha);
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    };

    const drawGlow = (sx: number, sy: number) => {
      const gx = sx * width;
      const gy = sy * height;
      const radius = Math.max(width, height) * (emphasis === "preview" ? 0.42 : 0.36);

      const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, radius);
      const boost = emphasis === "preview" && sx > 0.45 ? 1.25 : 0.85;
      g.addColorStop(0, `rgba(52, 211, 153, ${0.14 * boost})`);
      g.addColorStop(0.35, `rgba(110, 231, 183, ${0.08 * boost})`);
      g.addColorStop(0.7, `rgba(167, 243, 208, ${0.04 * boost})`);
      g.addColorStop(1, "rgba(248, 252, 250, 0)");

      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);

      if (emphasis === "preview") {
        const g2 = ctx.createRadialGradient(width * 0.72, height * 0.48, 0, width * 0.72, height * 0.48, width * 0.55);
        g2.addColorStop(0, "rgba(110, 231, 183, 0.1)");
        g2.addColorStop(0.5, "rgba(167, 243, 208, 0.05)");
        g2.addColorStop(1, "rgba(248, 252, 250, 0)");
        ctx.fillStyle = g2;
        ctx.fillRect(0, 0, width, height);
      }
    };

    const paint = () => {
      ctx.clearRect(0, 0, width, height);
      const { x: sx, y: sy } = smoothRef.current;
      drawGlow(sx, sy);
      drawWaves(sx, sy);
    };

    const tick = () => {
      const target = targetRef.current;
      const smooth = smoothRef.current;
      smooth.x = lerp(smooth.x, target.x, LERP);
      smooth.y = lerp(smooth.y, target.y, LERP);
      wavePhaseRef.current = lerp(wavePhaseRef.current, target.x * Math.PI, 0.08);

      paint();

      const dx = Math.abs(smooth.x - target.x);
      const dy = Math.abs(smooth.y - target.y);
      const settling = dx > EPSILON || dy > EPSILON;
      const recentlyMoved = performance.now() - lastMoveRef.current < SETTLE_MS;

      if (settling || recentlyMoved) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = 0;
      }
    };

    const scheduleTick = () => {
      if (!rafRef.current) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    const setTargetFromEvent = (clientX: number, clientY: number) => {
      const rect = eventTarget.getBoundingClientRect();
      const x = (clientX - rect.left) / rect.width;
      const y = (clientY - rect.top) / rect.height;
      targetRef.current = {
        x: Math.min(1, Math.max(0, x)),
        y: Math.min(1, Math.max(0, y)),
      };
      lastMoveRef.current = performance.now();
      scheduleTick();
    };

    const onPointerMove = (e: PointerEvent) => {
      setTargetFromEvent(e.clientX, e.clientY);
    };

    const onPointerLeave = () => {
      targetRef.current = { x: 0.68, y: 0.42 };
      lastMoveRef.current = performance.now();
      scheduleTick();
    };

    resize();
    paint();

    const ro = new ResizeObserver(() => {
      resize();
      paint();
    });
    ro.observe(root);

    eventTarget.addEventListener("pointermove", onPointerMove, { passive: true });
    eventTarget.addEventListener("pointerleave", onPointerLeave, { passive: true });

    return () => {
      eventTarget.removeEventListener("pointermove", onPointerMove);
      eventTarget.removeEventListener("pointerleave", onPointerLeave);
      ro.disconnect();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [emphasis, eventTargetRef]);

  const staticCss =
    "bg-[#F8FCFA] bg-[linear-gradient(160deg,#F8FCFA_0%,#F0FDF7_42%,#F8FCFA_100%)] bg-[radial-gradient(ellipse_85%_65%_at_72%_38%,rgba(167,243,208,0.38),transparent_68%)]";

  return (
    <div
      ref={rootRef}
      aria-hidden
      className={`pointer-events-none overflow-hidden ${staticCss} ${className}`}
    >
      <div
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(248,252,250,0.92)_0%,rgba(248,252,250,0.35)_38%,rgba(248,252,250,0.08)_72%,transparent_100%)]"
      />
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full max-w-full" />
    </div>
  );
}