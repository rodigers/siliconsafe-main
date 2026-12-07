'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  Check,
  ExternalLink,
  FileWarning,
  GlobeLock,
  KeyRound,
  Landmark,
  Layers,
  Lock,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  TrendingUp,
} from 'lucide-react';
import { MarketingNavbar, SiliconSafeBrand } from '@/components/MarketingNavbar';
import { DeWebShieldIcon, PolicySiliconIcon, TapeSendWaveIcon } from '@/components/BrandIcons';
import { decodeAndAuditCalldata } from '@/lib/calldata-decoder';
import { DEWEB_MANIFEST_SHA256, useVault } from '@/lib/vault-store';
import { XLAYER_CONTRACTS, XLAYER_EXPLORER } from '@/lib/xlayer';
import { evaluateCompositeBIOS, packCompositeState } from '@circuits/index';

const PROXY_HIJACK_CALLDATA =
  '0x3659cfe6000000000000000000000000deadbeefdeadbeefdeadbeefdeadbeefdeadbeef';
const VALID_TRANSFER_CALLDATA =
  '0xa9059cbb000000000000000000000000779ded0c9e1022225f8e0630b35a9b54be71373600000000000000000000000000000000000000000000000000000005d21dba00';

const THREAT_VECTORS = [
  {
    id: 'supply-chain',
    icon: GlobeLock,
    tag: 'Web2 UI & CDN Poisoning',
    title: 'Frontend DNS, CDN & Supply-Chain Injections',
    incidents: 'BadgerDAO · Curve · Balancer · Ledger Connect Kit · Bybit Safe{Wallet}',
    failureMode:
      'Attackers hijack DNS records, NPM packages, or S3 JavaScript bundles to swap destination addresses and inject malicious DELEGATECALL proxy upgrades before signers click confirm.',
    defense:
      'DeWEB serves a single 13.6 KB signing shell directly from X Layer SiteRegistry SSTORE2 with live SHA-256 verification, while the TAP-02 circuit physically kills DELEGATECALL opcodes.',
  },
  {
    id: 'blind-signing',
    icon: FileWarning,
    tag: 'Hex & Allowance Traps',
    title: 'Blind-Signing & approve(MAX_UINT256) Drains',
    incidents: 'Spoofed EIP-712 payloads & unbounded ERC-20 operator approvals',
    failureMode:
      'Hardware wallets often display opaque calldata hashes or misleading labels when signing DeFi interactions, tricking treasurers into approving infinite token spenders.',
    defense:
      'Every transaction goes through deterministic calldata disassembly paired with TAP-02 target whitelist gates and bounded amount tiers evaluated inside the Solidity settlement boundary.',
  },
  {
    id: 'unbounded-keys',
    icon: KeyRound,
    tag: 'Zero Outflow Ceiling',
    title: 'Compromised Admin Keys Without Epoch Caps',
    incidents: 'Protocol admin multisigs & DAO governance drains',
    failureMode:
      'Once a threshold of keys is phished or compromised, standard multisigs let the attacker sweep 100% of vault reserves in a single block because no stateful velocity limit exists.',
    defense:
      'CompositeTreasuryBIOS maintains cumulative outflow state in 8-bit on-chain LATCH registers, capped per epoch with an instant single-signer emergency freeze latch.',
  },
  {
    id: 'relay-mitm',
    icon: Radio,
    tag: 'Centralized Relay Exposure',
    title: 'Transaction-Relay Alpha Leaks & MITM Substitution',
    incidents: 'Public Web2 signature collectors & off-chain coordinator APIs',
    failureMode:
      'Standard multisig queues broadcast pending treasury rebalances through centralized servers, exposing strategic OTC moves and creating metadata tampering surfaces.',
    defense:
      'TapeSend delivers pending EIP-712 signatures encrypted end-to-end with X25519 + XChaCha20-Poly1305 directly across X Layer DeWebHub without off-chain coordinators.',
  },
] as const;

