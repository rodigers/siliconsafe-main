'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { CountUp, Reveal } from '@/components/Motion';
import {
  Activity,
  ArrowUpRight,
  Building2,
  Cpu,
  FileCheck2,
  Layers,
  Lock,
  Radio,
  Server,
  ShieldCheck,
  Sliders,
  Sparkles,
  Vault,
  Zap,
  type LucideIcon,
} from 'lucide-react';

type Billing = 'annual' | 'monthly';

interface PlanFeature {
  icon: LucideIcon;
  label: string;
}

interface Plan {
  id: 'starter' | 'growth' | 'institutional';
  name: string;
  tagline: string;
  icon: LucideIcon;
  monthly: number;
  annual: number;
  listPrice: number;
  description: string;
  cta: string;
  featured?: boolean;
  highlights: PlanFeature[];
}

const PLANS: Plan[] = [
  {
    id: 'starter',
    name: 'Starter DAO',
    tagline: 'Core silicon custody',
    icon: Vault,
    monthly: 24,
    annual: 19,
    listPrice: 39,
    description: 'For early DAOs and protocol teams securing multisig operations on X Layer.',
    cta: 'Start Starter',
    highlights: [
      { icon: Layers, label: 'Up to 2 on-chain vaults' },
      { icon: Cpu, label: 'Standard 392-gate policy circuit' },
      { icon: ShieldCheck, label: 'Real-time calldata firewall' },
      { icon: Server, label: 'Shared DeWEB integrity mirror' },
    ],
  },
  {
    id: 'growth',
    name: 'Growth Treasury',
    tagline: 'Most popular',
    icon: Sparkles,
    monthly: 49,
    annual: 39,
    listPrice: 79,
    description: 'For growing reserves and funds that need custom spending policies.',
    cta: 'Start Growth',
    featured: true,
    highlights: [
      { icon: Layers, label: 'Unlimited on-chain vaults' },
      { icon: Cpu, label: 'Standard + custom policy circuits' },
      { icon: ShieldCheck, label: 'Real-time calldata firewall' },
      { icon: Server, label: 'Dedicated DeWEB container' },
      { icon: Radio, label: 'TapeSend X25519 E2E coordination' },
      { icon: Sliders, label: 'Custom policy circuit studio' },
    ],
  },
  {
    id: 'institutional',
    name: 'Institutional Desk',
    tagline: 'Exchanges & OTC',
    icon: Building2,
    monthly: 69,
    annual: 55,
    listPrice: 99,
    description: 'For exchanges and OTC custodians that need bespoke audited circuits.',
    cta: 'Start Institutional',
    highlights: [
      { icon: Layers, label: 'Unlimited vaults & dedicated container' },
      { icon: Radio, label: 'TapeSend E2E + custom circuit studio' },
      { icon: FileCheck2, label: 'Bespoke circuit audit & sign-off' },
      { icon: Activity, label: 'RPC failover & incident SLA' },
      { icon: Lock, label: 'Counterparty compliance exports' },
    ],
  },
];

