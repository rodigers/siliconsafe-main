import { Reveal } from '@/components/Motion';
import React from 'react';
import {
  BadgeDollarSign,
  Check,
  Code2,
  Cpu,
  Gauge,
  KeyRound,
  Lock,
  Minus,
  ShieldCheck,
  X,
  type LucideIcon,
} from 'lucide-react';
import { SiliconSafeMark } from '@/components/BrandIcons';

type StatusKind = 'yes' | 'partial' | 'no' | 'na' | 'text';

interface Cell {
  kind: StatusKind;
  sr?: string;
  text: string;
}

interface MatrixRow {
  icon: LucideIcon;
  capability: string;
  siliconsafe: Cell;
  safe: Cell;
  mpc: Cell;
}

const ROWS: MatrixRow[] = [
  {
    icon: ShieldCheck,
    capability: 'Signing page integrity',
    siliconsafe: { kind: 'yes', sr: 'Yes', text: 'Pinned by SHA-256 on-chain' },
    safe: { kind: 'no', sr: 'No', text: 'Hosted web app' },
    mpc: { kind: 'no', sr: 'No', text: 'Vendor console' },
  },
  {
    icon: Code2,
    capability: 'delegatecall to arbitrary code',
    siliconsafe: { kind: 'yes', sr: 'Yes', text: 'Blocked by the circuit' },
    safe: { kind: 'partial', sr: 'Partly', text: 'Allowed unless a guard is added' },
    mpc: { kind: 'na', sr: 'Not applicable', text: 'Off-chain signing' },
  },
  {
    icon: Gauge,
    capability: 'Spending ceiling per epoch',
    siliconsafe: { kind: 'yes', sr: 'Yes', text: 'Stateful register in the circuit' },
    safe: { kind: 'partial', sr: 'Partly', text: 'Allowance module (upgradeable software)' },
    mpc: { kind: 'partial', sr: 'Partly', text: 'Vendor-managed rules' },
  },
  {
    icon: Lock,
    capability: 'Private signer coordination',
    siliconsafe: { kind: 'yes', sr: 'Yes', text: 'End-to-end encrypted, on-chain' },
    safe: { kind: 'partial', sr: 'Partly', text: 'Hosted transaction service by default' },
    mpc: { kind: 'no', sr: 'No', text: 'Vendor server queue' },
  },
  {
    icon: Cpu,
    capability: 'Who can change the rules later',
    siliconsafe: { kind: 'yes', sr: 'Yes', text: 'Nobody, the policy is a pinned circuit' },
    safe: { kind: 'partial', sr: 'Partly', text: 'Owners, through modules and guards' },
    mpc: { kind: 'no', sr: 'No', text: 'The vendor' },
  },
  {
    icon: KeyRound,
    capability: 'Custody',
    siliconsafe: { kind: 'yes', sr: 'Yes', text: 'Self-custody on X Layer' },
    safe: { kind: 'yes', sr: 'Yes', text: 'Self-custody' },
    mpc: { kind: 'partial', sr: 'Partly', text: 'Shared with the vendor' },
  },
  {
    icon: BadgeDollarSign,
    capability: 'Price',
    siliconsafe: { kind: 'text', text: 'From $19 a month' },
    safe: { kind: 'text', text: 'Free app, you assemble the security' },
    mpc: { kind: 'text', text: 'Contract pricing' },
  },
];

