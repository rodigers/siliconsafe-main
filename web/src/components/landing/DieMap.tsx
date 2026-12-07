'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { extractSchematicGraph } from '@circuits/index';
import type { Bit, CompiledCircuit, SchematicNode } from '@circuits/index';

/**
 * DieMap draws the real compiled netlist as a die: every gate is placed by logic depth,
 * every wire is coloured by the live signal it carries. Changing `runKey` replays the
 * evaluation as a wavefront from inputs to outputs so the causality is visible.
 */

interface Props {
  circuit: CompiledCircuit;
  signals: readonly Bit[];
  runKey: string | number;
  showLabels?: boolean;
  duration?: number;
  className?: string;
}

interface Placed {
  node: SchematicNode;
  x: number;
  y: number;
  rank: number;
}

interface Layout {
  placed: Placed[];
  bySignal: Map<number, Placed>;
  maxRank: number;
  xs: number[];
  w: number;
  h: number;
  padL: number;
  padR: number;
}

const OUTPUT_COPY: Record<string, string> = {
  allowExec: 'Release funds',
  errDelegateCallBlocked: 'DELEGATECALL blocked',
  errCapOrWhitelistViolation: 'Cap or whitelist breach',
  errQuorumNotMet: 'Quorum missing',
  errVaultFrozen: 'Vault frozen',
};

function inputGroup(label: string): string {
  if (label.startsWith('txAmount')) return 'Amount';
  if (label.startsWith('epochCap')) return 'Epoch cap';
  if (label.startsWith('signer')) return 'Signers';
  const map: Record<string, string> = {
    isDelegateCall: 'DELEGATECALL?',
    isWhitelisted: 'On whitelist?',
    require3of5: '3-of-5 mode',
    triggerFreeze: 'Freeze',
    resetEpochOrUnfreeze: 'Reset',
  };
  return map[label] ?? label;
}

