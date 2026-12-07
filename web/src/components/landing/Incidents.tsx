import React from 'react';
import { CountUp, Reveal } from '@/components/Motion';
import { ShieldFlowIcon } from './Assets';

interface IncidentRow {
  date: string;
  name: string;
  loss: string;
  value: number; // in $M
  vector: string;
  guard: string;
  how: string;
  stop: string;
  featured?: boolean;
}

const INCIDENTS: IncidentRow[] = [
  {
    date: 'Dec 2021',
    name: 'BadgerDAO',
    loss: '$120M',
    value: 120,
    vector: 'CDN script injection',
    guard: 'Calldata Firewall',
    how: "A stolen Cloudflare API key let attackers inject a script that slipped unlimited token approvals into users' transactions.",
    stop: 'The calldata firewall decodes approve(MAX_UINT256) and flags it before any signer signs.',
  },
  {
    date: 'Mar 2022',
    name: 'Ronin Bridge',
    loss: '$625M',
    value: 625,
    vector: '5-of-9 keys phished',
    guard: '8-bit Epoch LATCH',
    how: 'Attackers compromised five of nine validator keys, enough to sign withdrawals.',
    stop: 'A per-epoch cap limits what even a full quorum can move, and any single signer can freeze the vault.',
  },
  {
    date: 'Jun 2022',
    name: 'Harmony Horizon',
    loss: '$100M',
    value: 100,
    vector: '2-of-5 keys stolen',
    guard: 'Epoch Cap + Freeze',
    how: 'Two of five multisig keys were stolen.',
    stop: 'The same epoch cap and one-signer freeze bound the drain.',
  },
  {
    date: 'Aug 2022',
    name: 'Curve Finance',
    loss: '$570K',
    value: 0.57,
    vector: 'Registrar hijack',
    guard: 'DeWEB SHA-256 Pin',
    how: 'The domain was hijacked at the registrar and pointed at a clone that harvested approvals.',
    stop: 'The signing page is pinned by SHA-256 on-chain. A lookalike page fails the check.',
  },
  {
    date: 'Sep 2023',
    name: 'Balancer',
    loss: '$238K',
    value: 0.238,
    vector: 'DNS social engineering',
    guard: 'DeWEB Byte Lock',
    how: 'Social engineering at the DNS provider redirected the site to a phishing front end.',
    stop: 'Same pinned-hash check: the shell refuses to sign if a single byte differs.',
  },
  {
    date: 'Dec 2023',
    name: 'Ledger Connect Kit',
    loss: '$600K',
    value: 0.6,
    vector: 'NPM supply-chain',
    guard: 'Zero-CDN Shell',
    how: "A phished former employee's npm access published a malicious version of the library.",
    stop: 'The shell loads zero third-party scripts, so there is no package to poison.',
  },
  {
    date: 'Feb 2025',
    name: 'Bybit',
    loss: '$1.5B',
    value: 1500,
    vector: 'DELEGATECALL swap',
    guard: 'TAP-02 Silicon Gate',
    how: 'Injected JavaScript on the Safe{Wallet} interface swapped a routine transfer for a delegatecall that rewrote the wallet logic.',
    stop: 'The circuit raises errDelegateCallBlocked and the vault reverts.',
    featured: true,
  },
];

/** '$1.5B' -> animated $1.5B. Falls back to the literal string if it does not parse. */
function LossFigure({ loss }: { loss: string }) {
  const m = /^(\$)([\d.]+)([KMB]?)$/.exec(loss);
  if (!m) return <>{loss}</>;
  const decimals = m[2].includes('.') ? m[2].split('.')[1].length : 0;
  return <CountUp prefix={m[1]} to={Number(m[2])} decimals={decimals} suffix={m[3]} duration={1200} />;
}

const LOG_MIN = Math.log10(0.02); // $20K floor so $238K sits cleanly around ~29%
const LOG_MAX = Math.log10(1500); // $1.5B ceiling

function logCapsulePct(valueM: number): number {
  const clamped = Math.max(0.02, Math.min(1500, valueM));
  return Math.max(24, Math.round(((Math.log10(clamped) - LOG_MIN) / (LOG_MAX - LOG_MIN)) * 100));
}

/**
 * Tactile Capsule meter: recessed soft-bevel track with perceptual log10 fill
 * and a precision terminal dot, keeping $238K–$600K exploits clearly legible
 * alongside $100M–$1.5B drains.
 */
function TactileCapsuleMeter({
  valueM,
  vector,
  guard,
  featured,
}: {
  valueM: number;
  vector: string;
  guard: string;
  featured?: boolean;
}) {
  const pct = logCapsulePct(valueM);

  return (
    <div
      className="w-full space-y-2.5"
      aria-label={`Logarithmic severity capsule: ${pct}% fill, attack vector ${vector}, stopped by ${guard}`}
    >
      <div className="h-[14px] w-full rounded-full bg-[var(--surface-inset)] border border-[var(--border-subtle)] p-[2px] shadow-[inset_0_1px_2px_rgba(10,13,20,0.12)]">
        <div
          className={`h-full rounded-full flex items-center justify-end pr-[3px] transition-all duration-300 ${
            featured ? '' : 'bg-[var(--ink)] group-hover:bg-[var(--accent)]'
          }`}
          style={{
            width: `${pct}%`,
            ...(featured
              ? {
                  background:
                    'linear-gradient(90deg, #0a0d14 0%, #2430e4 58%, #c4f135 100%)',
                }
              : {}),
          }}
        >
          <span
            aria-hidden="true"
            className={`w-[5px] h-[5px] rounded-full ${
              featured ? 'bg-[#0a0d14]' : 'bg-[var(--bg)] opacity-85'
            }`}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[12px] leading-tight">
        <span className="text-[var(--ink-muted)]">{vector}</span>
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-[var(--ink)] whitespace-nowrap">
          <span
            aria-hidden="true"
            className={`inline-block h-1.5 w-1.5 rounded-full ${
              featured ? 'bg-[var(--ink)] ring-2 ring-[var(--signal)]' : 'bg-[var(--accent)]'
            }`}
          />
          {guard}
        </span>
      </div>
    </div>
  );
}