const ARCHITECTURE_CHAPTERS = [
  {
    id: 'silicon',
    step: '01',
    icon: PolicySiliconIcon,
    title: 'TAP-02 Hardware Policy Die',
    subtitle: '392 deterministic NAND & LATCH gates pinned by netlist keccak256',
    image: '/images/hero-silicon-die.jpg',
    imageAlt: 'TapeVault TAP-02 policy silicon die assembly',
    summary:
      'Instead of relying on mutable TypeScript validation or upgradeable smart-contract modules, TapeVault compiles treasury policies into deterministic boolean circuits etched via TapeOut.',
    specs: [
      ['Verification Cost', 'Immutable on-chain keccak256 netlist hash lock'],
      ['Proxy Kill-Switch', 'Hard output wire errDelegateCallBlocked = 1'],
      ['Velocity Register', '8-bit stateful LATCH epoch accumulator + emergency latch'],
    ],
    href: '/circuits',
    cta: 'Inspect Circuit Studio',
  },
  {
    id: 'deweb',
    step: '02',
    icon: DeWebShieldIcon,
    title: 'DeWEB SSTORE2 Zero-CDN Shell',
    subtitle: '13.6 KB self-verifying bundle stored permanently on X Layer',
    image: '/images/monolith-wafer.jpg',
    imageAlt: 'Monolithic TapeVault wafer and byte-verified DeWEB architecture',
    summary:
      'DNS registrars, CDNs, and cloud buckets are single points of compromise. TapeVault mirrors a compact offline-capable signing interface inside X Layer SiteRegistry chunks.',
    specs: [
      ['Distribution', 'SSTORE2 on-chain chunks — zero AWS/Cloudflare CDN'],
      ['Integrity Lock', 'SubtleCrypto live SHA-256 verification before signing'],
      ['Signer Safety', 'Full EIP-712 calldata & whitelist audit before wallet prompt'],
    ],
    href: '/deweb',
    cta: 'Verify DeWEB Mirror',
  },
  {
    id: 'tapesend',
    step: '03',
    icon: TapeSendWaveIcon,
    title: 'TapeSend X25519 Encrypted Bus',
    subtitle: 'Quorum coordination over DeWebHub with zero Web2 relay servers',
    image: '/images/hero-silicon-die.jpg',
    imageAlt: 'TapeSend encrypted multisig coordination architecture',
    summary:
      'Cosigners publish X25519 public keys on-chain and exchange pending EIP-712 signatures encrypted with XChaCha20-Poly1305 — keeping every proposal confidential until quorum execution.',
    specs: [
      ['Cipher Suite', 'X25519 ECDH + BLAKE2b KDF + XChaCha20-Poly1305 AEAD'],
      ['Transport Layer', 'Live X Layer DeWebHub (0xe61A...25ee) inbox/outbox'],
      ['Signature Order', 'Strict ascending signer sort required by SiliconSafeVault'],
    ],
    href: '/tapesend',
    cta: 'Open TapeSend Bus',
  },
] as const;

const CUSTOMER_TRACKS = [
  {
    id: 'exchanges',
    label: 'Exchanges & Sweeps',
    icon: Building2,
    headline: 'Eliminate blind-signed cold-to-hot wallet sweeps.',
    summary:
      'Even if an attacker compromises a web CDN or injects frontend JavaScript, the pinned TAP-02 circuit blocks DELEGATECALL proxy swaps physically at the gate level.',
    highlights: [
      'Hardware DELEGATECALL kill-switch',
      'DeWEB zero-CDN shell verification',
      'Whitelisted counterparty locks',
    ],
  },
  {
    id: 'daos',
    label: 'DAO Treasuries',
    icon: Landmark,
    headline: 'Enforce hard epoch caps inside immutable registers.',
    summary:
      'Cumulative treasury outflows track inside stateful 8-bit silicon LATCH registers, while encrypted TapeSend keeps pending governance moves private until execution.',
    highlights: [
      '8-bit stateful LATCH outflow caps',
      'Single-signer emergency freeze latch',
      'Custom etched DAO policy chips',
    ],
  },
  {
    id: 'funds',
    label: 'Funds & OTC Desks',
    icon: TrendingUp,
    headline: 'Move liquidity fast without centralized MPC lock-in.',
    summary:
      'Self-custodial vaults on OKX X Layer give partners hardware-enforced trading venue limits, predictable flat SaaS tiers, and zero AUM custody extraction.',
    highlights: [
      '100% self-custodial smart vault',
      'Real EIP-712 signer verification',
      'Sub-cent X Layer settlement gas',
    ],
  },
  {
    id: 'protocols',
    label: 'Protocol Admin Multisigs',
    icon: Layers,
    headline: 'Separate routine ops from emergency protocol upgrades.',
    summary:
      'Require hardware-verified whitelists and higher quorum pins for treasury disbursements while single-signer emergency freeze latches halt anomalies in one block.',
    highlights: [
      'Immutable constructor circuit pinning',
      'Zero upgradeable proxy backdoors',
      'Real-time OKLink auditability',
    ],
  },
] as const;

