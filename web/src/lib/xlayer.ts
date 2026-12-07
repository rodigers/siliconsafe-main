import {
  createPublicClient,
  createWalletClient,
  custom,
  defineChain,
  fallback,
  formatEther,
  formatUnits,
  http,
  parseAbi,
  type WalletClient,
} from 'viem';

export const XLAYER_CHAIN_ID = 196;
export const XLAYER_RPC_URL = 'https://rpc.xlayer.tech';
export const XLAYER_RPC_FALLBACK = 'https://xlayerrpc.okx.com';
export const XLAYER_EXPLORER = 'https://www.oklink.com/xlayer';

export const xLayerMainnet = defineChain({
  id: XLAYER_CHAIN_ID,
  name: 'X Layer Mainnet',
  nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 },
  rpcUrls: {
    default: { http: [XLAYER_RPC_URL] },
  },
  blockExplorers: {
    default: { name: 'OKLink', url: XLAYER_EXPLORER },
  },
});

export const XLAYER_CONTRACTS = {
  // TapeOut Core Protocol Contracts (OKX X Layer Mainnet)
  processorFactory: '0x1f09DAeFA827f02CBb40967cc91b259763760761' as `0x${string}`,
  containerOpener: '0x536adD8F30f03b69f6fbF29d425A816A0dC50106' as `0x${string}`,
  siteRegistry: '0xd6EFb7adCc9c83dC4924Ad56f6a8E4e969b9ADB6' as `0x${string}`,
  domainBinding: '0x68809Fd2fb343aA57D0aeB7f33Defe477c9666f9' as `0x${string}`,
  deWebHub: '0xe61A9C7213a6Aa616C246a2B569e555B417b25ee' as `0x${string}`,
  usdt0: '0x779Ded0c9e1022225f8E0630b35a9b54bE713736' as `0x${string}`,

  // Deployed Live SiliconSafe Protocol Contracts (OKX X Layer Mainnet, Block #77046754..77046790)
  tap02ReferenceProcessor: '0x7808d4d90b353a42a75a1dd1fefbe2fa593ec5b9' as `0x${string}`,
  siliconSafeFactory: '0xa33eade97e5f68d8f730cee0a581dbb296229cac' as `0x${string}`,
  siliconSafeHerald: '0x2218127e6f83cca1323b59d6555ac24532bb275d' as `0x${string}`,
  genesisVault: '0xB67694F52C3A5A861aB88DD82CAe6572937B34Ed' as `0x${string}`,
  biosCircuitId: 1n,
  biosKeccak256:
    '0xb8cad94e1c855dc3d2e203e9059cb6425d3a7e2c87d27f4c49b6ea78364f4e51' as `0x${string}`,
} as const;

export const FACTORY_ABI = parseAbi([
  'function cpuCount() view returns (uint256)',
  'function cpuAt(uint256 i) view returns (address)',
  'function isCPU(address cpu) view returns (bool)',
]);

export const PROCESSOR_ABI = parseAbi([
  'function nextId() view returns (uint256)',
  'function circuitInfo(uint256 id) view returns (uint32 nIn, uint32 nOut, uint32 nState, uint32 gateCount)',
  'function netlist(uint256 id) view returns (bytes)',
  'function eval(uint256 id, bytes inputs) view returns (bytes)',
  'function step(uint256 id, bytes state, bytes inputs) view returns (bytes newState, bytes outputs)',
  'function tapeout(bytes netlist_, uint32 nIn, uint32 nOut) payable returns (uint256 id)',
]);

export const SILICON_FACTORY_ABI = parseAbi([
  'function tapeOutFactory() view returns (address)',
  'function referenceProcessor() view returns (address)',
  'function vaultCount() view returns (uint256)',
  'function allVaults(uint256 index) view returns (address)',
  'function createVault(address tapeOutProcessor, uint256 policyCircuitId, bytes32 expectedNetlistHash, address[] signers, uint8 threshold, uint8 epochCapTier, address[] initialWhitelist) returns (address vault)',
]);

