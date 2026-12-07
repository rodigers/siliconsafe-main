'use client';

import React, { useEffect, useRef, useState } from 'react';

/**
 * "Attack blocked" flow. An injected DELEGATECALL runs into the pinned circuit and stops;
 * the legitimate transfer passes through and reaches the vault. Paths draw on view, then a pulse
 * travels each route on loop. Static final state under prefers-reduced-motion (see landing.css).
 */
export function AttackFlow() {
  const ref = useRef<HTMLDivElement | null>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setLive(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setLive(true);
          io.disconnect();
        }
      },
      { threshold: 0.35 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const ink = 'var(--ink)';
  const mute = 'var(--ink-muted)';
  const danger = 'var(--danger)';
  const ok = 'var(--signal)';

  return (
    <div
      ref={ref}
      className={`${live ? 'flow-live' : ''} rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] shadow-[var(--shadow-elevated)] p-4 sm:p-6 relative overflow-hidden noise`}
      role="img"
      aria-label="Diagram: an injected DELEGATECALL transaction is stopped by the vault circuit and reverts, while a legitimate transfer passes through to the vault."
    >
      {/* Desktop: horizontal */}
      <svg viewBox="0 0 960 200" className="hidden md:block w-full h-auto" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="gateFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--signal)" stopOpacity="0.14" />
            <stop offset="1" stopColor="var(--signal)" stopOpacity="0.03" />
          </linearGradient>
        </defs>
        {/* source labels */}
        <text x="24" y="40" fill={danger} fontSize="13" fontWeight="600">Injected transaction</text>
        <text x="24" y="60" fill={mute} fontSize="12">Hijacked page, DELEGATECALL</text>
        <text x="24" y="128" fill={ink} fontSize="13" fontWeight="600">Legitimate transfer</text>
        <text x="24" y="148" fill={mute} fontSize="12">3 of 5 signed, inside cap</text>

        {/* rails (faint) */}
        <path d="M230 52H400" stroke="var(--border-strong)" strokeWidth="1.5" strokeDasharray="2 6" strokeLinecap="round" />
        <path d="M230 146H820" stroke="var(--border-strong)" strokeWidth="1.5" strokeDasharray="2 6" strokeLinecap="round" />

        {/* gate */}
        <rect x="400" y="14" width="170" height="172" rx="22" fill="url(#gateFill)" stroke="var(--border-strong)" />
        <rect x="400.5" y="14.5" width="169" height="171" rx="21.5" stroke="var(--signal)" strokeOpacity="0.35" />
        <text x="485" y="86" textAnchor="middle" fill={ink} fontSize="15" fontWeight="700">TAP-02 circuit</text>
        <text x="485" y="106" textAnchor="middle" fill={mute} fontSize="12">392 gates, pinned</text>

        {/* drawn paths */}
        <path className="flow-path" pathLength="1" d="M230 52H396" stroke={danger} strokeWidth="2.5" strokeLinecap="round" style={{ '--d': 200 } as React.CSSProperties} />
        <path className="flow-path" pathLength="1" d="M230 146H820" stroke={ink} strokeWidth="2.5" strokeLinecap="round" style={{ '--d': 700 } as React.CSSProperties} />

        {/* block marker */}
        <circle cx="400" cy="52" r="11" fill={danger} />
        <path d="M395.5 47.5l9 9M404.5 47.5l-9 9" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
        <circle className="flow-ping" cx="400" cy="52" r="14" stroke={danger} strokeWidth="2" />
        <text x="485" y="44" textAnchor="middle" fill={danger} fontSize="11.5" fontWeight="600">errDelegateCallBlocked</text>

        {/* vault */}
        <g transform="translate(820 114)">
          <rect width="116" height="64" rx="18" fill="var(--surface-inset)" stroke="var(--border-strong)" />
          <circle cx="34" cy="32" r="14" stroke={ink} strokeWidth="2" />
          <circle cx="34" cy="32" r="5" fill={ok} />
          <text x="60" y="36" fill={ink} fontSize="14" fontWeight="700">Vault</text>
        </g>

        {/* pulses */}
        <circle className="flow-pulse" r="5.5" fill={danger} style={{ offsetPath: "path('M230 52H396')", offsetRotate: '0deg' } as React.CSSProperties} />
        <circle className="flow-pulse" r="5.5" fill={ok} stroke={ink} strokeWidth="1.5" style={{ offsetPath: "path('M230 146H820')", offsetRotate: '0deg', animationDelay: '1.9s' } as React.CSSProperties} />
      </svg>

      {/* Mobile: vertical */}
      <svg viewBox="0 0 320 460" className="md:hidden w-full h-auto" fill="none" aria-hidden="true">
        <text x="12" y="22" fill={danger} fontSize="13" fontWeight="600">Injected transaction</text>
        <text x="12" y="40" fill={mute} fontSize="11.5">Hijacked page, DELEGATECALL</text>
        <text x="308" y="108" textAnchor="end" fill={ink} fontSize="13" fontWeight="600">Legitimate transfer</text>
        <text x="308" y="126" textAnchor="end" fill={mute} fontSize="11.5">3 of 5 signed, inside cap</text>

        <path d="M40 54V186" stroke="var(--border-strong)" strokeWidth="1.5" strokeDasharray="2 6" strokeLinecap="round" />
        <path d="M268 136V380" stroke="var(--border-strong)" strokeWidth="1.5" strokeDasharray="2 6" strokeLinecap="round" />

        <rect x="12" y="190" width="296" height="104" rx="22" fill="var(--signal)" fillOpacity="0.08" stroke="var(--border-strong)" />
        <text x="160" y="236" textAnchor="middle" fill={ink} fontSize="15" fontWeight="700">TAP-02 circuit</text>
        <text x="160" y="256" textAnchor="middle" fill={mute} fontSize="12">392 gates, pinned</text>

        <path className="flow-path" pathLength="1" d="M40 54V182" stroke={danger} strokeWidth="2.5" strokeLinecap="round" style={{ '--d': 200 } as React.CSSProperties} />
        <path className="flow-path" pathLength="1" d="M268 136V380" stroke={ink} strokeWidth="2.5" strokeLinecap="round" style={{ '--d': 700 } as React.CSSProperties} />

        <circle cx="40" cy="190" r="11" fill={danger} />
        <path d="M35.5 185.5l9 9M44.5 185.5l-9 9" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
        <circle className="flow-ping" cx="40" cy="190" r="14" stroke={danger} strokeWidth="2" />
        <text x="62" y="172" fill={danger} fontSize="12" fontWeight="600">Reverted</text>

        <g transform="translate(160 384)">
          <rect width="148" height="64" rx="18" fill="var(--surface-inset)" stroke="var(--border-strong)" />
          <circle cx="34" cy="32" r="14" stroke={ink} strokeWidth="2" />
          <circle cx="34" cy="32" r="5" fill={ok} />
          <text x="60" y="37" fill={ink} fontSize="14" fontWeight="700">Vault</text>
        </g>

        <circle className="flow-pulse" r="5.5" fill={danger} style={{ offsetPath: "path('M40 54V182')", offsetRotate: '0deg' } as React.CSSProperties} />
        <circle className="flow-pulse" r="5.5" fill={ok} stroke={ink} strokeWidth="1.5" style={{ offsetPath: "path('M268 136V380')", offsetRotate: '0deg', animationDelay: '1.9s' } as React.CSSProperties} />
      </svg>
    </div>
  );
}
