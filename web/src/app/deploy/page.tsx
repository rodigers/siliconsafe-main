'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { decodeEventLog, encodeFunctionData, isAddress, keccak256 } from 'viem';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Plus,
  Rocket,
  ShieldCheck,
  Trash2,
  Users,
  Wallet,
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

const SANDBOX_DEMO_SIGNERS = [
  '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
  '0x70997970C51812dc3A010C7d01b50e0d17dc79C8',
  '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC',
];

const PUBLIC_TEST_SIGNER_SET = new Set(
  SANDBOX_DEMO_SIGNERS.map((addr) => addr.toLowerCase())
);

const ORG_TYPES = [
  'DAO Treasury',
  'Exchange / Desk',
  'Crypto Fund',
  'Protocol Team',
] as const;

const PLAN_ORDER: PlanId[] = ['starter', 'growth', 'institutional'];

const PLAN_TAGLINE: Record<PlanId, string> = {
  starter: 'Founders & small multisigs',
  growth: 'Active protocol treasuries',
  institutional: 'Exchanges, funds & desks',
};

const PLAN_SHORT_SPEC: Record<PlanId, string> = {
  starter: '1 Vault · 3 Signers · Standard BIOS',
  growth: '5 Vaults · Custom 26-bit Chip · TapeSend',
  institutional: 'Unlimited Vaults · Dedicated Desk · SLA',
};

function DeployWizardInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    executionMode,
    setExecutionMode,
    activePlan,
    setActivePlan,
    walletAddress,
    connectWallet,
    realOkbBalance,
    realUsdt0Balance,
    pushToast,
    addWhitelist,
    setEpochCapTier,
    setRequire3of5,
    setActiveVaultAddress,
    refreshDeployedVaults,
    refreshPersistedState,
  } = useVault();

  const rawPlanParam = searchParams.get('plan');
  const rawBillingParam = searchParams.get('billing');

  const initialPlan: PlanId =
    rawPlanParam === 'starter' || rawPlanParam === 'growth' || rawPlanParam === 'institutional'
      ? rawPlanParam
      : activePlan.plan || 'growth';
  const initialBilling: BillingCycle =
    rawBillingParam === 'monthly'
      ? 'monthly'
      : rawBillingParam === 'annual'
        ? 'annual'
        : activePlan.billing || 'annual';

  const [selectedPlan, setSelectedPlan] = useState<PlanId>(initialPlan);
  const [checkoutBilling, setCheckoutBilling] = useState<BillingCycle>(initialBilling);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  const planMeta = PLAN_CATALOG[selectedPlan];

  // Step 1: Organization Registration
  const [orgName, setOrgName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [orgType, setOrgType] = useState<(typeof ORG_TYPES)[number]>('DAO Treasury');
  const [orgRegistered, setOrgRegistered] = useState(false);
  const [registeringOrg, setRegisteringOrg] = useState(false);
  const [orgError, setOrgError] = useState<string | null>(null);
  const [vaultName, setVaultName] = useState(`${planMeta.name} Vault`);

  // Step 2: Committee & Policy Silicon (no hardcoded keys — populated from connected wallet or user input)
  const [signers, setSigners] = useState<string[]>([]);
  const [newSigner, setNewSigner] = useState('');
  const [thresholdMode, setThresholdMode] = useState<'2-of-5' | '3-of-5'>(
    planMeta.defaultThreshold
  );
  const [policyMode, setPolicyMode] = useState<'standard' | 'custom'>('standard');
  const [singleTxCap, setSingleTxCap] = useState(40);
  const [epochCap, setEpochCap] = useState(planMeta.defaultEpochCap);
  const [initialWhitelist, setInitialWhitelist] = useState<string>('');

  // Step 3: Plan & X Layer Settlement
  const [payToken, setPayToken] = useState<PaymentToken>('USDT0');
  const [payingPlan, setPayingPlan] = useState(false);
  const [showManualTx, setShowManualTx] = useState(false);
  const [verifyTxInput, setVerifyTxInput] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  // Step 4: Live X Layer Deploy
  const [processorAddr, setProcessorAddr] = useState<string>(
    XLAYER_CONTRACTS.tap02ReferenceProcessor
  );
  const [circuitId, setCircuitId] = useState<number>(1);
  const [copiedCalldata, setCopiedCalldata] = useState(false);
  const [deployingLive, setDeployingLive] = useState(false);
  const [liveTapeoutTx, setLiveTapeoutTx] = useState<string | null>(null);
  const [liveTxHash, setLiveTxHash] = useState<string | null>(null);
  const [liveVaultAddr, setLiveVaultAddr] = useState<string | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);

  const selectPlanAndBilling = (nextPlan: PlanId, nextBilling: BillingCycle) => {
    setSelectedPlan(nextPlan);
    setCheckoutBilling(nextBilling);
    const meta = PLAN_CATALOG[nextPlan];
    setEpochCap(meta.defaultEpochCap);
    setThresholdMode(meta.defaultThreshold);
    setActivePlan({
      ...activePlan,
      plan: nextPlan,
      billing: nextBilling,
    });
    router.replace(`/deploy?plan=${nextPlan}&billing=${nextBilling}`, { scroll: false });
  };

  useEffect(() => {
    if (
      rawPlanParam === 'starter' ||
      rawPlanParam === 'growth' ||
      rawPlanParam === 'institutional'
    ) {
      setSelectedPlan(rawPlanParam);
    }
    if (rawBillingParam === 'monthly' || rawBillingParam === 'annual') {
      setCheckoutBilling(rawBillingParam);
    }
  }, [rawPlanParam, rawBillingParam]);

  const quote = useMemo(
    () => getPlanCheckoutQuote(selectedPlan, checkoutBilling, payToken),
    [selectedPlan, checkoutBilling, payToken]
  );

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

  useEffect(() => {
    if (walletAddress && signers.length === 0) {
      setSigners([walletAddress]);
    }
  }, [walletAddress, signers.length]);

  const hasPublicTestSigners = useMemo(
    () => signers.some((s) => PUBLIC_TEST_SIGNER_SET.has(s.toLowerCase())),
    [signers]
  );

  const numericThreshold = Math.max(
    1,
    Math.min(Math.max(signers.length, 1), thresholdMode === '3-of-5' ? 3 : 2)
  );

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

  const handleRegisterOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrgError(null);
    if (orgName.trim().length < 2) {
      setOrgError('Enter your organization or DAO name (at least 2 characters).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim())) {
      setOrgError('Enter a valid work or security contact email.');
      return;
    }
    setRegisteringOrg(true);
    try {
      const res = await fetch('/api/org/register', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          orgName: orgName.trim(),
          contactEmail: contactEmail.trim(),
          orgType,
          walletAddress: walletAddress ?? undefined,
          plan: selectedPlan,
          billing: checkoutBilling,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Registration failed');
      }
      setOrgRegistered(true);
      if (!vaultName.trim() || vaultName.endsWith('Vault')) {
        setVaultName(`${orgName.trim()} Treasury`);
      }
      pushToast(`Workspace registered for ${orgName.trim()}`, 'success');
      setStep(2);
    } catch (err) {
      setOrgError((err as Error).message);
    } finally {
      setRegisteringOrg(false);
    }
  };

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
        plan: selectedPlan,
        billing: checkoutBilling,
        token: payToken,
        vaultAddress: vaultAddr ?? undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'Payment verification failed');
    }
    setActivePlan({
      plan: selectedPlan,
      billing: checkoutBilling,
      activated: true,
      txHash: data.txHash,
      token: payToken,
      amountHuman: data.amountPaidDisplay,
    });
    setPaymentStatus(
      `Confirmed in Block #${data.blockNumber} · ${data.amountPaidDisplay} (${data.txHash.slice(0, 10)}...)`
    );
    pushToast(`Plan "${planMeta.name}" activated with ${payToken}!`, 'success');
    setStep(4);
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
      pushToast('X Layer payment submitted — awaiting finality...', 'neutral');
      await xLayerClient.waitForTransactionReceipt({ hash: txHash });
      await verifyPaymentOnServer(txHash, liveVaultAddr);
    } catch (e) {
      const msg =
        (e as { shortMessage?: string; message?: string }).shortMessage || (e as Error).message;
      setPaymentError(msg);
      pushToast(`Settlement halted: ${msg}`, 'error');
    } finally {
      setPayingPlan(false);
    }
  };

  const handleManualVerifyTx = async () => {
    if (!/^0x[a-fA-F0-9]{64}$/.test(verifyTxInput.trim())) {
      setPaymentError('Enter a valid 66-character X Layer transaction hash (0x...).');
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
    setLiveTapeoutTx(null);
    setLiveTxHash(null);
    setLiveVaultAddr(null);
    try {
      const validSigners = signers.filter((s) => isAddress(s)) as `0x${string}`[];
      const requiredMin = thresholdMode === '3-of-5' ? 3 : 2;
      if (validSigners.length < requiredMin) {
        throw new Error(
          `${thresholdMode} quorum requires at least ${requiredMin} valid signer addresses.`
        );
      }
      if (validSigners.some((s) => PUBLIC_TEST_SIGNER_SET.has(s.toLowerCase()))) {
        throw new Error(
          'Public Hardhat/Anvil demo keys cannot be used on Live X Layer Mainnet. Replace them with real cosigner addresses.'
        );
      }
      const wl = isAddress(initialWhitelist) ? [initialWhitelist as `0x${string}`] : [];

      const { walletClient, address } = await getBrowserWalletClient();

      let targetCircuitId = BigInt(circuitId);
      if (policyMode === 'custom') {
        pushToast('Step 1/2: Taping out custom 26-bit chip on X Layer...', 'neutral');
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
            plan: selectedPlan,
            billing: checkoutBilling,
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
        plan: selectedPlan,
        billing: checkoutBilling,
        activated: true,
      });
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

  const launchInSandbox = async () => {
    setExecutionMode('sandbox');
    setActivePlan({
      ...activePlan,
      plan: selectedPlan,
      billing: checkoutBilling,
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
        plan: selectedPlan,
        billing: checkoutBilling,
        mode: 'sandbox',
        processorAddress: processorAddr,
        circuitId,
        netlistHash: netlistKeccak,
      }),
    }).catch(() => {});
    pushToast(`Workspace "${vaultName}" activated in Gasless Sandbox`, 'success');
    router.push('/vault');
  };

  const STEPS = [
    { num: 1 as const, short: 'Org', label: 'Organization', icon: Building2 },
    { num: 2 as const, short: 'Chip', label: 'Signers & Chip', icon: Users },
    { num: 3 as const, short: 'Plan', label: 'Plan & Pay', icon: CreditCard },
    { num: 4 as const, short: 'Deploy', label: 'Deploy Vault', icon: Rocket },
  ];

  return (
    <AppShell
      title="Deploy"
      subtitle="Register your organization, bind your TAP-02 silicon policy, select a tier, and deploy on X Layer."
    >
      {/* Compact 4-Step Progress Rail */}
      <nav
        aria-label="Provisioning steps"
        className="grid grid-cols-4 gap-1.5 sm:gap-2.5 mb-6"
      >
        {STEPS.map((item) => {
          const Icon = item.icon;
          const active = step === item.num;
          const done = step > item.num;
          return (
            <button
              key={item.num}
              type="button"
              onClick={() => setStep(item.num)}
              className={`px-2 sm:px-4 py-2.5 rounded-xl border text-center sm:text-left flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1 sm:gap-3 transition-all cursor-pointer ${
                active
                  ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent shadow-sm'
                  : done
                    ? 'bg-[var(--surface)] text-[var(--ink)] border-[var(--accent-border)]'
                    : 'bg-[var(--surface)] text-[var(--ink-muted)] border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:text-[var(--ink)]'
              }`}
            >
              <span
                className={`w-6 h-6 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center shrink-0 text-[11px] font-mono font-bold ${
                  active
                    ? 'bg-[var(--signal)] text-[#0a0d14]'
                    : done
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'bg-[var(--surface-inset)] text-[var(--ink-muted)]'
                }`}
              >
                {done ? <Check className="w-3.5 h-3.5" /> : item.num}
              </span>
              <span className="min-w-0">
                <span className="sm:hidden block text-[11px] font-semibold leading-tight">
                  {item.short}
                </span>
                <span className="hidden sm:block text-xs font-semibold truncate">
                  {item.label}
                </span>
              </span>
              <Icon className="hidden md:block w-3.5 h-3.5 ml-auto opacity-50 shrink-0" />
            </button>
          );
        })}
      </nav>

      {/* Main Wizard Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 enterprise-card p-5 sm:p-8 space-y-6">
          {/* STEP 1: ORGANIZATION */}
          {step === 1 && (
            <form key="step-1" onSubmit={handleRegisterOrg} className="panel-in space-y-6">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                  Step 01 / 04
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold tracking-[-0.02em] text-[var(--ink)] mt-1">
                  Register Organization
                </h2>
                <p className="text-xs sm:text-[13px] text-[var(--ink-secondary)] mt-1">
                  Create your custody workspace so proposals, whitelists, and receipts persist across your team.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
                    Organization / DAO Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Acme Treasury Ltd."
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
                    Security Contact Email
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="security@acme.io"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--ink)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
                  Entity Category
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {ORG_TYPES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setOrgType(t)}
                      className={`h-10 px-3 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                        orgType === t
                          ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                          : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <div>
                  <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
                    Primary Vault Name
                  </label>
                  <input
                    type="text"
                    value={vaultName}
                    onChange={(e) => setVaultName(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--ink)]"
                  />
                </div>
                <div>
                  {walletAddress ? (
                    <div className="h-11 px-3.5 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-between text-xs">
                      <span className="font-mono text-[var(--accent)] truncate">
                        Linked: {walletAddress.slice(0, 8)}...{walletAddress.slice(-6)}
                      </span>
                      <Check className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={connectWallet}
                      className="btn-secondary w-full h-11 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Wallet className="w-3.5 h-3.5 text-[var(--accent)]" />
                      Connect X Layer Wallet (Optional)
                    </button>
                  )}
                </div>
              </div>

              {orgError && (
                <div className="p-3.5 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger-border)] text-xs text-[var(--danger)]">
                  {orgError}
                </div>
              )}

              <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span className="text-[11px] font-mono text-[var(--ink-muted)]">
                  Persisted in Neon Postgres workspace registry
                </span>
                <button
                  type="submit"
                  disabled={registeringOrg}
                  className="btn-primary h-11 px-5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {registeringOrg ? 'Registering...' : 'Continue to Signers & Chip'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          )}

          {/* STEP 2: SIGNERS & POLICY SILICON */}
          {step === 2 && (
            <div key="step-2" className="panel-in space-y-6">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                  Step 02 / 04
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold tracking-[-0.02em] text-[var(--ink)] mt-1">
                  Signers &amp; Silicon Policy
                </h2>
                <p className="text-xs sm:text-[13px] text-[var(--ink-secondary)] mt-1">
                  Configure your signing committee, spend ceilings, and TAP-02 circuit blueprint.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                        className={`h-10 rounded-xl text-xs font-semibold border cursor-pointer transition-all ${
                          thresholdMode === m
                            ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                            : 'bg-[var(--surface)] border-[var(--border-strong)] text-[var(--ink-secondary)]'
                        }`}
                      >
                        {m} Signers
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="block text-xs font-semibold text-[var(--ink-secondary)]">
                      Initial Whitelisted Counterparty (Optional)
                    </label>
                    <button
                      type="button"
                      onClick={() => setInitialWhitelist(XLAYER_CONTRACTS.usdt0)}
                      className="text-[11px] font-mono text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      + USDT0 (X Layer)
                    </button>
                  </div>
                  <input
                    type="text"
                    placeholder="0x... recipient, router, or token contract"
                    value={initialWhitelist}
                    onChange={(e) => setInitialWhitelist(e.target.value)}
                    className="w-full h-10 px-3.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] font-mono text-xs text-[var(--ink)]"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[var(--ink-secondary)]">
                    Authorized Signers ({signers.length})
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    {walletAddress &&
                      !signers.some((s) => s.toLowerCase() === walletAddress.toLowerCase()) && (
                        <button
                          type="button"
                          onClick={() => setSigners((prev) => [walletAddress, ...prev])}
                          className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          + Add Connected Wallet ({walletAddress.slice(0, 6)}...)
                        </button>
                      )}
                    {!walletAddress && (
                      <button
                        type="button"
                        onClick={connectWallet}
                        className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        Connect Wallet to Auto-Add
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSigners(SANDBOX_DEMO_SIGNERS);
                        pushToast('Loaded 3 Sandbox test signers (not for mainnet)', 'neutral');
                      }}
                      className="text-[11px] font-mono text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                    >
                      Fill Sandbox Demo Keys
                    </button>
                  </div>
                </div>

                {signers.length === 0 ? (
                  <div className="px-4 py-4 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-inset)]/60 text-xs text-[var(--ink-muted)]">
                    No cosigners configured yet. Add at least{' '}
                    <strong className="text-[var(--ink)]">
                      {thresholdMode === '3-of-5' ? '3' : '2'}
                    </strong>{' '}
                    wallet addresses below for your {thresholdMode} quorum.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {signers.map((addr, idx) => {
                      const isDemoKey = PUBLIC_TEST_SIGNER_SET.has(addr.toLowerCase());
                      return (
                        <div
                          key={addr}
                          className="px-3.5 py-2.5 rounded-xl bg-[var(--surface-inset)] border border-[var(--border-subtle)] flex items-center justify-between gap-3 text-xs font-mono"
                        >
                          <span className="truncate text-[var(--ink)]">
                            <span className="text-[var(--ink-muted)] mr-2">#{idx + 1}</span>
                            {addr}
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            {isDemoKey && (
                              <span className="px-1.5 py-0.5 rounded bg-[var(--amber-soft)] text-[var(--amber)] text-[10px] font-sans font-semibold">
                                Sandbox Key
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => setSigners((prev) => prev.filter((x) => x !== addr))}
                              className="text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                              aria-label="Remove signer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {hasPublicTestSigners && (
                  <div className="p-3 rounded-xl bg-[var(--amber-soft)] border border-[var(--amber-border)] text-[11.5px] text-[var(--amber)]">
                    Sandbox demo keys have publicly known private keys — fine for Gasless Sandbox, blocked on Live X Layer Mainnet.
                  </div>
                )}

                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    placeholder="Add cosigner address (0x...)"
                    value={newSigner}
                    onChange={(e) => setNewSigner(e.target.value)}
                    className="flex-1 h-10 px-3.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] font-mono text-xs text-[var(--ink)]"
                  />
                  <button
                    type="button"
                    onClick={addSignerAddress}
                    className="btn-secondary h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </div>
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
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--ink)]">
                      CompositeTreasuryBIOS v1
                    </span>
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[var(--surface)] border border-[var(--accent-border)] text-[var(--accent)] shrink-0">
                      1-Tx Ready
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--ink-secondary)] mt-1.5 leading-relaxed">
                    Pre-registered 392-gate institutional BIOS on X Layer Mainnet.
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
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--ink)]">
                      Custom Hard-Etched Chip
                    </span>
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[var(--surface)] border border-[var(--border-subtle)] text-[var(--ink-muted)] shrink-0">
                      Auto-Tapeout
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--ink-secondary)] mt-1.5 leading-relaxed">
                    Etches 26-bit caps into silicon constants &amp; tapes out on X Layer.
                  </p>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-4 border-t border-[var(--border-subtle)]">
                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-medium text-[var(--ink-secondary)]">Single-Tx Cap</span>
                    <span className="font-display font-bold text-[var(--ink)] tabular-nums">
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
                    <span className="font-display font-bold text-[var(--ink)] tabular-nums">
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

              <div className="pt-4 border-t border-[var(--border-subtle)] flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="btn-secondary h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="btn-primary h-10 px-5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  Continue to Plan &amp; Payment
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: PLAN SELECTION & X LAYER SETTLEMENT */}
          {step === 3 && (
            <div key="step-3" className="panel-in space-y-6">
              {/* Header + Cadence Toggle */}
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                    Step 03 / 04
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold tracking-[-0.02em] text-[var(--ink)] mt-1">
                    Select Plan &amp; Settle on X Layer
                  </h2>
                </div>

                <div
                  role="radiogroup"
                  aria-label="Billing interval"
                  className="inline-flex self-start p-1 rounded-full bg-[var(--surface-inset)] border border-[var(--border-subtle)] text-xs"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={checkoutBilling === 'monthly'}
                    onClick={() => selectPlanAndBilling(selectedPlan, 'monthly')}
                    className={`h-8 px-3.5 rounded-full font-semibold cursor-pointer transition-colors ${
                      checkoutBilling === 'monthly'
                        ? 'bg-[var(--ink)] text-[var(--bg)]'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={checkoutBilling === 'annual'}
                    onClick={() => selectPlanAndBilling(selectedPlan, 'annual')}
                    className={`h-8 px-3.5 rounded-full font-semibold cursor-pointer transition-colors ${
                      checkoutBilling === 'annual'
                        ? 'bg-[var(--ink)] text-[var(--bg)]'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                    }`}
                  >
                    Annual · -20%
                  </button>
                </div>
              </div>

              {/* 3 Interactive Plan Tier Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {PLAN_ORDER.map((pid) => {
                  const meta = PLAN_CATALOG[pid];
                  const isSelected = pid === selectedPlan;
                  const unitPrice =
                    checkoutBilling === 'annual' ? meta.annualMonthlyUsd : meta.monthlyUsd;
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => selectPlanAndBilling(pid, checkoutBilling)}
                      className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                        isSelected
                          ? 'bg-[#0a0d14] text-[#edeff3] border-white/[0.16] shadow-[0_14px_32px_-16px_rgba(10,13,20,0.65)]'
                          : 'bg-[var(--surface)] text-[var(--ink)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-display font-bold text-[15px] leading-tight">
                            {pid === 'starter'
                              ? 'Starter'
                              : pid === 'growth'
                                ? 'Growth'
                                : 'Institutional'}
                          </div>
                          <div
                            className={`text-[11px] mt-0.5 ${
                              isSelected ? 'text-[#8993a5]' : 'text-[var(--ink-muted)]'
                            }`}
                          >
                            {PLAN_TAGLINE[pid]}
                          </div>
                        </div>
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border ${
                            isSelected
                              ? 'bg-[#c6f24e] border-[#c6f24e] text-[#0a0d14]'
                              : 'border-[var(--border-strong)]'
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                      </div>

                      <div>
                        <div className="flex items-baseline gap-1.5">
                          <span className="font-display text-2xl font-bold tabular-nums leading-none">
                            ${unitPrice}
                          </span>
                          <span
                            className={`text-xs line-through tabular-nums ${
                              isSelected ? 'text-[#8993a5]' : 'text-[var(--ink-muted)]'
                            }`}
                          >
                            ${meta.wasUsd}
                          </span>
                          <span
                            className={`text-[11px] ${
                              isSelected ? 'text-[#b6bdca]' : 'text-[var(--ink-muted)]'
                            }`}
                          >
                            /mo
                          </span>
                        </div>
                        <div
                          className={`text-[11px] font-mono mt-2 pt-2 border-t ${
                            isSelected
                              ? 'border-white/[0.1] text-[#b6bdca]'
                              : 'border-[var(--border-subtle)] text-[var(--ink-secondary)]'
                          }`}
                        >
                          {PLAN_SHORT_SPEC[pid]}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Settlement Token Selector */}
              <div className="pt-5 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-[var(--ink)]">
                    Payment Asset (OKX X Layer · Chain 196)
                  </div>
                  <div className="text-[11px] font-mono text-[var(--ink-muted)] mt-0.5">
                    {walletAddress
                      ? `Wallet ${walletAddress.slice(0, 6)}...${walletAddress.slice(-4)} · ${realUsdt0Balance ?? '0.00'} USDT0 · ${realOkbBalance ?? '0.0000'} OKB`
                      : 'Direct on-chain transfer — zero Stripe or card fees'}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:w-auto w-full">
                  {(['USDT0', 'OKB'] as PaymentToken[]).map((tok) => (
                    <button
                      key={tok}
                      type="button"
                      onClick={() => setPayToken(tok)}
                      className={`h-9 px-4 rounded-xl font-mono text-xs font-semibold border cursor-pointer transition-colors ${
                        payToken === tok
                          ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                          : 'bg-[var(--surface)] border-[var(--border-strong)] text-[var(--ink)] hover:border-[var(--ink)]'
                      }`}
                    >
                      {tok}
                    </button>
                  ))}
                </div>
              </div>

              {/* Flat Editorial Order Ledger (no nested boxes) */}
              <div className="pt-5 border-t border-[var(--border-subtle)] space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[var(--ink-muted)]">Organization</span>
                  {orgRegistered ? (
                    <span className="font-medium text-[var(--ink)] text-right">
                      {orgName.trim()}{' '}
                      <span className="text-[var(--ink-muted)] font-normal">({orgType})</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="font-mono text-[11px] text-[var(--accent)] hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Register in Step 1 →
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-[var(--ink-muted)]">
                    {planMeta.name} ({checkoutBilling === 'annual' ? '12 months, -20%' : '1 month'})
                  </span>
                  <span className="font-mono tabular-nums text-[var(--ink)]">
                    ${quote.usdTotal}.00
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-[var(--ink-muted)]">
                    TAP-02 Silicon Pinning, DeWEB &amp; TapeSend Relay
                  </span>
                  <span className="font-mono text-[var(--accent)]">Included</span>
                </div>

                <div className="flex items-baseline justify-between gap-3 pt-3 border-t border-[var(--border-subtle)]">
                  <div>
                    <div className="text-sm font-semibold text-[var(--ink)]">Total Due On-Chain</div>
                    <div className="text-[11px] font-mono text-[var(--ink-muted)] mt-0.5">
                      Treasury {TAPEVAULT_TREASURY_ADDRESS.slice(0, 8)}...
                      {TAPEVAULT_TREASURY_ADDRESS.slice(-6)}
                    </div>
                  </div>
                  <div className="font-display text-2xl sm:text-3xl font-bold text-[var(--ink)] tabular-nums">
                    {quote.tokenAmountDisplay}
                  </div>
                </div>
              </div>

              {/* Status & Manual Tx Verify */}
              {paymentStatus && (
                <div className="p-3.5 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-xs font-mono text-[var(--accent)]">
                  {paymentStatus}
                </div>
              )}
              {paymentError && (
                <div className="p-3.5 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger-border)] text-xs text-[var(--danger)]">
                  {paymentError}
                </div>
              )}

              {showManualTx && (
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Paste X Layer payment txHash (0x...)"
                    value={verifyTxInput}
                    onChange={(e) => setVerifyTxInput(e.target.value)}
                    className="flex-1 h-10 px-3.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-inset)] font-mono text-xs text-[var(--ink)]"
                  />
                  <button
                    type="button"
                    disabled={payingPlan}
                    onClick={handleManualVerifyTx}
                    className="btn-secondary h-10 px-4 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    Verify
                  </button>
                </div>
              )}

              {/* Primary Payment Actions */}
              <div className="space-y-3 pt-2">
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    disabled={payingPlan}
                    onClick={payPlanOnXLayer}
                    className="btn-primary w-full sm:flex-1 h-12 px-5 rounded-xl text-xs sm:text-[13px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <CreditCard className="w-4 h-4 shrink-0" />
                    {payingPlan
                      ? 'Confirming on X Layer...'
                      : `Pay ${quote.tokenAmountDisplay} & Activate`}
                  </button>

                  <button
                    type="button"
                    onClick={launchInSandbox}
                    className="btn-secondary w-full sm:w-auto h-12 px-4 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    Start Free Gasless Sandbox
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-xs">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="text-[var(--ink-secondary)] hover:text-[var(--ink)] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Back to Signers
                  </button>

                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => setShowManualTx((v) => !v)}
                      className="text-[var(--accent)] hover:underline font-medium cursor-pointer"
                    >
                      {showManualTx ? 'Hide txHash input' : 'Already paid? Verify txHash'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep(4)}
                      className="text-[var(--ink-secondary)] hover:text-[var(--ink)] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      Skip to Deploy <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: LIVE X LAYER DEPLOY */}
          {step === 4 && (
            <div key="step-4" className="panel-in space-y-6">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                  Step 04 / 04
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold tracking-[-0.02em] text-[var(--ink)] mt-1">
                  Deploy Live on X Layer Mainnet
                </h2>
                <p className="text-xs sm:text-[13px] text-[var(--ink-secondary)] mt-1">
                  {policyMode === 'custom'
                    ? 'Auto-executes TAP02ReferenceProcessor.tapeout() for your custom 26-bit chip, then SiliconSafeFactory.createVault().'
                    : 'Submit a real on-chain createVault transaction via OKX Wallet, Rabby, or MetaMask on Chain 196.'}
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
                    className="w-full h-10 px-3.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] font-mono text-xs text-[var(--ink)]"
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
                    className="w-full h-10 px-3.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] font-mono text-xs text-[var(--ink)]"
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
                    On-Chain Vault Transaction Broadcasted
                  </div>
                  {liveTapeoutTx && (
                    <div className="font-mono text-[var(--ink)] break-all">
                      Custom Chip Tape-Out Tx: {liveTapeoutTx}
                    </div>
                  )}
                  {liveTxHash && (
                    <div className="font-mono text-[var(--ink)] break-all">Tx: {liveTxHash}</div>
                  )}
                  {liveVaultAddr && (
                    <div className="font-mono font-bold text-[var(--ink)] break-all">
                      New SiliconSafeVault: {liveVaultAddr}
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
                  onClick={() => setStep(3)}
                  className="btn-secondary h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back to Plan
                </button>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={downloadTap02}
                    className="btn-secondary h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> .tap02
                  </button>
                  <button
                    type="button"
                    onClick={launchInSandbox}
                    className="btn-secondary h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    Try in Gasless Sandbox
                  </button>
                  <button
                    type="button"
                    disabled={deployingLive}
                    onClick={deployLiveVaultOnXLayer}
                    className="btn-primary h-10 px-5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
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

        {/* Obsidian Vault Specification Sidebar */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-[22px] bg-[#0a0d14] text-[#edeff3] border border-white/[0.1] p-6 space-y-5">
            <div>
              <div className="flex items-center justify-between text-[12px] text-[#8993a5] mb-2">
                <span>Selected tier</span>
                <span className="inline-flex items-center gap-1 font-mono text-[#c6f24e]">
                  <ShieldCheck className="w-3.5 h-3.5" /> TAP-02 Valid
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-[9px] bg-white/[0.05] border border-white/[0.08]">
                {PLAN_ORDER.map((pid) => (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => selectPlanAndBilling(pid, checkoutBilling)}
                    className={`h-7 rounded-[6px] text-[11.5px] font-medium cursor-pointer transition-colors ${
                      pid === selectedPlan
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
                  {checkoutBilling === 'annual' ? 'Annual billing (-20%)' : 'Monthly billing'}
                </div>
              </div>
              <div className="text-right">
                <div className="font-display text-[22px] font-bold text-[#edeff3] leading-none tabular-nums">
                  {quote.usdMonthlyDisplay}
                </div>
                <div className="text-[11px] text-[#8993a5] line-through tabular-nums mt-0.5">
                  ${planMeta.wasUsd}/mo
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <div className="text-[13px] font-semibold text-[#edeff3]">
                  {orgName.trim() ? `${orgName.trim()} · ${vaultName}` : vaultName}
                </div>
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
                  <div className="text-[11px] text-[#8993a5]">Due Now</div>
                  <div className="font-display font-bold text-[#c6f24e] mt-0.5 tabular-nums">
                    {quote.tokenAmountDisplay}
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
                  {XLAYER_CONTRACTS.siliconSafeFactory.slice(0, 8)}...
                  {XLAYER_CONTRACTS.siliconSafeFactory.slice(-6)}
                </a>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#8993a5]">Netlist Pin</span>
                <span className="text-[#edeff3]">
                  {netlistKeccak.slice(0, 10)}...{netlistKeccak.slice(-6)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#8993a5]">DeWEB SHA</span>
                <span className="text-[#b6bdca]">
                  {DEWEB_MANIFEST_SHA256.slice(0, 10)}...{DEWEB_MANIFEST_SHA256.slice(-6)}
                </span>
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