const COMPARISON_ROWS = [
  {
    feature: 'Frontend Tamper Protection',
    siliconsafe: 'DeWEB SSTORE2 + live SHA-256 lock',
    safe: 'Mutable Web2 CDN / DNS / S3',
    mpc: 'Proprietary web console & vendor app',
  },
  {
    feature: 'DELEGATECALL Proxy Hijack',
    siliconsafe: 'Physically reverted by TAP-02 silicon',
    safe: 'Allowed by default unless Guard added',
    mpc: 'Vendor off-chain policy engine',
  },
  {
    feature: 'Treasury Spend Ceilings',
    siliconsafe: 'Stateful 8-bit on-chain LATCH register',
    safe: 'Requires external allowance module',
    mpc: 'Centralized off-chain rate limits',
  },
  {
    feature: 'Pending Proposal Privacy',
    siliconsafe: 'X25519 + XChaCha20-Poly1305 on-chain bus',
    safe: 'Public transaction-service REST API',
    mpc: 'Vendor-logged server queue',
  },
  {
    feature: 'Custody & Pricing Model',
    siliconsafe: '100% self-custodial · Flat SaaS tiers',
    safe: 'Self-custodial · Unbounded risk exposure',
    mpc: 'Vendor lock-in · AUM bps / annual enterprise fee',
  },
] as const;

const PRICING_PLANS = [
  {
    id: 'starter',
    name: 'Starter DAO',
    monthly: '$49',
    annual: '$39',
    was: '$79',
    tag: 'Launch -38%',
    featured: false,
    desc: 'Built for early DAOs and protocol teams securing multisig operations on X Layer.',
    cta: 'Activate Starter Plan',
    features: [
      'Up to 2 X Layer Hardware Vaults',
      'CompositeTreasuryBIOS DELEGATECALL Kill-Switch',
      'Calldata Blind-Signing Firewall',
      'Shared DeWEB Integrity Mirror',
    ],
  },
  {
    id: 'growth',
    name: 'Growth Treasury',
    monthly: '$149',
    annual: '$119',
    was: '$199',
    tag: 'Most Popular',
    featured: true,
    desc: 'For scaling protocol reserves and funds requiring custom etched spending policies.',
    cta: 'Activate Growth Vault',
    features: [
      'Unlimited X Layer Vaults & Signer Committees',
      'Custom Etched TAP-02 Policy Chip Studio',
      'Dedicated X Layer DeWEB Container',
      'Encrypted TapeSend Signer Coordination',
    ],
  },
  {
    id: 'institutional',
    name: 'Institutional Desk',
    monthly: '$399',
    annual: '$319',
    was: '$599',
    tag: 'Launch -33%',
    featured: false,
    desc: 'For exchanges and OTC custodians requiring bespoke audited circuits and audit automation.',
    cta: 'Configure Institutional',
    features: [
      'Bespoke FabX TAP-02 Circuit Audits',
      'Dedicated RPC Failover & Incident SLA',
      'Autonomous OpenAPI 3.1 & MCP Verification',
      'Custom On-Chain Counterparty Compliance',
    ],
  },
] as const;

