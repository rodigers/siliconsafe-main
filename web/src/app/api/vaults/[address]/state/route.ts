import { NextResponse } from 'next/server';
import { ensureSchema, getSql, hasDatabaseConfigured } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: Request,
  context: { params: Promise<{ address: string }> }
) {
  const { address } = await context.params;
  const vaultAddr = address.toLowerCase();

  if (!hasDatabaseConfigured()) {
    return NextResponse.json({
      ok: true,
      persistence: false,
      vault: null,
      proposals: [],
      whitelist: [],
      envelopes: [],
      subscription: null,
    });
  }

  try {
    await ensureSchema();
    const sql = getSql();

    const [vaultRows, propRows, sigRows, wlRows, envRows, subRows] = await Promise.all([
      sql`SELECT * FROM tv_vaults WHERE address = ${vaultAddr} LIMIT 1`,
      sql`SELECT * FROM tv_proposals WHERE vault_address = ${vaultAddr} ORDER BY created_at DESC LIMIT 50`,
      sql`
        SELECT s.* FROM tv_proposal_signatures s
        INNER JOIN tv_proposals p ON p.id = s.proposal_id
        WHERE p.vault_address = ${vaultAddr}
        ORDER BY s.signed_at ASC
      `,
      sql`SELECT * FROM tv_whitelist_entries WHERE vault_address = ${vaultAddr} ORDER BY added_at ASC`,
      sql`SELECT * FROM tv_tapesend_envelopes WHERE vault_address = ${vaultAddr} ORDER BY timestamp DESC LIMIT 50`,
      sql`
        SELECT * FROM tv_subscriptions
        WHERE vault_address = ${vaultAddr} AND verified_on_chain = TRUE
        ORDER BY created_at DESC LIMIT 1
      `,
    ]);

    const sigsByProp = new Map<number, Array<Record<string, unknown>>>();
    for (const s of sigRows) {
      const pid = Number(s.proposal_id);
      const list = sigsByProp.get(pid) ?? [];
      list.push({
        signerLabel: s.signer_label,
        signerAddress: s.signer_address,
        signatureHex: s.signature_hex,
        recoveredAddress: s.recovered_address,
        source: s.source,
        signedAt: Number(s.signed_at),
      });
      sigsByProp.set(pid, list);
    }

    const proposals = propRows.map((p) => ({
      id: Number(p.id),
      kind: (p.kind as 'tx' | 'whitelist' | 'reset') || 'tx',
      nonce: Number(p.nonce),
      title: String(p.title),
      target: String(p.target),
      targetLabel: String(p.target_label),
      token: String(p.token),
      amountDisplay: String(p.amount_display),
      amountTier: Number(p.amount_tier),
      operation: Number(p.operation) as 0 | 1,
      calldataHex: String(p.calldata_hex),
      wlAllowed: p.wl_allowed !== false,
      status: String(p.status) as 'PENDING' | 'EXECUTED' | 'BLOCKED',
      createdAt: Number(p.created_at),
      txDigest: String(p.tx_digest),
      onChainTxHash: p.on_chain_tx_hash ? String(p.on_chain_tx_hash) : undefined,
      signatures: sigsByProp.get(Number(p.id)) ?? [],
    }));

    const whitelist = wlRows.map((w) => ({
      label: String(w.label),
      address: String(w.address),
    }));

    const envelopes = envRows.map((e) => ({
      id: String(e.id),
      senderAddress: String(e.sender_address),
      senderLabel: String(e.sender_label),
      recipientAddress: String(e.recipient_address),
      recipientEndpoint: String(e.recipient_endpoint),
      proposalRef: String(e.proposal_ref),
      ephemeralPubHex: String(e.ephemeral_pub_hex),
      nonceHex: String(e.nonce_hex),
      ciphertextHex: String(e.ciphertext_hex),
      payloadHex: String(e.payload_hex),
      deWebHubDigest: String(e.deweb_hub_digest),
      timestamp: Number(e.timestamp),
      plaintextPreview: String(e.plaintext_preview),
    }));

    const sub = subRows[0]
      ? {
          plan: String(subRows[0].plan),
          billing: String(subRows[0].billing),
          token: String(subRows[0].token),
          amountHuman: String(subRows[0].amount_human),
          txHash: String(subRows[0].tx_hash),
          payerAddress: String(subRows[0].payer_address),
          createdAt: Number(subRows[0].created_at),
        }
      : null;

    return NextResponse.json({
      ok: true,
      persistence: true,
      vault: vaultRows[0] ?? null,
      proposals,
      whitelist,
      envelopes,
      subscription: sub,
    });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
