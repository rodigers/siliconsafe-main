import { NextResponse } from 'next/server';
import { ensureSchema, getSql, hasDatabaseConfigured } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!hasDatabaseConfigured()) {
    return NextResponse.json({ ok: true, persistence: false });
  }
  try {
    await ensureSchema();
    const sql = getSql();
    const { id } = await context.params;
    const proposalId = Number(id);
    if (!Number.isFinite(proposalId)) {
      return NextResponse.json({ ok: false, error: 'Invalid proposal id' }, { status: 400 });
    }
    const body = await request.json();
    const status = String(body.status || 'PENDING');
    const txHash = body.onChainTxHash ? String(body.onChainTxHash) : null;

    await sql`
      UPDATE tv_proposals
      SET status = ${status},
          on_chain_tx_hash = COALESCE(${txHash}, on_chain_tx_hash)
      WHERE id = ${proposalId}
    `;
    return NextResponse.json({ ok: true, persistence: true });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
