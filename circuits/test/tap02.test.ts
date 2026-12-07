import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OP_LATCH,
  OP_NAND,
  decodeAndValidateNetlist,
  encodeNetlist,
  evalCircuit,
  numberToBitsLE,
  packBits,
  sha256Hex,
  stepCircuit,
  unpackBits,
} from '../src/tap02.ts';
import {
  buildBybitShield,
  buildCompositeTreasuryBIOS,
  buildCustomEtchedPolicy,
  buildEpochVaultGuard,
  buildQuorumTimelockChip,
  evaluateCompositeBIOS,
  packCompositeState,
} from '../src/policies.ts';

test('TAP-02 §2-§5 well-formedness & bit-packing', () => {
  // Single NAND gate with 2 inputs, 1 output
  const netlist = encodeNetlist([{ op: OP_NAND, a: 2, b: 3 }]);
  assert.equal(netlist.length, 7);
  const decoded = decodeAndValidateNetlist(netlist, 2, 1);
  assert.equal(decoded.gateCount, 1);
  assert.equal(decoded.nState, 0);

  // NAND(1, 1) == 0; NAND(1, 0) == 1
  const out11 = evalCircuit(netlist, 2, 1, packBits([1, 1]));
  assert.deepEqual(out11.outputBits, [0]);
  const out10 = evalCircuit(netlist, 2, 1, packBits([1, 0]));
  assert.deepEqual(out10.outputBits, [1]);

  // Reject future signal reference in NAND
  const badFuture = encodeNetlist([{ op: OP_NAND, a: 2, b: 4 }]);
  assert.throws(() => decodeAndValidateNetlist(badFuture, 2, 1), /future signal/);

  // Reject eval on stateful LATCH circuit
  const latchCircuit = encodeNetlist([
    { op: OP_LATCH, d: 3 },
    { op: OP_NAND, a: 2, b: 2 },
  ]);
  assert.throws(() => evalCircuit(latchCircuit, 1, 1, packBits([1])), /has latch: use step/);
});

test('BybitShield blocks DELEGATECALL proxy-swap attack and enforces sticky Freeze LATCH', () => {
  const chip = buildBybitShield();
  const decoded = decodeAndValidateNetlist(chip.netlist, chip.nIn, chip.nOut);
  assert.equal(decoded.nState, 1);

  const packBybit = (opts: {
    isDelegateCall: boolean;
    isWhitelisted: boolean;
    amount: number;
    cap: number;
    triggerFreeze: boolean;
    unfreeze: boolean;
  }) =>
    packBits([
      opts.isDelegateCall ? 1 : 0,
      opts.isWhitelisted ? 1 : 0,
      ...numberToBitsLE(opts.amount, 8),
      ...numberToBitsLE(opts.cap, 8),
      opts.triggerFreeze ? 1 : 0,
      opts.unfreeze ? 1 : 0,
    ]);

  // 1. Legitimate transfer within cap to whitelisted address
  let state = new Uint8Array(1);
  const okStep = stepCircuit(
    chip.netlist,
    chip.nIn,
    chip.nOut,
    state,
    packBybit({ isDelegateCall: false, isWhitelisted: true, amount: 25, cap: 100, triggerFreeze: false, unfreeze: false })
  );
  assert.deepEqual(okStep.outputBits, [1, 0, 0, 0]); // allowExec=1, no errors

  // 2. Bybit-style UI poison: attacker injects DELEGATECALL despite whitelisted destination & small nominal value
  const attackStep = stepCircuit(
    chip.netlist,
    chip.nIn,
    chip.nOut,
    okStep.newState,
    packBybit({ isDelegateCall: true, isWhitelisted: true, amount: 1, cap: 100, triggerFreeze: false, unfreeze: false })
  );
  assert.equal(attackStep.outputBits[0], 0); // allowExec=0
  assert.equal(attackStep.outputBits[1], 1); // errDelegateCallBlocked=1

  // 3. Emergency freeze latches across subsequent beats until authorized unfreeze
  const freezeStep = stepCircuit(
    chip.netlist,
    chip.nIn,
    chip.nOut,
    attackStep.newState,
    packBybit({ isDelegateCall: false, isWhitelisted: true, amount: 10, cap: 100, triggerFreeze: true, unfreeze: false })
  );
  assert.equal(freezeStep.outputBits[0], 0);
  assert.equal(freezeStep.outputBits[3], 1); // errVaultFrozen=1
  assert.equal(freezeStep.newStateBits[0], 1);

  // Subsequent beat WITHOUT triggerFreeze is STILL frozen because of LATCH memory!
  const stillFrozen = stepCircuit(
    chip.netlist,
    chip.nIn,
    chip.nOut,
    freezeStep.newState,
    packBybit({ isDelegateCall: false, isWhitelisted: true, amount: 10, cap: 100, triggerFreeze: false, unfreeze: false })
  );
  assert.equal(stillFrozen.outputBits[0], 0);
  assert.equal(stillFrozen.outputBits[3], 1);

  // Authorized unfreeze clears LATCH for the NEXT beat
  const unfreezeStep = stepCircuit(
    chip.netlist,
    chip.nIn,
    chip.nOut,
    stillFrozen.newState,
    packBybit({ isDelegateCall: false, isWhitelisted: true, amount: 10, cap: 100, triggerFreeze: false, unfreeze: true })
  );
  assert.equal(unfreezeStep.newStateBits[0], 0);
  const resumed = stepCircuit(
    chip.netlist,
    chip.nIn,
    chip.nOut,
    unfreezeStep.newState,
    packBybit({ isDelegateCall: false, isWhitelisted: true, amount: 10, cap: 100, triggerFreeze: false, unfreeze: false })
  );
  assert.deepEqual(resumed.outputBits, [1, 0, 0, 0]);
});

