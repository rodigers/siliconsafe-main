import { NextResponse } from 'next/server';
import { ensureSchema, getSql, hasDatabaseConfigured } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  if (!hasDatabaseConfigured()) {
    return NextResponse.json({ ok: true, persistence: false, id: Date.now() });
  }
  try {
    await ensureSchema();
    const sql = getSql();
    const body = await request.json();

    const vaultAddress = String(body.vaultAddress || '').toLowerCase();
    if (!/^0x[a-f0-9]{40}$/.test(vaultAddress)) {
      return NextResponse.json({ ok: false, error: 'Invalid vaultAddress' }, { status: 400 });
    }

    const now = Number(body.createdAt ?? Date.now());
    const kind = body.kind === 'whitelist' || body.kind === 'reset' ? body.kind : 'tx';

    const rows = await sql`
      INSERT INTO tv_proposals (
        vault_address, kind, nonce, title, target, target_label, token,
        amount_display, amount_tier, operation, calldata_hex, wl_allowed,
        status, tx_digest, created_at
      )
      VALUES (
        ${vaultAddress},
        ${kind},
        ${Number(body.nonce ?? 0)},
        ${String(body.title || 'Treasury Proposal')},
        ${String(body.target || vaultAddress).toLowerCase()},
        ${String(body.targetLabel || 'Target')},
        ${String(body.token || 'USDT0')},
        ${String(body.amountDisplay || '0')},
        ${Number(body.amountTier ?? 0)},
        ${Number(body.operation ?? 0)},
        ${String(body.calldataHex || '0x')},
        ${body.wlAllowed !== false},
        'PENDING',
        ${String(body.txDigest || '0x')},
        ${now}
      )
      RETURNING id
    `;

    const proposalId = Number(rows[0].id);

    if (body.initialSignature) {
      const s = body.initialSignature;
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
          ${String(s.source || 'LOCAL_SANDBOX_KEY')},
          ${Number(s.signedAt ?? now)}
        )
        ON CONFLICT (proposal_id, recovered_address) DO NOTHING
      `;
    }

    if (body.envelope) {
      const e = body.envelope;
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
          ${Number(e.timestamp ?? now)},
          ${String(e.plaintextPreview || '')}
        )
        ON CONFLICT (id) DO NOTHING
      `;
    }

    return NextResponse.json({ ok: true, persistence: true, id: proposalId });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
