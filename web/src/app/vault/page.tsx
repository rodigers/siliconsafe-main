'use client';

import React, { useMemo, useState } from 'react';
import {
  Lock,
  Unlock,
  Plus,
  Check,
  Play,
  AlertTriangle,
  Trash2,
  Wallet,
  KeyRound,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { bytesToHex, evaluateCompositeBIOS } from '@circuits/index';
import { AppShell } from '@/components/AppShell';
import { useVault } from '@/lib/vault-store';
import { CALLDATA_PRESETS, decodeAndAuditCalldata } from '@/lib/calldata-decoder';
import { XLAYER_EXPLORER } from '@/lib/xlayer';

export default function VaultPage() {
  const {
    executionMode,
    setExecutionMode,
    persistenceReady,
    activePlan,
    deployedVaults,
    activeVaultAddress,
    setActiveVaultAddress,
    onChainVaultState,
    refreshOnChainVault,
    refreshPersistedState,
    walletAddress,
    walletError,
    connectWallet,
    realOkbBalance,
    realUsdt0Balance,
    biosCircuit,
    latchStateBytes,
    epochSpentTier,
    epochCapTier,
    setEpochCapTier,
    vaultFrozen,
    require3of5,
    setRequire3of5,
    whitelist,
    addWhitelist,
    removeWhitelist,
    proposals,
    signers,
    activeSignerId,
    setActiveSignerId,
    createProposal,
    signProposal,
    executeProposalOnChip,
    executeProposalOnChain,
    tripEmergencyFreeze,
    tripEmergencyFreezeOnChain,
    resetEpochAndUnfreeze,
    resetEpochOnChain,
    updateWhitelistOnChain,
    domTampered,
  } = useVault();

  const [title, setTitle] = useState('');
  const [target, setTarget] = useState('');
  const [token, setToken] = useState<'USDT0' | 'OKB'>('USDT0');
  const [amountTier, setAmountTier] = useState<number>(15);
  const [operation, setOperation] = useState<0 | 1>(0);
  const [calldataHex, setCalldataHex] = useState<string>('0x');
  const [execBanner, setExecBanner] = useState<{
    allowed: boolean;
    reason: string;
    txHash?: `0x${string}`;
  } | null>(null);
  const [newWlLabel, setNewWlLabel] = useState('');
  const [newWlAddr, setNewWlAddr] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const isMainnet = executionMode === 'mainnet';

  const calldataAudit = useMemo(
    () => decodeAndAuditCalldata(calldataHex, operation),
    [calldataHex, operation]
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^0x[a-fA-F0-9]{40}$/.test(target)) return;
    const wlMatch = whitelist.find((w) => w.address.toLowerCase() === target.toLowerCase());
    await createProposal({
      title: title.trim() || `${calldataAudit.methodName} #${proposals.length + 1}`,
      target: target as `0x${string}`,
      targetLabel: wlMatch?.label ?? `${target.slice(0, 8)}...${target.slice(-6)}`,
      token,
      amountDisplay: token === 'USDT0' ? (amountTier * 1000).toLocaleString() : String(amountTier),
      amountTier,
      operation,
      calldataHex,
    });
    setTitle('');
  };

  const composerPreflight = useMemo(() => {
    const isWl =
      whitelist.some((w) => w.address.toLowerCase() === target.toLowerCase()) &&
      !calldataAudit.isUnsafeSelector;
    return evaluateCompositeBIOS(biosCircuit, latchStateBytes, {
      isDelegateCall: operation === 1,
      isWhitelisted: isWl,
      txAmountTier: amountTier,
      epochCapTier,
      signerMask: require3of5 ? 0b00111 : 0b00011,
      require3of5,
      triggerFreeze: false,
      resetEpochOrUnfreeze: false,
    });
  }, [
    amountTier,
    biosCircuit,
    calldataAudit.isUnsafeSelector,
    epochCapTier,
    latchStateBytes,
    operation,
    require3of5,
    target,
    whitelist,
  ]);

  const handleFreeze = async () => {
    if (!isMainnet) {
      tripEmergencyFreeze();
      return;
    }
    setBusyAction('freeze');
    const res = await tripEmergencyFreezeOnChain();
    setExecBanner(res);
    setBusyAction(null);
  };

  const handleUnfreeze = async () => {
    if (!isMainnet) {
      resetEpochAndUnfreeze();
      return;
    }
    setBusyAction('unfreeze');
    const res = await resetEpochOnChain();
    setExecBanner(res);
    setBusyAction(null);
  };

  const handleWhitelistAdd = async () => {
    if (!/^0x[a-fA-F0-9]{40}$/.test(newWlAddr)) return;
    if (isMainnet) {
      setBusyAction('whitelist');
      const res = await updateWhitelistOnChain(newWlAddr as `0x${string}`, true);
      setExecBanner(res);
      setBusyAction(null);
    } else {
      addWhitelist(newWlLabel.trim() || 'Authorized Target', newWlAddr as `0x${string}`);
    }
    setTarget(newWlAddr);
    setNewWlLabel('');
    setNewWlAddr('');
  };

  return (
    <AppShell
      title="Vault Terminal"
      subtitle={`${isMainnet ? 'Live X Layer Mainnet Execution' : 'Gasless Sandbox Simulation'} · ${biosCircuit.name} (${biosCircuit.gateCount} gates)`}
      actions={
        <>
          {!isMainnet ? (
            <>
              <select
                aria-label="Active Sandbox Signer"
                value={activeSignerId}
                onChange={(e) => setActiveSignerId(Number(e.target.value))}
                className="h-9 px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] text-xs font-medium text-[var(--ink)]"
              >
                {signers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setRequire3of5(!require3of5)}
                className="btn-secondary h-9 px-3.5 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Quorum: {require3of5 ? '3-of-5' : '2-of-3'}
              </button>
            </>
          ) : null}

          <button
            type="button"
            onClick={() => {
              refreshOnChainVault();
              refreshPersistedState();
            }}
            className="btn-secondary h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Sync Queue
          </button>

          {!vaultFrozen ? (
            <button
              type="button"
              disabled={busyAction === 'freeze'}
              onClick={handleFreeze}
              className="btn-tactile h-9 px-3.5 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger-border)] text-[var(--danger)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              {busyAction === 'freeze' ? 'Freezing...' : 'Emergency Freeze'}
            </button>
          ) : (
            <button
              type="button"
              disabled={busyAction === 'unfreeze'}
              onClick={handleUnfreeze}
              className="btn-primary h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Unlock className="w-3.5 h-3.5" />
              {busyAction === 'unfreeze' ? 'Unfreezing...' : 'Quorum Unfreeze'}
            </button>
          )}
        </>
      }
    >
      {/* Active On-Chain Vault Bar */}
      <div className="enterprise-card p-4 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
            <span>
              {isMainnet
                ? 'Active On-Chain SiliconSafeVault (Chain ID 196)'
                : 'Gasless Sandbox Emulator Active'}
            </span>
            {persistenceReady && (
              <span className="px-2 py-0.5 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[10px]">
                Neon DB Synced
              </span>
            )}
            {activePlan.activated && (
              <span className="px-2 py-0.5 rounded-full bg-[var(--surface-inset)] border border-[var(--border-subtle)] text-[var(--ink-secondary)] text-[10px]">
                {activePlan.plan} {activePlan.txHash ? `· Paid ${activePlan.token}` : '· Sandbox'}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <select
              aria-label="Select Deployed SiliconSafeVault"
              value={activeVaultAddress}
              onChange={(e) => setActiveVaultAddress(e.target.value as `0x${string}`)}
              className="h-9 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-inset)] font-mono text-xs text-[var(--ink)]"
            >
              {deployedVaults.map((addr) => (
                <option key={addr} value={addr}>
                  {addr}
                </option>
              ))}
            </select>
            <a
              href={`${XLAYER_EXPLORER}/address/${activeVaultAddress}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline"
            >
              OKLink <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          {isMainnet && onChainVaultState ? (
            <>
              <div>
                <span className="text-[var(--ink-muted)]">Signers: </span>
                <strong className="font-mono text-[var(--ink)]">
                  {onChainVaultState.threshold}-of-{onChainVaultState.signers.length}
                </strong>
              </div>
              <div>
                <span className="text-[var(--ink-muted)]">Nonce: </span>
                <strong className="font-mono text-[var(--ink)]">{onChainVaultState.nonce}</strong>
              </div>
              <div>
                <span className="text-[var(--ink-muted)]">Vault OKB: </span>
                <strong className="font-mono text-[var(--ink)]">
                  {onChainVaultState.okbBalance} OKB
                </strong>
              </div>
            </>
          ) : null}
          <button
            type="button"
            onClick={() => setExecutionMode(isMainnet ? 'sandbox' : 'mainnet')}
            className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
          >
            {isMainnet ? 'Switch to Gasless Sandbox →' : 'Switch to Live X Layer →'}
          </button>
        </div>
      </div>

      {walletError && (
        <div className="mb-5 p-4 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)] text-xs font-medium">
          {walletError}
        </div>
      )}

      {domTampered && (
        <div className="mb-5 p-4 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)] text-xs font-medium flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          DeWEB SHA-256 Mismatch Active — Signing &amp; execution halted until restored on /deweb.
        </div>
      )}

      {execBanner && (
        <div
          className={`mb-5 p-4 rounded-xl border text-xs font-medium flex flex-wrap items-center justify-between gap-4 ${
            execBanner.allowed
              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)]'
          }`}
        >
          <span className="font-mono break-all">{execBanner.reason}</span>
          <div className="flex items-center gap-3 shrink-0">
            {execBanner.txHash && (
              <a
                href={`${XLAYER_EXPLORER}/tx/${execBanner.txHash}`}
                target="_blank"
                rel="noreferrer"
                className="underline font-semibold inline-flex items-center gap-1"
              >
                Explorer <ExternalLink className="w-3 h-3" />
              </a>
            )}
            <button type="button" onClick={() => setExecBanner(null)} className="underline cursor-pointer">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* 4 Telemetry KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-7">
        <div className="enterprise-card p-5">
          <div className="text-xs font-medium text-[var(--ink-muted)]">Connected X Layer Wallet</div>
          {walletAddress ? (
            <>
              <div className="font-display text-xl font-bold text-[var(--ink)] mt-1 tabular-nums">
                {realOkbBalance ?? '0.0000'} OKB
              </div>
              <div className="text-xs text-[var(--ink-muted)] mt-0.5 tabular-nums">
                {realUsdt0Balance ?? '0.00'} USDT0
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={connectWallet}
              className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5" /> Connect Live Wallet
            </button>
          )}
        </div>

        <div className="enterprise-card p-5">
          <div className="text-xs font-medium text-[var(--ink-muted)]">8-Bit Epoch Accumulator</div>
          <div className="font-display text-xl font-bold text-[var(--ink)] mt-1 tabular-nums">
            {epochSpentTier} / {epochCapTier} tiers
          </div>
          {!isMainnet ? (
            <div className="mt-2 flex items-center gap-2 text-xs text-[var(--ink-muted)]">
              <span>Cap:</span>
              <input
                type="number"
                min={1}
                max={255}
                value={epochCapTier}
                onChange={(e) =>
                  setEpochCapTier(Math.max(1, Math.min(255, Number(e.target.value) || 1)))
                }
                className="w-16 h-6 px-2 rounded-md border border-[var(--border-strong)] font-mono text-xs text-[var(--ink)] bg-[var(--surface-inset)]"
              />
            </div>
          ) : (
            <div className="text-xs text-[var(--ink-muted)] mt-1">Read live from X Layer</div>
          )}
        </div>

        <div className="enterprise-card p-5">
          <div className="text-xs font-medium text-[var(--ink-muted)]">Hardware LATCH Register</div>
          <div className="font-mono text-xl font-bold text-[var(--ink)] mt-1 tabular-nums">
            {isMainnet && onChainVaultState
              ? onChainVaultState.policyLatchState
              : bytesToHex(latchStateBytes)}
          </div>
          <div className="text-xs mt-0.5 font-medium">
            {vaultFrozen ? (
              <span className="text-[var(--danger)]">Locked (Freeze Bit = 1)</span>
            ) : (
              <span className="text-[var(--accent)]">Armed (Freeze Bit = 0)</span>
            )}
          </div>
        </div>

        <div className="enterprise-card p-5">
          <div className="text-xs font-medium text-[var(--ink-muted)]">Destination Whitelist</div>
          <div className="font-display text-xl font-bold text-[var(--ink)] mt-1 tabular-nums">
            {whitelist.length} tracked
          </div>
          <div className="text-xs text-[var(--ink-muted)] mt-0.5">
            {proposals.length} proposal(s) in queue
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Whitelist + Calldata-Aware Proposal Composer */}
        <div className="lg:col-span-5 space-y-6">
          <div className="enterprise-card p-6 space-y-4">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                Step 1 · Whitelist Registry
              </div>
              <h2 className="font-display font-bold text-base text-[var(--ink)] mt-0.5">
                Authorized Destinations
              </h2>
            </div>

            {whitelist.length === 0 ? (
              <div className="panel-in rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-inset)]/50 px-5 py-6 text-center">
                <span aria-hidden="true" className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--ink-muted)]">
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M5 12h14" /></svg>
                </span>
                <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
                  No destinations tracked yet. Add a recipient address to authorize standard CALL execution.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {whitelist.map((w) => (
                  <div
                    key={w.address}
                    className="p-3 rounded-xl bg-[var(--surface-inset)] border border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--ink)] truncate">{w.label}</div>
                      <div className="font-mono text-[11px] text-[var(--ink-muted)] truncate">
                        {w.address}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeWhitelist(w.address)}
                      className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                      aria-label="Remove"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2 pt-1">
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Label"
                  value={newWlLabel}
                  onChange={(e) => setNewWlLabel(e.target.value)}
                  className="w-2/5 h-9 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-inset)] text-xs text-[var(--ink)]"
                />
                <input
                  type="text"
                  placeholder="0x... address"
                  value={newWlAddr}
                  onChange={(e) => setNewWlAddr(e.target.value)}
                  className="flex-1 h-9 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-inset)] font-mono text-xs text-[var(--ink)]"
                />
              </div>
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    const sample = walletAddress ?? '0x779Ded0c9e1022225f8E0630b35a9b54bE713736';
                    setNewWlLabel(walletAddress ? 'My Wallet' : 'X Layer USDT0');
                    setNewWlAddr(sample);
                  }}
                  className="text-[11px] text-[var(--ink-muted)] hover:text-[var(--ink)] underline cursor-pointer"
                >
                  Fill Sample / Connected Address
                </button>
                <button
                  type="button"
                  disabled={busyAction === 'whitelist'}
                  onClick={handleWhitelistAdd}
                  className="btn-secondary h-8 px-3.5 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  {busyAction === 'whitelist'
                    ? 'Submitting...'
                    : isMainnet
                      ? 'Whitelist On-Chain'
                      : 'Add Target'}
                </button>
              </div>
            </div>
          </div>

          <form onSubmit={handleCreate} className="enterprise-card p-6 space-y-4">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                Step 2 · Calldata-Verified Proposal
              </div>
              <h2 className="font-display font-bold text-base text-[var(--ink)] mt-0.5">
                Compose &amp; Sign EIP-712 Proposal
              </h2>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                Title
              </label>
              <input
                type="text"
                placeholder="e.g. Treasury Settlement"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full h-9.5 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-inset)] text-xs text-[var(--ink)]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                Recipient Address
              </label>
              <input
                type="text"
                placeholder="0x..."
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                className="w-full h-9.5 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-inset)] font-mono text-xs text-[var(--ink)]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                  Asset
                </label>
                <select
                  value={token}
                  onChange={(e) => setToken(e.target.value as 'USDT0' | 'OKB')}
                  className="w-full h-9.5 px-2.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-inset)] text-xs font-medium text-[var(--ink)]"
                >
                  <option value="USDT0">USDT0 (×$1,000)</option>
                  <option value="OKB">OKB</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                  Amount Tier (1–255)
                </label>
                <input
                  type="number"
                  min={1}
                  max={255}
                  value={amountTier}
                  onChange={(e) =>
                    setAmountTier(Math.max(1, Math.min(255, Number(e.target.value) || 1)))
                  }
                  className="w-full h-9.5 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-inset)] font-mono text-xs text-[var(--ink)]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-[var(--ink-secondary)]">
                  Calldata Template / Hex
                </label>
                <select
                  onChange={(e) => {
                    const p = CALLDATA_PRESETS.find((x) => x.id === e.target.value);
                    if (p) {
                      setCalldataHex(p.calldata);
                      setOperation(p.operation);
                    }
                  }}
                  className="text-[11px] text-[var(--accent)] font-semibold bg-transparent cursor-pointer"
                >
                  {CALLDATA_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label.slice(0, 28)}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={2}
                value={calldataHex}
                onChange={(e) => setCalldataHex(e.target.value)}
                className="w-full p-2.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-inset)] font-mono text-[11px] text-[var(--ink)]"
              />
              <div className="mt-1.5 flex items-center justify-between text-[11px]">
                <span className="font-mono text-[var(--ink-muted)]">{calldataAudit.methodName}</span>
                <span
                  className={
                    calldataAudit.riskLevel === 'CRITICAL'
                      ? 'text-[var(--danger)] font-semibold'
                      : 'text-[var(--accent)] font-medium'
                  }
                >
                  {calldataAudit.riskLevel} RISK
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setOperation(0)}
                className={`h-9 rounded-lg text-xs font-semibold border cursor-pointer ${
                  operation === 0
                    ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                    : 'bg-[var(--surface-inset)] text-[var(--ink-secondary)] border-[var(--border-subtle)]'
                }`}
              >
                CALL (0x00)
              </button>
              <button
                type="button"
                onClick={() => setOperation(1)}
                className={`h-9 rounded-lg text-xs font-semibold border cursor-pointer ${
                  operation === 1
                    ? 'bg-[var(--danger)] text-white border-[var(--danger)]'
                    : 'bg-[var(--surface-inset)] text-[var(--ink-secondary)] border-[var(--border-subtle)]'
                }`}
              >
                DELEGATECALL (0x01)
              </button>
            </div>

            <div
              className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
                composerPreflight.allowExec
                  ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                  : 'bg-[var(--danger-soft)] border-[var(--danger-border)] text-[var(--danger)]'
              }`}
            >
              <span className="font-semibold">TAP-02 Silicon Pre-Flight</span>
              <span className="font-mono font-bold">
                {composerPreflight.allowExec ? 'WILL PASS' : 'WILL REJECT'}
              </span>
            </div>

            <button
              type="submit"
              disabled={!/^0x[a-fA-F0-9]{40}$/.test(target)}
              className="btn-primary w-full h-10 rounded-xl disabled:opacity-40 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Queue &amp; Seal Proposal
            </button>
          </form>
        </div>

        {/* Right: Active Proposals with Real ECDSA Signatures */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-[var(--ink)]">
              Proposal Queue ({proposals.length})
            </h2>
            <span className="text-xs text-[var(--ink-muted)]">
              EIP-712 ECDSA + {isMainnet ? 'Live X Layer Settlement' : 'Sandbox Chip Check'}
            </span>
          </div>

          {proposals.length === 0 ? (
            <div className="enterprise-card p-12 text-center">
              <div className="font-display font-bold text-base text-[var(--ink)]">
                Queue is clean
              </div>
              <p className="text-xs text-[var(--ink-muted)] mt-2 max-w-md mx-auto leading-relaxed">
                Select or whitelist a recipient on the left, then compose a standard{' '}
                <code className="font-mono">CALL</code> or test an unsafe{' '}
                <code className="font-mono">DELEGATECALL</code> to sign with EIP-712 and execute via{' '}
                {isMainnet ? 'your connected X Layer wallet' : 'Gasless Sandbox'}.
              </p>
            </div>
          ) : (
            proposals.map((prop) => {
              const isWhitelisted =
                whitelist.some((w) => w.address.toLowerCase() === prop.target.toLowerCase()) &&
                !prop.calldataAudit.isUnsafeSelector;
              let mask = 0;
              for (const id of prop.approverIds) mask |= 1 << id;
              const liveCheck = evaluateCompositeBIOS(biosCircuit, latchStateBytes, {
                isDelegateCall: prop.operation === 1,
                isWhitelisted,
                txAmountTier: prop.amountTier,
                epochCapTier,
                signerMask: mask,
                require3of5,
                triggerFreeze: false,
                resetEpochOrUnfreeze: false,
              });
              const hasSigned = prop.approverIds.includes(activeSignerId);

              return (
                <div key={prop.id} className="enterprise-card p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
                    <div>
                      <div className="flex items-center gap-2 font-mono text-[11px] text-[var(--ink-muted)]">
                        <span>#{prop.id}</span>
                        <span>·</span>
                        <span>nonce {prop.nonce}</span>
                        <span>·</span>
                        <span>
                          {prop.kind === 'whitelist'
                            ? 'WhitelistUpdate'
                            : prop.kind === 'reset'
                              ? 'ResetEpochAndUnfreeze'
                              : prop.calldataAudit.methodName}
                        </span>
                        <span>·</span>
                        <span
                          className={
                            prop.operation === 1 ? 'text-[var(--danger)] font-bold' : 'text-[var(--accent)]'
                          }
                        >
                          {prop.kind !== 'tx'
                            ? 'QUORUM ADMIN'
                            : prop.operation === 1
                              ? 'DELEGATECALL'
                              : 'CALL'}
                        </span>
                      </div>
                      <h3 className="font-display font-bold text-base text-[var(--ink)] mt-1">
                        {prop.title}
                      </h3>
                    </div>

                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                        prop.status === 'EXECUTED'
                          ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                          : prop.status === 'BLOCKED'
                            ? 'bg-[var(--danger-soft)] border-[var(--danger-border)] text-[var(--danger)]'
                            : 'bg-[var(--amber-soft)] border-[var(--amber-border)] text-[var(--amber)]'
                      }`}
                    >
                      {prop.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-[var(--surface-inset)] border border-[var(--border-subtle)]">
                      <div className="text-[var(--ink-muted)]">
                        {prop.kind === 'tx' ? 'Amount' : 'Action'}
                      </div>
                      <div className="font-display font-semibold text-[var(--ink)] mt-0.5">
                        {prop.amountDisplay} {prop.token}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-[var(--surface-inset)] border border-[var(--border-subtle)]">
                      <div className="text-[var(--ink-muted)]">Target</div>
                      <div className="font-mono text-[var(--ink)] truncate mt-0.5">
                        {prop.targetLabel}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-[var(--surface-inset)] border border-[var(--border-subtle)]">
                      <div className="text-[var(--ink-muted)]">Signatures</div>
                      <div className="font-display font-semibold text-[var(--ink)] mt-0.5">
                        {prop.signatures.length}
                        {isMainnet && onChainVaultState
                          ? ` / ${onChainVaultState.threshold} required`
                          : ' collected'}
                      </div>
                    </div>
                  </div>

                  {/* Verified 65-Byte EIP-712 ECDSA Signatures */}
                  <div className="p-3 rounded-xl bg-[var(--surface-inset)] border border-[var(--border-subtle)] space-y-1.5 font-mono text-[11px]">
                    <div className="text-[var(--ink-muted)] text-[10px] uppercase">
                      Verified EIP-712 ECDSA Signatures (ecrecover)
                    </div>
                    {prop.signatures.length === 0 ? (
                      <div className="panel-in rounded-xl border border-dashed border-[var(--border-strong)] px-3 py-3 text-[var(--ink-muted)]">
                        No signatures yet — click Sign with Wallet below.
                      </div>
                    ) : (
                      prop.signatures.map((sig, i) => (
                        <div key={i} className="flex items-center justify-between gap-2 text-[var(--ink)]">
                          <span className="truncate">
                            ✓ {sig.recoveredAddress.slice(0, 10)}... (
                            {sig.source === 'CONNECTED_WALLET' ? 'Wallet' : `Key #${i + 1}`})
                          </span>
                          <span className="text-[var(--ink-muted)]">{sig.signatureHex.slice(0, 14)}...</span>
                        </div>
                      ))
                    )}
                  </div>

                  {prop.onChainTxHash && (
                    <div className="p-3 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-xs flex items-center justify-between">
                      <span className="font-mono text-[var(--accent)] truncate">
                        Settled TX: {prop.onChainTxHash}
                      </span>
                      <a
                        href={`${XLAYER_EXPLORER}/tx/${prop.onChainTxHash}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-[var(--accent)] inline-flex items-center gap-1 hover:underline shrink-0"
                      >
                        OKLink <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )}

                  {!isMainnet && prop.kind === 'tx' && (
                    <div
                      className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
                        liveCheck.allowExec
                          ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                          : 'bg-[var(--danger-soft)] border-[var(--danger-border)] text-[var(--danger)]'
                      }`}
                    >
                      <span className="font-medium">
                        {liveCheck.allowExec ? 'Silicon Policy Ready' : 'Silicon Gate Blocked'}
                      </span>
                      <span className="font-mono text-[11px]">
                        nextLatch={bytesToHex(liveCheck.newState)}
                      </span>
                    </div>
                  )}

                  {prop.status === 'PENDING' && (
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => signProposal(prop.id, activeSignerId, true)}
                        className="btn-secondary h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5 text-[var(--accent)]" />
                        Sign with Wallet (EIP-712)
                      </button>

                      {!isMainnet && (
                        <button
                          type="button"
                          disabled={hasSigned || domTampered}
                          onClick={() => signProposal(prop.id, activeSignerId, false)}
                          className="btn-secondary h-9 px-3.5 rounded-xl text-xs font-semibold disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          {hasSigned ? `Signed (S${activeSignerId + 1})` : `Approve as S${activeSignerId + 1}`}
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={busyAction === `exec-${prop.id}`}
                        onClick={async () => {
                          if (isMainnet) {
                            setBusyAction(`exec-${prop.id}`);
                            setExecBanner(await executeProposalOnChain(prop.id));
                            setBusyAction(null);
                          } else {
                            setExecBanner(executeProposalOnChip(prop.id));
                          }
                        }}
                        className="btn-primary h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Play className="w-3.5 h-3.5" />
                        {busyAction === `exec-${prop.id}`
                          ? 'Executing...'
                          : isMainnet
                            ? 'Execute on X Layer'
                            : 'Execute (Sandbox)'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </AppShell>
  );
}