test('EpochVaultGuard 8-bit LATCH accumulator enforces cumulative spend cap and overflow protection', () => {
  const chip = buildEpochVaultGuard();
  const packEpoch = (amount: number, cap: number, reset = false, submit = true) =>
    packBits([
      ...numberToBitsLE(amount, 8),
      ...numberToBitsLE(cap, 8),
      reset ? 1 : 0,
      submit ? 1 : 0,
    ]);

  let state = new Uint8Array(1);
  // Spend 60 out of 100 -> allowed, state becomes 60
  let s1 = stepCircuit(chip.netlist, chip.nIn, chip.nOut, state, packEpoch(60, 100));
  assert.deepEqual(s1.outputBits, [1, 0, 0]);
  assert.equal(s1.newState[0], 60);

  // Spend 50 more (total 110 > 100) -> rejected, state stays 60
  let s2 = stepCircuit(chip.netlist, chip.nIn, chip.nOut, s1.newState, packEpoch(50, 100));
  assert.deepEqual(s2.outputBits, [0, 1, 0]);
  assert.equal(s2.newState[0], 60);

  // 8-bit carry overflow attempt (60 + 210 = 270) -> rejected by overflow bit
  let s3 = stepCircuit(chip.netlist, chip.nIn, chip.nOut, s2.newState, packEpoch(210, 255));
  assert.equal(s3.outputBits[0], 0);
  assert.equal(s3.outputBits[2], 1);
  assert.equal(s3.newState[0], 60);

  // Spend 40 (total 100 == 100) -> allowed!
  let s4 = stepCircuit(chip.netlist, chip.nIn, chip.nOut, s3.newState, packEpoch(40, 100));
  assert.deepEqual(s4.outputBits, [1, 0, 0]);
  assert.equal(s4.newState[0], 100);

  // Reset epoch zeroes all 8 LATCHes
  let s5 = stepCircuit(chip.netlist, chip.nIn, chip.nOut, s4.newState, packEpoch(0, 100, true, false));
  assert.equal(s5.newState[0], 0);
});

test('QuorumTimelockChip enforces 5-signer threshold & 2-beat countdown LATCH FSM', () => {
  const chip = buildQuorumTimelockChip();
  const packQ = (mask: number, req3: boolean, start: boolean, cancel: boolean, tick: boolean) =>
    packBits([
      ...numberToBitsLE(mask, 5),
      req3 ? 1 : 0,
      start ? 1 : 0,
      cancel ? 1 : 0,
      tick ? 1 : 0,
    ]);

  let state = new Uint8Array(1);
  // 2 signers when 3-of-5 required -> quorumMet = 0, cannot arm
  let r0 = stepCircuit(chip.netlist, chip.nIn, chip.nOut, state, packQ(0b00011, true, true, false, false));
  assert.deepEqual(r0.outputBits, [0, 0, 0]);

  // 3 signers -> quorumMet = 1, arms countdown to 2
  let r1 = stepCircuit(chip.netlist, chip.nIn, chip.nOut, r0.newState, packQ(0b00111, true, true, false, false));
  assert.equal(r1.outputBits[0], 1);
  assert.equal(r1.outputBits[2], 0); // timelock not ready yet

  // Beat 1: 2 -> 1
  let r2 = stepCircuit(chip.netlist, chip.nIn, chip.nOut, r1.newState, packQ(0b00111, true, false, false, true));
  assert.equal(r2.outputBits[2], 0);

  // Beat 2: 1 -> 0
  let r3 = stepCircuit(chip.netlist, chip.nIn, chip.nOut, r2.newState, packQ(0b00111, true, false, false, true));
  assert.equal(r3.outputBits[2], 0);

  // Beat 3: countdown == 0 & armed == 1 -> allowFinalize = 1!
  let r4 = stepCircuit(chip.netlist, chip.nIn, chip.nOut, r3.newState, packQ(0b00111, true, false, false, false));
  assert.deepEqual(r4.outputBits, [1, 1, 1]);
});

