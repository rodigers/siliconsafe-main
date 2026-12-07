/**
 * 4 Battle-Tested SiliconSafe Institutional Treasury Policy Chips (TAP-02 NAND + LATCH)
 *   1. BybitShield           (20 in, 4 out, 1 latch)  — Anti-DELEGATECALL + Whitelist + Cap + Freeze Latch
 *   2. EpochVaultGuard       (18 in, 3 out, 8 latch)  — 8-bit Stateful LATCH Epoch Spend Accumulator
 *   3. QuorumTimelockChip    ( 9 in, 3 out, 3 latch)  — 5-Signer Quorum Popcount + 3-bit Timelock Counter
 *   4. CompositeTreasuryBIOS (26 in, 5 out, 9 latch)  — Unified Institutional Vault Hardware BIOS
 */

import { NetlistBuilder, SIG_ONE, SIG_ZERO, type CompiledCircuit } from './builder.ts';
import { numberToBitsLE, packBits, stepCircuit, type Bit } from './tap02.ts';

export function buildBybitShield(): CompiledCircuit {
  const b = new NetlistBuilder(20);
  const isDelegateCall = b.input(0);
  const isWhitelisted = b.input(1);
  const txAmount = b.inputBus(2, 8);
  const txCap = b.inputBus(10, 8);
  const triggerFreeze = b.input(18);
  const unfreezeAuthorized = b.input(19);

  const freezeLatch = b.latch();
  const isFrozenNow = b.or(freezeLatch.sig, triggerFreeze);
  const nextFrozen = b.and(isFrozenNow, b.not(unfreezeAuthorized));
  b.wireLatch(freezeLatch.handle, nextFrozen);

  const withinCap = b.lteN(txAmount, txCap);
  const notDelegate = b.not(isDelegateCall);
  const capOrWhitelistBad = b.or(b.not(withinCap), b.not(isWhitelisted));

  const allowExec = b.andMany([
    notDelegate,
    isWhitelisted,
    withinCap,
    b.not(isFrozenNow),
  ]);

  return b.finalize({
    name: 'BybitShield v1',
    slug: 'bybit-shield',
    description:
      'Hardware-enforced DELEGATECALL kill-switch, destination whitelist verification, per-tx spend cap comparator, and sticky emergency-freeze LATCH.',
    outputs: [allowExec, isDelegateCall, capOrWhitelistBad, isFrozenNow],
    inputLabels: [
      'isDelegateCall',
      'isWhitelisted',
      ...Array.from({ length: 8 }, (_, i) => `txAmount[${i}]`),
      ...Array.from({ length: 8 }, (_, i) => `singleTxCap[${i}]`),
      'triggerFreeze',
      'unfreezeAuthorized',
    ],
    outputLabels: [
      'allowExec',
      'errDelegateCallBlocked',
      'errCapOrWhitelistViolation',
      'errVaultFrozen',
    ],
    latchLabels: ['frozenLatch'],
  });
}

export function buildEpochVaultGuard(): CompiledCircuit {
  const b = new NetlistBuilder(18);
  const txAmount = b.inputBus(0, 8);
  const epochCap = b.inputBus(8, 8);
  const resetEpoch = b.input(16);
  const submitTx = b.input(17);

  const latches = Array.from({ length: 8 }, () => b.latch());
  const currentSpent = latches.map((l) => l.sig);

  const { sum: candidateSpent, carryOut: overflow } = b.addN(currentSpent, txAmount);
  const withinCap = b.lteN(candidateSpent, epochCap);
  const capExceeded = b.not(withinCap);

  const allowExec = b.andMany([b.not(overflow), withinCap, b.not(resetEpoch)]);
  const shouldCommit = b.and(allowExec, submitTx);

  const zeros = Array.from({ length: 8 }, () => SIG_ZERO);
  const afterCommit = b.muxBus(shouldCommit, currentSpent, candidateSpent);
  const nextSpent = b.muxBus(resetEpoch, afterCommit, zeros);

  for (let i = 0; i < 8; i++) {
    b.wireLatch(latches[i].handle, nextSpent[i]);
  }

  return b.finalize({
    name: 'EpochVaultGuard 8-Bit',
    slug: 'epoch-vault-guard',
    description:
      'Stateful 8-bit LATCH accumulator enforcing rolling epoch outflow limits with carry-overflow rejection and atomic epoch reset.',
    outputs: [allowExec, capExceeded, overflow],
    inputLabels: [
      ...Array.from({ length: 8 }, (_, i) => `txAmount[${i}]`),
      ...Array.from({ length: 8 }, (_, i) => `epochCap[${i}]`),
      'resetEpoch',
      'submitTx',
    ],
    outputLabels: ['allowExec', 'errEpochCapExceeded', 'errOverflow'],
    latchLabels: Array.from({ length: 8 }, (_, i) => `epochSpent[${i}]`),
  });
}

