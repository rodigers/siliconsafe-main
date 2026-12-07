'use client';

import React, { useEffect, useRef, useState } from 'react';

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Fade + rise on first intersection. `index` staggers siblings by --stagger (60ms) steps.
 * Under prefers-reduced-motion the element is revealed immediately with no transition.
 */
export function Reveal({
  children,
  index = 0,
  as: Tag = 'div',
  className = '',
  rise,
  style,
}: {
  children: React.ReactNode;
  index?: number;
  as?: React.ElementType;
  className?: string;
  rise?: number;
  style?: React.CSSProperties;
}) {
  const ref = useRef<HTMLElement | null>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      setShown(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -6% 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <Tag
      ref={ref}
      className={`reveal ${shown ? 'is-in' : ''} ${className}`}
      style={
        {
          '--i': Math.min(index, 8),
          ...(rise !== undefined ? { '--rise': `${rise}px` } : null),
          ...style,
        } as React.CSSProperties
      }
    >
      {children}
    </Tag>
  );
}

/**
 * Counts from 0 (or `from`) to `to` once visible. Renders the final value on the server and
 * for reduced-motion users, so figures are never wrong without JS.
 */
export function CountUp({
  to,
  from = 0,
  duration = 1400,
  decimals = 0,
  prefix = '',
  suffix = '',
  className = '',
  trigger = 'view',
}: {
  to: number;
  from?: number;
  duration?: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
  /** 'view' animates on first intersection; 'change' animates whenever `to` changes. */
  trigger?: 'view' | 'change';
}) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [value, setValue] = useState(to);
  const current = useRef(to);
  const started = useRef(false);

  const run = (target: number, start: number) => {
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min((now - t0) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 4);
      const v = start + (target - start) * eased;
      current.current = v;
      setValue(v);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  };

  useEffect(() => {
    if (prefersReducedMotion()) {
      setValue(to);
      current.current = to;
      return;
    }
    if (trigger === 'change') {
      if (!started.current) {
        started.current = true;
        return;
      }
      return run(to, current.current);
    }
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    let cancel: (() => void) | undefined;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !started.current) {
          started.current = true;
          setValue(from);
          cancel = run(to, from);
          io.disconnect();
        }
      },
      { threshold: 0.4 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancel?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [to, from, duration, trigger]);

  const text = value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return (
    <span ref={ref} className={`num ${className}`}>
      {prefix}
      {text}
      {suffix}
    </span>
  );
}