function rgba(color: string, alpha: number): string {
  const c = color.trim();
  const m = /^#([0-9a-f]{6})$/i.exec(c);
  if (!m) return c;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function buildLayout(
  nodes: SchematicNode[],
  w: number,
  h: number,
  padL: number,
  padR: number,
  padT: number,
  padB: number
): Layout {
  const byLayer = new Map<number, SchematicNode[]>();
  for (const n of nodes) {
    const a = byLayer.get(n.layer);
    if (a) a.push(n);
    else byLayer.set(n.layer, [n]);
  }
  const keys = [...byLayer.keys()].sort((a, b) => a - b);
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const placed: Placed[] = [];
  const bySignal = new Map<number, Placed>();
  const xs: number[] = [];

  keys.forEach((k, rank) => {
    const col = [...(byLayer.get(k) ?? [])];
    const isOutputCol = col.every((n) => n.kind === 'OUTPUT');
    const isInputCol = col.every((n) => n.kind === 'INPUT');
    if (!isOutputCol && !isInputCol) {
      const bary = (n: SchematicNode) => {
        let sum = 0;
        let cnt = 0;
        for (const s of n.inputs) {
          const src = bySignal.get(s);
          if (src) {
            sum += src.y;
            cnt += 1;
          }
        }
        return cnt ? sum / cnt : h / 2;
      };
      col.sort((a, b) => bary(a) - bary(b));
    }
    const x = padL + (keys.length > 1 ? rank / (keys.length - 1) : 0) * innerW;
    xs.push(x);
    const top = isOutputCol ? padT + innerH * 0.22 : padT;
    const span = isOutputCol ? innerH * 0.56 : innerH;
    col.forEach((node, i) => {
      const y = top + ((i + 0.5) / col.length) * span;
      const p: Placed = { node, x, y, rank };
      placed.push(p);
      if (node.kind !== 'OUTPUT') bySignal.set(node.signalIndex, p);
    });
  });

  return { placed, bySignal, maxRank: keys.length - 1, xs, w, h, padL, padR };
}

export function DieMap({ circuit, signals, runKey, showLabels = true, duration = 1500, className }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const layoutRef = useRef<Layout | null>(null);
  const signalsRef = useRef<readonly Bit[]>(signals);
  const progressRef = useRef<number>(Infinity);
  const rafRef = useRef<number>(0);
  const dprRef = useRef(1);

  const graph = useMemo(
    () =>
      extractSchematicGraph(
        circuit.netlist,
        circuit.nIn,
        circuit.nOut,
        circuit.inputLabels,
        circuit.outputLabels,
        circuit.latchLabels
      ),
    [circuit]
  );

  const draw = useRef((progress: number) => {
    void progress;
  });

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let colors = { signal: '#c6f24e', ink: '#edeff3', danger: '#ff6b57', muted: '#8993a5' };
    const readColors = () => {
      const cs = getComputedStyle(wrap);
      colors = {
        signal: cs.getPropertyValue('--signal').trim() || colors.signal,
        ink: cs.getPropertyValue('--ink').trim() || colors.ink,
        danger: cs.getPropertyValue('--danger').trim() || colors.danger,
        muted: cs.getPropertyValue('--ink-muted').trim() || colors.muted,
      };
    };

    const sansFamily = () => {
      const f = getComputedStyle(wrap).getPropertyValue('--font-sans').trim().replace(/['"]/g, '');
      return `'${f || 'Instrument Sans'}', system-ui, sans-serif`;
    };

    const measure = () => {
      const rect = wrap.getBoundingClientRect();
      const w = Math.max(320, Math.floor(rect.width));
      const h = Math.max(240, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      dprRef.current = dpr;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      const wide = w >= 900;
      const labelsOn = showLabels && w >= 760;
      layoutRef.current = buildLayout(
        graph.nodes,
        w,
        h,
        labelsOn ? (wide ? 168 : 132) : 28,
        labelsOn ? (wide ? 220 : 176) : 28,
        96,
        28
      );
      readColors();
    };

    draw.current = (progress: number) => {
      const lay = layoutRef.current;
      if (!lay) return;
      const dpr = dprRef.current;
      const sig = signalsRef.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, lay.w, lay.h);

      const curve = (a: Placed, b: Placed) => {
        const mx = a.x + (b.x - a.x) * 0.5;
        ctx.moveTo(a.x, a.y);
        ctx.bezierCurveTo(mx, a.y, mx, b.y, b.x, b.y);
      };

      // Idle forward wires (subtle architectural substrate)
      ctx.lineWidth = 0.75;
      ctx.strokeStyle = rgba(colors.ink, 0.05);
      ctx.beginPath();
      const litInternal: Array<[Placed, Placed]> = [];
      const litFeedback: Array<[Placed, Placed]> = [];
      const litOutput: Array<[Placed, Placed, boolean]> = [];
      for (const p of lay.placed) {
        for (const s of p.node.inputs) {
          const src = lay.bySignal.get(s);
          if (!src) continue;
          const evaluated = src.rank <= progress;
          const isFeedback = src.rank >= p.rank;
          if (evaluated && sig[src.node.signalIndex] === 1) {
            if (p.node.kind === 'OUTPUT') {
              litOutput.push([src, p, p.node.id === 100000]);
            } else if (isFeedback) {
              litFeedback.push([src, p]);
            } else {
              litInternal.push([src, p]);
            }
          } else if (!isFeedback) {
            curve(src, p);
          }
        }
      }
      ctx.stroke();

      // Feedback latch loops (kept quiet so they never clutter the schematic)
      if (litFeedback.length > 0) {
        ctx.lineWidth = 0.85;
        ctx.strokeStyle = rgba(colors.signal, 0.14);
        ctx.beginPath();
        for (const [a, b] of litFeedback) curve(a, b);
        ctx.stroke();
      }

      // Internal wires carrying a HIGH signal (calm, readable flow)
      ctx.lineWidth = 0.95;
      ctx.strokeStyle = rgba(colors.signal, 0.32);
      ctx.beginPath();
      for (const [a, b] of litInternal) curve(a, b);
      ctx.stroke();

      // Active output traces (crisp focal signal)
      for (const [a, b, isAllow] of litOutput) {
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = rgba(isAllow ? colors.signal : colors.danger, 0.88);
        ctx.beginPath();
        curve(a, b);
        ctx.stroke();
      }

      // Gates
      for (const p of lay.placed) {
        const n = p.node;
        const evaluated = p.rank <= progress;
        const val = sig[n.signalIndex];
        const high = evaluated && val === 1;
        if (n.kind === 'OUTPUT') {
          const isAllow = n.id === 100000;
          const col = isAllow ? colors.signal : colors.danger;
          ctx.fillStyle = high ? col : rgba(colors.ink, 0.22);
          ctx.fillRect(p.x - 5, p.y - 5, 10, 10);
          if (high) {
            ctx.strokeStyle = rgba(col, 0.45);
            ctx.lineWidth = 1;
            ctx.strokeRect(p.x - 9.5, p.y - 9.5, 19, 19);
          }
        } else if (n.kind === 'LATCH') {
          ctx.lineWidth = 1.1;
          ctx.strokeStyle = high ? rgba(colors.signal, 0.75) : rgba(colors.ink, 0.25);
          ctx.strokeRect(p.x - 3, p.y - 3, 6, 6);
          if (high) {
            ctx.fillStyle = colors.signal;
            ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
          }
        } else if (n.kind === 'INPUT') {
          ctx.fillStyle = high ? colors.signal : rgba(colors.ink, 0.3);
          ctx.fillRect(p.x - 2.5, p.y - 2.5, 5, 5);
        } else {
          ctx.fillStyle = high
            ? rgba(colors.signal, 0.55)
            : evaluated
              ? rgba(colors.ink, 0.16)
              : rgba(colors.ink, 0.08);
          ctx.fillRect(p.x - 1.25, p.y - 1.25, 2.5, 2.5);
        }
      }

      // Wavefront
      if (progress < lay.maxRank + 0.5 && progress >= 0) {
        const i = Math.min(lay.xs.length - 1, Math.max(0, Math.floor(progress)));
        const frac = progress - i;
        const x0 = lay.xs[i];
        const x1 = lay.xs[Math.min(lay.xs.length - 1, i + 1)];
        const x = x0 + (x1 - x0) * frac;
        const g = ctx.createLinearGradient(0, 0, 0, lay.h);
        g.addColorStop(0, rgba(colors.signal, 0));
        g.addColorStop(0.5, rgba(colors.signal, 0.9));
        g.addColorStop(1, rgba(colors.signal, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x - 0.75, 0, 1.5, lay.h);
      }

      // Labels
      if (showLabels && lay.padL > 100) {
        ctx.font = `500 13px ${sansFamily()}`;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'right';
        ctx.fillStyle = colors.muted;
        const groups = new Map<string, { sum: number; n: number }>();
        for (const p of lay.placed) {
          if (p.node.kind !== 'INPUT') continue;
          const g = inputGroup(p.node.label);
          const cur = groups.get(g) ?? { sum: 0, n: 0 };
          cur.sum += p.y;
          cur.n += 1;
          groups.set(g, cur);
        }
        groups.forEach((v, name) => ctx.fillText(name, lay.padL - 16, v.sum / v.n));

        ctx.textAlign = 'left';
        for (const p of lay.placed) {
          if (p.node.kind !== 'OUTPUT') continue;
          const evaluated = p.rank <= progress;
          const high = evaluated && sig[p.node.signalIndex] === 1;
          const isAllow = p.node.id === 100000;
          ctx.fillStyle = high ? (isAllow ? colors.signal : colors.danger) : colors.muted;
          ctx.font = `${high ? 600 : 500} 14px ${sansFamily()}`;
          ctx.fillText(OUTPUT_COPY[p.node.label] ?? p.node.label, p.x + 20, p.y);
        }
      }
    };

    const ensure = () => {
      if (!layoutRef.current) measure();
    };

    const run = () => {
      ensure();
      cancelAnimationFrame(rafRef.current);
      const lay = layoutRef.current;
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!lay || reduce) {
        progressRef.current = Infinity;
        draw.current(Infinity);
        return;
      }
      const target = lay.maxRank + 1.5;
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 2.2);
        progressRef.current = eased * target;
        if (t < 1) {
          draw.current(progressRef.current);
          rafRef.current = requestAnimationFrame(tick);
        } else {
          progressRef.current = Infinity;
          draw.current(Infinity);
        }
      };
      rafRef.current = requestAnimationFrame(tick);
    };

    signalsRef.current = signals;
    run();

    const ro = new ResizeObserver(() => {
      measure();
      draw.current(progressRef.current);
    });
    ro.observe(wrap);

    const onFonts = () => draw.current(progressRef.current);
    document.fonts?.ready.then(onFonts).catch(() => undefined);

    const mo = new MutationObserver(() => {
      readColors();
      draw.current(progressRef.current);
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });

    return () => {
      cancelAnimationFrame(rafRef.current);
      ro.disconnect();
      mo.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graph, runKey]);

  // Gate inspector: hover any gate to read its live value
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const lay = layoutRef.current;
    const tip = tipRef.current;
    const wrap = wrapRef.current;
    if (!lay || !tip || !wrap) return;
    const rect = wrap.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    let best: Placed | null = null;
    let bd = 100;
    for (const p of lay.placed) {
      const d = (p.x - mx) ** 2 + (p.y - my) ** 2;
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    if (!best) {
      tip.style.opacity = '0';
      return;
    }
    const v = signalsRef.current[best.node.signalIndex];
    const name =
      best.node.kind === 'NAND' ? `NAND gate ${best.node.label}` : best.node.kind === 'OUTPUT' ? OUTPUT_COPY[best.node.label] ?? best.node.label : best.node.label;
    tip.textContent = `${name} = ${v}`;
    tip.style.opacity = '1';
    tip.style.transform = `translate(${Math.min(best.x + 12, lay.w - 180)}px, ${best.y - 30}px)`;
  };

  return (
    <div
      ref={wrapRef}
      className={className}
      onPointerMove={onMove}
      onPointerLeave={() => {
        if (tipRef.current) tipRef.current.style.opacity = '0';
      }}
      role="img"
      aria-label={`Live evaluation of the ${circuit.name} netlist, ${circuit.gateCount} gates`}
      style={{ position: 'relative' }}
    >
      <canvas ref={canvasRef} className="block" />
      <div
        ref={tipRef}
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 px-2 py-1 text-[13px] font-medium bg-[var(--surface)] text-[var(--ink)] border border-[var(--border-strong)] whitespace-nowrap"
        style={{ opacity: 0, transition: 'opacity 120ms ease' }}
      />
    </div>
  );
}
