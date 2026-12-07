'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowUp, ArrowUpRight, Check, Copy, Terminal } from 'lucide-react';
import { Reveal } from '@/components/Motion';
import { SiliconSafeBrand } from '@/components/MarketingNavbar';
import { XLAYER_CONTRACTS, XLAYER_EXPLORER } from '@/lib/xlayer';

const DEWEB_SHA256 = '0x7c9e52ffa1824916c96c8408888b7df8714e9b5c21f348a7b47b3b7e090de0ec';

function shortHex(hex: string, head = 8, tail = 6): string {
  return `${hex.slice(0, head)}...${hex.slice(-tail)}`;
}

const ONCHAIN_LINKS = [
  { label: 'SiliconSafeFactory', role: 'Vault factory', address: XLAYER_CONTRACTS.siliconSafeFactory },
  { label: 'Genesis vault', role: 'Reference vault', address: XLAYER_CONTRACTS.genesisVault },
  { label: 'SiteRegistry', role: 'DeWEB storage', address: XLAYER_CONTRACTS.siteRegistry },
  { label: 'DeWebHub', role: 'TapeSend relay', address: XLAYER_CONTRACTS.deWebHub },
];

export function Closing() {
  const [copiedKey, setCopiedKey] = useState<'bios' | 'deweb' | null>(null);
  const wordmarkRef = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState({ x: 50, y: 50, active: false });

  const copyHash = (key: 'bios' | 'deweb', value: string) => {
    navigator.clipboard?.writeText(value).catch(() => undefined);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1600);
  };

  const onWordmarkMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = wordmarkRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    setSpot({
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
      active: true,
    });
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      {/* Full-bleed lime closing CTA block */}
      <section
        className="relative overflow-hidden py-16 sm:py-20 md:py-32"
        style={{
          background:
            'radial-gradient(70% 90% at 15% 0%, rgba(255,255,255,0.35), transparent 60%), linear-gradient(160deg, var(--signal) 0%, #b4e22a 100%)',
          color: '#0a0d14',
        }}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 32 32"
          fill="none"
          className="pointer-events-none select-none absolute -right-24 top-1/2 -translate-y-1/2 w-[380px] h-[380px] md:w-[560px] md:h-[560px]"
          style={{ color: 'rgba(10, 13, 20, 0.08)' }}
        >
          <path d="M9.5 4H27V10.5H12.5V14.5H5V8.5L9.5 4Z" fill="currentColor" />
          <path d="M22.5 28H5V21.5H19.5V17.5H27V23.5L22.5 28Z" fill="currentColor" />
          <rect x="13.5" y="13.5" width="5" height="5" fill="currentColor" />
        </svg>

        <Reveal className="relative z-10 max-w-[1240px] mx-auto px-5 sm:px-8">
          <h2 className="font-display font-extrabold text-[clamp(3.5rem,11vw,11rem)] tracking-[-0.05em] leading-[0.88] max-w-[12ch]">
            Tape out your treasury.
          </h2>

          <div className="mt-10">
            <Link
              href="/deploy?plan=growth&billing=annual"
              className="h-[54px] px-7 rounded-[14px] shadow-[0_14px_30px_-12px_rgba(10,13,20,0.55)] hover:-translate-y-0.5 text-[16px] font-semibold inline-flex items-center gap-2 transition-opacity hover:opacity-90"
              style={{ background: '#0a0d14', color: '#f6f7f9' }}
            >
              Deploy a vault
              <ArrowUpRight className="w-[18px] h-[18px]" aria-hidden="true" />
            </Link>
          </div>

          <p className="mt-5 text-[15px] leading-[1.5] max-w-[52ch]" style={{ color: '#0a0d14' }}>
            Connect a wallet to deploy live on X Layer, or switch the app to Gasless Sandbox to
            try every flow without gas.
          </p>
        </Reveal>
      </section>

      {/* Modern elevated dark SaaS footer */}
      <footer
        data-theme="dark"
        className="theme-scope relative overflow-hidden pt-16 md:pt-24 pb-0"
        style={{ background: '#05070a' }}
      >
        {/* Soft horizon aurora glow behind the footer */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[420px]"
          style={{
            background:
              'radial-gradient(68% 60% at 50% 100%, rgba(198, 242, 78, 0.14) 0%, rgba(15, 118, 110, 0.08) 42%, rgba(5, 7, 10, 0) 76%)',
          }}
        />

        <div className="relative z-10 max-w-[1240px] mx-auto px-5 sm:px-8">
          {/* Elevated glass command panel */}
          <div className="rounded-[24px] border border-white/[0.1] bg-white/[0.04] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_30px_60px_-30px_rgba(0,0,0,0.7)] p-6 sm:p-8 lg:p-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
              <div className="lg:col-span-6">
                <div className="flex flex-wrap items-center gap-4">
                  <Link href="/" aria-label="SiliconSafe home">
                    <SiliconSafeBrand />
                  </Link>
                  <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.04] px-3 py-1 text-[13px] text-[var(--ink-secondary)]">
                    <span
                      aria-hidden="true"
                      className="w-2 h-2 rounded-full"
                      style={{ background: 'var(--signal)', boxShadow: '0 0 10px var(--signal)' }}
                    />
                    OKX X Layer · Chain 196
                  </span>
                </div>

                <p className="mt-5 text-[18px] leading-[1.55] text-[var(--ink)] max-w-[44ch]">
                  Custody rules compiled into a 392-gate silicon netlist. Zero upgrade backdoors,
                  zero trusted relays.
                </p>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <Link
                    href="/deploy"
                    className="btn-signal h-11 px-5 rounded-[12px] text-[15px] font-semibold inline-flex items-center gap-1.5"
                  >
                    Launch vault studio
                    <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/audit"
                    className="h-11 px-5 rounded-[12px] border border-white/[0.14] bg-white/[0.04] hover:bg-white/[0.08] text-[15px] font-medium text-[var(--ink)] inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Terminal className="w-4 h-4 text-[var(--signal)]" aria-hidden="true" />
                    Audit console
                  </Link>
                </div>
              </div>

              {/* Cryptographic attestation readout */}
              <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <button
                  type="button"
                  onClick={() => copyHash('bios', XLAYER_CONTRACTS.biosKeccak256)}
                  title={XLAYER_CONTRACTS.biosKeccak256}
                  className="group text-left rounded-[16px] border border-white/[0.09] hover:border-[rgba(198,242,78,0.45)] bg-[#080b11]/90 p-4 cursor-pointer transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-[13px] text-[var(--ink-muted)]">
                    <span>BIOS netlist keccak256</span>
                    {copiedKey === 'bios' ? (
                      <Check className="w-3.5 h-3.5 text-[var(--signal)]" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 group-hover:text-[var(--ink)] transition-colors" aria-hidden="true" />
                    )}
                  </div>
                  <p className="mt-2 font-mono text-[13px] text-[var(--ink)] group-hover:text-[var(--signal)] transition-colors">
                    {shortHex(XLAYER_CONTRACTS.biosKeccak256, 10, 8)}
                  </p>
                  <p className="mt-1 text-[13px] text-[var(--ink-muted)]">
                    {copiedKey === 'bios' ? 'Copied full hash' : 'Click to copy full digest'}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => copyHash('deweb', DEWEB_SHA256)}
                  title={DEWEB_SHA256}
                  className="group text-left rounded-[16px] border border-white/[0.09] hover:border-[rgba(198,242,78,0.45)] bg-[#080b11]/90 p-4 cursor-pointer transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-[13px] text-[var(--ink-muted)]">
                    <span>DeWEB shell SHA-256</span>
                    {copiedKey === 'deweb' ? (
                      <Check className="w-3.5 h-3.5 text-[var(--signal)]" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 group-hover:text-[var(--ink)] transition-colors" aria-hidden="true" />
                    )}
                  </div>
                  <p className="mt-2 font-mono text-[13px] text-[var(--ink)] group-hover:text-[var(--signal)] transition-colors">
                    {shortHex(DEWEB_SHA256, 10, 8)}
                  </p>
                  <p className="mt-1 text-[13px] text-[var(--ink-muted)]">
                    {copiedKey === 'deweb' ? 'Copied full hash' : '13,608 B · Zero-CDN'}
                  </p>
                </button>
              </div>
            </div>
          </div>

          {/* Navigation + interactive on-chain contract chips */}
          <div className="mt-14 pb-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 border-b border-white/[0.08]">
            <div className="lg:col-span-3">
              <h3 className="text-[13px] font-medium text-[var(--ink-muted)]">Product</h3>
              <ul className="mt-4 space-y-3 text-[15px]">
                {[
                  ['/deploy', 'Deploy a vault'],
                  ['/vault', 'Vault terminal'],
                  ['/circuits', 'Policy circuits'],
                  ['/tapesend', 'TapeSend E2E'],
                  ['/deweb', 'DeWEB mirror'],
                ].map(([href, label]) => (
                  <li key={href}>
                    <Link
                      href={href}
                      className="group link-underline-sm inline-flex items-center gap-1.5 text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-colors"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--signal)] opacity-0 group-hover:opacity-100 transition-opacity" />
                      <span>{label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-3">
              <h3 className="text-[13px] font-medium text-[var(--ink-muted)]">Verification & API</h3>
              <ul className="mt-4 space-y-3 text-[15px]">
                <li>
                  <Link
                    href="/audit"
                    className="group link-underline-sm inline-flex items-center gap-1.5 text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-colors"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--signal)] opacity-0 group-hover:opacity-100 transition-opacity" />
                    <span>Audit console</span>
                  </Link>
                </li>
                {[
                  ['/api/openapi.json', 'OpenAPI 3.1 spec'],
                  ['/api/judge/manifest', 'Live manifest'],
                  ['/llms.txt', 'llms.txt'],
                  ['https://github.com/hosein-ul/siliconsafe', 'GitHub repository'],
                ].map(([href, label]) => (
                  <li key={href}>
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      className="group link-underline-sm inline-flex items-center gap-1.5 text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-colors"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--signal)] opacity-0 group-hover:opacity-100 transition-opacity" />
                      <span>{label}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-[var(--ink-muted)] group-hover:text-[var(--signal)] transition-colors" aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div className="sm:col-span-2 lg:col-span-6">
              <h3 className="text-[13px] font-medium text-[var(--ink-muted)]">
                Deployed contracts on X Layer (OKLink)
              </h3>
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {ONCHAIN_LINKS.map((item) => (
                  <a
                    key={item.label}
                    href={`${XLAYER_EXPLORER}/address/${item.address}`}
                    target="_blank"
                    rel="noreferrer"
                    title={item.address}
                    className="group rounded-[16px] border border-white/[0.08] hover:border-[rgba(198,242,78,0.4)] bg-white/[0.025] hover:bg-white/[0.05] px-4 py-3.5 flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-[15px] font-medium text-[var(--ink)] truncate">
                        {item.label}
                      </p>
                      <p className="mt-0.5 font-mono text-[13px] text-[var(--ink-muted)] group-hover:text-[var(--signal)] transition-colors">
                        {shortHex(item.address, 6, 4)}
                      </p>
                    </div>
                    <ArrowUpRight
                      className="w-4 h-4 shrink-0 text-[var(--ink-muted)] group-hover:text-[var(--signal)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-[color,transform]"
                      aria-hidden="true"
                    />
                  </a>
                ))}
              </div>
            </div>
          </div>

          {/* Bottom meta bar */}
          <div className="py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-[13px] leading-[1.5] text-[var(--ink-muted)]">
            <p>
              Built for the X Layer TapeOut Accelerate hackathon. Contracts are deployed on X
              Layer mainnet; see the README for the honest deployment status.
            </p>
            <button
              type="button"
              onClick={scrollToTop}
              className="self-start sm:self-auto shrink-0 h-9 px-3.5 rounded-full border border-white/[0.12] hover:border-[rgba(198,242,78,0.45)] text-[13px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              Back to top
              <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Interactive radial-spotlight monumental wordmark */}
        <div
          ref={wordmarkRef}
          onPointerMove={onWordmarkMove}
          onPointerLeave={() => setSpot((s) => ({ ...s, active: false }))}
          aria-hidden="true"
          className="relative z-10 max-w-[1240px] mx-auto px-5 sm:px-8 pt-2 overflow-hidden select-none"
        >
          <p
            className="font-display font-extrabold text-[clamp(3.6rem,15.5vw,13.2rem)] tracking-[-0.055em] leading-[0.8] whitespace-nowrap -mb-[0.14em]"
            style={{
              backgroundImage: spot.active
                ? `radial-gradient(280px circle at ${spot.x}% ${spot.y}%, rgba(198,242,78,0.85) 0%, rgba(237,239,243,0.28) 45%, rgba(237,239,243,0.08) 100%)`
                : 'linear-gradient(180deg, rgba(237,239,243,0.22) 0%, rgba(198,242,78,0.16) 55%, rgba(237,239,243,0.03) 100%)',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
            }}
          >
            SiliconSafe.
          </p>
        </div>
      </footer>
    </>
  );
}