export function buildQuorumTimelockChip(): CompiledCircuit {
  const b = new NetlistBuilder(9);
  const signerMask = b.inputBus(0, 5);
  const require3of5 = b.input(5);
  const startTimelock = b.input(6);
  const cancelProposal = b.input(7);
  const tickBeat = b.input(8);

  const { gte2, gte3 } = b.popcount5(signerMask);
  const quorumMet = b.mux(require3of5, gte2, gte3);

  const lCount0 = b.latch();
  const lCount1 = b.latch();
  const lArmed = b.latch();

  const countIsZero = b.and(b.not(lCount0.sig), b.not(lCount1.sig));
  const timelockReady = b.and(lArmed.sig, countIsZero);
  const allowFinalize = b.and(quorumMet, timelockReady);

  const canTick = b.andMany([lArmed.sig, tickBeat, b.not(countIsZero)]);
  const dec0 = b.not(lCount0.sig);
  const dec1 = b.and(lCount1.sig, lCount0.sig);

  let nextC0 = b.mux(canTick, lCount0.sig, dec0);
  let nextC1 = b.mux(canTick, lCount1.sig, dec1);
  let nextArmed = lArmed.sig;

  const doArm = b.and(startTimelock, quorumMet);
  nextC0 = b.mux(doArm, nextC0, SIG_ZERO);
  nextC1 = b.mux(doArm, nextC1, SIG_ONE);
  nextArmed = b.mux(doArm, nextArmed, SIG_ONE);

  nextC0 = b.mux(cancelProposal, nextC0, SIG_ZERO);
  nextC1 = b.mux(cancelProposal, nextC1, SIG_ZERO);
  nextArmed = b.mux(cancelProposal, nextArmed, SIG_ZERO);

  b.wireLatch(lCount0.handle, nextC0);
  b.wireLatch(lCount1.handle, nextC1);
  b.wireLatch(lArmed.handle, nextArmed);

  return b.finalize({
    name: 'QuorumTimelock 5-of-N',
    slug: 'quorum-timelock',
    description:
      'Hardware 5-signer quorum popcount voter (2-of-5 or 3-of-5) coupled with a stateful 3-LATCH execution timelock machine.',
    outputs: [quorumMet, timelockReady, allowFinalize],
    inputLabels: [
      'signer[0]',
      'signer[1]',
      'signer[2]',
      'signer[3]',
      'signer[4]',
      'require3of5',
      'startTimelock',
      'cancelProposal',
      'tickBeat',
    ],
    outputLabels: ['quorumMet', 'timelockReady', 'allowFinalize'],
    latchLabels: ['countdown[0]', 'countdown[1]', 'timelockArmed'],
  });
}

export function buildCompositeTreasuryBIOS(): CompiledCircuit {
  const b = new NetlistBuilder(26);
  const isDelegateCall = b.input(0);
  const isWhitelisted = b.input(1);
  const txAmount = b.inputBus(2, 8);
  const epochCap = b.inputBus(10, 8);
  const signerMask = b.inputBus(18, 5);
  const require3of5 = b.input(23);
  const triggerFreeze = b.input(24);
  const resetEpochOrUnfreeze = b.input(25);

  const spentLatches = Array.from({ length: 8 }, () => b.latch());
  const freezeLatch = b.latch();
  const currentSpent = spentLatches.map((l) => l.sig);

  const { gte2, gte3 } = b.popcount5(signerMask);
  const quorumMet = b.mux(require3of5, gte2, gte3);
  const quorumFailed = b.not(quorumMet);

  const isFrozenNow = b.or(freezeLatch.sig, triggerFreeze);
  const authorizedReset = b.and(resetEpochOrUnfreeze, quorumMet);
  const nextFrozen = b.and(isFrozenNow, b.not(authorizedReset));
  b.wireLatch(freezeLatch.handle, nextFrozen);

  const { sum: candidateSpent, carryOut: overflow } = b.addN(currentSpent, txAmount);
  const withinEpochCap = b.and(b.not(overflow), b.lteN(candidateSpent, epochCap));
  const capOrWhitelistErr = b.or(b.not(withinEpochCap), b.not(isWhitelisted));

  const allowExec = b.andMany([
    b.not(isDelegateCall),
    isWhitelisted,
    withinEpochCap,
    quorumMet,
    b.not(isFrozenNow),
    b.not(resetEpochOrUnfreeze),
  ]);

  const zeros = Array.from({ length: 8 }, () => SIG_ZERO);
  const afterExec = b.muxBus(allowExec, currentSpent, candidateSpent);
  const nextSpent = b.muxBus(authorizedReset, afterExec, zeros);
  for (let i = 0; i < 8; i++) {
    b.wireLatch(spentLatches[i].handle, nextSpent[i]);
  }

  return b.finalize({
    name: 'CompositeTreasuryBIOS v1',
    slug: 'composite-treasury-bios',
    description:
      'Unified institutional vault silicon BIOS: DELEGATECALL kill-switch + whitelist gate + 5-signer quorum voter + 8-bit stateful epoch spend accumulator + sticky freeze LATCH.',
    outputs: [allowExec, isDelegateCall, capOrWhitelistErr, quorumFailed, isFrozenNow],
    inputLabels: [
      'isDelegateCall',
      'isWhitelisted',
      ...Array.from({ length: 8 }, (_, i) => `txAmount[${i}]`),
      ...Array.from({ length: 8 }, (_, i) => `epochCap[${i}]`),
      'signer[0]',
      'signer[1]',
      'signer[2]',
      'signer[3]',
      'signer[4]',
      'require3of5',
      'triggerFreeze',
      'resetEpochOrUnfreeze',
    ],
    outputLabels: [
      'allowExec',
      'errDelegateCallBlocked',
      'errCapOrWhitelistViolation',
      'errQuorumNotMet',
      'errVaultFrozen',
    ],
    latchLabels: [
      ...Array.from({ length: 8 }, (_, i) => `epochSpent[${i}]`),
      'frozenLatch',
    ],
  });
}