function StatusIcon({ kind, featured }: { kind: StatusKind; featured?: boolean }) {
  if (kind === 'text') return null;

  if (kind === 'yes') {
    return (
      <span
        aria-hidden="true"
        className="mt-[2px] h-5 w-5 rounded-full inline-flex items-center justify-center shrink-0"
        style={
          featured
            ? { background: '#c6f24e', color: '#0a0d14' }
            : { background: 'var(--surface-inset)', color: 'var(--ink)' }
        }
      >
        <Check className="w-3 h-3 stroke-[2.6]" />
      </span>
    );
  }

  if (kind === 'partial') {
    return (
      <span
        aria-hidden="true"
        className="mt-[2px] h-5 w-5 rounded-full inline-flex items-center justify-center shrink-0 bg-[var(--amber-soft)] border border-[var(--amber-border)] text-[var(--amber)]"
      >
        <Minus className="w-3 h-3 stroke-[2.5]" />
      </span>
    );
  }

  if (kind === 'na') {
    return (
      <span
        aria-hidden="true"
        className="mt-[2px] h-5 w-5 rounded-full inline-flex items-center justify-center shrink-0 bg-[var(--surface-inset)] text-[var(--ink-muted)]"
      >
        <Minus className="w-3 h-3 stroke-[2]" />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className="mt-[2px] h-5 w-5 rounded-full inline-flex items-center justify-center shrink-0 bg-[var(--danger-soft)] border border-[var(--danger-border)] text-[var(--danger)]"
    >
      <X className="w-3 h-3 stroke-[2.5]" />
    </span>
  );
}

function MatrixCell({ cell, featured = false }: { cell: Cell; featured?: boolean }) {
  return (
    <div className="flex items-start gap-2.5 text-[14.5px] leading-[1.5]">
      <StatusIcon kind={cell.kind} featured={featured} />
      {cell.sr && <span className="sr-only">{cell.sr}: </span>}
      <span
        className={
          featured
            ? 'text-[#edeff3] font-medium'
            : 'text-[var(--ink-secondary)]'
        }
      >
        {cell.text}
      </span>
    </div>
  );
}

export function Matrix() {
  return (
    <section className="pt-0 pb-16 sm:pb-20 md:pb-32 bg-[var(--bg)] text-[var(--ink)]">
      <div className="max-w-[1240px] mx-auto px-5 sm:px-8">
        <Reveal className="max-w-[50rem]">
          <h2 className="font-display font-bold text-[clamp(2.4rem,5.2vw,4.75rem)] tracking-[-0.04em] leading-[0.98] [text-wrap:balance]">
            What changes when the rules can&apos;t be edited.
          </h2>
        </Reveal>

        <Reveal index={1} className="relative mt-12 overflow-x-auto">
          <div className="min-w-[820px] rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface)] shadow-[var(--shadow-elevated)] overflow-hidden">
            <table className="w-full border-collapse text-left table-fixed">
              <thead>
                <tr className="border-b border-[var(--border-subtle)]">
                  <th
                    scope="col"
                    className="w-[27%] px-6 py-5 text-[13px] font-medium text-[var(--ink-muted)] align-middle"
                  >
                    Security &amp; custody capability
                  </th>
                  <th
                    scope="col"
                    className="w-[26%] px-6 py-5 bg-[#0a0d14] text-[#edeff3] border-b border-white/[0.1] align-middle"
                  >
                    <div className="inline-flex items-center gap-2.5">
                      <SiliconSafeMark size={22} />
                      <span className="font-display font-bold text-[17px] tracking-[-0.02em]">
                        SiliconSafe
                      </span>
                    </div>
                  </th>
                  <th
                    scope="col"
                    className="w-[24%] px-6 py-5 text-[16px] font-display font-bold tracking-[-0.02em] text-[var(--ink)] align-middle"
                  >
                    Safe&#123;Wallet&#125;
                  </th>
                  <th
                    scope="col"
                    className="w-[23%] px-6 py-5 text-[16px] font-display font-bold tracking-[-0.02em] text-[var(--ink)] align-middle"
                  >
                    Centralized MPC
                  </th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map((row, idx) => {
                  const Icon = row.icon;
                  const isLast = idx === ROWS.length - 1;
                  return (
                    <tr
                      key={row.capability}
                      className={`transition-colors hover:bg-[var(--accent-soft)] ${isLast ? '' : 'border-b border-[var(--border-subtle)]'}`}
                    >
                      <th
                        scope="row"
                        className="px-6 py-5 text-[14.5px] font-medium text-[var(--ink)] align-top"
                      >
                        <div className="flex items-start gap-3">
                          <span
                            aria-hidden="true"
                            className="mt-0.5 h-7 w-7 rounded-[10px] bg-[var(--surface-inset)] border border-[var(--border-subtle)] inline-flex items-center justify-center shrink-0 text-[var(--ink-secondary)]"
                          >
                            <Icon className="w-3.5 h-3.5" />
                          </span>
                          <span>
                            {row.capability === 'delegatecall to arbitrary code' ? (
                              <>
                                <code className="font-mono text-[13.5px]">delegatecall</code> to
                                arbitrary code
                              </>
                            ) : (
                              row.capability
                            )}
                          </span>
                        </div>
                      </th>
                      <td
                        className={`px-6 py-5 bg-[#0a0d14] align-top ${
                          isLast ? '' : 'border-b border-white/[0.08]'
                        }`}
                      >
                        <MatrixCell cell={row.siliconsafe} featured />
                      </td>
                      <td className="px-6 py-5 align-top">
                        <MatrixCell cell={row.safe} />
                      </td>
                      <td className="px-6 py-5 align-top">
                        <MatrixCell cell={row.mpc} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
