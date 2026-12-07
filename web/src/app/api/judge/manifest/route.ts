import { NextResponse } from 'next/server';
import { getAllPolicyCircuits } from '@circuits/index';
import { DEWEB_MANIFEST_SHA256 } from '@/lib/vault-store';
import { XLAYER_CONTRACTS, fetchLiveXLayerTelemetry } from '@/lib/xlayer';

export const dynamic = 'force-dynamic';

export async function GET() {
  const telemetry = await fetchLiveXLayerTelemetry();
  const circuits = getAllPolicyCircuits().map((c) => ({
    name: c.name,
    slug: c.slug,
    nIn: c.nIn,
    nOut: c.nOut,
    nState: c.nState,
    gateCount: c.gateCount,
    nandCount: c.nandCount,
    latchCount: c.latchCount,
    byteLength: c.netlist.length,
    sha256: c.netlistSha256,
  }));

  return NextResponse.json({
    protocol: 'TapeVault',
    engine: 'SiliconSafe TAP-02 Protocol',
    hackathon: 'X Layer TapeOut Accelerate',
    timestamp: new Date().toISOString(),
    liveXLayerMainnet: {
      chainId: 196,
      rpcHealthy: telemetry.rpcHealthy,
      blockNumber: telemetry.blockNumber,
      cpuCount: telemetry.cpuCount,
      gasPriceGwei: telemetry.gasPriceGwei,
      contracts: {
        ...XLAYER_CONTRACTS,
        biosCircuitId: XLAYER_CONTRACTS.biosCircuitId.toString(),
      },
    },
    dewebBundle: {
      mirrorUrl: '/deweb-mirror.html',
      sha256: DEWEB_MANIFEST_SHA256,
      externalDependencies: 0,
      sstore2Chunks: 1,
    },
    compiledCircuits: circuits,
    aiJudgeInterfaces: {
      openApiSpec: '/api/openapi.json',
      llmsTxt: '/llms.txt',
      auditUiConsole: '/audit',
      interactiveChallengeEndpoint: {
        method: 'POST',
        url: '/api/judge/challenge',
        supportedModes: [
          'evaluate_bios',
          'compile_custom_policy',
          'audit_calldata',
          'live_xlayer_parity',
          'fuzz_invariants',
        ],
      },
      mcpServer: 'node --experimental-strip-types mcp/server.mjs (JSON-RPC 2.0 stdio)',
    },
  });
}