export const SILICON_VAULT_ABI = parseAbi([
  'function tapeOutProcessor() view returns (address)',
  'function policyCircuitId() view returns (uint256)',
  'function expectedNetlistHash() view returns (bytes32)',
  'function getSigners() view returns (address[])',
  'function threshold() view returns (uint8)',
  'function require3of5() view returns (bool)',
  'function epochCapTier() view returns (uint8)',
  'function nonce() view returns (uint256)',
  'function policyLatchState() view returns (bytes)',
  'function whitelistedTargets(address target) view returns (bool)',
  'function getTxHash(address to, uint256 value, bytes data, uint8 operation, uint16 amountTier, uint256 _nonce) view returns (bytes32)',
  'function getWhitelistHash(address target, bool allowed, uint256 _nonce) view returns (bytes32)',
  'function getResetHash(uint256 _nonce) view returns (bytes32)',
  'function executeProposal(address to, uint256 value, bytes data, uint8 operation, uint8 amountTier, bytes packedSignatures) returns (bytes result)',
  'function updateWhitelistWithQuorum(address target, bool allowed, bytes packedSignatures)',
  'function tripEmergencyFreeze()',
  'function resetEpochAndUnfreeze(bytes packedSignatures)',
]);

export const DEWEB_HUB_ABI = [
  {
    type: 'function',
    name: 'endpointOf',
    stateMutability: 'view',
    inputs: [{ name: 'container', type: 'address' }],
    outputs: [{ name: '', type: 'bytes32' }],
  },
  {
    type: 'function',
    name: 'inboxCount',
    stateMutability: 'view',
    inputs: [{ name: 'to', type: 'bytes32' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'outboxCount',
    stateMutability: 'view',
    inputs: [{ name: 'from', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'digestOf',
    stateMutability: 'pure',
    inputs: [
      { name: 'ref', type: 'bytes32' },
      { name: 'payload', type: 'bytes' },
    ],
    outputs: [{ name: '', type: 'bytes32' }],
  },
  {
    type: 'function',
    name: 'inboxPage',
    stateMutability: 'view',
    inputs: [
      { name: 'to', type: 'bytes32' },
      { name: 'start', type: 'uint256' },
      { name: 'n', type: 'uint256' },
    ],
    outputs: [
      {
        name: 'page',
        type: 'tuple[]',
        components: [
          { name: 'from', type: 'address' },
          { name: 'ref', type: 'bytes32' },
          { name: 'digest', type: 'bytes32' },
          { name: 'timestamp', type: 'uint64' },
          { name: 'blockNumber', type: 'uint64' },
        ],
      },
    ],
  },
  {
    type: 'function',
    name: 'outboxPage',
    stateMutability: 'view',
    inputs: [
      { name: 'from', type: 'address' },
      { name: 'start', type: 'uint256' },
      { name: 'n', type: 'uint256' },
    ],
    outputs: [
      {
        name: 'page',
        type: 'tuple[]',
        components: [
          { name: 'to', type: 'bytes32' },
          { name: 'ref', type: 'bytes32' },
          { name: 'digest', type: 'bytes32' },
          { name: 'timestamp', type: 'uint64' },
          { name: 'blockNumber', type: 'uint64' },
        ],
      },
    ],
  },
  {
    type: 'function',
    name: 'send',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'circuits', type: 'address' },
      { name: 'tokenId', type: 'uint256' },
      { name: 'to', type: 'bytes32' },
      { name: 'ref', type: 'bytes32' },
      { name: 'payload', type: 'bytes' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    name: 'publishKey',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'circuits', type: 'address' },
      { name: 'tokenId', type: 'uint256' },
      { name: 'suite', type: 'uint8' },
      { name: 'keyIndex', type: 'uint16' },
      { name: 'key', type: 'bytes32' },
      { name: 'chains', type: 'uint64' },
    ],
    outputs: [],
  },
] as const;

export const ERC20_ABI = parseAbi([
  'function balanceOf(address owner) view returns (uint256)',
  'function decimals() view returns (uint8)',
  'function transfer(address to, uint256 amount) returns (bool)',
]);

export const xLayerClient = createPublicClient({
  chain: xLayerMainnet,
  transport: fallback([
    http(XLAYER_RPC_URL, { timeout: 10_000, retryCount: 2 }),
    http(XLAYER_RPC_FALLBACK, { timeout: 10_000, retryCount: 2 }),
  ]),
});

/**
 * Connects to the user's injected browser wallet (OKX Wallet / Rabby / MetaMask),
 * switches/adds X Layer Mainnet (Chain ID 196), and returns an authenticated WalletClient + address.
 */
export async function getBrowserWalletClient(): Promise<{
  walletClient: WalletClient;
  address: `0x${string}`;
}> {
  const eth = (
    window as unknown as {
      ethereum?: { request: (args: { method: string; params?: unknown[] }) => Promise<unknown> };
    }
  ).ethereum;
  if (!eth) {
    throw new Error('No EVM wallet detected. Install OKX Wallet, Rabby, or MetaMask.');
  }

  const accounts = (await eth.request({ method: 'eth_requestAccounts' })) as `0x${string}`[];
  if (!accounts || accounts.length === 0) {
    throw new Error('Wallet connection rejected.');
  }

  const chainIdHex = (await eth.request({ method: 'eth_chainId' })) as string;
  if (parseInt(chainIdHex, 16) !== XLAYER_CHAIN_ID) {
    try {
      await eth.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: '0xc4' }],
      });
    } catch {
      await eth.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: '0xc4',
            chainName: 'X Layer Mainnet',
            nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 },
            rpcUrls: [XLAYER_RPC_URL],
            blockExplorerUrls: [XLAYER_EXPLORER],
          },
        ],
      });
    }
  }

  const walletClient = createWalletClient({
    account: accounts[0],
    chain: xLayerMainnet,
    transport: custom(eth),
  });
  return { walletClient, address: accounts[0] };
}

