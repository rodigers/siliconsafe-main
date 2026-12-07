'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { decodeEventLog, encodeFunctionData, isAddress, keccak256 } from 'viem';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  Lock,
  Plus,
  Rocket,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import {
  DEWEB_MANIFEST_SHA256,
  useVault,
  type BillingCycle,
  type PlanId,
} from '@/lib/vault-store';
import {
  SILICON_FACTORY_ABI,
  XLAYER_CONTRACTS,
  XLAYER_EXPLORER,
  getBrowserWalletClient,
  xLayerClient,
} from '@/lib/xlayer';
import { buildCompositeTreasuryBIOS, buildCustomEtchedPolicy } from '@circuits/index';

const PLAN_DETAILS: Record<
  PlanId,
  {
    name: string;
    monthly: string;
    annual: string;
    was: string;
    defaultEpochCap: number;
    defaultThreshold: '2-of-5' | '3-of-5';
    entitlements: string[];
  }
> = {
  starter: {
    name: 'Starter DAO',
    monthly: '$24/mo',
    annual: '$19/mo',
    was: '$39/mo',
    defaultEpochCap: 60,
    defaultThreshold: '2-of-5',
    entitlements: [
      'Up to 2 X Layer Hardware Vaults',
      'BybitShield DELEGATECALL Kill-Switch',
      'Calldata Blind-Signing Firewall',
      'Shared DeWEB Integrity Mirror',
    ],
  },
  growth: {
    name: 'Growth Treasury',
    monthly: '$49/mo',
    annual: '$39/mo',
    was: '$79/mo',
    defaultEpochCap: 140,
    defaultThreshold: '3-of-5',
    entitlements: [
      'Unlimited X Layer Vaults & Committees',
      'Custom Etched TAP-02 Policy Chip Studio',
      'Dedicated X Layer DeWEB Container',
      'Encrypted TapeSend Signer Coordination',
    ],
  },
  institutional: {
    name: 'Institutional Desk',
    monthly: '$69/mo',
    annual: '$55/mo',
    was: '$99/mo',
    defaultEpochCap: 220,
    defaultThreshold: '3-of-5',
    entitlements: [
      'Bespoke FabX TAP-02 Circuit Audits',
      'Optional 1 bps Settlement Guard (>$100k Sweeps)',
      'Autonomous OpenAPI 3.1 & MCP Verification',
      'Dedicated RPC Failover & Incident SLA',
    ],
  },
};

const DEFAULT_SIGNERS = [
  '0xC0d1AC70A3A32BceA4a124e65eb22eb5f0d0Adc2',
  '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
  '0x70997970C51812dc3A010C7d01b50e0d17dc79C8',
];

function DeployWizardInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    executionMode,
    setExecutionMode,
    activePlan,
    setActivePlan,
    walletAddress,
    pushToast,
    addWhitelist,
    setEpochCapTier,
    setRequire3of5,
    setActiveVaultAddress,
    refreshDeployedVaults,
  } = useVault();

  const urlPlan = (searchParams.get('plan') || activePlan.plan) as PlanId;
  const urlBilling = (searchParams.get('billing') || activePlan.billing) as BillingCycle;
  const currentPlanId: PlanId =
    urlPlan === 'starter' || urlPlan === 'growth' || urlPlan === 'institutional'
      ? urlPlan
      : 'growth';
  const currentBilling: BillingCycle = urlBilling === 'monthly' ? 'monthly' : 'annual';
  const planMeta = PLAN_DETAILS[currentPlanId];

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [vaultName, setVaultName] = useState(`${planMeta.name} Vault`);
  const [signers, setSigners] = useState<string[]>(DEFAULT_SIGNERS);
  const [newSigner, setNewSigner] = useState('');
  const [thresholdMode, setThresholdMode] = useState<'2-of-5' | '3-of-5'>(
    planMeta.defaultThreshold
  );

  const [policyMode, setPolicyMode] = useState<'standard' | 'custom'>('standard');
  const [singleTxCap, setSingleTxCap] = useState(40);
  const [epochCap, setEpochCap] = useState(planMeta.defaultEpochCap);
  const [initialWhitelist, setInitialWhitelist] = useState<string>(XLAYER_CONTRACTS.usdt0);
  const [processorAddr, setProcessorAddr] = useState<string>(
    XLAYER_CONTRACTS.tap02ReferenceProcessor
  );
  const [circuitId, setCircuitId] = useState<number>(1);
  const [copiedCalldata, setCopiedCalldata] = useState(false);

  const [deployingLive, setDeployingLive] = useState(false);
  const [liveTxHash, setLiveTxHash] = useState<string | null>(null);
  const [liveVaultAddr, setLiveVaultAddr] = useState<string | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);

  useEffect(() => {
    setActivePlan({ plan: currentPlanId, billing: currentBilling, activated: activePlan.activated });
    setEpochCap(planMeta.defaultEpochCap);
    setThresholdMode(planMeta.defaultThreshold);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPlanId, currentBilling]);

  const compiledPolicy = useMemo(() => {
    if (policyMode === 'standard') {
      return buildCompositeTreasuryBIOS();
    }
    return buildCustomEtchedPolicy({
      name: `${vaultName.slice(0, 18)} Chip`,
      singleTxCapTier: singleTxCap,
      epochCapTier: epochCap,
      require3of5: thresholdMode === '3-of-5',
      blockDelegateCall: true,
      blockUnsafeSelector: true,
    });
  }, [policyMode, vaultName, singleTxCap, epochCap, thresholdMode]);

  const netlistKeccak = useMemo(() => {
    if (policyMode === 'standard') return XLAYER_CONTRACTS.biosKeccak256;
    return keccak256(compiledPolicy.netlist);
  }, [compiledPolicy, policyMode]);

  const numericThreshold = Math.min(signers.length, thresholdMode === '3-of-5' ? 3 : 2);

  // Exact ABI alignment with SiliconSafeFactory.sol:
  // createVault(address tapeOutProcessor, uint256 policyCircuitId, bytes32 expectedNetlistHash, address[] signers, uint8 threshold, uint8 epochCapTier, address[] initialWhitelist)
  const encodedCreateVaultCalldata = useMemo(() => {
    const validSigners = signers.filter((s) => isAddress(s)) as `0x${string}`[];
    if (validSigners.length < 1 || !isAddress(processorAddr)) return null;
    const wl = isAddress(initialWhitelist) ? [initialWhitelist as `0x${string}`] : [];
    try {
      return encodeFunctionData({
        abi: SILICON_FACTORY_ABI,
        functionName: 'createVault',
        args: [
          processorAddr as `0x${string}`,
          BigInt(circuitId),
          netlistKeccak as `0x${string}`,
          validSigners,
          numericThreshold,
          epochCap,
          wl,
        ],
      });
    } catch {
      return null;
    }
  }, [signers, processorAddr, circuitId, netlistKeccak, numericThreshold, epochCap, initialWhitelist]);

  const addSignerAddress = () => {
    const trimmed = newSigner.trim();
    if (!isAddress(trimmed)) {
      pushToast('Enter a valid 0x EVM address', 'error');
      return;
    }
    if (signers.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      pushToast('Signer already in committee', 'neutral');
      return;
    }
    setSigners((prev) => [...prev, trimmed]);
    setNewSigner('');
    pushToast('Signer added to quorum committee', 'success');
  };

  const downloadTap02 = () => {
    const blob = new Blob([new Uint8Array(compiledPolicy.netlist)], {
      type: 'application/octet-stream',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${compiledPolicy.slug || 'siliconsafe-policy'}.tap02`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Exported TAP-02 silicon binary (.tap02)', 'success');
  };

  const deployLiveVaultOnXLayer = async () => {
    setDeployingLive(true);
    setLiveError(null);
    setLiveTxHash(null);
    setLiveVaultAddr(null);
    try {
      const validSigners = signers.filter((s) => isAddress(s)) as `0x${string}`[];
      if (validSigners.length === 0) throw new Error('At least 1 valid signer address is required.');
      const wl = isAddress(initialWhitelist) ? [initialWhitelist as `0x${string}`] : [];

      const { walletClient, address } = await getBrowserWalletClient();
      const txHash = await walletClient.writeContract({
        account: address,
        chain: walletClient.chain,
        address: XLAYER_CONTRACTS.siliconSafeFactory,
        abi: SILICON_FACTORY_ABI,
        functionName: 'createVault',
        args: [
          processorAddr as `0x${string}`,
          BigInt(circuitId),
          netlistKeccak as `0x${string}`,
          validSigners,
          Math.min(validSigners.length, numericThreshold),
          epochCap,
          wl,
        ],
      });
      setLiveTxHash(txHash);
      pushToast('Transaction submitted to X Layer Mainnet — awaiting block confirmation...', 'neutral');
      const receipt = await xLayerClient.waitForTransactionReceipt({ hash: txHash });

      let createdVault: `0x${string}` | null = null;
      for (const log of receipt.logs) {
        try {
          const decoded = decodeEventLog({
            abi: [
              {
                type: 'event',
                name: 'VaultCreated',
                inputs: [
                  { name: 'vault', type: 'address', indexed: true },
                  { name: 'creator', type: 'address', indexed: true },
                  { name: 'tapeOutProcessor', type: 'address', indexed: true },
                  { name: 'policyCircuitId', type: 'uint256', indexed: false },
                  { name: 'netlistHash', type: 'bytes32', indexed: false },
                  { name: 'threshold', type: 'uint8', indexed: false },
                ],
              },
            ],
            data: log.data,
            topics: log.topics,
          });
          if (decoded.eventName === 'VaultCreated') {
            createdVault = decoded.args.vault;
          }
        } catch {
          // ignore non-matching logs
        }
      }

      if (createdVault) {
        setLiveVaultAddr(createdVault);
        setActiveVaultAddress(createdVault);
      }
      await refreshDeployedVaults();
      setActivePlan({ plan: currentPlanId, billing: currentBilling, activated: true });
      pushToast('Live SiliconSafeVault deployed on X Layer Mainnet!', 'success');
    } catch (e) {
      const msg =
        (e as { shortMessage?: string; message?: string }).shortMessage || (e as Error).message;
      setLiveError(msg);
      pushToast(`Deployment halted: ${msg}`, 'error');
    } finally {
      setDeployingLive(false);
    }
  };

  const launchInSandbox = () => {
    setExecutionMode('sandbox');
    setActivePlan({ plan: currentPlanId, billing: currentBilling, activated: true });
    setEpochCapTier(epochCap);
    setRequire3of5(thresholdMode === '3-of-5');
    if (isAddress(initialWhitelist)) {
      addWhitelist(`${vaultName} Counterparty`, initialWhitelist as `0x${string}`);
    }
    pushToast(`Plan "${planMeta.name}" activated in Gasless Sandbox`, 'success');
    router.push('/vault');
  };

  return (
    <AppShell
      title="Vault Provisioning"
      subtitle="Configure your signer committee, bind the 392-gate TAP-02 policy circuit, and deploy on OKX X Layer."
    >
      {/* Clean Minimalist Horizontal Stepper */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-3 mb-7">
        {[
          { num: 1, label: 'Signer Committee', icon: Users },
          { num: 2, label: 'Policy Circuit', icon: Cpu },
          { num: 3, label: 'Deploy to X Layer', icon: Rocket },
        ].map((item, idx) => {
          const Icon = item.icon;
          const active = step === item.num;
          const done = step > item.num;
          return (
            <React.Fragment key={item.num}>
              <button
                type="button"
                onClick={() => setStep(item.num as 1 | 2 | 3)}
                className={`h-10 px-4 rounded-[14px] border text-[13px] font-medium inline-flex items-center gap-2.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                    : done
                      ? 'bg-[var(--surface)] text-[var(--ink)] border-[var(--border-strong)]'
                      : 'bg-[var(--surface)] text-[var(--ink-muted)] border-[var(--border-subtle)] hover:text-[var(--ink)]'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full text-[11px] font-semibold inline-flex items-center justify-center ${
                    active
                      ? 'bg-[var(--signal)] text-[#0a0d14]'
                      : done
                        ? 'bg-[var(--ink)] text-[var(--bg)]'
                        : 'bg-[var(--surface-inset)] text-[var(--ink-muted)]'
                  }`}
                >
                  {done ? <Check className="w-3 h-3" /> : item.num}
                </span>
                <Icon className="w-3.5 h-3.5 hidden sm:inline" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
              {idx < 2 && (
                <span
                  aria-hidden="true"
                  className="hidden sm:block flex-1 max-w-12 h-px bg-[var(--border-strong)]"
                />
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* Main Wizard Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 rounded-[22px] bg-[var(--surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-card)] p-6 sm:p-8 space-y-6">
          {step === 1 && (
            <div key="step-1" className="panel-in space-y-6">
              <div>
                <h2 className="font-display text-xl font-bold text-[var(--ink)]">
                  Step 1 — Vault Identity &amp; Multi-Signer Quorum
                </h2>
                <p className="text-xs text-[var(--ink-secondary)] mt-1">
                  Configure authorized signer addresses and approval threshold for your on-chain SiliconSafeVault.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
                    Institutional Vault Name
                  </label>
                  <input
                    type="text"
                    value={vaultName}
                    onChange={(e) => setVaultName(e.target.value)}
                    className="w-full h-10 px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-xs text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
                    Hardware Quorum Threshold
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['2-of-5', '3-of-5'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setThresholdMode(m)}
                        className={`h-10 rounded-lg text-xs font-semibold border cursor-pointer transition-all ${
                          thresholdMode === m
                            ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                            : 'bg-[var(--surface)] border-[var(--border-strong)] text-[var(--ink-secondary)]'
                        }`}
                      >
                        {m} Signers
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[var(--ink-secondary)]">
                    Authorized Signers ({signers.length})
                  </label>
                  {walletAddress &&
                    !signers.some((s) => s.toLowerCase() === walletAddress.toLowerCase()) && (
                      <button
                        type="button"
                        onClick={() => setSigners((prev) => [walletAddress, ...prev.slice(0, 4)])}
                        className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        + Use Connected Wallet ({walletAddress.slice(0, 8)}...)
                      </button>
                    )}
                </div>

                <div className="space-y-2">
                  {signers.map((addr, idx) => (
                    <div
                      key={addr}
                      className="px-3.5 py-2.5 rounded-lg bg-[var(--surface-inset)] border border-[var(--border-subtle)] flex items-center justify-between gap-3 text-xs font-mono"
                    >
                      <span className="truncate text-[var(--ink)]">
                        <span className="text-[var(--ink-muted)] mr-2">#{idx + 1}</span>
                        {addr}
                      </span>
                      {signers.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setSigners((prev) => prev.filter((x) => x !== addr))}
                          className="text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                          aria-label="Remove signer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    placeholder="Add signer address (0x...)"
                    value={newSigner}
                    onChange={(e) => setNewSigner(e.target.value)}
                    className="flex-1 h-10 px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] font-mono text-xs text-[var(--ink)]"
                  />
                  <button
                    type="button"
                    onClick={addSignerAddress}
                    className="btn-secondary h-10 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </div>
              </div>

              <div className="pt-4 border-t border-[var(--border-subtle)] flex justify-end">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="btn-primary h-10 px-5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  Continue to Policy Silicon
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div key="step-2" className="panel-in space-y-6">
              <div>
                <h2 className="font-display text-xl font-bold text-[var(--ink)]">
                  Step 2 — Bind Registered X Layer BIOS or Synthesize Custom Chip
                </h2>
                <p className="text-xs text-[var(--ink-secondary)] mt-1">
                  Mainnet Vaults bind directly to our registered 392-gate CompositeTreasuryBIOS (circuit #1 on X Layer {XLAYER_CONTRACTS.tap02ReferenceProcessor.slice(0, 10)}...) with zero extra CPU registration fees.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <button
                  type="button"
                  onClick={() => {
                    setPolicyMode('standard');
                    setProcessorAddr(XLAYER_CONTRACTS.tap02ReferenceProcessor);
                    setCircuitId(1);
                  }}
                  className={`p-4 rounded-xl border text-left cursor-pointer transition-all ${
                    policyMode === 'standard'
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)]'
                      : 'bg-[var(--surface)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--ink)]">
                      CompositeTreasuryBIOS v1
                    </span>
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[var(--surface)] border border-[var(--accent-border)] text-[var(--accent)]">
                      Mainnet Ready
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--ink-secondary)] mt-1.5 leading-relaxed">
                    Pre-registered 392-gate institutional BIOS on X Layer Mainnet. Supports instant on-chain createVault.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setPolicyMode('custom')}
                  className={`p-4 rounded-xl border text-left cursor-pointer transition-all ${
                    policyMode === 'custom'
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)]'
                      : 'bg-[var(--surface)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="text-xs font-bold text-[var(--ink)]">Custom Hard-Etched Chip</div>
                  <p className="text-[11px] text-[var(--ink-secondary)] mt-1.5 leading-relaxed">
                    Synthesize bespoke single-tx &amp; epoch constants (.tap02 export) for custom processor tapeout.
                  </p>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 p-5 rounded-xl bg-[var(--surface-inset)] border border-[var(--border-subtle)]">
                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-medium text-[var(--ink-secondary)]">Single-Tx Outflow Cap</span>
                    <span className="font-display font-bold text-[var(--ink)]">
                      {singleTxCap} units (${(singleTxCap * 1000).toLocaleString()})
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={120}
                    value={singleTxCap}
                    onChange={(e) => setSingleTxCap(Number(e.target.value))}
                    className="w-full accent-[var(--accent)]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-medium text-[var(--ink-secondary)]">Cumulative Epoch Cap</span>
                    <span className="font-display font-bold text-[var(--ink)]">
                      {epochCap} units (${(epochCap * 1000).toLocaleString()})
                    </span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={250}
                    value={epochCap}
                    onChange={(e) => setEpochCap(Number(e.target.value))}
                    className="w-full accent-[var(--accent)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
                  Initial Whitelisted Counterparty (defaults to X Layer USDT0)
                </label>
                <input
                  type="text"
                  value={initialWhitelist}
                  onChange={(e) => setInitialWhitelist(e.target.value)}
                  className="w-full h-10 px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] font-mono text-xs text-[var(--ink)]"
                />
              </div>

              <div className="p-3.5 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center gap-2.5 text-xs text-[var(--accent)]">
                <Lock className="w-4 h-4 shrink-0" />
                <span>
                  <strong>Hardware Invariant Locked:</strong> DELEGATECALL Kill-Switch &amp; Single-Signer Emergency Freeze LATCH are permanently compiled into this netlist.
                </span>
              </div>

              <div className="pt-4 border-t border-[var(--border-subtle)] flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="btn-secondary h-10 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="btn-primary h-10 px-5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  Review &amp; Deploy Live
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div key="step-3" className="panel-in space-y-6">
              <div>
                <h2 className="font-display text-xl font-bold text-[var(--ink)]">
                  Step 3 — Deploy Live on X Layer Mainnet (Factory {XLAYER_CONTRACTS.siliconSafeFactory.slice(0, 10)}...)
                </h2>
                <p className="text-xs text-[var(--ink-secondary)] mt-1">
                  Submit a real on-chain transaction via OKX Wallet, Rabby, or MetaMask on Chain ID 196—or switch to Gasless Sandbox if testing without OKB.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
                    Bound TAP-02 Processor Address
                  </label>
                  <input
                    type="text"
                    value={processorAddr}
                    onChange={(e) => setProcessorAddr(e.target.value)}
                    className="w-full h-10 px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] font-mono text-xs text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
                    Circuit ID
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={circuitId}
                    onChange={(e) => setCircuitId(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full h-10 px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] font-mono text-xs text-[var(--ink)]"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-[#0D1117] border border-[#21262D] p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] text-[#34D399]">
                    SiliconSafeFactory.createVault(...) Encoded Calldata
                  </span>
                  {encodedCreateVaultCalldata && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(encodedCreateVaultCalldata);
                        setCopiedCalldata(true);
                        pushToast('Copied createVault calldata', 'success');
                        setTimeout(() => setCopiedCalldata(false), 1800);
                      }}
                      className="text-[11px] font-mono text-[#D1D5DB] hover:text-white inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedCalldata ? (
                        <Check className="w-3 h-3 text-[#34D399]" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      Copy Hex
                    </button>
                  )}
                </div>
                <div className="font-mono text-[11px] text-[#E5E7EB] break-all max-h-28 overflow-y-auto leading-relaxed">
                  {encodedCreateVaultCalldata ??
                    'Ensure at least 1 valid signer address and a valid processor address.'}
                </div>
              </div>

              {liveError && (
                <div className="p-3.5 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger-border)] text-xs text-[var(--danger)]">
                  {liveError}
                </div>
              )}

              {liveTxHash && (
                <div className="p-4 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-xs space-y-1.5">
                  <div className="font-semibold text-[var(--accent)]">
                    On-Chain Vault Transaction Broadcasted
                  </div>
                  <div className="font-mono text-[var(--ink)] break-all">Tx: {liveTxHash}</div>
                  {liveVaultAddr && (
                    <div className="font-mono font-bold text-[var(--ink)] break-all">
                      New SiliconSafeVault: {liveVaultAddr}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-3 pt-1">
                    <a
                      href={`${XLAYER_EXPLORER}/tx/${liveTxHash}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[var(--accent)] font-semibold inline-flex items-center gap-1 hover:underline"
                    >
                      View on OKLink <ExternalLink className="w-3 h-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() => router.push('/vault')}
                      className="text-[var(--ink)] font-semibold underline cursor-pointer"
                    >
                      Manage Vault in Terminal →
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="btn-secondary h-10 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back
                </button>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={downloadTap02}
                    className="btn-secondary h-10 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> .tap02
                  </button>
                  <button
                    type="button"
                    onClick={launchInSandbox}
                    className="btn-secondary h-10 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    Try in Gasless Sandbox
                  </button>
                  <button
                    type="button"
                    disabled={deployingLive}
                    onClick={deployLiveVaultOnXLayer}
                    className="btn-primary h-10 px-5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Rocket className="w-3.5 h-3.5" />
                    {deployingLive
                      ? 'Confirming on X Layer...'
                      : executionMode === 'mainnet'
                        ? 'Deploy Live Vault (X Layer 196)'
                        : 'Deploy Live Vault'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Unified Obsidian Vault Summary & Plan Sidebar */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-[22px] bg-[#0a0d14] text-[#edeff3] border border-white/[0.1] p-6 space-y-5">
            {/* Compact tier switcher */}
            <div>
              <div className="flex items-center justify-between text-[12px] text-[#8993a5] mb-2">
                <span>Selected tier</span>
                <span className="inline-flex items-center gap-1 font-mono text-[#c6f24e]">
                  <ShieldCheck className="w-3.5 h-3.5" /> TAP-02 Valid
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-[9px] bg-white/[0.05] border border-white/[0.08]">
                {(['starter', 'growth', 'institutional'] as PlanId[]).map((pid) => (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => router.replace(`/deploy?plan=${pid}&billing=${currentBilling}`)}
                    className={`h-7 rounded-[6px] text-[11.5px] font-medium cursor-pointer transition-colors ${
                      pid === currentPlanId
                        ? 'bg-[#c6f24e] text-[#0a0d14] font-semibold'
                        : 'text-[#8993a5] hover:text-[#edeff3]'
                    }`}
                  >
                    {pid === 'starter' ? 'Starter' : pid === 'growth' ? 'Growth' : 'Desk'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-baseline justify-between gap-2 pb-4 border-b border-white/[0.09]">
              <div>
                <div className="text-[15px] font-semibold text-[#edeff3]">{planMeta.name}</div>
                <div className="text-[12px] text-[#8993a5]">
                  {currentBilling === 'annual' ? 'Annual billing (-20%)' : 'Monthly billing'}
                </div>
              </div>
              <div className="text-right">
                <div className="font-display text-[22px] font-bold text-[#edeff3] leading-none tabular-nums">
                  {currentBilling === 'annual' ? planMeta.annual : planMeta.monthly}
                </div>
                <div className="text-[11px] text-[#8993a5] line-through tabular-nums mt-0.5">
                  {planMeta.was}
                </div>
              </div>
            </div>

            {/* Live Vault Specs */}
            <div className="space-y-3">
              <div>
                <div className="text-[13px] font-semibold text-[#edeff3]">{vaultName}</div>
                <div className="text-[12px] text-[#8993a5] mt-0.5">
                  Threshold {numericThreshold}-of-{signers.length} · OKX X Layer (196)
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-3 rounded-[9px] bg-white/[0.04] border border-white/[0.08]">
                  <div className="text-[11px] text-[#8993a5]">Compiled Gates</div>
                  <div className="font-display font-bold text-[#edeff3] mt-0.5 tabular-nums">
                    {compiledPolicy.gateCount} gates
                  </div>
                </div>
                <div className="p-3 rounded-[9px] bg-white/[0.04] border border-white/[0.08]">
                  <div className="text-[11px] text-[#8993a5]">Epoch Cap</div>
                  <div className="font-display font-bold text-[#edeff3] mt-0.5 tabular-nums">
                    {epochCap} units
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-white/[0.09] space-y-2 text-[12px]">
              <ul className="space-y-1.5 text-[#b6bdca]">
                {planMeta.entitlements.map((e) => (
                  <li key={e} className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-[#c6f24e] shrink-0" />
                    <span>{e}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-4 border-t border-white/[0.09] space-y-2 text-[11px] font-mono">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#8993a5]">Factory</span>
                <a
                  href={`${XLAYER_EXPLORER}/address/${XLAYER_CONTRACTS.siliconSafeFactory}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#c6f24e] hover:underline"
                >
                  {XLAYER_CONTRACTS.siliconSafeFactory.slice(0, 8)}...{XLAYER_CONTRACTS.siliconSafeFactory.slice(-6)}
                </a>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#8993a5]">Netlist Pin</span>
                <span className="text-[#edeff3]">{netlistKeccak.slice(0, 10)}...{netlistKeccak.slice(-6)}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#8993a5]">DeWEB SHA</span>
                <span className="text-[#b6bdca]">{DEWEB_MANIFEST_SHA256.slice(0, 10)}...{DEWEB_MANIFEST_SHA256.slice(-6)}</span>
              </div>
            </div>
          </div>

          <Link
            href="/vault"
            className="block rounded-[16px] bg-[var(--surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] p-4 text-xs transition-colors"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[var(--ink)]">Inspect Live Genesis Vault</span>
              <ArrowRight className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
            </div>
            <p className="text-[var(--ink-muted)] mt-1 font-mono text-[11px]">
              Chain 196 · {XLAYER_CONTRACTS.genesisVault.slice(0, 14)}...
            </p>
          </Link>
        </div>
      </div>
    </AppShell>
  );
}

export default function DeployVaultPage() {
  return (
    <Suspense fallback={<div className="p-10 text-sm">Loading Vault Provisioning Wizard...</div>}>
      <DeployWizardInner />
    </Suspense>
  );
}
