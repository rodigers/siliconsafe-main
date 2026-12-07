import React from 'react';
import { Reveal } from '@/components/Motion';
import { DieIcon, KeysIcon, Orbs, ShieldFlowIcon, VaultIcon } from './Assets';

interface UseCase {
  title: string;
  promise: string;
  policies: Array<[string, string]>;
}

const USE_CASES: UseCase[] = [
  {
    title: 'Exchanges and custodians',
    promise: 'Move cold storage to hot wallets without trusting the screen.',
    policies: [
      ['Quorum', '3 of 5'],
      ['Epoch cap', 'One day of withdrawals'],
      ['Whitelist', 'Your hot wallets only'],
      ['Freeze', 'Any single signer'],
    ],
  },
  {
    title: 'DAO treasuries',
    promise: 'Let the multisig pay contributors, not drain the treasury.',
    policies: [
      ['Quorum', '3 of 5'],
      ['Epoch cap', 'The monthly budget'],
      ['Whitelist', 'Payroll and grant recipients'],
      ['Coordination', 'Private proposals over TapeSend'],
    ],
  },
  {
    title: 'Funds and OTC desks',
    promise: 'Settle with known counterparties at desk speed.',
    policies: [
      ['Quorum', '2 of 5 under the cap'],
      ['Whitelist', 'Approved venues and counterparties'],
      ['Epoch cap', 'The daily desk limit'],
      ['Freeze', 'Any single signer'],
    ],
  },
  {
    title: 'Protocol teams',
    promise: 'Keep the funds multisig apart from upgrade authority.',
    policies: [
      ['DELEGATECALL', 'Blocked in the circuit'],
      ['Quorum', '3 of 5'],
      ['Whitelist', 'Audited contracts'],
      ['Epoch cap', 'The quarterly budget'],
    ],
  },
];

const ICONS = [VaultIcon, KeysIcon, ShieldFlowIcon, DieIcon];

export function UseCases() {
  return (
    <section
      id="use-cases"
      className="scroll-mt-20 sheet relative overflow-hidden py-16 sm:py-20 md:py-32 bg-[var(--bg)] text-[var(--ink)]"
    >
      <Orbs tone="signal" />
      <div className="relative max-w-[1240px] mx-auto px-5 sm:px-8">
        <Reveal className="max-w-[54rem]">
          <h2 className="font-display font-bold text-[clamp(2.4rem,5.2vw,4.75rem)] tracking-[-0.04em] leading-[1] [text-wrap:balance]">
            Built for teams that can&apos;t afford one wrong signature.
          </h2>
          <p className="mt-5 text-[13px] leading-[1.4] text-[var(--ink-muted)]">
            Example starting policies. Every value is editable at deploy.
          </p>
        </Reveal>

        <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-5 lg:gap-6">
          {USE_CASES.map((item, idx) => {
            const Icon = ICONS[idx % ICONS.length];
            return (
              <Reveal
                key={item.title}
                index={idx % 2}
                className="lift flex flex-col rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] shadow-[var(--shadow-card)] p-6 sm:p-8"
              >
                <span className="icon-pop inline-flex h-14 w-14 items-center justify-center rounded-[18px] border border-[var(--border-subtle)] bg-[var(--surface-inset)] text-[var(--ink)]">
                  <Icon size={34} />
                </span>
                <h3 className="mt-6 font-display font-bold text-[clamp(1.5rem,2.2vw,1.9rem)] leading-[1.12] text-[var(--ink)]">
                  {item.title}
                </h3>
                <p className="mt-3 text-[17px] leading-[1.6] text-[var(--ink-secondary)] max-w-[44ch]">
                  {item.promise}
                </p>
                <dl className="mt-6 pt-2 border-t border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
                  {item.policies.map(([term, def]) => (
                    <div
                      key={term}
                      className="py-3 grid grid-cols-1 sm:grid-cols-[9rem_1fr] gap-1 sm:gap-4 text-[15px] leading-[1.5]"
                    >
                      <dt className="text-[var(--ink-muted)]">{term}</dt>
                      <dd className="text-[var(--ink)] font-medium">{def}</dd>
                    </div>
                  ))}
                </dl>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