export interface LiveXLayerTelemetry {
  blockNumber: number | null;
  cpuCount: number | null;
  gasPriceGwei: string | null;
  rpcHealthy: boolean;
  fetchedAt: number | null;
}

export interface LiveProcessorSummary {
  index: number;
  address: `0x${string}`;
  circuitCount: number;
}

export interface OnChainVaultState {
  address: `0x${string}`;
  tapeOutProcessor: `0x${string}`;
  policyCircuitId: number;
  expectedNetlistHash: `0x${string}`;
  signers: `0x${string}`[];
  threshold: number;
  epochCapTier: number;
  nonce: number;
  policyLatchState: `0x${string}`;
  epochSpentTier: number;
  frozen: boolean;
  okbBalance: string;
}

export async function fetchDeployedVaults(): Promise<`0x${string}`[]> {
  try {
    const count = Number(
      await xLayerClient.readContract({
        address: XLAYER_CONTRACTS.siliconSafeFactory,
        abi: SILICON_FACTORY_ABI,
        functionName: 'vaultCount',
      })
    );
    if (count === 0) return [XLAYER_CONTRACTS.genesisVault];
    const sliceCount = Math.min(count, 25);
    const vaults = await Promise.all(
      Array.from({ length: sliceCount }, (_, i) =>
        xLayerClient.readContract({
          address: XLAYER_CONTRACTS.siliconSafeFactory,
          abi: SILICON_FACTORY_ABI,
          functionName: 'allVaults',
          args: [BigInt(count - 1 - i)],
        })
      )
    );
    return vaults;
  } catch {
    return [XLAYER_CONTRACTS.genesisVault];
  }
}

