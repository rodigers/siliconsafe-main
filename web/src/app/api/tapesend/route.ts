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
    const e = body.envelope;
    if (!e || !/^0x[a-f0-9]{40}$/.test(vaultAddress)) {
      return NextResponse.json({ ok: false, error: 'Invalid TapeSend payload' }, { status: 400 });
    }
    await sql`
      INSERT INTO tv_tapesend_envelopes (
        id, vault_address, sender_address, sender_label, recipient_address,
        recipient_endpoint, proposal_ref, ephemeral_pub_hex, nonce_hex,
        ciphertext_hex, payload_hex, deweb_hub_digest, timestamp, plaintext_preview
      )
      VALUES (
        ${String(e.id)},
        ${vaultAddress},
        ${String(e.senderAddress).toLowerCase()},
        ${String(e.senderLabel)},
        ${String(e.recipientAddress).toLowerCase()},
        ${String(e.recipientEndpoint)},
        ${String(e.proposalRef)},
        ${String(e.ephemeralPubHex)},
        ${String(e.nonceHex)},
        ${String(e.ciphertextHex)},
        ${String(e.payloadHex)},
        ${String(e.deWebHubDigest)},
        ${Number(e.timestamp ?? Date.now())},
        ${String(e.plaintextPreview || '')}
      )
      ON CONFLICT (id) DO NOTHING
    `;
    return NextResponse.json({ ok: true, persistence: true });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