export interface CompositeInputParams {
  isDelegateCall: boolean;
  isWhitelisted: boolean;
  txAmountTier: number;
  epochCapTier: number;
  signerMask: number;
  require3of5: boolean;
  triggerFreeze: boolean;
  resetEpochOrUnfreeze: boolean;
}

export function packCompositeInputs(p: CompositeInputParams): Uint8Array {
  const bits: Bit[] = [
    p.isDelegateCall ? 1 : 0,
    p.isWhitelisted ? 1 : 0,
    ...numberToBitsLE(Math.max(0, Math.min(255, Math.floor(p.txAmountTier))), 8),
    ...numberToBitsLE(Math.max(0, Math.min(255, Math.floor(p.epochCapTier))), 8),
    ...numberToBitsLE(p.signerMask & 0x1f, 5),
    p.require3of5 ? 1 : 0,
    p.triggerFreeze ? 1 : 0,
    p.resetEpochOrUnfreeze ? 1 : 0,
  ];
  return packBits(bits);
}

export function packCompositeState(epochSpentTier: number, frozen: boolean): Uint8Array {
  return packBits([
    ...numberToBitsLE(Math.max(0, Math.min(255, Math.floor(epochSpentTier))), 8),
    frozen ? 1 : 0,
  ]);
}

export function decodeCompositeState(stateBytes: Uint8Array): { epochSpentTier: number; frozen: boolean } {
  const spent = stateBytes.length > 0 ? stateBytes[0] : 0;
  const frozen = stateBytes.length > 1 ? (stateBytes[1] & 1) === 1 : false;
  return { epochSpentTier: spent, frozen };
}

export function evaluateCompositeBIOS(
  circuit: CompiledCircuit,
  stateBytes: Uint8Array,
  params: CompositeInputParams
) {
  const inputBytes = packCompositeInputs(params);
  const res = stepCircuit(circuit.netlist, circuit.nIn, circuit.nOut, stateBytes, inputBytes);
  return {
    inputBytes,
    ...res,
    allowExec: res.outputBits[0] === 1,
    errDelegateCallBlocked: res.outputBits[1] === 1,
    errCapOrWhitelistViolation: res.outputBits[2] === 1,
    errQuorumNotMet: res.outputBits[3] === 1,
    errVaultFrozen: res.outputBits[4] === 1,
    nextStateDecoded: decodeCompositeState(res.newState),
  };
}

export interface CustomEtchedPolicyOptions {
  name?: string;
  singleTxCapTier: number;   // 1..255 etched directly into SIG_ZERO / SIG_ONE silicon wires
  epochCapTier: number;      // 1..255 etched directly into silicon wires
  require3of5: boolean;      // etched threshold
  blockDelegateCall: boolean;
  blockUnsafeSelector: boolean; // input pin for approve(MAX) / upgradeTo selector guard
}

