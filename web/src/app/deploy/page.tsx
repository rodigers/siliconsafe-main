'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { decodeEventLog, encodeFunctionData, isAddress, keccak256 } from 'viem';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Coins,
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
  type PaymentToken,
  type PlanId,
} from '@/lib/vault-store';
import {
  PLAN_CATALOG,
  TAPEVAULT_TREASURY_ADDRESS,
  getPlanCheckoutQuote,
} from '@/lib/billing';
import {
  ERC20_ABI,
  PROCESSOR_ABI,
  SILICON_FACTORY_ABI,
  XLAYER_CONTRACTS,
  XLAYER_EXPLORER,
  getBrowserWalletClient,
  xLayerClient,
} from '@/lib/xlayer';
import { buildCompositeTreasuryBIOS, buildCustomVaultBIOS } from '@circuits/index';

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
    refreshPersistedState,
  } = useVault();

  const urlPlan = (searchParams.get('plan') || activePlan.plan) as PlanId;
  const urlBilling = (searchParams.get('billing') || activePlan.billing) as BillingCycle;
  const currentPlanId: PlanId =
    urlPlan === 'starter' || urlPlan === 'growth' || urlPlan === 'institutional'
      ? urlPlan
      : 'growth';
  const currentBilling: BillingCycle = urlBilling === 'monthly' ? 'monthly' : 'annual';
  const planMeta = PLAN_CATALOG[currentPlanId];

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

  // On-chain X Layer Subscription Billing state
  const [payToken, setPayToken] = useState<PaymentToken>('USDT0');
  const [payingPlan, setPayingPlan] = useState(false);
  const [verifyTxInput, setVerifyTxInput] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  const [deployingLive, setDeployingLive] = useState(false);
  const [liveTxHash, setLiveTxHash] = useState<string | null>(null);
  const [liveTapeoutTx, setLiveTapeoutTx] = useState<string | null>(null);
  const [liveVaultAddr, setLiveVaultAddr] = useState<string | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);

  const quote = useMemo(
    () => getPlanCheckoutQuote(currentPlanId, currentBilling, payToken),
    [currentPlanId, currentBilling, payToken]
  );

  useEffect(() => {
    setActivePlan({
      ...activePlan,
      plan: currentPlanId,
      billing: currentBilling,
    });
    setEpochCap(planMeta.defaultEpochCap);
    setThresholdMode(planMeta.defaultThreshold);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPlanId, currentBilling]);

  const compiledPolicy = useMemo(() => {
    if (policyMode === 'standard') {
      return buildCompositeTreasuryBIOS();
    }
    return buildCustomVaultBIOS({
      name: `${vaultName.slice(0, 18)} BIOS`,
      singleTxCapTier: singleTxCap,
      epochCapTier: epochCap,
      require3of5: thresholdMode === '3-of-5',
    });
  }, [policyMode, vaultName, singleTxCap, epochCap, thresholdMode]);

  const netlistKeccak = useMemo(() => {
    if (policyMode === 'standard') return XLAYER_CONTRACTS.biosKeccak256;
    return keccak256(compiledPolicy.netlist);
  }, [compiledPolicy, policyMode]);

  const numericThreshold = Math.min(signers.length, thresholdMode === '3-of-5' ? 3 : 2);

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
    a.download = `${compiledPolicy.slug || 'tapevault-policy'}.tap02`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Exported TAP-02 silicon binary (.tap02)', 'success');
  };

  const verifyPaymentOnServer = async (txHash: string, vaultAddr?: string | null) => {
    const res = await fetch('/api/billing/verify-xlayer', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        txHash,
        plan: currentPlanId,
        billing: currentBilling,
        token: payToken,
        vaultAddress: vaultAddr ?? undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'Payment verification failed');
    }
    setActivePlan({
      plan: currentPlanId,
      billing: currentBilling,
      activated: true,
      txHash: data.txHash,
      token: payToken,
      amountHuman: data.amountPaidDisplay,
    });
    setPaymentStatus(
      `Verified on X Layer Block #${data.blockNumber}: ${data.amountPaidDisplay} (${data.txHash.slice(0, 12)}...)`
    );
    pushToast(`Plan "${planMeta.name}" activated on-chain with ${payToken}!`, 'success');
  };

  const payPlanOnXLayer = async () => {
    setPayingPlan(true);
    setPaymentError(null);
    setPaymentStatus(null);
    try {
      const { walletClient, address } = await getBrowserWalletClient();
      let txHash: `0x${string}`;
      if (payToken === 'OKB') {
        txHash = await walletClient.sendTransaction({
          account: address,
          chain: walletClient.chain,
          to: TAPEVAULT_TREASURY_ADDRESS,
          value: quote.tokenAmountRaw,
        });
      } else {
        txHash = await walletClient.writeContract({
          account: address,
          chain: walletClient.chain,
          address: XLAYER_CONTRACTS.usdt0,
          abi: ERC20_ABI,
          functionName: 'transfer',
          args: [TAPEVAULT_TREASURY_ADDRESS, quote.tokenAmountRaw],
        });
      }
      setVerifyTxInput(txHash);
      pushToast('X Layer payment submitted — confirming block...', 'neutral');
      await xLayerClient.waitForTransactionReceipt({ hash: txHash });
      await verifyPaymentOnServer(txHash, liveVaultAddr);
    } catch (e) {
      const msg =
        (e as { shortMessage?: string; message?: string }).shortMessage || (e as Error).message;
      setPaymentError(msg);
      pushToast(`Payment failed: ${msg}`, 'error');
    } finally {
      setPayingPlan(false);
    }
  };

  const handleManualVerifyTx = async () => {
    if (!/^0x[a-fA-F0-9]{64}$/.test(verifyTxInput.trim())) {
      setPaymentError('Enter a valid 66-char X Layer transaction hash (0x...).');
      return;
    }
    setPayingPlan(true);
    setPaymentError(null);
    try {
      await verifyPaymentOnServer(verifyTxInput.trim(), liveVaultAddr);
    } catch (e) {
      const msg = (e as Error).message;
      setPaymentError(msg);
      pushToast(msg, 'error');
    } finally {
      setPayingPlan(false);
    }
  };

  const deployLiveVaultOnXLayer = async () => {
    setDeployingLive(true);
    setLiveError(null);
    setLiveTxHash(null);
    setLiveTapeoutTx(null);
    setLiveVaultAddr(null);
    try {
      const validSigners = signers.filter((s) => isAddress(s)) as `0x${string}`[];
      if (validSigners.length === 0) throw new Error('At least 1 valid signer address is required.');
      const wl = isAddress(initialWhitelist) ? [initialWhitelist as `0x${string}`] : [];

      const { walletClient, address } = await getBrowserWalletClient();

      let targetCircuitId = BigInt(circuitId);
      if (policyMode === 'custom') {
        pushToast('Step 1/2: Taping out custom TAP-02 chip on X Layer...', 'neutral');
        const nextBefore = await xLayerClient.readContract({
          address: processorAddr as `0x${string}`,
          abi: PROCESSOR_ABI,
          functionName: 'nextId',
        });
        const tapeTx = await walletClient.writeContract({
          account: address,
          chain: walletClient.chain,
          address: processorAddr as `0x${string}`,
          abi: PROCESSOR_ABI,
          functionName: 'tapeout',
          args: [compiledPolicy.netlistHex as `0x${string}`, compiledPolicy.nIn, compiledPolicy.nOut],
        });
        setLiveTapeoutTx(tapeTx);
        await xLayerClient.waitForTransactionReceipt({ hash: tapeTx });
        const nextAfter = await xLayerClient.readContract({
          address: processorAddr as `0x${string}`,
          abi: PROCESSOR_ABI,
          functionName: 'nextId',
        });
        targetCircuitId = nextAfter > nextBefore ? nextAfter - 1n : nextBefore;
        setCircuitId(Number(targetCircuitId));
        pushToast(`Custom chip taped out as Circuit #${targetCircuitId.toString()}!`, 'success');
      }

      pushToast('Deploying SiliconSafeVault via Factory on X Layer...', 'neutral');
      const txHash = await walletClient.writeContract({
        account: address,
        chain: walletClient.chain,
        address: XLAYER_CONTRACTS.siliconSafeFactory,
        abi: SILICON_FACTORY_ABI,
        functionName: 'createVault',
        args: [
          processorAddr as `0x${string}`,
          targetCircuitId,
          netlistKeccak as `0x${string}`,
          validSigners,
          Math.min(validSigners.length, numericThreshold),
          epochCap,
          wl,
        ],
      });
      setLiveTxHash(txHash);
      pushToast('Transaction submitted to X Layer Mainnet — awaiting confirmation...', 'neutral');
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
        await fetch('/api/vaults', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            address: createdVault,
            name: vaultName,
            plan: currentPlanId,
            billing: currentBilling,
            mode: 'mainnet',
            ownerAddress: address,
            processorAddress: processorAddr,
            circuitId: Number(targetCircuitId),
            netlistHash: netlistKeccak,
          }),
        }).catch(() => {});
      }
      await refreshDeployedVaults();
      await refreshPersistedState();
      setActivePlan({
        ...activePlan,
        plan: currentPlanId,
        billing: currentBilling,
        activated: true,
      });
      pushToast('Live TapeVault deployed on X Layer Mainnet!', 'success');
    } catch (e) {
      const msg =
        (e as { shortMessage?: string; message?: string }).shortMessage || (e as Error).message;
      setLiveError(msg);
      pushToast(`Deployment halted: ${msg}`, 'error');
    } finally {
      setDeployingLive(false);
    }
  };

  const launchInSandbox = async () => {
    setExecutionMode('sandbox');
    setActivePlan({
      ...activePlan,
      plan: currentPlanId,
      billing: currentBilling,
      activated: true,
    });
    setEpochCapTier(epochCap);
    setRequire3of5(thresholdMode === '3-of-5');
    if (isAddress(initialWhitelist)) {
      addWhitelist(`${vaultName} Counterparty`, initialWhitelist as `0x${string}`);
    }
    await fetch('/api/vaults', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        address: XLAYER_CONTRACTS.genesisVault,
        name: vaultName,
        plan: currentPlanId,
        billing: currentBilling,
        mode: 'sandbox',
        processorAddress: processorAddr,
        circuitId,
        netlistHash: netlistKeccak,
      }),
    }).catch(() => {});
    pushToast(`Plan "${planMeta.name}" activated in Gasless Sandbox`, 'success');
    router.push('/vault');
  };

  return (
    <AppShell
      title="Plan Activation & Vault Provisioning"
      subtitle="Pay your TapeVault tier on-chain with X Layer tokens (USDT0 / OKB), bind your TAP-02 chip, and deploy on Chain 196."
    >
      {/* Plan Entitlement & On-Chain X Layer Checkout Banner */}
      <div className="enterprise-card p-5 mb-6 space-y-4 border-[var(--accent-border)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--accent)]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                Selected Plan: {planMeta.name} (
                {currentBilling === 'annual' ? 'Annual -20% + Launch Promo' : 'Monthly Launch Promo'})
              </span>
              {activePlan.activated && activePlan.txHash && (
                <span className="px-2 py-0.5 rounded-full bg-[var(--accent)] text-white text-[10px]">
                  Paid On-Chain
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-baseline gap-2.5">
              <span className="font-display text-2xl font-bold text-[var(--ink)]">
                {quote.usdMonthlyDisplay}
              </span>
              <span className="text-xs text-[var(--ink-muted)] line-through">${planMeta.wasUsd}/mo</span>
              <span className="text-xs font-mono font-semibold text-[var(--accent)]">
                · On-Chain Settlement: {quote.tokenAmountDisplay} ({currentBilling})
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(['starter', 'growth', 'institutional'] as PlanId[]).map((pid) => (
              <button
                key={pid}
                type="button"
                onClick={() => router.replace(`/deploy?plan=${pid}&billing=${currentBilling}`)}
                className={`h-8 px-3 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                  pid === currentPlanId
                    ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                    : 'bg-[var(--surface-inset)] text-[var(--ink-secondary)] border-[var(--border-subtle)] hover:text-[var(--ink)]'
                }`}
              >
                {PLAN_CATALOG[pid].name}
              </button>
            ))}
          </div>
        </div>

        {/* Native X Layer Token Checkout Strip */}
        <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-[var(--ink)] inline-flex items-center gap-1.5">
              <Coins className="w-3.5 h-3.5 text-[var(--accent)]" />
              Pay with X Layer Token:
            </span>
            {(['USDT0', 'OKB'] as PaymentToken[]).map((tok) => (
              <button
                key={tok}
                type="button"
                onClick={() => setPayToken(tok)}
                className={`h-8 px-3 rounded-lg font-mono text-xs font-semibold border cursor-pointer ${
                  payToken === tok
                    ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                    : 'bg-[var(--surface-inset)] border-[var(--border-subtle)] text-[var(--ink-secondary)]'
                }`}
              >
                {tok}
              </button>
            ))}
            <button
              type="button"
              disabled={payingPlan}
              onClick={payPlanOnXLayer}
              className="btn-primary h-8 px-3.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {payingPlan ? 'Confirming X Layer Tx...' : `Pay ${quote.tokenAmountDisplay} On-Chain`}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="text"
              placeholder="Or verify existing X Layer txHash (0x...)"
              value={verifyTxInput}
              onChange={(e) => setVerifyTxInput(e.target.value)}
              className="w-64 h-8 px-2.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-inset)] font-mono text-[11px] text-[var(--ink)]"
            />
            <button
              type="button"
              disabled={payingPlan}
              onClick={handleManualVerifyTx}
              className="btn-secondary h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Verify Tx
            </button>
          </div>
        </div>

        <div className="text-[11px] font-mono text-[var(--ink-muted)] flex flex-wrap items-center justify-between gap-2">
          <span>
            Treasury Receiver (Chain 196):{' '}
            <a
              href={`${XLAYER_EXPLORER}/address/${TAPEVAULT_TREASURY_ADDRESS}`}
              target="_blank"
              rel="noreferrer"
              className="text-[var(--accent)] hover:underline"
            >
              {TAPEVAULT_TREASURY_ADDRESS}
            </a>
          </span>
          <span>Zero Stripe / Web2 cards — settled 100% on OKX X Layer</span>
        </div>

        {paymentStatus && (
          <div className="p-3 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-xs font-mono text-[var(--accent)]">
            {paymentStatus}
          </div>
        )}
        {paymentError && (
          <div className="p-3 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger-border)] text-xs text-[var(--danger)]">
            {paymentError}
          </div>
        )}
      </div>

      {/* Stepper Bar */}
      <div className="enterprise-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 mb-6">
        {[
          { num: 1, label: '1. Signer Committee', icon: Users },
          { num: 2, label: '2. Policy Circuit Binding', icon: Cpu },
          { num: 3, label: '3. Deploy to X Layer (196)', icon: Rocket },
        ].map((item) => {
          const Icon = item.icon;
          const active = step === item.num;
          const done = step > item.num;
          return (
            <button
              key={item.num}
              type="button"
              onClick={() => setStep(item.num as 1 | 2 | 3)}
              className={`flex-1 min-w-[180px] px-4 py-3 rounded-xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                active
                  ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                  : done
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]'
                    : 'bg-[var(--surface-inset)] text-[var(--ink-muted)] border-[var(--border-subtle)] hover:text-[var(--ink)]'
              }`}
            >
              <span
                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                  active || done
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--surface)] border border-[var(--border-subtle)]'
                }`}
              >
                {done ? <Check className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
              </span>
              <span className="text-xs font-semibold">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Wizard Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 enterprise-card p-6 sm:p-8 space-y-6">
          {step === 1 && (
            <>
              <div>
                <h2 className="font-display text-xl font-bold text-[var(--ink)]">
                  Step 1 — Vault Identity &amp; Multi-Signer Quorum
                </h2>
                <p className="text-xs text-[var(--ink-secondary)] mt-1">
                  Configure authorized signer addresses and approval threshold for your on-chain vault.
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
            </>
          )}

          {step === 2 && (
            <>
              <div>
                <h2 className="font-display text-xl font-bold text-[var(--ink)]">
                  Step 2 — Bind Registered X Layer BIOS or Tape-Out Custom Chip
                </h2>
                <p className="text-xs text-[var(--ink-secondary)] mt-1">
                  Standard vaults bind to our registered 392-gate CompositeTreasuryBIOS (circuit #1). Custom chips auto-execute{' '}
                  <code className="font-mono">TAP02ReferenceProcessor.tapeout()</code> with full 26-bit vault compatibility before vault creation.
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
                      1-Tx Ready
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--ink-secondary)] mt-1.5 leading-relaxed">
                    Pre-registered 392-gate institutional BIOS on X Layer Mainnet. Instant single-tx createVault.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPolicyMode('custom');
                    setProcessorAddr(XLAYER_CONTRACTS.tap02ReferenceProcessor);
                  }}
                  className={`p-4 rounded-xl border text-left cursor-pointer transition-all ${
                    policyMode === 'custom'
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)]'
                      : 'bg-[var(--surface)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--ink)]">
                      Custom Hard-Etched Chip
                    </span>
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[var(--surface)] border border-[var(--border-subtle)] text-[var(--ink-muted)]">
                      Auto-Tapeout
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--ink-secondary)] mt-1.5 leading-relaxed">
                    Etches single-tx &amp; epoch constants into silicon wires, tapes out on X Layer, and binds to your new vault.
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
                  <strong>Hardware Invariant Locked:</strong> DELEGATECALL Kill-Switch &amp; Single-Signer Emergency Freeze LATCH are permanently compiled into this 26-bit netlist.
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
            </>
          )}

          {step === 3 && (
            <>
              <div>
                <h2 className="font-display text-xl font-bold text-[var(--ink)]">
                  Step 3 — Deploy Live on X Layer Mainnet (Factory {XLAYER_CONTRACTS.siliconSafeFactory.slice(0, 10)}...)
                </h2>
                <p className="text-xs text-[var(--ink-secondary)] mt-1">
                  {policyMode === 'custom'
                    ? 'Will submit 2 transactions: (1) TAP02ReferenceProcessor.tapeout for your etched chip, then (2) SiliconSafeFactory.createVault.'
                    : 'Submit a real on-chain transaction via OKX Wallet, Rabby, or MetaMask on Chain ID 196—or switch to Gasless Sandbox.'}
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
                    {policyMode === 'custom' ? 'Circuit ID (auto-assigned at tapeout)' : 'Circuit ID'}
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

              {(liveTapeoutTx || liveTxHash) && (
                <div className="p-4 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-xs space-y-1.5">
                  <div className="font-semibold text-[var(--accent)]">
                    On-Chain Transactions Broadcasted
                  </div>
                  {liveTapeoutTx && (
                    <div className="font-mono text-[var(--ink)] break-all">
                      Custom Chip Tape-Out Tx: {liveTapeoutTx}
                    </div>
                  )}
                  {liveTxHash && (
                    <div className="font-mono text-[var(--ink)] break-all">Vault Tx: {liveTxHash}</div>
                  )}
                  {liveVaultAddr && (
                    <div className="font-mono font-bold text-[var(--ink)] break-all">
                      New TapeVault Contract: {liveVaultAddr}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-3 pt-1">
                    {liveTxHash && (
                      <a
                        href={`${XLAYER_EXPLORER}/tx/${liveTxHash}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[var(--accent)] font-semibold inline-flex items-center gap-1 hover:underline"
                      >
                        View on OKLink <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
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
            </>
          )}
        </div>

        {/* Live Blueprint Sidebar */}
        <div className="lg:col-span-4 space-y-4">
          <div className="enterprise-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
                Live Blueprint
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--accent)]">
                <ShieldCheck className="w-3.5 h-3.5" /> TAP-02 Valid
              </span>
            </div>

            <div>
              <div className="text-sm font-bold text-[var(--ink)]">{vaultName}</div>
              <div className="text-xs text-[var(--ink-muted)] mt-0.5">
                Threshold {numericThreshold}-of-{signers.length} · OKX X Layer (196)
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-lg bg-[var(--surface-inset)] border border-[var(--border-subtle)]">
                <div className="text-[11px] text-[var(--ink-muted)]">Compiled Gates</div>
                <div className="font-display font-bold text-[var(--ink)] mt-0.5">
                  {compiledPolicy.gateCount} gates
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[var(--surface-inset)] border border-[var(--border-subtle)]">
                <div className="text-[11px] text-[var(--ink-muted)]">Epoch Cap</div>
                <div className="font-display font-bold text-[var(--ink)] mt-0.5">
                  {epochCap} units
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2 text-[11px]">
              <div className="font-semibold text-[var(--ink)]">Plan Entitlements ({planMeta.name}):</div>
              <ul className="space-y-1 text-[var(--ink-secondary)]">
                {planMeta.entitlements.map((e) => (
                  <li key={e} className="flex items-center gap-1.5">
                    <Check className="w-3 h-3 text-[var(--accent)] shrink-0" />
                    <span>{e}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2 text-[11px] font-mono">
              <div>
                <div className="text-[var(--ink-muted)]">SiliconSafeFactory (Live Mainnet):</div>
                <a
                  href={`${XLAYER_EXPLORER}/address/${XLAYER_CONTRACTS.siliconSafeFactory}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[var(--accent)] hover:underline truncate block"
                >
                  {XLAYER_CONTRACTS.siliconSafeFactory}
                </a>
              </div>
              <div>
                <div className="text-[var(--ink-muted)]">Keccak256 Netlist Pin:</div>
                <div className="text-[var(--ink)] truncate">{netlistKeccak}</div>
              </div>
              <div>
                <div className="text-[var(--ink-muted)]">Pinned DeWEB Mirror SHA-256:</div>
                <div className="text-[var(--accent)] truncate">{DEWEB_MANIFEST_SHA256}</div>
              </div>
            </div>
          </div>

          <div className="enterprise-card p-5 text-xs space-y-2.5">
            <div className="font-semibold text-[var(--ink)]">Live Genesis Vault Already Deployed</div>
            <p className="text-[var(--ink-secondary)] leading-relaxed">
              Our verified Genesis Vault is already live on Chain 196 at{' '}
              <code className="font-mono text-[var(--accent)]">
                {XLAYER_CONTRACTS.genesisVault.slice(0, 12)}...
              </code>
              .
            </p>
            <Link href="/vault" className="text-[var(--accent)] font-semibold hover:underline inline-block">
              Inspect Live Genesis Vault →
            </Link>
          </div>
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
