'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { concatHex, keccak256, recoverTypedDataAddress, toBytes } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import {
  buildCompositeTreasuryBIOS,
  decodeCompositeState,
  evaluateCompositeBIOS,
  packCompositeState,
  bytesToHex,
  type CompiledCircuit,
} from '@circuits/index';
import {
  SILICON_VAULT_ABI,
  XLAYER_CHAIN_ID,
  XLAYER_CONTRACTS,
  fetchDeployedVaults,
  fetchLiveProcessorsSample,
  fetchLiveXLayerTelemetry,
  fetchOnChainVaultState,
  fetchWalletBalances,
  getBrowserWalletClient,
  xLayerClient,
  type LiveProcessorSummary,
  type LiveXLayerTelemetry,
  type OnChainVaultState,
} from './xlayer';
import {
  createInstitutionalSigners,
  sealTapeSendPayload,
  type SealedEnvelope,
  type SignerIdentity,
} from './tapesend';
import { decodeAndAuditCalldata, type DecodedCalldataReport } from './calldata-decoder';
import type { BillingCycle, PaymentToken, PlanId } from './billing';

export type ExecutionMode = 'mainnet' | 'sandbox';
export type { BillingCycle, PaymentToken, PlanId };

export interface ActivePlanSelection {
  plan: PlanId;
  billing: BillingCycle;
  activated: boolean;
  txHash?: string;
  token?: PaymentToken;
  amountHuman?: string;
}

export interface WhitelistEntry {
  label: string;
  address: `0x${string}`;
}

export interface VerifiedSignature {
  signerLabel: string;
  signerAddress: `0x${string}`;
  signatureHex: `0x${string}`;
  recoveredAddress: `0x${string}`;
  source: 'CONNECTED_WALLET' | 'LOCAL_SANDBOX_KEY';
  signedAt: number;
}

export type ProposalKind = 'tx' | 'whitelist' | 'reset';

export interface VaultProposal {
  id: number;
  kind: ProposalKind;
  nonce: number;
  title: string;
  target: `0x${string}`;
  targetLabel: string;
  token: 'USDT0' | 'OKB' | 'ADMIN';
  amountDisplay: string;
  amountTier: number;
  operation: 0 | 1;
  calldataHex: `0x${string}`;
  calldataAudit: DecodedCalldataReport;
  wlAllowed?: boolean;
  approverIds: number[];
  signatures: VerifiedSignature[];
  status: 'PENDING' | 'EXECUTED' | 'BLOCKED';
  createdAt: number;
  txDigest: `0x${string}`;
  onChainTxHash?: `0x${string}`;
}

export const DEWEB_MANIFEST_SHA256 =
  '0x7c9e52ffa1824916c96c8408888b7df8714e9b5c21f348a7b47b3b7e090de0ec' as const;

// Deterministic local sandbox ECDSA keys ONLY for offline Gasless Sandbox testing
const SANDBOX_ECDSA_KEYS = [
  '0x1111111111111111111111111111111111111111111111111111111111111111',
  '0x2222222222222222222222222222222222222222222222222222222222222222',
  '0x3333333333333333333333333333333333333333333333333333333333333333',
] as const;

const EIP712_TX_TYPES = {
  SiliconTx: [
    { name: 'to', type: 'address' },
    { name: 'value', type: 'uint256' },
    { name: 'dataHash', type: 'bytes32' },
    { name: 'operation', type: 'uint8' },
    { name: 'amountTier', type: 'uint16' },
    { name: 'nonce', type: 'uint256' },
  ],
} as const;

const EIP712_WHITELIST_TYPES = {
  WhitelistUpdate: [
    { name: 'target', type: 'address' },
    { name: 'allowed', type: 'bool' },
    { name: 'nonce', type: 'uint256' },
  ],
} as const;

const EIP712_RESET_TYPES = {
  ResetEpochAndUnfreeze: [{ name: 'nonce', type: 'uint256' }],
} as const;

export interface ToastNotice {
  id: string;
  message: string;
  tone: 'neutral' | 'success' | 'error';
}

export interface OnChainActionResult {
  allowed: boolean;
  reason: string;
  txHash?: `0x${string}`;
}

interface VaultContextValue {
  executionMode: ExecutionMode;
  setExecutionMode: (mode: ExecutionMode) => void;
  persistenceReady: boolean;
  activePlan: ActivePlanSelection;
  setActivePlan: (next: ActivePlanSelection) => void;
  deployedVaults: `0x${string}`[];
  activeVaultAddress: `0x${string}`;
  setActiveVaultAddress: (addr: `0x${string}`) => void;
  onChainVaultState: OnChainVaultState | null;
  refreshOnChainVault: () => Promise<void>;
  refreshDeployedVaults: () => Promise<void>;
  refreshPersistedState: () => Promise<void>;
  telemetry: LiveXLayerTelemetry;
  liveProcessors: LiveProcessorSummary[];
  refreshTelemetry: () => Promise<void>;
  walletAddress: `0x${string}` | null;
  walletChainId: number | null;
  walletError: string | null;
  connectWallet: () => Promise<void>;
  disconnectWallet: () => void;
  realOkbBalance: string | null;
  realUsdt0Balance: string | null;
  activeSignerId: number;
  setActiveSignerId: (id: number) => void;
  signers: SignerIdentity[];
  biosCircuit: CompiledCircuit;
  latchStateBytes: Uint8Array;
  epochSpentTier: number;
  epochCapTier: number;
  setEpochCapTier: (cap: number) => void;
  vaultFrozen: boolean;
  require3of5: boolean;
  setRequire3of5: (v: boolean) => void;
  whitelist: WhitelistEntry[];
  addWhitelist: (label: string, address: `0x${string}`) => void;
  removeWhitelist: (address: `0x${string}`) => void;
  proposals: VaultProposal[];
  envelopes: SealedEnvelope[];
  recordEnvelope: (env: SealedEnvelope) => Promise<void>;
  createProposal: (input: {
    title: string;
    target: `0x${string}`;
    targetLabel: string;
    token: 'USDT0' | 'OKB';
    amountDisplay: string;
    amountTier: number;
    operation: 0 | 1;
    calldataHex?: string;
  }) => Promise<void>;
  queueAdminProposal: (input: {
    kind: 'whitelist' | 'reset';
    title: string;
    target?: `0x${string}`;
    targetLabel?: string;
    wlAllowed?: boolean;
  }) => Promise<void>;
  signProposal: (proposalId: number, signerId: number, useBrowserWallet?: boolean) => Promise<void>;
  executeProposalOnChip: (proposalId: number) => OnChainActionResult;
  executeProposalOnChain: (proposalId: number) => Promise<OnChainActionResult>;
  tripEmergencyFreeze: () => void;
  tripEmergencyFreezeOnChain: () => Promise<OnChainActionResult>;
  resetEpochAndUnfreeze: () => void;
  resetEpochOnChain: () => Promise<OnChainActionResult>;
  updateWhitelistOnChain: (target: `0x${string}`, allowed: boolean) => Promise<OnChainActionResult>;
  domTampered: boolean;
  setDomTampered: (v: boolean) => void;
  toasts: ToastNotice[];
  pushToast: (message: string, tone?: ToastNotice['tone']) => void;
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;
}