/**
 * Synthesizes a bespoke DAO-specific TAP-02 policy circuit with spend caps and quorum
 * hard-wired directly into constant silicon signals (SIG_ZERO / SIG_ONE) for minimal gate count
 * and zero runtime parameter tampering.
 *
 * Inputs (17 bits):
 *   0:     isDelegateCall
 *   1:     isWhitelisted
 *   2:     isUnsafeSelector (e.g. infinite approve / proxy upgradeTo)
 *   3..10: txAmount (8b)
 *  11..15: signerMask (5b)
 *  16:     triggerFreeze
 */
export function buildCustomEtchedPolicy(opts: CustomEtchedPolicyOptions): CompiledCircuit {
  const singleCap = Math.max(1, Math.min(255, Math.floor(opts.singleTxCapTier)));
  const epochCap = Math.max(1, Math.min(255, Math.floor(opts.epochCapTier)));

  const b = new NetlistBuilder(17);
  const isDelegateCall = b.input(0);
  const isWhitelisted = b.input(1);
  const isUnsafeSelector = b.input(2);
  const txAmount = b.inputBus(3, 8);
  const signerMask = b.inputBus(11, 5);
  const triggerFreeze = b.input(16);

  // Hardwire constants into SIG_ZERO / SIG_ONE wires
  const singleCapWire = numberToBitsLE(singleCap, 8).map((bit) => (bit ? SIG_ONE : SIG_ZERO));
  const epochCapWire = numberToBitsLE(epochCap, 8).map((bit) => (bit ? SIG_ONE : SIG_ZERO));

  const spentLatches = Array.from({ length: 8 }, () => b.latch());
  const freezeLatch = b.latch();
  const currentSpent = spentLatches.map((l) => l.sig);

  const { gte2, gte3 } = b.popcount5(signerMask);
  const quorumMet = opts.require3of5 ? gte3 : gte2;

  const isFrozenNow = b.or(freezeLatch.sig, triggerFreeze);
  b.wireLatch(freezeLatch.handle, isFrozenNow);

  const withinSingleCap = b.lteN(txAmount, singleCapWire);
  const { sum: candidateSpent, carryOut: overflow } = b.addN(currentSpent, txAmount);
  const withinEpochCap = b.and(b.not(overflow), b.lteN(candidateSpent, epochCapWire));

  const delegateOk = opts.blockDelegateCall ? b.not(isDelegateCall) : SIG_ONE;
  const selectorOk = opts.blockUnsafeSelector ? b.not(isUnsafeSelector) : SIG_ONE;

  const policyViolation = b.orMany([
    b.not(withinSingleCap),
    b.not(withinEpochCap),
    b.not(isWhitelisted),
    b.not(selectorOk),
  ]);

  const allowExec = b.andMany([
    delegateOk,
    selectorOk,
    isWhitelisted,
    withinSingleCap,
    withinEpochCap,
    quorumMet,
    b.not(isFrozenNow),
  ]);

  const nextSpent = b.muxBus(allowExec, currentSpent, candidateSpent);
  for (let i = 0; i < 8; i++) {
    b.wireLatch(spentLatches[i].handle, nextSpent[i]);
  }

  return b.finalize({
    name: opts.name?.trim() || `CustomPolicy (Tx<=${singleCap}k, Ep<=${epochCap}k)`,
    slug: `custom-${singleCap}-${epochCap}-${opts.require3of5 ? '3of5' : '2of5'}`,
    description: `Hard-etched TAP-02 silicon policy: singleTxCap=${singleCap}k, epochCap=${epochCap}k, quorum=${opts.require3of5 ? '3-of-5' : '2-of-5'}, blockDelegate=${opts.blockDelegateCall}, blockUnsafeSelector=${opts.blockUnsafeSelector}.`,
    outputs: [
      allowExec,
      opts.blockDelegateCall ? isDelegateCall : SIG_ZERO,
      policyViolation,
      b.not(quorumMet),
      isFrozenNow,
    ],
    inputLabels: [
      'isDelegateCall',
      'isWhitelisted',
      'isUnsafeSelector',
      ...Array.from({ length: 8 }, (_, i) => `txAmount[${i}]`),
      'signer[0]',
      'signer[1]',
      'signer[2]',
      'signer[3]',
      'signer[4]',
      'triggerFreeze',
    ],
    outputLabels: [
      'allowExec',
      'errDelegateBlocked',
      'errPolicyOrCap',
      'errQuorumNotMet',
      'errVaultFrozen',
    ],
    latchLabels: [
      ...Array.from({ length: 8 }, (_, i) => `epochSpent[${i}]`),
      'frozenLatch',
    ],
  });
}

