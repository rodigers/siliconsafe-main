'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { sha256 } from '@noble/hashes/sha256';
import { evaluateCompositeBIOS, packCompositeState } from '@circuits/index';
import {
  createInstitutionalSigners,
  openTapeSendPayload,
  sealTapeSendPayload,
  type SealedEnvelope,
} from '@/lib/tapesend';
import { BIOS } from './bios';

function bytesToHex(bytes: Uint8Array): string {
  let out = '0x';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function makeSampleBytes(len: number): Uint8Array {
  const out = new Uint8Array(len);
  let x = 0x9e3779b9;
  for (let i = 0; i < len; i++) {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    out[i] = x & 0xff;
  }
  return out;
}

const PRISTINE_SAMPLE = makeSampleBytes(192);
const PRISTINE_HASH = bytesToHex(sha256(PRISTINE_SAMPLE));

export function IntegrityDemo() {
  const [bytes, setBytes] = useState<Uint8Array>(() => new Uint8Array(PRISTINE_SAMPLE));

  const currentHash = useMemo(() => bytesToHex(sha256(bytes)), [bytes]);
  const matches = currentHash === PRISTINE_HASH;

  const toggleByte = (idx: number) => {
    setBytes((prev) => {
      const next = new Uint8Array(prev);
      next[idx] = next[idx] ^ 0x01;
      return next;
    });
  };

  const reset = () => setBytes(new Uint8Array(PRISTINE_SAMPLE));

  return (
    <div className="p-6 sm:p-8 bg-[var(--surface-inset)] flex flex-col justify-between min-h-[520px] lg:min-h-[560px]">
      <div>
        <div className="flex items-baseline justify-between gap-4">
          <p className="text-[15px] font-medium text-[var(--ink)]">
            Click any byte to flip one bit
          </p>
          <span className="text-[13px] text-[var(--ink-muted)] num">192 B sample</span>
        </div>

        <div
          className="mt-4 grid gap-[3px]"
          style={{ gridTemplateColumns: 'repeat(24, minmax(0, 1fr))' }}
        >
          {Array.from(bytes).map((b, i) => {
            const tampered = b !== PRISTINE_SAMPLE[i];
            const pct = 12 + Math.round((b / 255) * 48);
            return (
              <button
                key={i}
                type="button"
                onClick={() => toggleByte(i)}
                aria-label={`Byte ${i}, click to flip a bit`}
                aria-pressed={tampered}
                className="aspect-square w-full cursor-pointer transition-transform hover:scale-110"
                style={{
                  backgroundColor: tampered
                    ? 'var(--danger)'
                    : `color-mix(in srgb, var(--ink) ${pct}%, transparent)`,
                }}
              />
            );
          })}
        </div>

        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4 pt-5 border-t border-[var(--border-subtle)]">
          <div>
            <p className="text-[13px] text-[var(--ink-muted)]">Pinned on-chain</p>
            <p className="mt-1 font-mono text-[13px] text-[var(--ink-secondary)] break-all">
              {PRISTINE_HASH.slice(0, 22)}...
            </p>
          </div>
          <div>
            <p className="text-[13px] text-[var(--ink-muted)]">Computed in your browser</p>
            <p
              className={`mt-1 font-mono text-[13px] break-all ${
                matches ? 'text-[var(--ink)]' : 'text-[var(--danger)]'
              }`}
            >
              {currentHash.slice(0, 22)}...
            </p>
          </div>
        </div>

        <div
          aria-live="polite"
          className="mt-5 pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="w-[10px] h-[10px] shrink-0 block"
              style={{ backgroundColor: matches ? 'var(--signal)' : 'var(--danger)' }}
            />
            <span className="text-[15px] font-semibold text-[var(--ink)]">
              {matches
                ? 'Match. This is the shell published on X Layer.'
                : 'Mismatch. The shell refuses to sign.'}
            </span>
          </div>

          {!matches && (
            <button
              type="button"
              onClick={reset}
              className="text-[15px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      <p className="mt-6 text-[13px] leading-[1.45] text-[var(--ink-muted)]">
        Demo uses a 192-byte sample so you can see one flipped bit change the whole hash.
        The production shell is 13,608 bytes in one SSTORE2 chunk.
      </p>
    </div>
  );
}

const PROPOSAL_REF =
  '0x53696c69636f6e5361666550726f706f73616c52656630303030303030303037' as const;

export function EnvelopeDemo() {
  const signers = useMemo(createInstitutionalSigners, []);
  const [text, setText] = useState(
    'Release 25,000 USDT0 to 0x7791...3736. Proposal nonce 7.'
  );
  const [sealed, setSealed] = useState<SealedEnvelope | null>(null);
  const [openedMatches, setOpenedMatches] = useState<boolean>(true);

  useEffect(() => {
    const env = sealTapeSendPayload(signers[0], signers[1], PROPOSAL_REF, { note: text });
    const opened = openTapeSendPayload(signers[1], env);
    setSealed(env);
    setOpenedMatches(opened === env.plaintextPreview);
  }, [signers, text]);

  const byteCount = sealed ? Math.floor((sealed.payloadHex.length - 2) / 2) : 0;

  return (
    <div className="p-6 sm:p-8 bg-[var(--surface-inset)] flex flex-col justify-between min-h-[520px] lg:min-h-[560px]">
      <div>
        <label htmlFor="tapesend-demo-note" className="block text-[15px] font-medium text-[var(--ink)]">
          Proposal note sent between signers
        </label>
        <textarea
          id="tapesend-demo-note"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={140}
          rows={2}
          className="mt-2.5 w-full rounded-[12px] bg-[var(--surface)] border border-[var(--border-strong)] px-3.5 py-2.5 text-[15px] leading-[1.45] text-[var(--ink)] resize-none"
        />

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-5 pt-5 border-t border-[var(--border-subtle)]">
          <div className="min-w-0">
            <p className="text-[13px] text-[var(--ink-muted)]">A hosted relay would store</p>
            <pre className="mt-2 p-3 rounded-[12px] bg-[var(--surface)] border border-[var(--border-subtle)] font-mono text-[13px] leading-[1.45] text-[var(--ink-secondary)] whitespace-pre-wrap break-words min-h-[120px]">
              {sealed ? sealed.plaintextPreview : JSON.stringify({ note: text }, null, 2)}
            </pre>
          </div>

          <div className="min-w-0">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-[13px] text-[var(--ink-muted)]">TapeSend publishes</p>
              {sealed && (
                <span className="text-[13px] text-[var(--ink-muted)] num">
                  {byteCount} bytes
                </span>
              )}
            </div>
            <pre className="mt-2 p-3 rounded-[12px] bg-[var(--surface)] border border-[var(--border-subtle)] font-mono text-[13px] leading-[1.45] text-[var(--ink)] whitespace-pre-wrap break-all min-h-[120px]">
              {sealed ? `${sealed.payloadHex.slice(0, 160)}...` : 'Sealing with X25519...'}
            </pre>
          </div>
        </div>

        <div
          aria-live="polite"
          className="mt-5 pt-4 border-t border-[var(--border-subtle)] flex items-center gap-2.5 text-[15px]"
        >
          <span className="text-[var(--ink-secondary)]">Recipient key opens it:</span>
          <span
            aria-hidden="true"
            className="w-[10px] h-[10px] shrink-0 block"
            style={{ backgroundColor: openedMatches ? 'var(--signal)' : 'var(--danger)' }}
          />
          <span className="font-semibold text-[var(--ink)]">
            {openedMatches ? 'Identical' : 'Failed'}
          </span>
        </div>
      </div>

      <p className="mt-6 text-[13px] leading-[1.45] text-[var(--ink-muted)]">
        Browser-side demo with local sandbox keys. Production envelopes go through DeWebHub.send().
      </p>
    </div>
  );
}

const EPOCH_CAP = 100;

interface LogEntry {
  id: number;
  text: string;
  ok: boolean;
}

export function EpochDemo() {
  const [spent, setSpent] = useState(0);
  const [frozen, setFrozen] = useState(false);
  const [amount, setAmount] = useState(30);
  const [isDelegateCall, setIsDelegateCall] = useState(false);
  const [log, setLog] = useState<LogEntry[]>([]);

  const pushLog = (text: string, ok: boolean) => {
    setLog((prev) => [{ id: Date.now() + Math.random(), text, ok }, ...prev].slice(0, 5));
  };

  const handleSend = () => {
    const res = evaluateCompositeBIOS(BIOS, packCompositeState(spent, frozen), {
      isDelegateCall,
      isWhitelisted: true,
      txAmountTier: amount,
      epochCapTier: EPOCH_CAP,
      signerMask: 0b00111,
      require3of5: true,
      triggerFreeze: false,
      resetEpochOrUnfreeze: false,
    });

    if (res.allowExec) {
      setSpent(res.nextStateDecoded.epochSpentTier);
      pushLog(`Sent ${amount}. Released.`, true);
      return;
    }

    if (res.errDelegateCallBlocked) {
      pushLog('Reverted: DELEGATECALL blocked.', false);
    } else if (res.errVaultFrozen) {
      pushLog('Reverted: vault frozen.', false);
    } else if (res.errCapOrWhitelistViolation) {
      pushLog(`Sent ${amount}. Reverted: cap or whitelist breach.`, false);
    } else {
      pushLog(`Sent ${amount}. Reverted: quorum missing.`, false);
    }
  };

  const handleFreeze = () => {
    const res = evaluateCompositeBIOS(BIOS, packCompositeState(spent, frozen), {
      isDelegateCall: false,
      isWhitelisted: true,
      txAmountTier: 0,
      epochCapTier: EPOCH_CAP,
      signerMask: 0b00001,
      require3of5: true,
      triggerFreeze: true,
      resetEpochOrUnfreeze: false,
    });
    setFrozen(res.nextStateDecoded.frozen);
    pushLog('Vault frozen by 1 signer.', false);
  };

  const handleReset = () => {
    const res = evaluateCompositeBIOS(BIOS, packCompositeState(spent, frozen), {
      isDelegateCall: false,
      isWhitelisted: true,
      txAmountTier: 0,
      epochCapTier: EPOCH_CAP,
      signerMask: 0b00111,
      require3of5: true,
      triggerFreeze: false,
      resetEpochOrUnfreeze: true,
    });
    setSpent(res.nextStateDecoded.epochSpentTier);
    setFrozen(res.nextStateDecoded.frozen);
    pushLog('Epoch reset by 3 signers.', true);
  };

  const bits = Array.from({ length: 8 }, (_, idx) => {
    const bitIndex = 7 - idx;
    return ((spent >> bitIndex) & 1) === 1;
  });

  const fillPct = Math.min(100, (spent / EPOCH_CAP) * 100);

  return (
    <div className="p-6 sm:p-8 bg-[var(--surface-inset)] flex flex-col justify-between min-h-[520px] lg:min-h-[560px]">
      <div>
        {/* Controls */}
        <div className="flex flex-col gap-4">
          <div>
            <div className="flex items-baseline justify-between gap-4">
              <label htmlFor="epoch-amount-slider" className="text-[15px] font-medium text-[var(--ink)]">
                Transfer amount
              </label>
              <span className="font-display font-bold text-[22px] tracking-[-0.03em] text-[var(--ink)] num">
                {amount} units
              </span>
            </div>
            <input
              id="epoch-amount-slider"
              type="range"
              min={5}
              max={80}
              step={5}
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              className="range-signal mt-3 w-full"
            />
          </div>

          <label className="inline-flex items-center gap-3 text-[15px] text-[var(--ink-secondary)] cursor-pointer select-none">
            <input
              type="checkbox"
              role="switch"
              checked={isDelegateCall}
              onChange={(e) => setIsDelegateCall(e.target.checked)}
              className="w-4 h-4 accent-[var(--danger)] cursor-pointer"
            />
            <span>Send as DELEGATECALL</span>
          </label>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <button
              type="button"
              onClick={handleSend}
              className="btn-primary h-10 px-5 rounded-[12px] text-[15px] font-semibold cursor-pointer"
            >
              Send
            </button>
            <button
              type="button"
              onClick={handleFreeze}
              className="text-[15px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer transition-colors"
            >
              Freeze (1 signer)
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="text-[15px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer transition-colors"
            >
              Reset epoch (3 signers)
            </button>
          </div>
        </div>

        {/* Spend bar + 8-bit register */}
        <div className="mt-6 pt-5 border-t border-[var(--border-subtle)]">
          <div className="flex items-baseline justify-between gap-4 text-[13px] text-[var(--ink-muted)]">
            <span>
              Epoch spend register{frozen ? ' (vault frozen)' : ''}
            </span>
            <span className="num text-[var(--ink)] font-medium">
              {spent} / {EPOCH_CAP}
            </span>
          </div>

          <div className="mt-2.5 relative h-3 rounded-full bg-[var(--surface)] border border-[var(--border-subtle)]">
            <div
              className="h-full transition-[width] duration-200"
              style={{
                width: `${fillPct}%`,
                backgroundColor: frozen ? 'var(--danger)' : 'var(--signal)',
              }}
            />
            <div
              aria-hidden="true"
              className="absolute right-0 -top-1 -bottom-1 w-[2px] bg-[var(--ink)]"
            />
          </div>

          <div className="mt-4 flex items-center justify-between gap-2">
            <span className="text-[13px] text-[var(--ink-muted)]">8 latch bits</span>
            <div className="flex items-center gap-1.5" aria-label={`Binary register value ${spent.toString(2).padStart(8, '0')}`}>
              {bits.map((high, idx) => (
                <span
                  key={idx}
                  className="w-5 h-5 flex items-center justify-center font-mono text-[12px] transition-colors"
                  style={{
                    backgroundColor: high ? 'var(--signal)' : 'transparent',
                    color: high ? 'var(--signal-ink)' : 'var(--ink-muted)',
                    border: high
                      ? '1px solid var(--signal)'
                      : '1px solid var(--border-strong)',
                  }}
                >
                  {high ? '1' : '0'}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Attempt log */}
        <div
          aria-live="polite"
          className="mt-5 pt-4 border-t border-[var(--border-subtle)] min-h-[116px]"
        >
          {log.length === 0 ? (
            <p className="text-[15px] text-[var(--ink-muted)]">
              Press Send to clock the circuit latches.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {log.map((entry) => (
                <li key={entry.id} className="flex items-center gap-2.5 text-[15px] leading-[1.4]">
                  <span
                    aria-hidden="true"
                    className="w-[8px] h-[8px] shrink-0 block"
                    style={{ backgroundColor: entry.ok ? 'var(--signal)' : 'var(--danger)' }}
                  />
                  <span className={entry.ok ? 'text-[var(--ink)]' : 'text-[var(--ink-secondary)]'}>
                    {entry.text}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <p className="mt-5 text-[13px] leading-[1.45] text-[var(--ink-muted)]">
        Every result comes from the same 392-gate netlist deployed on X Layer.
      </p>
    </div>
  );
}