export async function fetchOnChainVaultState(
  vaultAddress: `0x${string}`
): Promise<OnChainVaultState | null> {
  try {
    const [
      tapeOutProcessor,
      policyCircuitId,
      expectedNetlistHash,
      signers,
      threshold,
      epochCapTier,
      nonce,
      policyLatchState,
      okbWei,
    ] = await Promise.all([
      xLayerClient.readContract({
        address: vaultAddress,
        abi: SILICON_VAULT_ABI,
        functionName: 'tapeOutProcessor',
      }),
      xLayerClient.readContract({
        address: vaultAddress,
        abi: SILICON_VAULT_ABI,
        functionName: 'policyCircuitId',
      }),
      xLayerClient.readContract({
        address: vaultAddress,
        abi: SILICON_VAULT_ABI,
        functionName: 'expectedNetlistHash',
      }),
      xLayerClient.readContract({
        address: vaultAddress,
        abi: SILICON_VAULT_ABI,
        functionName: 'getSigners',
      }),
      xLayerClient.readContract({
        address: vaultAddress,
        abi: SILICON_VAULT_ABI,
        functionName: 'threshold',
      }),
      xLayerClient.readContract({
        address: vaultAddress,
        abi: SILICON_VAULT_ABI,
        functionName: 'epochCapTier',
      }),
      xLayerClient.readContract({
        address: vaultAddress,
        abi: SILICON_VAULT_ABI,
        functionName: 'nonce',
      }),
      xLayerClient.readContract({
        address: vaultAddress,
        abi: SILICON_VAULT_ABI,
        functionName: 'policyLatchState',
      }),
      xLayerClient.getBalance({ address: vaultAddress }),
    ]);

    const clean = policyLatchState.startsWith('0x') ? policyLatchState.slice(2) : policyLatchState;
    const byte0 = clean.length >= 2 ? parseInt(clean.slice(0, 2), 16) : 0;
    const byte1 = clean.length >= 4 ? parseInt(clean.slice(2, 4), 16) : 0;

    return {
      address: vaultAddress,
      tapeOutProcessor,
      policyCircuitId: Number(policyCircuitId),
      expectedNetlistHash,
      signers: [...signers],
      threshold: Number(threshold),
      epochCapTier: Number(epochCapTier),
      nonce: Number(nonce),
      policyLatchState,
      epochSpentTier: byte0,
      frozen: (byte1 & 1) === 1,
      okbBalance: Number(formatEther(okbWei)).toFixed(4),
    };
  } catch {
    return null;
  }
}

export async function fetchLiveXLayerTelemetry(): Promise<LiveXLayerTelemetry> {
  try {
    const [blockNum, cpuCnt, gasPrice] = await Promise.all([
      xLayerClient.getBlockNumber(),
      xLayerClient.readContract({
        address: XLAYER_CONTRACTS.processorFactory,
        abi: FACTORY_ABI,
        functionName: 'cpuCount',
      }),
      xLayerClient.getGasPrice(),
    ]);
    return {
      blockNumber: Number(blockNum),
      cpuCount: Number(cpuCnt),
      gasPriceGwei: Number(formatUnits(gasPrice, 9)).toFixed(3),
      rpcHealthy: true,
      fetchedAt: Date.now(),
    };
  } catch {
    return {
      blockNumber: null,
      cpuCount: null,
      gasPriceGwei: null,
      rpcHealthy: false,
      fetchedAt: null,
    };
  }
}

export async function fetchWalletBalances(address: `0x${string}`): Promise<{
  okb: string;
  usdt0: string;
}> {
  try {
    const [nativeWei, usdtRaw] = await Promise.all([
      xLayerClient.getBalance({ address }),
      xLayerClient.readContract({
        address: XLAYER_CONTRACTS.usdt0,
        abi: ERC20_ABI,
        functionName: 'balanceOf',
        args: [address],
      }),
    ]);
    return {
      okb: Number(formatEther(nativeWei)).toFixed(4),
      usdt0: Number(formatUnits(usdtRaw, 6)).toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
    };
  } catch {
    return { okb: '0.0000', usdt0: '0.00' };
  }
}

export async function fetchLiveProcessorsSample(cpuCount: number): Promise<LiveProcessorSummary[]> {
  const indices = Array.from(
    new Set([0, 1, 272, Math.max(0, cpuCount - 2), Math.max(0, cpuCount - 1)])
  ).filter((i) => i < cpuCount);

  const results = await Promise.all(
    indices.map(async (idx) => {
      try {
        const address = await xLayerClient.readContract({
          address: XLAYER_CONTRACTS.processorFactory,
          abi: FACTORY_ABI,
          functionName: 'cpuAt',
          args: [BigInt(idx)],
        });
        const nextId = await xLayerClient.readContract({
          address,
          abi: PROCESSOR_ABI,
          functionName: 'nextId',
        });
        return {
          index: idx,
          address,
          circuitCount: Math.max(0, Number(nextId) - 1),
        };
      } catch {
        return null;
      }
    })
  );
  return results.filter((r): r is LiveProcessorSummary => r !== null);
}

export interface LiveMainnetCircuit {
  processorIndex: number;
  processorAddress: `0x${string}`;
  circuitId: number;
  canonicalName: string;
  nIn: number;
  nOut: number;
  nState: number;
  gateCount: number;
  netlistHex: `0x${string}`;
}