export default function HomePage() {
  const { biosCircuit } = useVault();
  const [simMode, setSimMode] = useState<'attack' | 'valid'>('attack');
  const [activeThreatId, setActiveThreatId] = useState<(typeof THREAT_VECTORS)[number]['id']>('supply-chain');
  const [activeArchId, setActiveArchId] = useState<(typeof ARCHITECTURE_CHAPTERS)[number]['id']>('silicon');
  const [activeTrack, setActiveTrack] = useState<(typeof CUSTOMER_TRACKS)[number]['id']>('exchanges');
  const [billing, setBilling] = useState<'annual' | 'monthly'>('annual');

  const liveEval = useMemo(() => {
    const isAttack = simMode === 'attack';
    const calldata = isAttack ? PROXY_HIJACK_CALLDATA : VALID_TRANSFER_CALLDATA;
    const decoded = decodeAndAuditCalldata(calldata, isAttack ? 1 : 0);
    const chip = evaluateCompositeBIOS(biosCircuit, packCompositeState(12, false), {
      isDelegateCall: isAttack,
      isWhitelisted: true,
      txAmountTier: 25,
      epochCapTier: 140,
      signerMask: 0b00111,
      require3of5: true,
      triggerFreeze: false,
      resetEpochOrUnfreeze: false,
    });
    return { isAttack, decoded, chip };
  }, [biosCircuit, simMode]);

  const activeThreat = THREAT_VECTORS.find((v) => v.id === activeThreatId) ?? THREAT_VECTORS[0];
  const activeArch = ARCHITECTURE_CHAPTERS.find((c) => c.id === activeArchId) ?? ARCHITECTURE_CHAPTERS[0];
  const currentTrack = CUSTOMER_TRACKS.find((t) => t.id === activeTrack) ?? CUSTOMER_TRACKS[0];

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--ink)]">
      <MarketingNavbar />

      {/* Rule 8: pt-20 clears the fixed frosted glass navbar */}
      <main className="pt-20">
        {/* 1. Executive Split Hero + Live Interactive TAP-02 Gate */}
        <section className="max-w-[1180px] mx-auto px-5 sm:px-6 pt-12 pb-20 sm:pt-16 sm:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-center">
            <div className="lg:col-span-6">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--ink-secondary)] mb-5">
                <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />
                Live on OKX X Layer Mainnet (Chain 196)
              </div>

              <h1 className="font-display text-[clamp(2.35rem,4.6vw,3.65rem)] font-bold leading-[1.05] tracking-[-0.03em] text-balance">
                Treasury custody enforced in silicon.{' '}
                <span className="text-[var(--ink-muted)] font-medium">
                  Never trust a browser UI again.
                </span>
              </h1>

              <p className="mt-5 text-[16px] sm:text-[17px] text-[var(--ink-secondary)] leading-relaxed max-w-xl">
                Stop blind-signing, DNS hijacks, and unbounded key drains across Web3. TapeVault compiles multisig guardrails into immutable TAP-02 boolean hardware verified at execution.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href="/deploy"
                  className="btn-primary h-11 px-6 rounded-[10px] text-sm font-semibold inline-flex items-center gap-2"
                >
                  Deploy Vault
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/vault"
                  className="btn-secondary h-11 px-5 rounded-[10px] text-sm font-semibold inline-flex items-center gap-2"
                >
                  Open Vault Terminal
                </Link>
              </div>

              <div className="mt-6 inline-flex items-center gap-2 text-xs font-semibold text-[var(--accent)]">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>X Layer Launch Offer: Up to 38% off tiers + 20% annual discount · Zero admin keys</span>
              </div>
            </div>

            {/* Interactive TAP-02 Hardware Gate Proof */}
            <div className="lg:col-span-6">
              <div className="enterprise-card-elevated p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
                  <div>
                    <div className="text-sm font-bold text-[var(--ink)]">TAP-02 Hardware Gate</div>
                    <div className="text-xs text-[var(--ink-muted)]">
                      Live {biosCircuit.gateCount}-gate circuit evaluator
                    </div>
                  </div>
                  <div
                    className="inline-flex p-1 rounded-[10px] bg-[var(--surface-inset)] border border-[var(--border-subtle)] gap-1"
                    role="tablist"
                    aria-label="Transaction simulation mode"
                  >
                    <button
                      type="button"
                      onClick={() => setSimMode('attack')}
                      className={`px-3 py-1.5 rounded-[7px] text-xs font-semibold transition-all cursor-pointer ${
                        simMode === 'attack'
                          ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                          : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                      }`}
                    >
                      Proxy Hijack
                    </button>
                    <button
                      type="button"
                      onClick={() => setSimMode('valid')}
                      className={`px-3 py-1.5 rounded-[7px] text-xs font-semibold transition-all cursor-pointer ${
                        simMode === 'valid'
                          ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                          : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                      }`}
                    >
                      Valid Sweep
                    </button>
                  </div>
                </div>

                <div className="mt-4 space-y-2.5">
                  <div className="p-3.5 rounded-[14px] bg-[var(--surface-inset)] border border-[var(--border-subtle)] flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-[var(--ink)]">
                        1. Calldata Disassembler
                      </div>
                      <div className="text-xs text-[var(--ink-secondary)] truncate">
                        {liveEval.decoded.summary}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-[10px] text-[11px] font-bold shrink-0 ${
                        liveEval.isAttack
                          ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                          : 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      }`}
                    >
                      {liveEval.isAttack ? 'FLAGGED' : 'VERIFIED'}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-[14px] bg-[var(--surface-inset)] border border-[var(--border-subtle)] flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-[var(--ink)]">
                        2. {biosCircuit.name}
                      </div>
                      <div className="text-xs text-[var(--ink-secondary)] truncate">
                        {liveEval.chip.errDelegateCallBlocked
                          ? 'Output bit 1 tripped: DELEGATECALL prohibited'
                          : 'Within cap · 3-of-5 quorum pins high'}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-[10px] text-[11px] font-bold shrink-0 ${
                        liveEval.chip.allowExec
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'bg-[var(--danger-soft)] text-[var(--danger)]'
                      }`}
                    >
                      {liveEval.chip.allowExec ? 'ALLOW = 1' : 'REVERTED'}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-[14px] bg-[var(--surface-inset)] border border-[var(--border-subtle)] flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-[var(--ink)]">
                        3. X Layer Settlement Vault
                      </div>
                      <div className="text-xs text-[var(--ink-secondary)] truncate">
                        {liveEval.chip.allowExec
                          ? 'Netlist keccak256 matched · Epoch register updated'
                          : '0 wei moved · Vault LATCH integrity intact'}
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-[10px] text-[11px] font-bold shrink-0 bg-[var(--accent-soft)] text-[var(--accent)]">
                      {liveEval.chip.allowExec ? 'SETTLED' : 'SECURED'}
                    </span>
                  </div>
                </div>

                <div className="mt-4 pt-3.5 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--ink-muted)]">
                  <span>Real TAP-02 netlist simulation</span>
                  <Link href="/audit" className="font-semibold text-[var(--accent)] hover:underline">
                    Fuzz with AI Judge →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. The Multi-Billion-Dollar Custody Failure Landscape */}
        <section id="threats" className="py-20 sm:py-24 border-t border-[var(--border-subtle)] bg-[var(--surface)]">
          <div className="max-w-[1180px] mx-auto px-5 sm:px-6">
            <div className="max-w-2xl mb-12">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--danger)] mb-3">
                <ShieldAlert className="w-4 h-4" />
                Why Software Multisigs Fail Under Pressure
              </div>
              <h2 className="font-display text-[clamp(1.75rem,3vw,2.5rem)] font-bold leading-[1.1] text-[var(--ink)]">
                Four attack surfaces that drain modern treasuries.
              </h2>
              <p className="mt-3 text-base text-[var(--ink-secondary)] leading-relaxed">
                From BadgerDAO and Curve DNS compromises to Ledger NPM supply-chain poisoning, Bybit Safe{`{Wallet}`} tampering, and unbounded admin key drains — smart contracts alone never verify the human layer.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5 space-y-2.5">
                {THREAT_VECTORS.map((vec) => {
                  const Icon = vec.icon;
                  const active = vec.id === activeThreatId;
                  return (
                    <button
                      key={vec.id}
                      type="button"
                      onClick={() => setActiveThreatId(vec.id)}
                      className={`w-full text-left p-4 rounded-[14px] border transition-all cursor-pointer flex items-start gap-3.5 ${
                        active
                          ? 'bg-[var(--bg)] border-[var(--accent)] shadow-[var(--shadow-card)]'
                          : 'bg-transparent border-[var(--border-subtle)] hover:bg-[var(--bg)]'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-[10px] shrink-0 inline-flex items-center justify-center ${
                          active
                            ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'bg-[var(--surface-inset)] text-[var(--ink-muted)]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-[var(--ink-muted)]">{vec.tag}</div>
                        <div className="font-display text-sm sm:text-[15px] font-bold text-[var(--ink)] mt-0.5">
                          {vec.title}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="lg:col-span-7 enterprise-card-elevated p-6 sm:p-8 space-y-6">
                <div>
                  <div className="text-xs font-semibold text-[var(--danger)]">
                    Historical &amp; Active Threat Surface
                  </div>
                  <h3 className="font-display text-xl sm:text-2xl font-bold text-[var(--ink)] mt-1">
                    {activeThreat.title}
                  </h3>
                  <div className="text-xs text-[var(--ink-muted)] mt-1.5">{activeThreat.incidents}</div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 rounded-[14px] bg-[var(--danger-soft)] border border-[var(--danger-border)]">
                    <div className="text-xs font-bold text-[var(--danger)] mb-1.5">
                      Legacy Multisig Failure
                    </div>
                    <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed">
                      {activeThreat.failureMode}
                    </p>
                  </div>

                  <div className="p-4 rounded-[14px] bg-[var(--accent-soft)] border border-[var(--accent-border)]">
                    <div className="text-xs font-bold text-[var(--accent)] mb-1.5">
                      TapeVault Hardware Invariant
                    </div>
                    <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed">
                      {activeThreat.defense}
                    </p>
                  </div>
                </div>

                <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] text-xs">
                  <span className="text-[var(--ink-muted)]">
                    Verified at EVM execution inside SiliconSafeVault.sol
                  </span>
                  <Link href="/circuits" className="font-semibold text-[var(--accent)] hover:underline">
                    Inspect Circuit Logic →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Interactive Scrollytelling 3-Layer TapeOut Architecture */}
        <section id="architecture" className="py-20 sm:py-24 border-t border-[var(--border-subtle)]">
          <div className="max-w-[1180px] mx-auto px-5 sm:px-6">
            <div className="max-w-2xl mb-12">
              <h2 className="font-display text-[clamp(1.75rem,3vw,2.5rem)] font-bold leading-[1.1] text-[var(--ink)]">
                Three hardware layers between attackers and your reserve.
              </h2>
              <p className="mt-3 text-base text-[var(--ink-secondary)] leading-relaxed">
                Select any layer to inspect how TapeOut silicon execution, on-chain DeWEB mirrors, and encrypted TapeSend routing fit together.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-9 items-start">
              <div className="lg:col-span-5 space-y-3.5">
                {ARCHITECTURE_CHAPTERS.map((chapter) => {
                  const Icon = chapter.icon;
                  const active = chapter.id === activeArchId;
                  return (
                    <button
                      key={chapter.id}
                      type="button"
                      onClick={() => setActiveArchId(chapter.id)}
                      className={`w-full text-left p-5 rounded-[16px] border transition-all cursor-pointer flex items-start gap-4 ${
                        active
                          ? 'bg-[var(--surface)] border-[var(--accent)] shadow-[var(--shadow-elevated)]'
                          : 'bg-[var(--surface)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <Icon className="w-9 h-9 shrink-0" />
                      <div>
                        <div className="text-[11px] font-semibold text-[var(--accent)]">
                          Layer {chapter.step}
                        </div>
                        <h3 className="font-display text-base font-bold text-[var(--ink)] mt-0.5">
                          {chapter.title}
                        </h3>
                        <p className="text-[13px] text-[var(--ink-secondary)] mt-1 leading-relaxed">
                          {chapter.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="lg:col-span-7 enterprise-card-elevated overflow-hidden">
                <div className="aspect-[16/9] bg-[var(--well-bg)] overflow-hidden border-b border-[var(--border-subtle)]">
                  <img
                    src={activeArch.image}
                    alt={activeArch.imageAlt}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-6 sm:p-7 space-y-5">
                  <div>
                    <h3 className="font-display text-xl font-bold text-[var(--ink)]">
                      {activeArch.title}
                    </h3>
                    <p className="mt-2 text-sm text-[var(--ink-secondary)] leading-relaxed">
                      {activeArch.summary}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {activeArch.specs.map(([k, v]) => (
                      <div
                        key={k}
                        className="p-3 rounded-[12px] bg-[var(--surface-inset)] border border-[var(--border-subtle)]"
                      >
                        <div className="text-[11px] font-semibold text-[var(--ink-muted)]">{k}</div>
                        <div className="text-xs font-semibold text-[var(--ink)] mt-1 leading-snug">
                          {v}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-end">
                    <Link
                      href={activeArch.href}
                      className="btn-secondary h-10 px-4 rounded-[10px] text-xs font-semibold inline-flex items-center gap-2"
                    >
                      {activeArch.cta}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4. Built for Real Treasury Teams */}
        <section id="solutions" className="py-20 sm:py-24 border-t border-[var(--border-subtle)] bg-[var(--surface)]">
          <div className="max-w-[1180px] mx-auto px-5 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-6 space-y-5">
              <h2 className="font-display text-[clamp(1.75rem,3vw,2.4rem)] font-bold leading-[1.1]">
                Built for teams that cannot afford one bad signature.
              </h2>

              <div className="flex flex-wrap gap-2">
                {CUSTOMER_TRACKS.map((track) => {
                  const Icon = track.icon;
                  const active = activeTrack === track.id;
                  return (
                    <button
                      key={track.id}
                      type="button"
                      onClick={() => setActiveTrack(track.id)}
                      className={`h-10 px-4 rounded-[10px] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                          : 'bg-[var(--bg)] text-[var(--ink-secondary)] border-[var(--border-subtle)] hover:text-[var(--ink)]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {track.label}
                    </button>
                  );
                })}
              </div>

              <div className="p-6 rounded-[18px] bg-[var(--bg)] border border-[var(--border-subtle)] space-y-4">
                <h3 className="font-display text-xl font-bold text-[var(--ink)]">
                  {currentTrack.headline}
                </h3>
                <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
                  {currentTrack.summary}
                </p>
                <ul className="space-y-2 pt-1 text-[13px] text-[var(--ink)]">
                  {currentTrack.highlights.map((h) => (
                    <li key={h} className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-[var(--accent)] shrink-0" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* 5. Competitive Comparison Matrix */}
            <div id="comparison" className="lg:col-span-6 enterprise-card p-6 sm:p-7">
              <div className="flex items-center justify-between mb-5">
                <h3 className="font-display text-lg font-bold text-[var(--ink)]">
                  TapeVault vs. Safe&#123;Wallet&#125; vs. MPC
                </h3>
                <span className="text-xs font-semibold text-[var(--accent)]">Security Matrix</span>
              </div>

              <div className="space-y-3">
                {COMPARISON_ROWS.map((row) => (
                  <div
                    key={row.feature}
                    className="p-3.5 rounded-[12px] bg-[var(--surface-inset)] border border-[var(--border-subtle)] space-y-2"
                  >
                    <div className="text-xs font-bold text-[var(--ink)]">{row.feature}</div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <div className="text-[var(--accent)] font-semibold">
                        <span className="block text-[10px] text-[var(--ink-muted)] font-medium">
                          TapeVault
                        </span>
                        {row.siliconsafe}
                      </div>
                      <div className="text-[var(--ink-secondary)]">
                        <span className="block text-[10px] text-[var(--ink-muted)] font-medium">
                          Safe&#123;Wallet&#125;
                        </span>
                        {row.safe}
                      </div>
                      <div className="text-[var(--ink-secondary)]">
                        <span className="block text-[10px] text-[var(--ink-muted)] font-medium">
                          Centralized MPC
                        </span>
                        {row.mpc}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-5 pt-4 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs">
                <span className="text-[var(--ink-muted)]">100% self-custodial · Zero upgrade keys</span>
                <Link href="/deploy" className="font-semibold text-[var(--accent)] hover:underline">
                  Provision on X Layer →
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* 6. Accessible Launch-Discounted Pricing */}
        <section id="pricing" className="py-20 sm:py-24 border-t border-[var(--border-subtle)]">
          <div className="max-w-[1180px] mx-auto px-5 sm:px-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5 mb-10">
              <div className="max-w-xl">
                <h2 className="font-display text-[clamp(1.75rem,3vw,2.5rem)] font-bold leading-[1.1]">
                  Accessible custody pricing.
                </h2>
                <p className="mt-2.5 text-base text-[var(--ink-secondary)]">
                  Reduced X Layer launch pricing settled directly on-chain in USDT0 or OKB. Lock in 20% off with annual billing and activate straight into vault setup.
                </p>
              </div>

              <div
                className="inline-flex p-1 rounded-[10px] bg-[var(--surface)] border border-[var(--border-subtle)] gap-1 self-start sm:self-auto"
                role="tablist"
                aria-label="Billing cadence"
              >
                <button
                  type="button"
                  onClick={() => setBilling('monthly')}
                  className={`px-3.5 py-2 rounded-[7px] text-xs font-semibold cursor-pointer transition-colors ${
                    billing === 'monthly'
                      ? 'bg-[var(--ink)] text-[var(--bg)]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setBilling('annual')}
                  className={`px-3.5 py-2 rounded-[7px] text-xs font-semibold cursor-pointer transition-colors ${
                    billing === 'annual'
                      ? 'bg-[var(--ink)] text-[var(--bg)]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                  }`}
                >
                  Annual (Save 20%)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {PRICING_PLANS.map((plan) => {
                const shownPrice = billing === 'annual' ? plan.annual : plan.monthly;
                return (
                  <div
                    key={plan.name}
                    className={`rounded-[18px] p-7 bg-[var(--surface)] border flex flex-col justify-between transition-shadow ${
                      plan.featured
                        ? 'border-[var(--accent)] shadow-[var(--shadow-elevated)]'
                        : 'border-[var(--border-subtle)] shadow-[var(--shadow-card)]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-lg font-bold text-[var(--ink)]">
                          {plan.name}
                        </h3>
                        <span className="px-2.5 py-1 rounded-[10px] bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-bold">
                          {plan.tag}
                        </span>
                      </div>

                      <div className="mt-5 flex items-baseline gap-2.5">
                        <span className="font-display text-[42px] font-bold leading-none tabular-nums text-[var(--ink)]">
                          {shownPrice}
                        </span>
                        <span className="text-base text-[var(--ink-muted)] line-through tabular-nums">
                          {plan.was}
                        </span>
                        <span className="text-xs text-[var(--ink-muted)]">/ mo</span>
                      </div>

                      <p className="mt-3 text-[13.5px] text-[var(--ink-secondary)] pb-5 border-b border-[var(--border-subtle)] leading-relaxed">
                        {plan.desc}
                      </p>

                      <ul className="mt-5 space-y-3 text-[13.5px] text-[var(--ink-secondary)]">
                        {plan.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-2.5">
                            <Check className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <Link
                      href={`/deploy?plan=${plan.id}&billing=${billing}`}
                      className={`mt-7 w-full h-11 rounded-[10px] text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                        plan.featured ? 'btn-primary' : 'btn-secondary'
                      }`}
                    >
                      {plan.cta}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 7. Live X Layer Mainnet & AI Judge Trust Strip */}
        <section className="py-14 border-t border-[var(--border-subtle)] bg-[var(--surface)]">
          <div className="max-w-[1180px] mx-auto px-5 sm:px-6 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="text-xs font-semibold text-[var(--accent)]">
                  Verified On-Chain Mainnet Infrastructure
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[var(--ink)] mt-1">
                  Inspect live contracts on OKX X Layer &amp; test our AI Judge API
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <Link
                  href="/audit"
                  className="btn-secondary h-10 px-4 rounded-[10px] text-xs font-semibold inline-flex items-center gap-2"
                >
                  <Terminal className="w-3.5 h-3.5 text-[var(--accent)]" />
                  AI Judge Console
                </Link>
                <a
                  href="/api/openapi.json"
                  target="_blank"
                  rel="noreferrer"
                  className="btn-secondary h-10 px-4 rounded-[10px] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  OpenAPI 3.1
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {[
                ['SiliconSafeFactory', XLAYER_CONTRACTS.siliconSafeFactory],
                ['Genesis Vault', XLAYER_CONTRACTS.genesisVault],
                ['TAP-02 Reference CPU', XLAYER_CONTRACTS.tap02ReferenceProcessor],
                ['SiliconSafeHerald', XLAYER_CONTRACTS.siliconSafeHerald],
              ].map(([label, address]) => (
                <a
                  key={label}
                  href={`${XLAYER_EXPLORER}/address/${address}`}
                  target="_blank"
                  rel="noreferrer"
                  className="p-4 rounded-[14px] bg-[var(--bg)] border border-[var(--border-subtle)] hover:border-[var(--accent)] transition-colors flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--ink)]">{label}</div>
                    <div className="text-xs font-mono text-[var(--ink-muted)] truncate mt-0.5">
                      {address.slice(0, 10)}...{address.slice(-6)}
                    </div>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* Closing CTA Band */}
        <section className="py-16 sm:py-20 border-t border-[var(--border-subtle)]">
          <div className="max-w-[1180px] mx-auto px-5 sm:px-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="max-w-xl">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[var(--ink)]">
                Ready to deploy custody backed by verifiable silicon?
              </h2>
              <p className="mt-2 text-sm sm:text-base text-[var(--ink-secondary)]">
                Connect your wallet to deploy live on OKX X Layer or switch into Gasless Sandbox Mode inside the app.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                href="/deploy?plan=growth&billing=annual"
                className="btn-primary h-11 px-6 rounded-[10px] text-sm font-semibold inline-flex items-center gap-2"
              >
                <Lock className="w-4 h-4" />
                Deploy Growth Vault
              </Link>
              <Link
                href="/vault"
                className="btn-secondary h-11 px-5 rounded-[10px] text-sm font-semibold inline-flex items-center gap-2"
              >
                Launch App
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Clean Enterprise Footer */}
      <footer className="bg-[var(--surface)] border-t border-[var(--border-subtle)] py-14 px-5 sm:px-6 text-xs text-[var(--ink-muted)]">
        <div className="max-w-[1180px] mx-auto grid grid-cols-1 md:grid-cols-4 gap-10">
          <div className="space-y-3">
            <SiliconSafeBrand />
            <p className="leading-relaxed">
              Hardware-enforced institutional multisig custody on OKX X Layer powered by TapeOut Protocol.
            </p>
            <div className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--accent)]">
              <ShieldCheck className="w-3.5 h-3.5" />
              SHA: {DEWEB_MANIFEST_SHA256.slice(0, 14)}...
            </div>
          </div>

          <div>
            <div className="font-semibold text-[var(--ink)] mb-3">Platform</div>
            <ul className="space-y-2">
              <li><Link href="/deploy" className="hover:text-[var(--ink)]">Deploy New Vault</Link></li>
              <li><Link href="/vault" className="hover:text-[var(--ink)]">Vault Terminal</Link></li>
              <li><Link href="/circuits" className="hover:text-[var(--ink)]">Policy Chip Studio</Link></li>
              <li><Link href="/tapesend" className="hover:text-[var(--ink)]">TapeSend E2E Bus</Link></li>
              <li><Link href="/deweb" className="hover:text-[var(--ink)]">DeWEB Integrity Mirror</Link></li>
            </ul>
          </div>

          <div>
            <div className="font-semibold text-[var(--ink)] mb-3">Verification &amp; Judges</div>
            <ul className="space-y-2">
              <li><Link href="/audit" className="hover:text-[var(--ink)]">Interactive Audit Console</Link></li>
              <li><a href="/api/openapi.json" target="_blank" rel="noreferrer" className="hover:text-[var(--ink)]">OpenAPI 3.1 Schema</a></li>
              <li><a href="/api/judge/manifest" target="_blank" rel="noreferrer" className="hover:text-[var(--ink)]">Live Telemetry Manifest</a></li>
              <li><a href="/llms.txt" target="_blank" rel="noreferrer" className="hover:text-[var(--ink)]">llms.txt Specification</a></li>
            </ul>
          </div>

          <div>
            <div className="font-semibold text-[var(--ink)] mb-3">Live X Layer Mainnet</div>
            <ul className="space-y-2">
              <li>
                <a
                  href={`${XLAYER_EXPLORER}/address/${XLAYER_CONTRACTS.siliconSafeFactory}`}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[var(--ink)]"
                >
                  SiliconSafeFactory (196)
                </a>
              </li>
              <li>
                <a
                  href={`${XLAYER_EXPLORER}/address/${XLAYER_CONTRACTS.genesisVault}`}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[var(--ink)]"
                >
                  Genesis SiliconSafeVault
                </a>
              </li>
              <li>
                <a
                  href={`${XLAYER_EXPLORER}/address/${XLAYER_CONTRACTS.siteRegistry}`}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[var(--ink)]"
                >
                  SiteRegistry SSTORE2
                </a>
              </li>
              <li>
                <a
                  href={`${XLAYER_EXPLORER}/address/${XLAYER_CONTRACTS.deWebHub}`}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[var(--ink)]"
                >
                  DeWebHub X25519 AEAD
                </a>
              </li>
            </ul>
          </div>
        </div>
      </footer>
    </div>
  );
}
