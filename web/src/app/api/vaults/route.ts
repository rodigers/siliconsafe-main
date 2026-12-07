import { NextResponse } from 'next/server';
import { ensureSchema, getSql, hasDatabaseConfigured } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!hasDatabaseConfigured()) {
    return NextResponse.json({ ok: true, persistence: false, vaults: [] });
  }
  await ensureSchema();
  const sql = getSql();
  const vaults = await sql`
    SELECT address, name, plan, billing, mode, owner_address, processor_address, circuit_id, netlist_hash, created_at
    FROM tv_vaults
    ORDER BY created_at DESC
    LIMIT 50
  `;
  return NextResponse.json({ ok: true, persistence: true, vaults });
}

export async function POST(request: Request) {
  if (!hasDatabaseConfigured()) {
    return NextResponse.json({ ok: true, persistence: false });
  }
  try {
    await ensureSchema();
    const body = await request.json();
    const address = String(body.address || '').toLowerCase();
    if (!/^0x[a-f0-9]{40}$/.test(address)) {
      return NextResponse.json({ ok: false, error: 'Invalid vault address' }, { status: 400 });
    }
    const sql = getSql();
    const now = Date.now();
    await sql`
      INSERT INTO tv_vaults (
        address, name, plan, billing, mode, owner_address, processor_address, circuit_id, netlist_hash, created_at
      )
      VALUES (
        ${address},
        ${String(body.name || 'TapeVault Treasury')},
        ${String(body.plan || 'growth')},
        ${String(body.billing || 'annual')},
        ${String(body.mode || 'mainnet')},
        ${body.ownerAddress ? String(body.ownerAddress).toLowerCase() : null},
        ${body.processorAddress ? String(body.processorAddress).toLowerCase() : null},
        ${Number(body.circuitId ?? 1)},
        ${body.netlistHash ? String(body.netlistHash) : null},
        ${now}
      )
      ON CONFLICT (address) DO UPDATE SET
        name = EXCLUDED.name,
        plan = EXCLUDED.plan,
        billing = EXCLUDED.billing,
        mode = EXCLUDED.mode,
        processor_address = COALESCE(EXCLUDED.processor_address, tv_vaults.processor_address),
        circuit_id = COALESCE(EXCLUDED.circuit_id, tv_vaults.circuit_id),
        netlist_hash = COALESCE(EXCLUDED.netlist_hash, tv_vaults.netlist_hash)
    `;
    return NextResponse.json({ ok: true, persistence: true, address });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
