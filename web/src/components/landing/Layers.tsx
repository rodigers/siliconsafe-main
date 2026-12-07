'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Frame } from './Frame';
import { Reveal } from '@/components/Motion';
import { AttackFlow } from './AttackFlow';
import { DieIcon, KeysIcon, VaultIcon } from './Assets';
import { EnvelopeDemo, EpochDemo, IntegrityDemo } from './Demos';

interface LayerStep {
  id: string;
  title: string;
  body: string;
  facts: [string, string, string];
}

const STEPS: LayerStep[] = [
  {
    id: 'deweb',
    title: "The page you sign on can't be swapped",
    body: "The signing interface is a single 13.6 KB file stored in X Layer's SiteRegistry. Your browser hashes it and compares the result to the pinned value before any wallet prompt.",
    facts: [
      'Served from chain storage, no CDN',
      'Zero third-party scripts',
      'SHA-256 checked in your browser',
    ],
  },
  {
    id: 'tapesend',
    title: 'Signers coordinate in ciphertext',
    body: 'Cosigners exchange pending proposals encrypted end to end through DeWebHub on X Layer. No hosted queue ever sees the amounts or destinations.',
    facts: [
      'X25519 key agreement',
      'XChaCha20-Poly1305 encryption',
      'Digest verifiable on DeWebHub',
    ],
  },
  {
    id: 'tap02',
    title: 'A circuit has the last word',
    body: 'The vault calls a logic circuit pinned by its keccak256. It blocks DELEGATECALL, checks the whitelist and quorum, and keeps a running spend total in latches that no signer can overwrite.',
    facts: [
      '392 NAND and LATCH gates',
      '8-bit epoch spend register',
      'Netlist hash pinned in the vault',
    ],
  },
];

function renderDemo(index: number) {
  if (index === 0) return <IntegrityDemo />;
  if (index === 1) return <EnvelopeDemo />;
  return <EpochDemo />;
}

export function Layers() {
  const [active, setActive] = useState(0);
  const stepRefs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    const nodes = stepRefs.current.filter((n): n is HTMLDivElement => n !== null);
    if (nodes.length === 0) return;

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = Number((entry.target as HTMLElement).dataset.idx);
            if (!Number.isNaN(idx)) setActive(idx);
          }
        }
      },
      { rootMargin: '-45% 0px -45% 0px', threshold: 0 }
    );

    nodes.forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, []);

  return (
    <section
      id="layers"
      data-theme="dark"
      className="scroll-mt-20 theme-scope relative overflow-hidden py-16 sm:py-20 md:py-32"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: 'var(--wash-cool), var(--wash-signal)' }}
      />
      <div className="max-w-[1240px] mx-auto px-5 sm:px-8">
        <Reveal className="max-w-[50rem]">
          <h2 className="font-display font-bold text-[clamp(2.4rem,5.2vw,4.75rem)] tracking-[-0.04em] leading-[0.98] [text-wrap:balance]">
            Three layers, each one checkable.
          </h2>
          <p className="mt-6 text-[18px] leading-[1.55] text-[var(--ink-secondary)] max-w-[60ch]">
            Before a coin moves, the page is verified, the proposal is private, and a circuit
            has the last word.
          </p>
        </Reveal>

        <Reveal className="mt-12 lg:mt-16">
          <AttackFlow />
        </Reveal>

        <div className="mt-14 lg:mt-20 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          {/* Left: scrolling steps */}
          <div className="lg:col-span-5 space-y-16 lg:space-y-0">
            {STEPS.map((step, idx) => (
              <div
                key={step.id}
                ref={(el) => {
                  stepRefs.current[idx] = el;
                }}
                data-idx={idx}
                className="lg:min-h-[78vh] flex flex-col justify-center"
              >
                <div
                  className={`transition-opacity duration-200 ${
                    active === idx ? 'lg:opacity-100' : 'lg:opacity-45'
                  }`}
                >
                  <span className="icon-pop mb-5 inline-flex h-14 w-14 items-center justify-center rounded-[18px] border border-[var(--border-subtle)] bg-[var(--surface)] shadow-[var(--shadow-card)] text-[var(--ink)]">
                    {idx === 0 ? <VaultIcon size={34} /> : idx === 1 ? <KeysIcon size={34} /> : <DieIcon size={34} />}
                  </span>
                  <h3 className="font-display font-bold text-[clamp(1.5rem,2.4vw,2.1rem)] tracking-[-0.03em] leading-[1.1] text-[var(--ink)]">
                    {step.title}
                  </h3>
                  <p className="mt-4 text-[18px] leading-[1.55] text-[var(--ink-secondary)] max-w-[48ch]">
                    {step.body}
                  </p>
                  <dl className="mt-6 space-y-2">
                    {step.facts.map((fact) => (
                      <div
                        key={fact}
                        className="flex items-center gap-3 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--glass-bg)] px-4 py-3 text-[15px] leading-[1.5] text-[var(--ink)]"
                      >
                        <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-[var(--signal)] shadow-[0_0_10px_var(--signal)]" />
                        <dt className="sr-only">Property</dt>
                        <dd>{fact}</dd>
                      </div>
                    ))}
                  </dl>
                </div>

                {/* Mobile inline demo */}
                <div className="mt-8 lg:hidden">
                  <Frame>{renderDemo(idx)}</Frame>
                </div>
              </div>
            ))}
          </div>

          {/* Right: sticky stage on desktop */}
          <div className="hidden lg:block lg:col-span-7 lg:sticky lg:top-24 self-start">
            <Frame>
              <div key={active} className="stage-in">
                {renderDemo(active)}
              </div>
            </Frame>
          </div>
        </div>
      </div>
    </section>
  );
}
