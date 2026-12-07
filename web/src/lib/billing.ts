export type PlanId = 'starter' | 'growth' | 'institutional';
export type BillingCycle = 'annual' | 'monthly';
export type PaymentToken = 'USDT0' | 'OKB';

export const TAPEVAULT_TREASURY_ADDRESS = (
  process.env.NEXT_PUBLIC_TREASURY_ADDRESS ||
  '0xC0d1AC70A3A32BceA4a124e65eb22eb5f0d0Adc2'
) as `0x${string}`;

// Transparent reference OKB conversion rate for on-chain native OKB settlements ($50 / OKB reference)
export const OKB_REFERENCE_USD = 50;

export interface PlanCatalogItem {
  id: PlanId;
  name: string;
  monthlyUsd: number;
  annualMonthlyUsd: number;
  wasUsd: number;
  defaultEpochCap: number;
  defaultThreshold: '2-of-5' | '3-of-5';
  entitlements: string[];
}

export const PLAN_CATALOG: Record<PlanId, PlanCatalogItem> = {
  starter: {
    id: 'starter',
    name: 'Starter DAO',
    monthlyUsd: 49,
    annualMonthlyUsd: 39,
    wasUsd: 79,
    defaultEpochCap: 60,
    defaultThreshold: '2-of-5',
    entitlements: [
      'Up to 2 X Layer Hardware Vaults',
      'CompositeTreasuryBIOS DELEGATECALL Kill-Switch',
      'Calldata Blind-Signing Firewall',
      'Shared DeWEB Integrity Mirror',
    ],
  },
  growth: {
    id: 'growth',
    name: 'Growth Treasury',
    monthlyUsd: 149,
    annualMonthlyUsd: 119,
    wasUsd: 199,
    defaultEpochCap: 140,
    defaultThreshold: '3-of-5',
    entitlements: [
      'Unlimited X Layer Vaults & Committees',
      'Custom Etched TAP-02 Policy Chip Studio',
      'Dedicated X Layer DeWEB Container',
      'Encrypted TapeSend Signer Coordination',
    ],
  },
  institutional: {
    id: 'institutional',
    name: 'Institutional Desk',
    monthlyUsd: 399,
    annualMonthlyUsd: 319,
    wasUsd: 599,
    defaultEpochCap: 220,
    defaultThreshold: '3-of-5',
    entitlements: [
      'Bespoke FabX TAP-02 Circuit Audits',
      'Dedicated RPC Failover & Incident SLA',
      'Autonomous OpenAPI 3.1 & MCP Verification',
      'Custom On-Chain Counterparty Compliance',
    ],
  },
};

export function getPlanCheckoutQuote(
  plan: PlanId,
  billing: BillingCycle,
  token: PaymentToken
): {
  usdTotal: number;
  usdMonthlyDisplay: string;
  tokenAmountDisplay: string;
  tokenAmountRaw: bigint;
  decimals: number;
} {
  const meta = PLAN_CATALOG[plan];
  const usdTotal = billing === 'annual' ? meta.annualMonthlyUsd * 12 : meta.monthlyUsd;
  const usdMonthlyDisplay = billing === 'annual' ? `$${meta.annualMonthlyUsd}/mo` : `$${meta.monthlyUsd}/mo`;

  if (token === 'USDT0') {
    const raw = BigInt(usdTotal) * 1_000_000n; // 6 decimals
    return {
      usdTotal,
      usdMonthlyDisplay,
      tokenAmountDisplay: `${usdTotal.toLocaleString()} USDT0`,
      tokenAmountRaw: raw,
      decimals: 6,
    };
  }

  // Native OKB (18 decimals), deterministic 4-decimal quote
  const okbUnits = usdTotal / OKB_REFERENCE_USD;
  const milliOkb = BigInt(Math.round(okbUnits * 10000));
  const rawWei = milliOkb * 10n ** 14n;
  return {
    usdTotal,
    usdMonthlyDisplay,
    tokenAmountDisplay: `${okbUnits.toFixed(4)} OKB`,
    tokenAmountRaw: rawWei,
    decimals: 18,
  };
}