export async function fetchLiveMainnetCircuit(
  processorIndex: number,
  circuitId: number
): Promise<LiveMainnetCircuit> {
  const processorAddress = await xLayerClient.readContract({
    address: XLAYER_CONTRACTS.processorFactory,
    abi: FACTORY_ABI,
    functionName: 'cpuAt',
    args: [BigInt(processorIndex)],
  });

  const [info, netlistHex] = await Promise.all([
    xLayerClient.readContract({
      address: processorAddress,
      abi: PROCESSOR_ABI,
      functionName: 'circuitInfo',
      args: [BigInt(circuitId)],
    }),
    xLayerClient.readContract({
      address: processorAddress,
      abi: PROCESSOR_ABI,
      functionName: 'netlist',
      args: [BigInt(circuitId)],
    }),
  ]);

  return {
    processorIndex,
    processorAddress,
    circuitId,
    canonicalName: `${circuitId}.2.${processorIndex}.tape`,
    nIn: Number(info[0]),
    nOut: Number(info[1]),
    nState: Number(info[2]),
    gateCount: Number(info[3]),
    netlistHex,
  };
}

export async function callLiveMainnetEvalOrStep(
  processorAddress: `0x${string}`,
  circuitId: number,
  nState: number,
  stateHex: `0x${string}`,
  inputHex: `0x${string}`
): Promise<{ outputsHex: `0x${string}`; newStateHex: `0x${string}` }> {
  if (nState === 0) {
    const out = await xLayerClient.readContract({
      address: processorAddress,
      abi: PROCESSOR_ABI,
      functionName: 'eval',
      args: [BigInt(circuitId), inputHex],
    });
    return { outputsHex: out, newStateHex: '0x' };
  }
  const [newStateHex, outputsHex] = await xLayerClient.readContract({
    address: processorAddress,
    abi: PROCESSOR_ABI,
    functionName: 'step',
    args: [BigInt(circuitId), stateHex, inputHex],
  });
  return { outputsHex, newStateHex };
}

export async function queryDeWebHubContainer(container: `0x${string}`) {
  const endpoint = await xLayerClient.readContract({
    address: XLAYER_CONTRACTS.deWebHub,
    abi: DEWEB_HUB_ABI,
    functionName: 'endpointOf',
    args: [container],
  });
  const [inboxCountRaw, outboxCountRaw] = await Promise.all([
    xLayerClient.readContract({
      address: XLAYER_CONTRACTS.deWebHub,
      abi: DEWEB_HUB_ABI,
      functionName: 'inboxCount',
      args: [endpoint],
    }),
    xLayerClient.readContract({
      address: XLAYER_CONTRACTS.deWebHub,
      abi: DEWEB_HUB_ABI,
      functionName: 'outboxCount',
      args: [container],
    }),
  ]);
  const inboxCount = Number(inboxCountRaw);
  const outboxCount = Number(outboxCountRaw);
  const [inboxEntries, outboxEntries] = await Promise.all([
    inboxCount > 0 &&
    endpoint !== '0x0000000000000000000000000000000000000000000000000000000000000000'
      ? xLayerClient.readContract({
          address: XLAYER_CONTRACTS.deWebHub,
          abi: DEWEB_HUB_ABI,
          functionName: 'inboxPage',
          args: [endpoint, BigInt(Math.max(0, inboxCount - 10)), 10n],
        })
      : Promise.resolve([]),
    outboxCount > 0
      ? xLayerClient.readContract({
          address: XLAYER_CONTRACTS.deWebHub,
          abi: DEWEB_HUB_ABI,
          functionName: 'outboxPage',
          args: [container, BigInt(Math.max(0, outboxCount - 10)), 10n],
        })
      : Promise.resolve([]),
  ]);

  return {
    container,
    endpoint,
    inboxCount,
    outboxCount,
    inboxEntries: inboxEntries.map((e) => ({
      from: e.from,
      ref: e.ref,
      digest: e.digest,
      timestamp: Number(e.timestamp),
      blockNumber: Number(e.blockNumber),
    })),
    outboxEntries: outboxEntries.map((e) => ({
      to: e.to,
      ref: e.ref,
      digest: e.digest,
      timestamp: Number(e.timestamp),
      blockNumber: Number(e.blockNumber),
    })),
  };
}