test('CompositeTreasuryBIOS unifies DELEGATECALL block, quorum, epoch LATCH, and freeze LATCH', () => {
  const bios = buildCompositeTreasuryBIOS();
  assert.ok(sha256Hex(bios.netlist).startsWith('0x'));

  let state = packCompositeState(0, false);

  // Valid 2-of-5 tx (25 <= 100)
  const ok = evaluateCompositeBIOS(bios, state, {
    isDelegateCall: false,
    isWhitelisted: true,
    txAmountTier: 25,
    epochCapTier: 100,
    signerMask: 0b00011,
    require3of5: false,
    triggerFreeze: false,
    resetEpochOrUnfreeze: false,
  });
  assert.equal(ok.allowExec, true);
  assert.equal(ok.nextStateDecoded.epochSpentTier, 25);
  assert.equal(ok.nextStateDecoded.frozen, false);

  // Bybit DELEGATECALL attack fails even with 3 signers & whitelisted destination
  const attack = evaluateCompositeBIOS(bios, ok.newState, {
    isDelegateCall: true,
    isWhitelisted: true,
    txAmountTier: 10,
    epochCapTier: 100,
    signerMask: 0b00111,
    require3of5: false,
    triggerFreeze: false,
    resetEpochOrUnfreeze: false,
  });
  assert.equal(attack.allowExec, false);
  assert.equal(attack.errDelegateCallBlocked, true);
  assert.equal(attack.nextStateDecoded.epochSpentTier, 25); // unchanged!
});

test('buildCustomEtchedPolicy hard-etches DAO caps and blocks unsafe selectors', () => {
  const custom = buildCustomEtchedPolicy({
    name: 'DAO Custom Chip',
    singleTxCapTier: 40,
    epochCapTier: 90,
    require3of5: true,
    blockDelegateCall: true,
    blockUnsafeSelector: true,
  });

  const packCustom = (opts: {
    delegate?: boolean;
    whitelisted?: boolean;
    unsafeSel?: boolean;
    amount: number;
    mask: number;
    freeze?: boolean;
  }) =>
    packBits([
      opts.delegate ? 1 : 0,
      opts.whitelisted ?? true ? 1 : 0,
      opts.unsafeSel ? 1 : 0,
      ...numberToBitsLE(opts.amount, 8),
      ...numberToBitsLE(opts.mask, 5),
      opts.freeze ? 1 : 0,
    ]);

  // 3-of-5 signers, amount=35 (<=40), safe selector -> PASS
  const ok = stepCircuit(
    custom.netlist,
    custom.nIn,
    custom.nOut,
    new Uint8Array(2),
    packCustom({ amount: 35, mask: 0b00111 })
  );
  assert.equal(ok.outputBits[0], 1);
  assert.equal(ok.newState[0], 35);

  // Unsafe selector (infinite approve) -> BLOCKED even within cap & 3-of-5
  const unsafe = stepCircuit(
    custom.netlist,
    custom.nIn,
    custom.nOut,
    ok.newState,
    packCustom({ amount: 10, mask: 0b00111, unsafeSel: true })
  );
  assert.equal(unsafe.outputBits[0], 0);
  assert.equal(unsafe.outputBits[2], 1); // errPolicyOrCap=1

  // Single-tx cap exceeded (45 > 40 etched) -> BLOCKED
  const overSingle = stepCircuit(
    custom.netlist,
    custom.nIn,
    custom.nOut,
    ok.newState,
    packCustom({ amount: 45, mask: 0b00111 })
  );
  assert.equal(overSingle.outputBits[0], 0);
});

test('buildCustomVaultBIOS matches 26-bit SiliconSafeVault ABI with etched caps', async () => {
  const { buildCustomVaultBIOS } = await import('../src/policies.ts');
  const vaultBios = buildCustomVaultBIOS({
    name: 'AcmeEtchedBIOS',
    singleTxCapTier: 30,
    epochCapTier: 70,
    require3of5: true,
  });
  assert.equal(vaultBios.nIn, 26);
  assert.equal(vaultBios.nOut, 5);
  assert.equal(vaultBios.nState, 9);

  const ok = evaluateCompositeBIOS(vaultBios, packCompositeState(0, false), {
    isDelegateCall: false,
    isWhitelisted: true,
    txAmountTier: 25,
    epochCapTier: 250, // ignored by etched silicon cap
    signerMask: 0b00111,
    require3of5: false, // ignored by etched 3-of-5 requirement
    triggerFreeze: false,
    resetEpochOrUnfreeze: false,
  });
  assert.equal(ok.allowExec, true);
  assert.equal(ok.nextStateDecoded.epochSpentTier, 25);

  const overSingle = evaluateCompositeBIOS(vaultBios, ok.newState, {
    isDelegateCall: false,
    isWhitelisted: true,
    txAmountTier: 35, // > 30 etched singleTxCap
    epochCapTier: 250,
    signerMask: 0b00111,
    require3of5: false,
    triggerFreeze: false,
    resetEpochOrUnfreeze: false,
  });
  assert.equal(overSingle.allowExec, false);
  assert.equal(overSingle.errCapOrWhitelistViolation, true);
});