export function buildCustomVaultBIOS(opts: {
  name?: string;
  singleTxCapTier: number;
  epochCapTier: number;
  require3of5: boolean;
}): CompiledCircuit {
  const singleCap = Math.max(1, Math.min(255, Math.floor(opts.singleTxCapTier)));
  const epochCap = Math.max(1, Math.min(255, Math.floor(opts.epochCapTier)));

  // Exact 26-bit input, 5-bit output, 9-LATCH ABI matching SiliconSafeVault._packCompositeInputs()
  const b = new NetlistBuilder(26);
  const isDelegateCall = b.input(0);
  const isWhitelisted = b.input(1);
  const txAmount = b.inputBus(2, 8);
  b.inputBus(10, 8); // runtime epochCap pins ignored in favor of hard-etched silicon constant
  const signerMask = b.inputBus(18, 5);
  b.input(23); // runtime require3of5 ignored in favor of hard-etched threshold
  const triggerFreeze = b.input(24);
  const resetEpochOrUnfreeze = b.input(25);

  const singleCapWire = numberToBitsLE(singleCap, 8).map((bit) => (bit ? SIG_ONE : SIG_ZERO));
  const epochCapWire = numberToBitsLE(epochCap, 8).map((bit) => (bit ? SIG_ONE : SIG_ZERO));

  const spentLatches = Array.from({ length: 8 }, () => b.latch());
  const freezeLatch = b.latch();
  const currentSpent = spentLatches.map((l) => l.sig);

  const { gte2, gte3 } = b.popcount5(signerMask);
  const quorumMet = opts.require3of5 ? gte3 : gte2;
  const quorumFailed = b.not(quorumMet);

  const isFrozenNow = b.or(freezeLatch.sig, triggerFreeze);
  const authorizedReset = b.and(resetEpochOrUnfreeze, quorumMet);
  const nextFrozen = b.and(isFrozenNow, b.not(authorizedReset));
  b.wireLatch(freezeLatch.handle, nextFrozen);

  const withinSingleCap = b.lteN(txAmount, singleCapWire);
  const { sum: candidateSpent, carryOut: overflow } = b.addN(currentSpent, txAmount);
  const withinEpochCap = b.and(b.not(overflow), b.lteN(candidateSpent, epochCapWire));
  const capOrWhitelistErr = b.orMany([
    b.not(withinSingleCap),
    b.not(withinEpochCap),
    b.not(isWhitelisted),
  ]);

  const allowExec = b.andMany([
    b.not(isDelegateCall),
    isWhitelisted,
    withinSingleCap,
    withinEpochCap,
    quorumMet,
    b.not(isFrozenNow),
    b.not(resetEpochOrUnfreeze),
  ]);

  const zeros = Array.from({ length: 8 }, () => SIG_ZERO);
  const afterExec = b.muxBus(allowExec, currentSpent, candidateSpent);
  const nextSpent = b.muxBus(authorizedReset, afterExec, zeros);
  for (let i = 0; i < 8; i++) {
    b.wireLatch(spentLatches[i].handle, nextSpent[i]);
  }

  return b.finalize({
    name: opts.name?.trim() || `EtchedVaultBIOS (Tx<=${singleCap}k, Ep<=${epochCap}k)`,
    slug: `vault-bios-${singleCap}-${epochCap}-${opts.require3of5 ? '3of5' : '2of5'}`,
    description: `SiliconSafeVault-compatible etched BIOS: singleTxCap=${singleCap}k, epochCap=${epochCap}k, quorum=${opts.require3of5 ? '3-of-5' : '2-of-5'}.`,
    outputs: [allowExec, isDelegateCall, capOrWhitelistErr, quorumFailed, isFrozenNow],
    inputLabels: [
      'isDelegateCall',
      'isWhitelisted',
      ...Array.from({ length: 8 }, (_, i) => `txAmount[${i}]`),
      ...Array.from({ length: 8 }, (_, i) => `epochCapPin[${i}]`),
      'signer[0]',
      'signer[1]',
      'signer[2]',
      'signer[3]',
      'signer[4]',
      'require3of5Pin',
      'triggerFreeze',
      'resetEpochOrUnfreeze',
    ],
    outputLabels: [
      'allowExec',
      'errDelegateCallBlocked',
      'errCapOrWhitelistViolation',
      'errQuorumNotMet',
      'errVaultFrozen',
    ],
    latchLabels: [
      ...Array.from({ length: 8 }, (_, i) => `epochSpent[${i}]`),
      'frozenLatch',
    ],
  });
}

export function getAllPolicyCircuits(): CompiledCircuit[] {
  return [
    buildBybitShield(),
    buildEpochVaultGuard(),
    buildQuorumTimelockChip(),
    buildCompositeTreasuryBIOS(),
  ];
}
