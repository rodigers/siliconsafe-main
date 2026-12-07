import React from 'react';

/**
 * Custom duotone SVG marks for SiliconSafe: die, vault, signer keys, shield-flow.
 * Stroke uses currentColor; the accent uses --signal so it sits on both silver and ink stages.
 */
type IconProps = { className?: string; size?: number; title?: string };

function Base({
  children,
  size = 48,
  className = '',
  title,
}: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      className={className}
    >
      {children}
    </svg>
  );
}

export function DieIcon(p: IconProps) {
  const pins = [14, 20, 26, 32];
  return (
    <Base {...p}>
      {pins.map((v) => (
        <g key={v} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity="0.55">
          <path d={`M${v} 4.5V10`} />
          <path d={`M${v} 38V43.5`} />
          <path d={`M4.5 ${v}H10`} />
          <path d={`M38 ${v}H43.5`} />
        </g>
      ))}
      <rect x="10" y="10" width="28" height="28" rx="7" stroke="currentColor" strokeWidth="1.8" />
      <rect x="16" y="16" width="16" height="16" rx="4" fill="var(--signal)" fillOpacity="0.9" />
      <path d="M20 24h8M24 20v8" stroke="#0a0d14" strokeWidth="1.8" strokeLinecap="round" />
    </Base>
  );
}

export function VaultIcon(p: IconProps) {
  return (
    <Base {...p}>
      <rect x="6" y="9" width="36" height="30" rx="8" stroke="currentColor" strokeWidth="1.8" />
      <path d="M13 39v3M35 39v3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" opacity="0.55" />
      <circle cx="24" cy="24" r="9.5" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="24" cy="24" r="4" fill="var(--signal)" />
      <path
        d="M24 14.5v3M24 30.5v3M14.5 24h3M30.5 24h3"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.6"
      />
      <path d="M42 20v8" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </Base>
  );
}

export function KeysIcon(p: IconProps) {
  const keys = [
    { cx: 12, active: true },
    { cx: 24, active: true },
    { cx: 36, active: true },
  ];
  return (
    <Base {...p}>
      {keys.map((k) => (
        <g key={k.cx}>
          <circle cx={k.cx} cy="15" r="5" stroke="currentColor" strokeWidth="1.8" fill={k.active ? 'var(--signal)' : 'none'} fillOpacity="0.9" />
          <path d={`M${k.cx} 20v15`} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <path d={`M${k.cx} 28h4M${k.cx} 33h3`} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      ))}
      <path d="M8 42h32" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="1 4.5" opacity="0.6" />
    </Base>
  );
}

export function ShieldFlowIcon(p: IconProps) {
  return (
    <Base {...p}>
      <path
        d="M24 5l15 5.5V23c0 9.2-6.2 16.2-15 20-8.8-3.8-15-10.8-15-20V10.5L24 5Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M4 18h12l4 6 4-6h6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" opacity="0.5" />
      <path d="M18 25l4.2 4.2L30.5 20" stroke="#0a0d14" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M18 25l4.2 4.2L30.5 20" stroke="var(--signal)" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" />
    </Base>
  );
}

/** Soft gradient orbs for section atmosphere. Decorative, behind content. */
export function Orbs({ tone = 'cool' }: { tone?: 'cool' | 'signal' | 'both' }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {(tone === 'cool' || tone === 'both') && (
        <div
          className="orb"
          style={{ width: 420, height: 420, left: '-8%', top: '-6%', background: 'rgba(36,48,228,0.16)' }}
        />
      )}
      {(tone === 'signal' || tone === 'both') && (
        <div
          className="orb"
          style={{ width: 360, height: 360, right: '-6%', top: '8%', background: 'rgba(196,241,53,0.38)' }}
        />
      )}
    </div>
  );
}
