import { NextResponse } from 'next/server';

export async function GET() {
  const spec = {
    openapi: '3.1.0',
    info: {
      title: 'TapeVault Autonomous AI Judge & Security Verification API',
      version: '1.0.0',
      description:
        'Live interactive challenge-response API enabling AI Judge Agents and security auditors to dynamically interrogate TapeVault TAP-02 silicon policy chips, disassemble calldata, fuzz hardware invariants, and verify live X Layer Mainnet (Chain ID 196) bit-exact parity.',
    },
    paths: {
      '/api/judge/manifest': {
        get: {
          operationId: 'getSiliconSafeManifest',
          summary: 'Fetch live X Layer Mainnet telemetry, compiled TAP-02 circuit hashes, and supported challenge modes.',
          responses: { '200': { description: 'Live protocol manifest' } },
        },
      },
      '/api/judge/challenge': {
        post: {
          operationId: 'executeVerificationChallenge',
          summary: 'Execute an unseen dynamic verification challenge on live TAP-02 netlists and X Layer RPC.',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['mode'],
                  properties: {
                    mode: {
                      type: 'string',
                      enum: [
                        'evaluate_bios',
                        'compile_custom_policy',
                        'audit_calldata',
                        'live_xlayer_parity',
                        'fuzz_invariants',
                      ],
                    },
                    isDelegateCall: { type: 'boolean' },
                    isWhitelisted: { type: 'boolean' },
                    txAmountTier: { type: 'integer', minimum: 0, maximum: 255 },
                    epochCapTier: { type: 'integer', minimum: 1, maximum: 255 },
                    signerMask: { type: 'integer', minimum: 0, maximum: 31 },
                    require3of5: { type: 'boolean' },
                    calldataHex: { type: 'string' },
                    operation: { type: 'integer', enum: [0, 1] },
                    processorIndex: { type: 'integer' },
                    circuitId: { type: 'integer' },
                    iterations: { type: 'integer', minimum: 10, maximum: 200 },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Deterministic circuit & cryptographic verification proof' },
          },
        },
      },
    },
  };

  return NextResponse.json(spec);
}
