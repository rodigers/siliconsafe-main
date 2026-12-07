import { NextResponse } from 'next/server';
import { ensureSchema, getSql, hasDatabaseConfigured } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const wallet = searchParams.get('wallet')?.toLowerCase();
  if (!hasDatabaseConfigured()) {
    return NextResponse.json({ ok: true, persistence: false, organization: null });
  }
  await ensureSchema();
  const sql = getSql();
  const rows = wallet
    ? await sql`
        SELECT id, org_name, contact_email, org_type, wallet_address, plan, billing, created_at
        FROM tv_organizations
        WHERE wallet_address = ${wallet}
        ORDER BY created_at DESC LIMIT 1
      `
    : await sql`
        SELECT id, org_name, contact_email, org_type, wallet_address, plan, billing, created_at
        FROM tv_organizations
        ORDER BY created_at DESC LIMIT 1
      `;
  return NextResponse.json({ ok: true, persistence: true, organization: rows[0] ?? null });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const orgName = String(body.orgName || '').trim();
    const contactEmail = String(body.contactEmail || '').trim();
    const orgType = String(body.orgType || 'DAO Treasury').trim();
    const walletAddress = body.walletAddress ? String(body.walletAddress).toLowerCase() : null;
    const plan = String(body.plan || 'growth');
    const billing = String(body.billing || 'monthly');

    if (orgName.length < 2) {
      return NextResponse.json(
        { ok: false, error: 'Organization name must be at least 2 characters.' },
        { status: 400 }
      );
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
      return NextResponse.json(
        { ok: false, error: 'Enter a valid work or security contact email.' },
        { status: 400 }
      );
    }

    if (!hasDatabaseConfigured()) {
      return NextResponse.json({
        ok: true,
        persistence: false,
        organization: { orgName, contactEmail, orgType, walletAddress, plan, billing },
      });
    }

    await ensureSchema();
    const sql = getSql();
    const rows = await sql`
      INSERT INTO tv_organizations (
        org_name, contact_email, org_type, wallet_address, plan, billing, created_at
      )
      VALUES (
        ${orgName}, ${contactEmail}, ${orgType}, ${walletAddress}, ${plan}, ${billing}, ${Date.now()}
      )
      RETURNING id, org_name, contact_email, org_type, wallet_address, plan, billing, created_at
    `;

    return NextResponse.json({ ok: true, persistence: true, organization: rows[0] });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
