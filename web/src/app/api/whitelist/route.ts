import { NextResponse } from 'next/server';
import { ensureSchema, getSql, hasDatabaseConfigured } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  if (!hasDatabaseConfigured()) {
    return NextResponse.json({ ok: true, persistence: false });
  }
  try {
    await ensureSchema();
    const sql = getSql();
    const body = await request.json();
    const vaultAddress = String(body.vaultAddress || '').toLowerCase();
    const address = String(body.address || '').toLowerCase();
    const label = String(body.label || 'Authorized Target');
    if (!/^0x[a-f0-9]{40}$/.test(vaultAddress) || !/^0x[a-f0-9]{40}$/.test(address)) {
      return NextResponse.json({ ok: false, error: 'Invalid EVM address' }, { status: 400 });
    }
    await sql`
      INSERT INTO tv_whitelist_entries (vault_address, address, label, added_at)
      VALUES (${vaultAddress}, ${address}, ${label}, ${Date.now()})
      ON CONFLICT (vault_address, address) DO UPDATE SET label = EXCLUDED.label
    `;
    return NextResponse.json({ ok: true, persistence: true });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  if (!hasDatabaseConfigured()) {
    return NextResponse.json({ ok: true, persistence: false });
  }
  try {
    await ensureSchema();
    const sql = getSql();
    const { searchParams } = new URL(request.url);
    const vaultAddress = String(searchParams.get('vaultAddress') || '').toLowerCase();
    const address = String(searchParams.get('address') || '').toLowerCase();
    if (!vaultAddress || !address) {
      return NextResponse.json({ ok: false, error: 'Missing address' }, { status: 400 });
    }
    await sql`
      DELETE FROM tv_whitelist_entries
      WHERE vault_address = ${vaultAddress} AND address = ${address}
    `;
    return NextResponse.json({ ok: true, persistence: true });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
