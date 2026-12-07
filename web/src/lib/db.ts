import { neon, type NeonQueryFunction } from '@neondatabase/serverless';

let cachedSql: NeonQueryFunction<false, false> | null = null;
let schemaReadyPromise: Promise<void> | null = null;

export function hasDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL || process.env.POSTGRES_URL);
}

export function getSql(): NeonQueryFunction<false, false> {
  if (cachedSql) return cachedSql;
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) {
    throw new Error('DATABASE_URL is not configured on this server.');
  }
  cachedSql = neon(url);
  return cachedSql;
}

export async function ensureSchema(): Promise<void> {
  if (!hasDatabaseConfigured()) return;
  if (schemaReadyPromise) return schemaReadyPromise;

  schemaReadyPromise = (async () => {
    const sql = getSql();
    await sql`
      CREATE TABLE IF NOT EXISTS tv_vaults (
        address TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        plan TEXT NOT NULL DEFAULT 'growth',
        billing TEXT NOT NULL DEFAULT 'annual',
        mode TEXT NOT NULL DEFAULT 'mainnet',
        owner_address TEXT,
        processor_address TEXT,
        circuit_id INTEGER DEFAULT 1,
        netlist_hash TEXT,
        created_at BIGINT NOT NULL
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS tv_proposals (
        id SERIAL PRIMARY KEY,
        vault_address TEXT NOT NULL,
        kind TEXT NOT NULL DEFAULT 'tx',
        nonce INTEGER NOT NULL,
        title TEXT NOT NULL,
        target TEXT NOT NULL,
        target_label TEXT NOT NULL,
        token TEXT NOT NULL DEFAULT 'USDT0',
        amount_display TEXT NOT NULL DEFAULT '0',
        amount_tier INTEGER NOT NULL DEFAULT 0,
        operation INTEGER NOT NULL DEFAULT 0,
        calldata_hex TEXT NOT NULL DEFAULT '0x',
        wl_allowed BOOLEAN DEFAULT TRUE,
        status TEXT NOT NULL DEFAULT 'PENDING',
        tx_digest TEXT NOT NULL,
        on_chain_tx_hash TEXT,
        created_at BIGINT NOT NULL
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS tv_proposal_signatures (
        id SERIAL PRIMARY KEY,
        proposal_id INTEGER NOT NULL REFERENCES tv_proposals(id) ON DELETE CASCADE,
        signer_label TEXT NOT NULL,
        signer_address TEXT NOT NULL,
        signature_hex TEXT NOT NULL,
        recovered_address TEXT NOT NULL,
        source TEXT NOT NULL,
        signed_at BIGINT NOT NULL,
        UNIQUE(proposal_id, recovered_address)
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS tv_whitelist_entries (
        vault_address TEXT NOT NULL,
        address TEXT NOT NULL,
        label TEXT NOT NULL,
        added_at BIGINT NOT NULL,
        PRIMARY KEY (vault_address, address)
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS tv_tapesend_envelopes (
        id TEXT PRIMARY KEY,
        vault_address TEXT NOT NULL,
        sender_address TEXT NOT NULL,
        sender_label TEXT NOT NULL,
        recipient_address TEXT NOT NULL,
        recipient_endpoint TEXT NOT NULL,
        proposal_ref TEXT NOT NULL,
        ephemeral_pub_hex TEXT NOT NULL,
        nonce_hex TEXT NOT NULL,
        ciphertext_hex TEXT NOT NULL,
        payload_hex TEXT NOT NULL,
        deweb_hub_digest TEXT NOT NULL,
        timestamp BIGINT NOT NULL,
        plaintext_preview TEXT NOT NULL
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS tv_subscriptions (
        id SERIAL PRIMARY KEY,
        vault_address TEXT,
        payer_address TEXT NOT NULL,
        plan TEXT NOT NULL,
        billing TEXT NOT NULL,
        token TEXT NOT NULL,
        amount_human TEXT NOT NULL,
        amount_raw TEXT NOT NULL,
        tx_hash TEXT UNIQUE NOT NULL,
        verified_on_chain BOOLEAN NOT NULL DEFAULT TRUE,
        block_number BIGINT,
        created_at BIGINT NOT NULL
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS tv_organizations (
        id SERIAL PRIMARY KEY,
        org_name TEXT NOT NULL,
        contact_email TEXT NOT NULL,
        org_type TEXT NOT NULL,
        wallet_address TEXT,
        plan TEXT NOT NULL DEFAULT 'growth',
        billing TEXT NOT NULL DEFAULT 'monthly',
        created_at BIGINT NOT NULL
      )
    `;
  })().catch((err) => {
    schemaReadyPromise = null;
    throw err;
  });

  return schemaReadyPromise;
}
