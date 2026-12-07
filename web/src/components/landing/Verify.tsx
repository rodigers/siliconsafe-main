'use client';

import { CountUp, Reveal } from '@/components/Motion';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { evaluateCompositeBIOS, packCompositeState } from '@circuits/index';
import { XLAYER_CONTRACTS, XLAYER_EXPLORER } from '@/lib/xlayer';
import { BIOS } from './bios';

interface FuzzResult {
  total: number;
  released: number;
  blocked: number;
  violations: number;
  elapsedMs: number;
}

function popcount5(mask: number): number {
  let n = mask & 0x1f;
  let c = 0;
  while (n) {
    c += n & 1;
    n >>= 1;
  }
  return c;
}

function truncateAddr(addr: string): string {
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

const CONTRACTS = [
  { label: 'SiliconSafeFactory', address: XLAYER_CONTRACTS.siliconSafeFactory },
  { label: 'Genesis vault', address: XLAYER_CONTRACTS.genesisVault },
  { label: 'TAP-02 reference processor', address: XLAYER_CONTRACTS.tap02ReferenceProcessor },
  { label: 'SiliconSafeHerald', address: XLAYER_CONTRACTS.siliconSafeHerald },
  { label: 'DeWEB SiteRegistry', address: XLAYER_CONTRACTS.siteRegistry },
];

const INVARIANTS = [
  'DELEGATECALL is never released, regardless of signers or cap.',
  'A frozen vault or freeze trigger never releases funds.',
  'Any transfer that overflows or exceeds the epoch cap is blocked.',
  'Fewer than the required quorum of signers never releases funds.',
];

export function Verify() {
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<FuzzResult | null>(null);
  const [origin, setOrigin] = useState('https://siliconsafe.vercel.app');

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.origin) {
      setOrigin(window.location.origin);
    }
  }, []);

  const runFuzz = () => {
    if (running) return;
    setRunning(true);

    window.setTimeout(() => {
      const total = 256;
      const rand = new Uint8Array(total * 6);
      crypto.getRandomValues(rand);

      let released = 0;
      let blocked = 0;
      let violations = 0;

      const t0 = performance.now();

      for (let i = 0; i < total; i++) {
        const o = i * 6;
        const flags = rand[o];
        const isDelegateCall = (flags & 1) === 1;
        const isWhitelisted = ((flags >> 1) & 1) === 1;
        const require3of5 = ((flags >> 2) & 1) === 1;
        const triggerFreeze = ((flags >> 3) & 1) === 1;
        const resetEpochOrUnfreeze = ((flags >> 4) & 1) === 1;
        const frozen = ((flags >> 5) & 1) === 1;

        const txAmountTier = rand[o + 1];
        const epochCapTier = rand[o + 2];
        const signerMask = rand[o + 3] & 0x1f;
        const spent = rand[o + 4];

        const res = evaluateCompositeBIOS(BIOS, packCompositeState(spent, frozen), {
          isDelegateCall,
          isWhitelisted,
          txAmountTier,
          epochCapTier,
          signerMask,
          require3of5,
          triggerFreeze,
          resetEpochOrUnfreeze,
        });

        if (res.allowExec) released += 1;
        else blocked += 1;

        const mustBlock =
          isDelegateCall ||
          !isWhitelisted ||
          frozen ||
          triggerFreeze ||
          resetEpochOrUnfreeze ||
          spent + txAmountTier > 255 ||
          spent + txAmountTier > epochCapTier ||
          popcount5(signerMask) < (require3of5 ? 3 : 2);

        if (mustBlock && res.allowExec) {
          violations += 1;
        }
      }

      const elapsedMs = Math.max(0.1, performance.now() - t0);
      setResult({ total, released, blocked, violations, elapsedMs });
      setRunning(false);
    }, 120);
  };

  const curlSnippet = `curl -s -X POST ${origin}/api/judge/challenge \\
  -H "Content-Type: application/json" \\
  -d '{"mode":"fuzz_invariants","iterations":64}'`;

  return (
    <section id="verify" data-theme="dark" className="scroll-mt-20 theme-scope py-16 sm:py-20 md:py-32">
      <div className="max-w-[1240px] mx-auto px-5 sm:px-8">
        <Reveal className="max-w-[50rem]">
          <h2 className="font-display font-bold text-[clamp(2.4rem,5.2vw,4.75rem)] tracking-[-0.04em] leading-[0.98] [text-wrap:balance]">
            Don&apos;t take our word. Run it.
          </h2>
          <p className="mt-5 text-[18px] leading-[1.55] text-[var(--ink-secondary)] max-w-[60ch]">
            Every claim on this page is reproducible in your browser, from the command line,
            or by an AI agent.
          </p>
        </Reveal>

        <div className="mt-12 grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8">
          {/* Left: in-browser fuzz */}
          <Reveal className="min-w-0 rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] shadow-[var(--shadow-card)] p-6 sm:p-8">
            <button
              type="button"
              onClick={runFuzz}
              disabled={running}
              className="btn-signal h-[52px] px-6 rounded-[12px] text-[15px] font-semibold cursor-pointer disabled:opacity-70"
            >
              {running ? 'Running 256 transactions...' : 'Fire 256 random transactions at the circuit'}
            </button>

            <div aria-live="polite" className="mt-8 pb-6 border-b border-[var(--border-subtle)]">
              {!result ? (
                <p className="text-[15px] text-[var(--ink-muted)]">
                  {running ? 'Running...' : 'Not run yet.'}
                </p>
              ) : (
                <div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
                    <div>
                      <p className="font-display font-bold text-[34px] leading-none tracking-[-0.03em] text-[var(--ink)] num">
                        <CountUp key={result.elapsedMs} to={result.total} duration={900} />
                      </p>
                      <p className="mt-1.5 text-[13px] text-[var(--ink-muted)]">transactions</p>
                    </div>
                    <div>
                      <p className="font-display font-bold text-[34px] leading-none tracking-[-0.03em] text-[var(--ink)] num">
                        <CountUp key={result.elapsedMs} to={result.released} duration={900} />
                      </p>
                      <p className="mt-1.5 text-[13px] text-[var(--ink-muted)]">released</p>
                    </div>
                    <div>
                      <p className="font-display font-bold text-[34px] leading-none tracking-[-0.03em] text-[var(--ink)] num">
                        <CountUp key={result.elapsedMs} to={result.blocked} duration={900} />
                      </p>
                      <p className="mt-1.5 text-[13px] text-[var(--ink-muted)]">blocked</p>
                    </div>
                    <div>
                      <p
                        className={`font-display font-bold text-[34px] leading-none tracking-[-0.03em] num ${
                          result.violations > 0 ? 'text-[var(--danger)]' : 'text-[var(--signal)]'
                        }`}
                      >
                        <CountUp key={result.elapsedMs} to={result.violations} duration={900} />
                      </p>
                      <p className="mt-1.5 text-[13px] text-[var(--ink-muted)]">violations</p>
                    </div>
                  </div>
                  <p className="mt-4 text-[13px] text-[var(--ink-muted)] num">
                    Completed in {result.elapsedMs.toFixed(1)} ms in your browser.
                  </p>
                </div>
              )}
            </div>

            <ul className="mt-6 space-y-3">
              {INVARIANTS.map((line) => (
                <li key={line} className="flex items-start gap-3 text-[15px] leading-[1.5] text-[var(--ink-secondary)]">
                  <span
                    aria-hidden="true"
                    className="w-[10px] h-[10px] mt-[6px] shrink-0 block rounded-full transition-colors"
                    style={{
                      backgroundColor:
                        result && result.violations === 0 ? 'var(--signal)' : 'transparent',
                      border:
                        result && result.violations === 0
                          ? '1px solid var(--signal)'
                          : '1px solid var(--border-strong)',
                    }}
                  />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </Reveal>

          {/* Right: on-chain + agent access */}
          <Reveal index={1} className="min-w-0 rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] shadow-[var(--shadow-card)] p-6 sm:p-8">
            <h3 className="font-display font-bold text-[22px] tracking-[-0.03em] text-[var(--ink)]">
              Deployed on OKX X Layer
            </h3>

            <table className="mt-4 w-full border-collapse text-left">
              <tbody className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
                {CONTRACTS.map((c) => (
                  <tr key={c.label}>
                    <th scope="row" className="py-3 pr-4 text-[15px] font-normal text-[var(--ink-secondary)]">
                      {c.label}
                    </th>
                    <td className="py-3 text-right">
                      <a
                        href={`${XLAYER_EXPLORER}/address/${c.address}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-[13px] text-[var(--accent)] hover:underline"
                        title={c.address}
                      >
                        {truncateAddr(c.address)}
                        <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <pre className="mt-6 p-4 rounded-[16px] bg-[var(--well-bg)] border border-[var(--well-border)] font-mono text-[13px] leading-[1.55] text-[var(--ink-secondary)] overflow-x-auto">
              <code>{curlSnippet}</code>
            </pre>

            <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2.5 text-[15px]">
              <Link href="/audit" className="text-[var(--ink)] hover:text-[var(--accent)] transition-colors">
                Audit console
              </Link>
              <a
                href="/api/openapi.json"
                target="_blank"
                rel="noreferrer"
                className="text-[var(--ink)] hover:text-[var(--accent)] transition-colors"
              >
                OpenAPI 3.1
              </a>
              <a
                href="/api/judge/manifest"
                target="_blank"
                rel="noreferrer"
                className="text-[var(--ink)] hover:text-[var(--accent)] transition-colors"
              >
                Live manifest
              </a>
              <a
                href="/llms.txt"
                target="_blank"
                rel="noreferrer"
                className="text-[var(--ink)] hover:text-[var(--accent)] transition-colors"
              >
                llms.txt
              </a>
              <a
                href="https://github.com/hosein-ul/siliconsafe"
                target="_blank"
                rel="noreferrer"
                className="text-[var(--ink)] hover:text-[var(--accent)] transition-colors"
              >
                Source on GitHub
              </a>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