export function Pricing() {
  const [billing, setBilling] = useState<Billing>('annual');
  const getPrice = (p: Plan) => (billing === 'annual' ? p.annual : p.monthly);

  return (
    <section
      id="pricing"
      className="scroll-mt-20 relative overflow-hidden py-16 sm:py-20 md:py-32 bg-[var(--bg)] text-[var(--ink)] border-t border-[var(--border-subtle)]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: 'var(--wash-cool), var(--wash-signal)' }}
      />
      <div className="relative max-w-[1240px] mx-auto px-5 sm:px-8">
        {/* Section header + billing toggle */}
        <Reveal className="flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          <div className="max-w-[44rem]">
            <h2 className="font-display font-bold text-[clamp(2.4rem,5.2vw,4.75rem)] tracking-[-0.04em] leading-[0.98] [text-wrap:balance]">
              Priced like software, secured like hardware.
            </h2>
            <p className="mt-5 text-[18px] leading-[1.55] text-[var(--ink-secondary)] max-w-[54ch]">
              Launch pricing on every tier. Annual billing saves another 20%.
            </p>
          </div>

          <div
            role="radiogroup"
            aria-label="Billing interval"
            className="inline-flex shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-1 shadow-[inset_0_1px_2px_rgba(10,13,20,0.08)] self-start lg:self-end"
          >
            <button
              type="button"
              role="radio"
              aria-checked={billing === 'monthly'}
              onClick={() => setBilling('monthly')}
              className={`h-9 px-4 rounded-full text-[14px] font-medium whitespace-nowrap cursor-pointer transition-all duration-300 ${
                billing === 'monthly'
                  ? 'bg-[var(--ink)] text-[var(--bg)] shadow-[0_4px_12px_-4px_rgba(10,13,20,0.5)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={billing === 'annual'}
              onClick={() => setBilling('annual')}
              className={`h-9 px-4 rounded-full text-[14px] font-medium whitespace-nowrap cursor-pointer transition-all duration-300 ${
                billing === 'annual'
                  ? 'bg-[var(--ink)] text-[var(--bg)] shadow-[0_4px_12px_-4px_rgba(10,13,20,0.5)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
              }`}
            >
              Annual · -20%
            </button>
          </div>
        </Reveal>

        {/* Elevated 3-Column Tiers */}
        <div className="mt-14 grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          {PLANS.map((plan, pi) => {
            const Icon = plan.icon;
            const price = getPrice(plan);
            const isFeatured = Boolean(plan.featured);

            return (
              <Reveal
                key={plan.id}
                index={pi}
                className={`lift relative rounded-[24px] p-7 sm:p-8 flex flex-col justify-between ${
                  isFeatured
                    ? 'bg-[#0a0d14] text-[#edeff3] border border-white/[0.14] shadow-[0_2px_4px_rgba(10,13,20,0.2),0_36px_70px_-26px_rgba(10,13,20,0.7)]'
                    : 'bg-[var(--surface)] text-[var(--ink)] border border-[var(--border-subtle)] shadow-[var(--shadow-card)]'
                }`}
              >
                {isFeatured && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-40 rounded-t-[24px]"
                    style={{
                      background:
                        'radial-gradient(80% 70% at 50% 0%, rgba(198,242,78,0.18) 0%, rgba(10,13,20,0) 100%)',
                    }}
                  />
                )}

                <div className="relative z-10">
                  <div className="flex items-center justify-between gap-3">
                    <div className="inline-flex items-center gap-2.5">
                      <span
                        className={`icon-pop h-11 w-11 rounded-[14px] inline-flex items-center justify-center border ${
                          isFeatured
                            ? 'bg-[rgba(198,242,78,0.12)] border-[rgba(198,242,78,0.3)] text-[#c6f24e]'
                            : 'bg-[var(--surface-inset)] border-[var(--border-subtle)] text-[var(--ink)]'
                        }`}
                      >
                        <Icon className="w-5 h-5" aria-hidden="true" />
                      </span>
                      <div>
                        <h3 className="font-display font-bold text-[20px] tracking-[-0.03em] leading-tight">
                          {plan.name}
                        </h3>
                        <p
                          className={`text-[13px] ${
                            isFeatured ? 'text-[#8993a5]' : 'text-[var(--ink-muted)]'
                          }`}
                        >
                          {plan.tagline}
                        </p>
                      </div>
                    </div>

                    {isFeatured && (
                      <span
                        className="rounded-full px-3 py-1 text-[12px] font-semibold shrink-0"
                        style={{ background: '#c6f24e', color: '#0a0d14' }}
                      >
                        Recommended
                      </span>
                    )}
                  </div>

                  <div className="mt-7 flex items-baseline gap-2.5">
                    <span className="font-display font-bold text-[56px] leading-none tracking-[-0.04em] num">
                      $<CountUp to={price} trigger="change" duration={650} />
                    </span>
                    <span
                      className={`text-[18px] line-through num ${
                        isFeatured ? 'text-[#8993a5]' : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      ${plan.listPrice}
                    </span>
                    <span
                      className={`text-[14px] ${
                        isFeatured ? 'text-[#b6bdca]' : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      / mo
                    </span>
                  </div>

                  <p
                    className={`mt-4 text-[15px] leading-[1.55] ${
                      isFeatured ? 'text-[#b6bdca]' : 'text-[var(--ink-secondary)]'
                    }`}
                  >
                    {plan.description}
                  </p>

                  <div
                    className={`my-7 h-px ${
                      isFeatured ? 'bg-white/[0.1]' : 'bg-[var(--border-subtle)]'
                    }`}
                  />

                  <ul className="space-y-3.5">
                    {plan.highlights.map((feat) => {
                      const FIcon = feat.icon;
                      return (
                        <li key={feat.label} className="flex items-start gap-3 text-[15px] leading-[1.45]">
                          <FIcon
                            className={`w-[18px] h-[18px] mt-[2px] shrink-0 ${
                              isFeatured ? 'text-[#c6f24e]' : 'text-[var(--ink)]'
                            }`}
                            aria-hidden="true"
                          />
                          <span
                            className={
                              isFeatured ? 'text-[#edeff3]' : 'text-[var(--ink-secondary)]'
                            }
                          >
                            {feat.label}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                <div className="relative z-10 mt-9">
                  <Link
                    href={`/deploy?plan=${plan.id}&billing=${billing}`}
                    className={`w-full h-12 rounded-[14px] text-[15px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                      isFeatured ? 'btn-signal' : 'btn-secondary'
                    }`}
                  >
                    {plan.cta}
                    <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                </div>
              </Reveal>
            );
          })}
        </div>

        {/* Trust strip */}
        <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4 rounded-[20px] shadow-[var(--shadow-card)] border border-[var(--border-subtle)] bg-[var(--surface)] px-6 py-4">
          {[
            { icon: ShieldCheck, text: '100% self-custodial on OKX X Layer' },
            { icon: Cpu, text: '392-gate TAP-02 netlist pinned on-chain' },
            { icon: Zap, text: 'Try every flow free in Gasless Sandbox' },
          ].map((item) => {
            const TIcon = item.icon;
            return (
              <div key={item.text} className="flex items-center gap-3 text-[14px] text-[var(--ink-secondary)]">
                <TIcon className="w-4 h-4 shrink-0 text-[var(--ink)]" aria-hidden="true" />
                <span>{item.text}</span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
