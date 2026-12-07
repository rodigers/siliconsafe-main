import { NextResponse } from 'next/server';
import { decodeEventLog, parseAbi } from 'viem';
import {
  TAPEVAULT_TREASURY_ADDRESS,
  getPlanCheckoutQuote,
  type BillingCycle,
  type PaymentToken,
  type PlanId,
} from '@/lib/billing';
import { ensureSchema, getSql, hasDatabaseConfigured } from '@/lib/db';
import { XLAYER_CONTRACTS, xLayerClient } from '@/lib/xlayer';

export const dynamic = 'force-dynamic';

const TRANSFER_EVENT_ABI = parseAbi([
  'event Transfer(address indexed from, address indexed to, uint256 value)',
]);

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const payer = searchParams.get('payer')?.toLowerCase();
  const vault = searchParams.get('vault')?.toLowerCase();
  if (!hasDatabaseConfigured()) {
    return NextResponse.json({ ok: true, persistence: false, subscriptions: [] });
  }
  await ensureSchema();
  const sql = getSql();
  const rows = payer
    ? await sql`
        SELECT * FROM tv_subscriptions
        WHERE payer_address = ${payer} AND verified_on_chain = TRUE
        ORDER BY created_at DESC LIMIT 10
      `
    : vault
      ? await sql`
          SELECT * FROM tv_subscriptions
          WHERE vault_address = ${vault} AND verified_on_chain = TRUE
          ORDER BY created_at DESC LIMIT 10
        `
      : await sql`
          SELECT * FROM tv_subscriptions
          WHERE verified_on_chain = TRUE
          ORDER BY created_at DESC LIMIT 10
        `;
  return NextResponse.json({ ok: true, persistence: true, subscriptions: rows });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const txHash = String(body.txHash || '').trim() as `0x${string}`;
    const plan = (body.plan === 'starter' || body.plan === 'institutional' ? body.plan : 'growth') as PlanId;
    const billing = (body.billing === 'monthly' ? 'monthly' : 'annual') as BillingCycle;
    const token = (body.token === 'OKB' ? 'OKB' : 'USDT0') as PaymentToken;
    const vaultAddress = body.vaultAddress ? String(body.vaultAddress).toLowerCase() : null;

    if (!/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
      return NextResponse.json(
        { ok: false, error: 'Invalid X Layer transaction hash (must be 0x + 64 hex chars).' },
        { status: 400 }
      );
    }

    const quote = getPlanCheckoutQuote(plan, billing, token);
    const treasury = TAPEVAULT_TREASURY_ADDRESS.toLowerCase();

    const [receipt, tx] = await Promise.all([
      xLayerClient.getTransactionReceipt({ hash: txHash }),
      xLayerClient.getTransaction({ hash: txHash }),
    ]);

    if (receipt.status !== 'success') {
      return NextResponse.json(
        { ok: false, error: 'Transaction reverted on X Layer Mainnet.' },
        { status: 400 }
      );
    }

    let paidAmount = 0n;
    const payerAddress = tx.from.toLowerCase();

    if (token === 'OKB') {
      if (!tx.to || tx.to.toLowerCase() !== treasury) {
        return NextResponse.json(
          {
            ok: false,
            error: `OKB recipient mismatch: expected ${TAPEVAULT_TREASURY_ADDRESS}, got ${tx.to ?? 'none'}.`,
          },
          { status: 400 }
        );
      }
      if (tx.value < quote.tokenAmountRaw) {
        return NextResponse.json(
          {
            ok: false,
            error: `Insufficient OKB paid: expected at least ${quote.tokenAmountRaw.toString()} wei, got ${tx.value.toString()} wei.`,
          },
          { status: 400 }
        );
      }
      paidAmount = tx.value;
    } else {
      // USDT0 ERC-20 Transfer log check
      const usdt0Addr = XLAYER_CONTRACTS.usdt0.toLowerCase();
      for (const log of receipt.logs) {
        if (log.address.toLowerCase() !== usdt0Addr) continue;
        try {
          const decoded = decodeEventLog({
            abi: TRANSFER_EVENT_ABI,
            data: log.data,
            topics: log.topics,
          });
          if (
            decoded.eventName === 'Transfer' &&
            decoded.args.to.toLowerCase() === treasury
          ) {
            paidAmount += decoded.args.value;
          }
        } catch {
          // ignore non-Transfer logs
        }
      }
      if (paidAmount < quote.tokenAmountRaw) {
        return NextResponse.json(
          {
            ok: false,
            error: `USDT0 transfer to TapeVault treasury (${TAPEVAULT_TREASURY_ADDRESS}) not found or below ${quote.tokenAmountDisplay}.`,
          },
          { status: 400 }
        );
      }
    }

    if (hasDatabaseConfigured()) {
      await ensureSchema();
      const sql = getSql();
      await sql`
        INSERT INTO tv_subscriptions (
          vault_address, payer_address, plan, billing, token,
          amount_human, amount_raw, tx_hash, verified_on_chain, block_number, created_at
        )
        VALUES (
          ${vaultAddress},
          ${payerAddress},
          ${plan},
          ${billing},
          ${token},
          ${quote.tokenAmountDisplay},
          ${paidAmount.toString()},
          ${txHash.toLowerCase()},
          TRUE,
          ${Number(receipt.blockNumber)},
          ${Date.now()}
        )
        ON CONFLICT (tx_hash) DO UPDATE SET
          vault_address = COALESCE(EXCLUDED.vault_address, tv_subscriptions.vault_address),
          plan = EXCLUDED.plan,
          billing = EXCLUDED.billing
      `;
    }

    return NextResponse.json({
      ok: true,
      verified: true,
      chainId: 196,
      plan,
      billing,
      token,
      amountPaidDisplay: quote.tokenAmountDisplay,
      payerAddress,
      blockNumber: Number(receipt.blockNumber),
      txHash,
    });
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: (e as Error).message || 'Failed to verify X Layer payment' },
      { status: 400 }
    );
  }
}