const VaultContext = createContext<VaultContextValue | null>(null);

export function VaultProvider({ children }: { children: React.ReactNode }) {
  const biosCircuit = useMemo(() => buildCompositeTreasuryBIOS(), []);
  const signers = useMemo(() => createInstitutionalSigners(), []);

  const [executionMode, setExecutionModeState] = useState<ExecutionMode>('mainnet');
  const [persistenceReady, setPersistenceReady] = useState<boolean>(false);
  const [activePlan, setActivePlan] = useState<ActivePlanSelection>({
    plan: 'growth',
    billing: 'annual',
    activated: false,
  });

  const [deployedVaults, setDeployedVaults] = useState<`0x${string}`[]>([
    XLAYER_CONTRACTS.genesisVault,
  ]);
  const [activeVaultAddress, setActiveVaultAddress] = useState<`0x${string}`>(
    XLAYER_CONTRACTS.genesisVault
  );
  const [onChainVaultState, setOnChainVaultState] = useState<OnChainVaultState | null>(null);

  const [telemetry, setTelemetry] = useState<LiveXLayerTelemetry>({
    blockNumber: null,
    cpuCount: null,
    gasPriceGwei: null,
    rpcHealthy: false,
    fetchedAt: null,
  });
  const [liveProcessors, setLiveProcessors] = useState<LiveProcessorSummary[]>([]);

  const [walletAddress, setWalletAddress] = useState<`0x${string}` | null>(null);
  const [walletChainId, setWalletChainId] = useState<number | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [realOkbBalance, setRealOkbBalance] = useState<string | null>(null);
  const [realUsdt0Balance, setRealUsdt0Balance] = useState<string | null>(null);

  const [activeSignerId, setActiveSignerId] = useState<number>(0);
  const [latchStateBytes, setLatchStateBytes] = useState<Uint8Array>(() =>
    packCompositeState(0, false)
  );
  const [epochCapTier, setEpochCapTier] = useState<number>(100);
  const [require3of5, setRequire3of5] = useState<boolean>(false);
  const [whitelist, setWhitelist] = useState<WhitelistEntry[]>([
    { label: 'X Layer USDT0 Contract', address: XLAYER_CONTRACTS.usdt0 },
  ]);
  const [proposals, setProposals] = useState<VaultProposal[]>([]);
  const [envelopes, setEnvelopes] = useState<SealedEnvelope[]>([]);
  const [domTampered, setDomTampered] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState<boolean>(false);

  const pushToast = useCallback((message: string, tone: ToastNotice['tone'] = 'neutral') => {
    const id = `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const setExecutionMode = useCallback(
    (mode: ExecutionMode) => {
      setExecutionModeState(mode);
      pushToast(
        mode === 'mainnet'
          ? 'Live X Layer Mainnet mode (Chain ID 196)'
          : 'Gasless Sandbox mode (zero-gas simulation)',
        'neutral'
      );
    },
    [pushToast]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((o) => !o);
      } else if (e.key === 'Escape') {
        setCommandPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const refreshTelemetry = useCallback(async () => {
    const next = await fetchLiveXLayerTelemetry();
    setTelemetry(next);
    if (next.cpuCount && next.cpuCount > 0) {
      const sample = await fetchLiveProcessorsSample(next.cpuCount);
      setLiveProcessors(sample);
    }
  }, []);

  const refreshDeployedVaults = useCallback(async () => {
    const list = await fetchDeployedVaults();
    setDeployedVaults(list);
  }, []);

  const refreshOnChainVault = useCallback(async () => {
    const state = await fetchOnChainVaultState(activeVaultAddress);
    if (state) setOnChainVaultState(state);
  }, [activeVaultAddress]);

  const refreshPersistedState = useCallback(async () => {
    try {
      const res = await fetch(`/api/vaults/${activeVaultAddress}/state`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (!data?.ok) return;
      setPersistenceReady(Boolean(data.persistence));

      if (data.subscription) {
        setActivePlan({
          plan: data.subscription.plan as PlanId,
          billing: data.subscription.billing as BillingCycle,
          activated: true,
          txHash: data.subscription.txHash,
          token: data.subscription.token as PaymentToken,
          amountHuman: data.subscription.amountHuman,
        });
      } else if (data.vault) {
        setActivePlan((prev) => ({
          ...prev,
          plan: (data.vault.plan as PlanId) || prev.plan,
          billing: (data.vault.billing as BillingCycle) || prev.billing,
        }));
      }

      if (Array.isArray(data.whitelist) && data.whitelist.length > 0) {
        setWhitelist((prev) => {
          const merged = new Map<string, WhitelistEntry>();
          merged.set(XLAYER_CONTRACTS.usdt0.toLowerCase(), {
            label: 'X Layer USDT0 Contract',
            address: XLAYER_CONTRACTS.usdt0,
          });
          for (const w of prev) merged.set(w.address.toLowerCase(), w);
          for (const w of data.whitelist) {
            merged.set(String(w.address).toLowerCase(), {
              label: String(w.label),
              address: w.address as `0x${string}`,
            });
          }
          return Array.from(merged.values());
        });
      }

      if (Array.isArray(data.proposals)) {
        const hydrated: VaultProposal[] = data.proposals.map(
          (p: {
            id: number;
            kind?: ProposalKind;
            nonce: number;
            title: string;
            target: `0x${string}`;
            targetLabel: string;
            token: 'USDT0' | 'OKB' | 'ADMIN';
            amountDisplay: string;
            amountTier: number;
            operation: 0 | 1;
            calldataHex: `0x${string}`;
            wlAllowed?: boolean;
            status: 'PENDING' | 'EXECUTED' | 'BLOCKED';
            createdAt: number;
            txDigest: `0x${string}`;
            onChainTxHash?: `0x${string}`;
            signatures: VerifiedSignature[];
          }) => {
            const sigs = p.signatures ?? [];
            const approverIds: number[] = [];
            for (const s of sigs) {
              const idx = SANDBOX_ECDSA_KEYS.findIndex(
                (pk) =>
                  privateKeyToAccount(pk).address.toLowerCase() ===
                  s.recoveredAddress.toLowerCase()
              );
              if (idx >= 0 && !approverIds.includes(idx)) approverIds.push(idx);
            }
            return {
              ...p,
              kind: p.kind || 'tx',
              calldataAudit: decodeAndAuditCalldata(p.calldataHex, p.operation),
              approverIds,
              signatures: sigs,
            };
          }
        );
        setProposals(hydrated);
      }

      if (Array.isArray(data.envelopes)) {
        setEnvelopes(data.envelopes);
      }
    } catch {
      // Keep local state if DB unreachable
    }
  }, [activeVaultAddress]);

  useEffect(() => {
    refreshTelemetry();
    refreshDeployedVaults();
    const timer = setInterval(refreshTelemetry, 20_000);
    return () => clearInterval(timer);
  }, [refreshTelemetry, refreshDeployedVaults]);

  useEffect(() => {
    refreshOnChainVault();
    refreshPersistedState();
  }, [refreshOnChainVault, refreshPersistedState]);

  useEffect(() => {
    if (!walletAddress) {
      setRealOkbBalance(null);
      setRealUsdt0Balance(null);
      return;
    }
    fetchWalletBalances(walletAddress).then((b) => {
      setRealOkbBalance(b.okb);
      setRealUsdt0Balance(b.usdt0);
    });
  }, [walletAddress]);

  const connectWallet = useCallback(async () => {
    setWalletError(null);
    try {
      const { address } = await getBrowserWalletClient();
      setWalletAddress(address);
      setWalletChainId(XLAYER_CHAIN_ID);
      pushToast(`Connected ${address.slice(0, 6)}...${address.slice(-4)} on X Layer`, 'success');
    } catch (e) {
      const msg = (e as Error).message || 'Wallet connection rejected';
      setWalletError(msg);
      pushToast(msg, 'error');
    }
  }, [pushToast]);

  const disconnectWallet = useCallback(() => {
    setWalletAddress(null);
    setWalletChainId(null);
    setRealOkbBalance(null);
    setRealUsdt0Balance(null);
    pushToast('Wallet disconnected');
  }, [pushToast]);

  const decodedLatch = useMemo(() => decodeCompositeState(latchStateBytes), [latchStateBytes]);

  const activeEip712Domain = useMemo(
    () => ({
      name: 'SiliconSafeVault',
      version: '1',
      chainId: XLAYER_CHAIN_ID,
      verifyingContract: activeVaultAddress,
    }),
    [activeVaultAddress]
  );

  const addWhitelist = useCallback(
    (label: string, address: `0x${string}`) => {
      setWhitelist((prev) => {
        if (prev.some((w) => w.address.toLowerCase() === address.toLowerCase())) return prev;
        return [...prev, { label, address }];
      });
      fetch('/api/whitelist', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ vaultAddress: activeVaultAddress, label, address }),
      }).catch(() => {});
      pushToast(`Whitelisted ${label}`, 'success');
    },
    [activeVaultAddress, pushToast]
  );

  const removeWhitelist = useCallback(
    (address: `0x${string}`) => {
      setWhitelist((prev) => prev.filter((w) => w.address.toLowerCase() !== address.toLowerCase()));
      fetch(
        `/api/whitelist?vaultAddress=${encodeURIComponent(activeVaultAddress)}&address=${encodeURIComponent(address)}`,
        { method: 'DELETE' }
      ).catch(() => {});
      pushToast('Removed destination from whitelist');
    },
    [activeVaultAddress, pushToast]
  );

  const recordEnvelope = useCallback(
    async (env: SealedEnvelope) => {
      setEnvelopes((prev) => [env, ...prev]);
      try {
        await fetch('/api/tapesend', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ vaultAddress: activeVaultAddress, envelope: env }),
        });
      } catch {
        // ignore offline fallback
      }
    },
    [activeVaultAddress]
  );

  const buildEip712Message = (prop: {
    target: `0x${string}`;
    operation: 0 | 1;
    amountTier: number;
    nonce: number;
    calldataHex: `0x${string}`;
  }) => ({
    to: prop.target,
    value: 0n,
    dataHash: keccak256(
      prop.calldataHex === '0x' ? new Uint8Array(0) : toBytes(prop.calldataHex)
    ),
    operation: prop.operation,
    amountTier: prop.amountTier,
    nonce: BigInt(prop.nonce),
  });

  const signWithSandboxKey = async (
    signerIdx: number,
    prop: {
      kind?: ProposalKind;
      target: `0x${string}`;
      operation: 0 | 1;
      amountTier: number;
      nonce: number;
      calldataHex: `0x${string}`;
      wlAllowed?: boolean;
    }
  ): Promise<VerifiedSignature> => {
    const pk = SANDBOX_ECDSA_KEYS[signerIdx % SANDBOX_ECDSA_KEYS.length];
    const acc = privateKeyToAccount(pk);

    let sigHex: `0x${string}`;
    let recovered: `0x${string}`;

    if (prop.kind === 'whitelist') {
      const message = {
        target: prop.target,
        allowed: prop.wlAllowed !== false,
        nonce: BigInt(prop.nonce),
      };
      sigHex = await acc.signTypedData({
        domain: activeEip712Domain,
        types: EIP712_WHITELIST_TYPES,
        primaryType: 'WhitelistUpdate',
        message,
      });
      recovered = await recoverTypedDataAddress({
        domain: activeEip712Domain,
        types: EIP712_WHITELIST_TYPES,
        primaryType: 'WhitelistUpdate',
        message,
        signature: sigHex,
      });
    } else if (prop.kind === 'reset') {
      const message = { nonce: BigInt(prop.nonce) };
      sigHex = await acc.signTypedData({
        domain: activeEip712Domain,
        types: EIP712_RESET_TYPES,
        primaryType: 'ResetEpochAndUnfreeze',
        message,
      });
      recovered = await recoverTypedDataAddress({
        domain: activeEip712Domain,
        types: EIP712_RESET_TYPES,
        primaryType: 'ResetEpochAndUnfreeze',
        message,
        signature: sigHex,
      });
    } else {
      const message = buildEip712Message(prop);
      sigHex = await acc.signTypedData({
        domain: activeEip712Domain,
        types: EIP712_TX_TYPES,
        primaryType: 'SiliconTx',
        message,
      });
      recovered = await recoverTypedDataAddress({
        domain: activeEip712Domain,
        types: EIP712_TX_TYPES,
        primaryType: 'SiliconTx',
        message,
        signature: sigHex,
      });
    }

    return {
      signerLabel: signers[signerIdx]?.label ?? `Key #${signerIdx + 1}`,
      signerAddress: acc.address,
      signatureHex: sigHex,
      recoveredAddress: recovered,
      source: 'LOCAL_SANDBOX_KEY',
      signedAt: Date.now(),
    };
  };

  const createProposal = useCallback(
    async (input: {
      title: string;
      target: `0x${string}`;
      targetLabel: string;
      token: 'USDT0' | 'OKB';
      amountDisplay: string;
      amountTier: number;
      operation: 0 | 1;
      calldataHex?: string;
    }) => {
      const localFallbackId = proposals.length + 1;
      const propNonce =
        executionMode === 'mainnet' && onChainVaultState
          ? onChainVaultState.nonce
          : proposals.length;
      const rawHex = (
        input.calldataHex?.trim().startsWith('0x') ? input.calldataHex.trim() : '0x'
      ) as `0x${string}`;
      const audit = decodeAndAuditCalldata(rawHex, input.operation);
      const digest = keccak256(
        toBytes(`TapeVault:Proposal:${localFallbackId}:${propNonce}:${input.target}:${rawHex}:${Date.now()}`)
      );

      let initialSig: VerifiedSignature | null = null;
      if (executionMode === 'sandbox') {
        initialSig = await signWithSandboxKey(activeSignerId, {
          kind: 'tx',
          target: input.target,
          operation: input.operation,
          amountTier: input.amountTier,
          nonce: propNonce,
          calldataHex: rawHex,
        });
      }

      const sender = signers[activeSignerId];
      const recipient = signers[(activeSignerId + 1) % signers.length];
      const env = sealTapeSendPayload(sender, recipient, digest, {
        type: 'SiliconTx',
        vault: activeVaultAddress,
        nonce: propNonce,
        to: input.target,
        operation: input.operation === 1 ? 'DELEGATECALL' : 'CALL',
        selector: audit.selector,
        method: audit.methodName,
        amountTier: input.amountTier,
        eip712Signature: initialSig?.signatureHex ?? 'pending_wallet_signature',
      });

      let persistedId = localFallbackId;
      try {
        const res = await fetch('/api/proposals', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            vaultAddress: activeVaultAddress,
            kind: 'tx',
            nonce: propNonce,
            title: input.title,
            target: input.target,
            targetLabel: input.targetLabel,
            token: input.token,
            amountDisplay: input.amountDisplay,
            amountTier: input.amountTier,
            operation: input.operation,
            calldataHex: rawHex,
            txDigest: digest,
            initialSignature: initialSig,
            envelope: env,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.id) persistedId = Number(data.id);
        }
      } catch {
        // fallback to local id
      }

      const newProp: VaultProposal = {
        id: persistedId,
        kind: 'tx',
        nonce: propNonce,
        title: input.title,
        target: input.target,
        targetLabel: input.targetLabel,
        token: input.token,
        amountDisplay: input.amountDisplay,
        amountTier: input.amountTier,
        operation: input.operation,
        calldataHex: rawHex,
        calldataAudit: audit,
        approverIds: initialSig ? [activeSignerId] : [],
        signatures: initialSig ? [initialSig] : [],
        status: 'PENDING',
        createdAt: Date.now(),
        txDigest: digest,
      };
      setProposals((prev) => [newProp, ...prev]);
      setEnvelopes((prev) => [env, ...prev]);
      pushToast(
        executionMode === 'mainnet'
          ? `Mainnet Proposal #${persistedId} queued & saved (nonce ${propNonce}) — collect EIP-712 signatures`
          : `Sandbox Proposal #${persistedId} created & sealed over TapeSend`,
        'success'
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeSignerId, activeVaultAddress, executionMode, onChainVaultState, proposals.length, pushToast, signers]
  );

  const queueAdminProposal = useCallback(
    async (input: {
      kind: 'whitelist' | 'reset';
      title: string;
      target?: `0x${string}`;
      targetLabel?: string;
      wlAllowed?: boolean;
    }) => {
      const propNonce =
        executionMode === 'mainnet' && onChainVaultState
          ? onChainVaultState.nonce
          : proposals.length;
      const targetAddr = (input.target ?? activeVaultAddress) as `0x${string}`;
      const digest = keccak256(
        toBytes(`TapeVault:Admin:${input.kind}:${propNonce}:${targetAddr}:${Date.now()}`)
      );

      let initialSig: VerifiedSignature | null = null;
      if (executionMode === 'sandbox') {
        initialSig = await signWithSandboxKey(activeSignerId, {
          kind: input.kind,
          target: targetAddr,
          operation: 0,
          amountTier: 0,
          nonce: propNonce,
          calldataHex: '0x',
          wlAllowed: input.wlAllowed,
        });
      }

      const sender = signers[activeSignerId];
      const recipient = signers[(activeSignerId + 1) % signers.length];
      const env = sealTapeSendPayload(sender, recipient, digest, {
        type: input.kind === 'whitelist' ? 'WhitelistUpdate' : 'ResetEpochAndUnfreeze',
        vault: activeVaultAddress,
        nonce: propNonce,
        target: targetAddr,
        allowed: input.wlAllowed ?? true,
      });

      let persistedId = proposals.length + 1;
      try {
        const res = await fetch('/api/proposals', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            vaultAddress: activeVaultAddress,
            kind: input.kind,
            nonce: propNonce,
            title: input.title,
            target: targetAddr,
            targetLabel: input.targetLabel ?? (input.kind === 'reset' ? 'Vault LATCH Reset' : targetAddr),
            token: 'ADMIN',
            amountDisplay: input.kind === 'whitelist' ? (input.wlAllowed ? 'Allow' : 'Revoke') : 'Unfreeze',
            amountTier: 0,
            operation: 0,
            calldataHex: '0x',
            wlAllowed: input.wlAllowed ?? true,
            txDigest: digest,
            initialSignature: initialSig,
            envelope: env,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.id) persistedId = Number(data.id);
        }
      } catch {
        // fallback
      }

      const newProp: VaultProposal = {
        id: persistedId,
        kind: input.kind,
        nonce: propNonce,
        title: input.title,
        target: targetAddr,
        targetLabel: input.targetLabel ?? (input.kind === 'reset' ? 'Vault LATCH Reset' : targetAddr),
        token: 'ADMIN',
        amountDisplay: input.kind === 'whitelist' ? (input.wlAllowed ? 'Allow' : 'Revoke') : 'Unfreeze',
        amountTier: 0,
        operation: 0,
        calldataHex: '0x',
        calldataAudit: decodeAndAuditCalldata('0x', 0),
        wlAllowed: input.wlAllowed ?? true,
        approverIds: initialSig ? [activeSignerId] : [],
        signatures: initialSig ? [initialSig] : [],
        status: 'PENDING',
        createdAt: Date.now(),
        txDigest: digest,
      };
      setProposals((prev) => [newProp, ...prev]);
      setEnvelopes((prev) => [env, ...prev]);
      pushToast(`Quorum admin proposal #${persistedId} queued for M-of-N signatures`, 'success');
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeSignerId, activeVaultAddress, executionMode, onChainVaultState, proposals.length, pushToast, signers]
  );

  const signProposal = useCallback(
    async (proposalId: number, signerId: number, useBrowserWallet = false) => {
      const targetProp = proposals.find((p) => p.id === proposalId);
      if (!targetProp) return;

      let verifiedSig: VerifiedSignature;

      if (useBrowserWallet || executionMode === 'mainnet') {
        const { walletClient, address } = await getBrowserWalletClient();
        setWalletAddress(address);
        setWalletChainId(XLAYER_CHAIN_ID);

        let sigHex: `0x${string}`;
        let recovered: `0x${string}`;

        if (targetProp.kind === 'whitelist') {
          const message = {
            target: targetProp.target,
            allowed: targetProp.wlAllowed !== false,
            nonce: BigInt(targetProp.nonce),
          };
          sigHex = await walletClient.signTypedData({
            account: address,
            domain: activeEip712Domain,
            types: EIP712_WHITELIST_TYPES,
            primaryType: 'WhitelistUpdate',
            message,
          });
          recovered = await recoverTypedDataAddress({
            domain: activeEip712Domain,
            types: EIP712_WHITELIST_TYPES,
            primaryType: 'WhitelistUpdate',
            message,
            signature: sigHex,
          });
        } else if (targetProp.kind === 'reset') {
          const message = { nonce: BigInt(targetProp.nonce) };
          sigHex = await walletClient.signTypedData({
            account: address,
            domain: activeEip712Domain,
            types: EIP712_RESET_TYPES,
            primaryType: 'ResetEpochAndUnfreeze',
            message,
          });
          recovered = await recoverTypedDataAddress({
            domain: activeEip712Domain,
            types: EIP712_RESET_TYPES,
            primaryType: 'ResetEpochAndUnfreeze',
            message,
            signature: sigHex,
          });
        } else {
          const message = buildEip712Message(targetProp);
          sigHex = await walletClient.signTypedData({
            account: address,
            domain: activeEip712Domain,
            types: EIP712_TX_TYPES,
            primaryType: 'SiliconTx',
            message,
          });
          recovered = await recoverTypedDataAddress({
            domain: activeEip712Domain,
            types: EIP712_TX_TYPES,
            primaryType: 'SiliconTx',
            message,
            signature: sigHex,
          });
        }

        verifiedSig = {
          signerLabel: `Connected Wallet (${address.slice(0, 6)}...)`,
          signerAddress: address,
          signatureHex: sigHex,
          recoveredAddress: recovered,
          source: 'CONNECTED_WALLET',
          signedAt: Date.now(),
        };
      } else {
        if (targetProp.approverIds.includes(signerId)) return;
        verifiedSig = await signWithSandboxKey(signerId, targetProp);
      }

      const sender = signers[signerId];
      const recipient = signers[(signerId + 1) % signers.length];
      const env = sealTapeSendPayload(sender, recipient, targetProp.txDigest, {
        type: 'EIP712Approval',
        vault: activeVaultAddress,
        proposalId,
        kind: targetProp.kind,
        signer: verifiedSig.signerAddress,
        recoveredEcrecover: verifiedSig.recoveredAddress,
        signatureHex: verifiedSig.signatureHex,
        txDigest: targetProp.txDigest,
      });

      fetch(`/api/proposals/${proposalId}/sign`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          vaultAddress: activeVaultAddress,
          signature: verifiedSig,
          envelope: env,
        }),
      }).catch(() => {});

      setProposals((prev) =>
        prev.map((p) => {
          if (p.id !== proposalId) return p;
          const nextApprovers = p.approverIds.includes(signerId)
            ? p.approverIds
            : [...p.approverIds, signerId];
          const dedupedSigs = p.signatures.filter(
            (s) => s.recoveredAddress.toLowerCase() !== verifiedSig.recoveredAddress.toLowerCase()
          );
          return {
            ...p,
            approverIds: nextApprovers,
            signatures: [...dedupedSigs, verifiedSig],
          };
        })
      );
      setEnvelopes((prev) => [env, ...prev]);
      pushToast(
        `Verified EIP-712 ECDSA signature (${verifiedSig.recoveredAddress.slice(0, 8)}...) & saved`,
        'success'
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeEip712Domain, activeVaultAddress, executionMode, proposals, pushToast, signers]
  );

  const executeProposalOnChip = useCallback(
    (proposalId: number): OnChainActionResult => {
      if (domTampered) {
        pushToast('Blocked by DeWEB SHA-256 Tamper Lock', 'error');
        return {
          allowed: false,
          reason: 'DeWEB Integrity Lock: DOM SHA-256 mismatch halted signing.',
        };
      }
      const prop = proposals.find((p) => p.id === proposalId);
      if (!prop) return { allowed: false, reason: 'Proposal not found' };

      if (prop.kind === 'whitelist') {
        const minReq = require3of5 ? 3 : 2;
        if (prop.signatures.length < minReq) {
          return { allowed: false, reason: `QUORUM_NOT_MET (${prop.signatures.length}/${minReq})` };
        }
        if (prop.wlAllowed !== false) {
          addWhitelist(prop.targetLabel || 'Authorized Target', prop.target);
        } else {
          removeWhitelist(prop.target);
        }
        setProposals((prev) =>
          prev.map((p) => (p.id === proposalId ? { ...p, status: 'EXECUTED' } : p))
        );
        fetch(`/api/proposals/${proposalId}`, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ status: 'EXECUTED' }),
        }).catch(() => {});
        return { allowed: true, reason: `Sandbox Whitelist ${prop.wlAllowed !== false ? 'Approved' : 'Revoked'}` };
      }

      if (prop.kind === 'reset') {
        const minReq = require3of5 ? 3 : 2;
        if (prop.signatures.length < minReq) {
          return { allowed: false, reason: `QUORUM_NOT_MET (${prop.signatures.length}/${minReq})` };
        }
        const res = evaluateCompositeBIOS(biosCircuit, latchStateBytes, {
          isDelegateCall: false,
          isWhitelisted: true,
          txAmountTier: 0,
          epochCapTier,
          signerMask: 0b00111,
          require3of5,
          triggerFreeze: false,
          resetEpochOrUnfreeze: true,
        });
        setLatchStateBytes(res.newState);
        setProposals((prev) =>
          prev.map((p) => (p.id === proposalId ? { ...p, status: 'EXECUTED' } : p))
        );
        fetch(`/api/proposals/${proposalId}`, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ status: 'EXECUTED' }),
        }).catch(() => {});
        return { allowed: true, reason: 'Sandbox Quorum Reset & Unfreeze Executed' };
      }

      const isWhitelisted =
        whitelist.some((w) => w.address.toLowerCase() === prop.target.toLowerCase()) &&
        !prop.calldataAudit.isUnsafeSelector;

      let signerMask = 0;
      for (const id of prop.approverIds) signerMask |= 1 << id;

      const evalRes = evaluateCompositeBIOS(biosCircuit, latchStateBytes, {
        isDelegateCall: prop.operation === 1,
        isWhitelisted,
        txAmountTier: prop.amountTier,
        epochCapTier,
        signerMask,
        require3of5,
        triggerFreeze: false,
        resetEpochOrUnfreeze: false,
      });

      if (!evalRes.allowExec) {
        const reasons: string[] = [];
        if (evalRes.errDelegateCallBlocked) reasons.push('DELEGATECALL_BLOCKED_BY_SILICON');
        if (prop.calldataAudit.isUnsafeSelector)
          reasons.push(`UNSAFE_SELECTOR_${prop.calldataAudit.methodName}`);
        if (evalRes.errVaultFrozen) reasons.push('VAULT_FROZEN_BY_LATCH');
        if (evalRes.errCapOrWhitelistViolation) reasons.push('EPOCH_CAP_OR_WHITELIST_VIOLATION');
        if (evalRes.errQuorumNotMet) reasons.push('QUORUM_NOT_MET');
        setProposals((prev) =>
          prev.map((p) => (p.id === proposalId ? { ...p, status: 'BLOCKED' } : p))
        );
        fetch(`/api/proposals/${proposalId}`, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ status: 'BLOCKED' }),
        }).catch(() => {});
        const msg = reasons.join(' · ');
        pushToast(`Rejected by Silicon: ${msg}`, 'error');
        return { allowed: false, reason: msg };
      }

      setLatchStateBytes(evalRes.newState);
      setProposals((prev) =>
        prev.map((p) => (p.id === proposalId ? { ...p, status: 'EXECUTED' } : p))
      );
      fetch(`/api/proposals/${proposalId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'EXECUTED' }),
      }).catch(() => {});
      const okMsg = `Sandbox Executed on TAP-02 BIOS · newLatch=${bytesToHex(evalRes.newState)}`;
      pushToast(okMsg, 'success');
      return { allowed: true, reason: okMsg };
    },
    [addWhitelist, biosCircuit, domTampered, epochCapTier, latchStateBytes, proposals, pushToast, removeWhitelist, require3of5, whitelist]
  );

  const executeProposalOnChain = useCallback(
    async (proposalId: number): Promise<OnChainActionResult> => {
      if (domTampered) {
        return { allowed: false, reason: 'DeWEB SHA-256 Tamper Lock halted on-chain submission.' };
      }
      const prop = proposals.find((p) => p.id === proposalId);
      if (!prop) return { allowed: false, reason: 'Proposal not found.' };
      const requiredThreshold = onChainVaultState?.threshold ?? 1;
      if (prop.signatures.length < requiredThreshold) {
        return {
          allowed: false,
          reason: `Collect ${requiredThreshold} EIP-712 signer signature(s) before submitting on-chain (currently ${prop.signatures.length}/${requiredThreshold}).`,
        };
      }
      try {
        const { walletClient, address } = await getBrowserWalletClient();
        setWalletAddress(address);

        const sortedSigs = [...prop.signatures]
          .sort((a, b) => (BigInt(a.recoveredAddress) < BigInt(b.recoveredAddress) ? -1 : 1))
          .map((s) => s.signatureHex);
        const packed = concatHex(sortedSigs);

        let txHash: `0x${string}`;
        if (prop.kind === 'whitelist') {
          txHash = await walletClient.writeContract({
            account: address,
            chain: walletClient.chain,
            address: activeVaultAddress,
            abi: SILICON_VAULT_ABI,
            functionName: 'updateWhitelistWithQuorum',
            args: [prop.target, prop.wlAllowed !== false, packed],
          });
        } else if (prop.kind === 'reset') {
          txHash = await walletClient.writeContract({
            account: address,
            chain: walletClient.chain,
            address: activeVaultAddress,
            abi: SILICON_VAULT_ABI,
            functionName: 'resetEpochAndUnfreeze',
            args: [packed],
          });
        } else {
          txHash = await walletClient.writeContract({
            account: address,
            chain: walletClient.chain,
            address: activeVaultAddress,
            abi: SILICON_VAULT_ABI,
            functionName: 'executeProposal',
            args: [prop.target, 0n, prop.calldataHex, prop.operation, prop.amountTier, packed],
          });
        }

        await xLayerClient.waitForTransactionReceipt({ hash: txHash });

        if (prop.kind === 'whitelist') {
          if (prop.wlAllowed !== false) {
            addWhitelist(prop.targetLabel || `On-Chain (${prop.target.slice(0, 6)}...)`, prop.target);
          } else {
            removeWhitelist(prop.target);
          }
        }

        setProposals((prev) =>
          prev.map((p) =>
            p.id === proposalId ? { ...p, status: 'EXECUTED', onChainTxHash: txHash } : p
          )
        );
        fetch(`/api/proposals/${proposalId}`, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ status: 'EXECUTED', onChainTxHash: txHash }),
        }).catch(() => {});

        await refreshOnChainVault();
        const msg = `Confirmed on X Layer Mainnet: ${txHash}`;
        pushToast('Vault proposal executed on X Layer Mainnet', 'success');
        return { allowed: true, reason: msg, txHash };
      } catch (e) {
        const msg =
          (e as { shortMessage?: string; message?: string }).shortMessage || (e as Error).message;
        pushToast(`On-chain execution reverted: ${msg}`, 'error');
        return { allowed: false, reason: msg };
      }
    },
    [activeVaultAddress, addWhitelist, domTampered, onChainVaultState, proposals, pushToast, refreshOnChainVault, removeWhitelist]
  );

  const tripEmergencyFreeze = useCallback(() => {
    const res = evaluateCompositeBIOS(biosCircuit, latchStateBytes, {
      isDelegateCall: false,
      isWhitelisted: true,
      txAmountTier: 0,
      epochCapTier,
      signerMask: 0b00001,
      require3of5: false,
      triggerFreeze: true,
      resetEpochOrUnfreeze: false,
    });
    setLatchStateBytes(res.newState);
    pushToast('Sandbox Emergency Freeze LATCH tripped — vault locked', 'error');
  }, [biosCircuit, epochCapTier, latchStateBytes, pushToast]);

  const tripEmergencyFreezeOnChain = useCallback(async (): Promise<OnChainActionResult> => {
    try {
      const { walletClient, address } = await getBrowserWalletClient();
      setWalletAddress(address);
      const txHash = await walletClient.writeContract({
        account: address,
        chain: walletClient.chain,
        address: activeVaultAddress,
        abi: SILICON_VAULT_ABI,
        functionName: 'tripEmergencyFreeze',
      });
      await xLayerClient.waitForTransactionReceipt({ hash: txHash });
      await refreshOnChainVault();
      pushToast('On-chain Emergency Freeze LATCH tripped on X Layer', 'error');
      return { allowed: true, reason: `Emergency Freeze confirmed: ${txHash}`, txHash };
    } catch (e) {
      const msg =
        (e as { shortMessage?: string; message?: string }).shortMessage || (e as Error).message;
      pushToast(`Freeze failed: ${msg}`, 'error');
      return { allowed: false, reason: msg };
    }
  }, [activeVaultAddress, pushToast, refreshOnChainVault]);

  const resetEpochAndUnfreeze = useCallback(() => {
    const res = evaluateCompositeBIOS(biosCircuit, latchStateBytes, {
      isDelegateCall: false,
      isWhitelisted: true,
      txAmountTier: 0,
      epochCapTier,
      signerMask: 0b00111,
      require3of5,
      triggerFreeze: false,
      resetEpochOrUnfreeze: true,
    });
    setLatchStateBytes(res.newState);
    pushToast('Sandbox quorum reset complete — LATCH cleared to 0x0000', 'success');
  }, [biosCircuit, epochCapTier, latchStateBytes, pushToast, require3of5]);

  const resetEpochOnChain = useCallback(async (): Promise<OnChainActionResult> => {
    const threshold = onChainVaultState?.threshold ?? 1;
    if (threshold > 1) {
      await queueAdminProposal({
        kind: 'reset',
        title: `Quorum Epoch Reset & Unfreeze (Requires ${threshold} signatures)`,
      });
      return {
        allowed: true,
        reason: `Queued multi-signer ResetEpochAndUnfreeze proposal in the queue (${threshold} EIP-712 signatures required).`,
      };
    }
    try {
      const { walletClient, address } = await getBrowserWalletClient();
      setWalletAddress(address);
      const currentNonce = BigInt(onChainVaultState?.nonce ?? 0);
      const sigHex = await walletClient.signTypedData({
        account: address,
        domain: activeEip712Domain,
        types: EIP712_RESET_TYPES,
        primaryType: 'ResetEpochAndUnfreeze',
        message: { nonce: currentNonce },
      });
      const txHash = await walletClient.writeContract({
        account: address,
        chain: walletClient.chain,
        address: activeVaultAddress,
        abi: SILICON_VAULT_ABI,
        functionName: 'resetEpochAndUnfreeze',
        args: [sigHex],
      });
      await xLayerClient.waitForTransactionReceipt({ hash: txHash });
      await refreshOnChainVault();
      pushToast('On-chain epoch reset & unfreeze confirmed on X Layer', 'success');
      return { allowed: true, reason: `Reset & Unfreeze confirmed: ${txHash}`, txHash };
    } catch (e) {
      const msg =
        (e as { shortMessage?: string; message?: string }).shortMessage || (e as Error).message;
      pushToast(`Reset failed: ${msg}`, 'error');
      return { allowed: false, reason: msg };
    }
  }, [activeEip712Domain, activeVaultAddress, onChainVaultState, pushToast, queueAdminProposal, refreshOnChainVault]);

  const updateWhitelistOnChain = useCallback(
    async (target: `0x${string}`, allowed: boolean): Promise<OnChainActionResult> => {
      const threshold = onChainVaultState?.threshold ?? 1;
      if (threshold > 1) {
        await queueAdminProposal({
          kind: 'whitelist',
          title: `${allowed ? 'Whitelist' : 'Revoke'} ${target.slice(0, 8)}... (${threshold}-of-${onChainVaultState?.signers.length ?? threshold})`,
          target,
          targetLabel: `${target.slice(0, 8)}...${target.slice(-6)}`,
          wlAllowed: allowed,
        });
        return {
          allowed: true,
          reason: `Queued WhitelistUpdate proposal in queue (${threshold} EIP-712 co-signer signatures required before execution).`,
        };
      }
      try {
        const { walletClient, address } = await getBrowserWalletClient();
        setWalletAddress(address);
        const currentNonce = BigInt(onChainVaultState?.nonce ?? 0);
        const sigHex = await walletClient.signTypedData({
          account: address,
          domain: activeEip712Domain,
          types: EIP712_WHITELIST_TYPES,
          primaryType: 'WhitelistUpdate',
          message: { target, allowed, nonce: currentNonce },
        });
        const txHash = await walletClient.writeContract({
          account: address,
          chain: walletClient.chain,
          address: activeVaultAddress,
          abi: SILICON_VAULT_ABI,
          functionName: 'updateWhitelistWithQuorum',
          args: [target, allowed, sigHex],
        });
        await xLayerClient.waitForTransactionReceipt({ hash: txHash });
        if (allowed) {
          addWhitelist(`On-Chain (${target.slice(0, 6)}...)`, target);
        } else {
          removeWhitelist(target);
        }
        await refreshOnChainVault();
        pushToast('On-chain whitelist updated on X Layer Mainnet', 'success');
        return { allowed: true, reason: `Whitelist updated on X Layer: ${txHash}`, txHash };
      } catch (e) {
        const msg =
          (e as { shortMessage?: string; message?: string }).shortMessage || (e as Error).message;
        pushToast(`Whitelist tx failed: ${msg}`, 'error');
        return { allowed: false, reason: msg };
      }
    },
    [
      activeEip712Domain,
      activeVaultAddress,
      addWhitelist,
      onChainVaultState,
      pushToast,
      queueAdminProposal,
      refreshOnChainVault,
      removeWhitelist,
    ]
  );

  return (
    <VaultContext.Provider
      value={{
        executionMode,
        setExecutionMode,
        persistenceReady,
        activePlan,
        setActivePlan,
        deployedVaults,
        activeVaultAddress,
        setActiveVaultAddress,
        onChainVaultState,
        refreshOnChainVault,
        refreshDeployedVaults,
        refreshPersistedState,
        telemetry,
        liveProcessors,
        refreshTelemetry,
        walletAddress,
        walletChainId,
        walletError,
        connectWallet,
        disconnectWallet,
        realOkbBalance,
        realUsdt0Balance,
        activeSignerId,
        setActiveSignerId,
        signers,
        biosCircuit,
        latchStateBytes,
        epochSpentTier:
          executionMode === 'mainnet' && onChainVaultState
            ? onChainVaultState.epochSpentTier
            : decodedLatch.epochSpentTier,
        epochCapTier:
          executionMode === 'mainnet' && onChainVaultState
            ? onChainVaultState.epochCapTier
            : epochCapTier,
        setEpochCapTier,
        vaultFrozen:
          executionMode === 'mainnet' && onChainVaultState
            ? onChainVaultState.frozen
            : decodedLatch.frozen,
        require3of5,
        setRequire3of5,
        whitelist,
        addWhitelist,
        removeWhitelist,
        proposals,
        envelopes,
        recordEnvelope,
        createProposal,
        queueAdminProposal,
        signProposal,
        executeProposalOnChip,
        executeProposalOnChain,
        tripEmergencyFreeze,
        tripEmergencyFreezeOnChain,
        resetEpochAndUnfreeze,
        resetEpochOnChain,
        updateWhitelistOnChain,
        domTampered,
        setDomTampered,
        toasts,
        pushToast,
        commandPaletteOpen,
        setCommandPaletteOpen,
      }}
    >
      {children}
    </VaultContext.Provider>
  );
}

export function useVault() {
  const ctx = useContext(VaultContext);
  if (!ctx) throw new Error('useVault must be used within VaultProvider');
  return ctx;
}
