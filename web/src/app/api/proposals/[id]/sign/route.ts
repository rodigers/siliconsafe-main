import { NextResponse } from 'next/server';
import { ensureSchema, getSql, hasDatabaseConfigured } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function POST(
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
    const s = body.signature;
    if (!s || !/^0x[a-fA-F0-9]{130}$/.test(String(s.signatureHex || ''))) {
      return NextResponse.json({ ok: false, error: 'Invalid 65-byte ECDSA signature' }, { status: 400 });
    }

    const now = Number(s.signedAt ?? Date.now());
    await sql`
      INSERT INTO tv_proposal_signatures (
        proposal_id, signer_label, signer_address, signature_hex, recovered_address, source, signed_at
      )
      VALUES (
        ${proposalId},
        ${String(s.signerLabel)},
        ${String(s.signerAddress).toLowerCase()},
        ${String(s.signatureHex)},
        ${String(s.recoveredAddress).toLowerCase()},
        ${String(s.source || 'CONNECTED_WALLET')},
        ${now}
      )
      ON CONFLICT (proposal_id, recovered_address) DO UPDATE SET
        signature_hex = EXCLUDED.signature_hex,
        signed_at = EXCLUDED.signed_at
    `;

    if (body.envelope && body.vaultAddress) {
      const e = body.envelope;
      await sql`
        INSERT INTO tv_tapesend_envelopes (
          id, vault_address, sender_address, sender_label, recipient_address,
          recipient_endpoint, proposal_ref, ephemeral_pub_hex, nonce_hex,
          ciphertext_hex, payload_hex, deweb_hub_digest, timestamp, plaintext_preview
        )
        VALUES (
          ${String(e.id)},
          ${String(body.vaultAddress).toLowerCase()},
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
          ${Number(e.timestamp ?? now)},
          ${String(e.plaintextPreview || '')}
        )
        ON CONFLICT (id) DO NOTHING
      `;
    }

    return NextResponse.json({ ok: true, persistence: true });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