export function Incidents() {
  return (
    <section
      id="incidents"
      className="scroll-mt-20 sheet relative overflow-hidden py-16 sm:py-20 md:py-32 bg-[var(--bg)] text-[var(--ink)]"
    >
      <div className="max-w-[1240px] mx-auto px-5 sm:px-8">
        <Reveal className="max-w-[52rem]">
          <span className="icon-pop inline-flex h-14 w-14 items-center justify-center rounded-[18px] bg-[var(--surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-card)] text-[var(--ink)]">
            <ShieldFlowIcon size={34} />
          </span>
          <h2 className="font-display font-bold text-[clamp(2.4rem,5.2vw,4.75rem)] tracking-[-0.04em] leading-[1] mt-6 [text-wrap:balance]">
            Seven breaches. None of them a contract bug.
          </h2>
          <p className="mt-6 text-[18px] leading-[1.55] text-[var(--ink-secondary)] max-w-[60ch]">
            The code was audited and the teams were careful. The attacks went around the
            contract: through the page, the package, the DNS record, or the keys.
          </p>
        </Reveal>

        {/* Ledger header */}
        <div
          aria-hidden="true"
          className="hidden lg:grid lg:grid-cols-[6.5rem_minmax(0,1fr)_minmax(0,1.55fr)_minmax(0,1.05fr)] gap-8 mt-14 pb-3 px-5 sm:px-7 border-b border-[var(--border-strong)] text-[13px] leading-[1.4] text-[var(--ink-muted)]"
        >
          <span>Date</span>
          <span>Incident</span>
          <span>Loss &amp; attack vector (log scale)</span>
          <span>What stops it here</span>
        </div>

        <ol className="mt-8 lg:mt-5 space-y-3">
          {INCIDENTS.map((row, i) => {
            return (
              <Reveal
                as="li"
                index={i % 3}
                key={row.name}
                className={`group lift rounded-[20px] border px-5 sm:px-7 py-6 lg:py-7 grid grid-cols-1 lg:grid-cols-[6.5rem_minmax(0,1fr)_minmax(0,1.55fr)_minmax(0,1.05fr)] gap-4 lg:gap-8 items-start ${
                  row.featured
                    ? 'border-[var(--accent-border)] bg-[linear-gradient(135deg,var(--surface),color-mix(in_srgb,var(--signal)_16%,var(--surface)))] shadow-[var(--shadow-elevated)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface)] shadow-[var(--shadow-card)]'
                }`}
              >
                {/* Date */}
                <div className="flex items-baseline justify-between lg:block">
                  <span className="text-[13px] leading-[1.4] text-[var(--ink-muted)] num">
                    {row.date}
                  </span>
                  <span className="lg:hidden font-display font-bold text-[24px] tracking-[-0.03em] num text-[var(--ink)]">
                    <LossFigure loss={row.loss} />
                  </span>
                </div>

                {/* Incident + how */}
                <div>
                  <h3 className="font-display font-bold text-[clamp(1.25rem,1.8vw,1.5rem)] tracking-[-0.03em] leading-[1.15] text-[var(--ink)]">
                    {row.name}
                  </h3>
                  <p className="mt-2 text-[15px] leading-[1.5] text-[var(--ink-secondary)] max-w-[44ch]">
                    {row.how}
                  </p>
                </div>

                {/* Tactile Capsule + figure */}
                <div className="flex items-start gap-5 lg:pt-0.5">
                  <div className="flex-1 min-w-0">
                    <TactileCapsuleMeter
                      valueM={row.value}
                      vector={row.vector}
                      guard={row.guard}
                      featured={row.featured}
                    />
                  </div>
                  <span className="hidden lg:inline-block shrink-0 font-display font-bold text-[28px] leading-none tracking-[-0.03em] num text-[var(--ink)] pt-0.5">
                    <LossFigure loss={row.loss} />
                  </span>
                </div>

                {/* What stops it here */}
                <div>
                  <span className="lg:hidden block text-[13px] leading-[1.4] text-[var(--ink-muted)] mb-1">
                    What stops it here
                  </span>
                  <p className="text-[15px] leading-[1.5] text-[var(--ink)] max-w-[44ch]">
                    {row.stop}
                  </p>
                </div>
              </Reveal>
            );
          })}
        </ol>

        <p className="mt-8 text-[13px] leading-[1.45] text-[var(--ink-muted)] max-w-[65ch]">
          Loss figures are approximate USD at the time of each incident, from public
          post-mortems and press coverage. Capsule fills use a base-10 logarithmic
          scale so sub-million exploits remain proportionally legible alongside
          billion-dollar drains.
        </p>
      </div>
    </section>
  );
}
