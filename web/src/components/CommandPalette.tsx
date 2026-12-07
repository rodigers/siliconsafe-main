'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Search,
  Vault,
  Cpu,
  Radio,
  ShieldCheck,
  Terminal,
  FileJson,
  Lock,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
} from 'lucide-react';
import { useVault } from '@/lib/vault-store';

export function CommandPaletteAndToasts() {
  const router = useRouter();
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    toasts,
    connectWallet,
    tripEmergencyFreeze,
    refreshTelemetry,
  } = useVault();
  const [query, setQuery] = useState('');

  const items = useMemo(
    () => [
      {
        id: 'deploy',
        group: 'Onboarding',
        label: 'Deploy New Institutional Vault (3-Step Wizard)',
        hint: '/deploy',
        icon: ShieldCheck,
        action: () => router.push('/deploy'),
      },
      {
        id: 'vault',
        group: 'Workspaces',
        label: 'Open Vault Terminal',
        hint: '/vault',
        icon: Vault,
        action: () => router.push('/vault'),
      },
      {
        id: 'circuits',
        group: 'Workspaces',
        label: 'Silicon Policy Studio & Live Netlist Inspector',
        hint: '/circuits',
        icon: Cpu,
        action: () => router.push('/circuits'),
      },
      {
        id: 'audit',
        group: 'Verification',
        label: 'AI Judge & Live Cryptographic Challenge Console',
        hint: '/audit',
        icon: Terminal,
        action: () => router.push('/audit'),
      },
      {
        id: 'tapesend',
        group: 'Workspaces',
        label: 'TapeSend X25519 Encrypted Signer Bus',
        hint: '/tapesend',
        icon: Radio,
        action: () => router.push('/tapesend'),
      },
      {
        id: 'deweb',
        group: 'Workspaces',
        label: 'DeWEB Zero-CDN Mirror & SHA-256 Verifier',
        hint: '/deweb',
        icon: ShieldCheck,
        action: () => router.push('/deweb'),
      },
      {
        id: 'openapi',
        group: 'Machine Specs',
        label: 'View OpenAPI 3.1 Specification (AI Agent Schema)',
        hint: '/api/openapi.json',
        icon: FileJson,
        action: () => window.open('/api/openapi.json', '_blank'),
      },
      {
        id: 'connect',
        group: 'Quick Actions',
        label: 'Connect X Layer Wallet (Chain ID 196)',
        hint: 'EIP-1193',
        icon: CheckCircle2,
        action: () => connectWallet(),
      },
      {
        id: 'freeze',
        group: 'Quick Actions',
        label: 'Trip Emergency Hardware Freeze LATCH',
        hint: 'Bit 8 = 1',
        icon: Lock,
        action: () => tripEmergencyFreeze(),
      },
      {
        id: 'rpc',
        group: 'Quick Actions',
        label: 'Refresh Live X Layer Mainnet Telemetry',
        hint: 'rpc.xlayer.tech',
        icon: ArrowRight,
        action: () => refreshTelemetry(),
      },
    ],
    [connectWallet, refreshTelemetry, router, tripEmergencyFreeze]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) => i.label.toLowerCase().includes(q) || i.hint.toLowerCase().includes(q)
    );
  }, [items, query]);

  return (
    <>
      {/* Command Palette Modal */}
      <AnimatePresence>
        {commandPaletteOpen && (
          <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[12vh] px-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              onClick={() => setCommandPaletteOpen(false)}
              className="fixed inset-0 bg-[#111827]/35 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: -8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: -8 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-full max-w-xl rounded-2xl bg-white border border-[#E5E7EB] shadow-2xl overflow-hidden"
            >
              <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#EAECEF]">
                <Search className="w-4 h-4 text-[#6B7280]" />
                <input
                  autoFocus
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Jump to workspace, run AI Judge challenge, or trigger vault action..."
                  className="flex-1 text-sm text-[#111827] placeholder:text-[#9CA3AF] bg-transparent outline-none"
                />
                <kbd className="px-2 py-0.5 text-[10px] font-mono rounded-md bg-[#F3F5F8] text-[#6B7280] border border-[#E5E7EB]">
                  ESC
                </kbd>
              </div>

              <div className="max-h-80 overflow-y-auto p-2 space-y-0.5">
                {filtered.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#6B7280]">No matching commands</div>
                ) : (
                  filtered.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setCommandPaletteOpen(false);
                          setQuery('');
                          item.action();
                        }}
                        className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-[#F3F5F8] transition-colors cursor-pointer group"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-[#F6F8FA] border border-[#EAECEF] flex items-center justify-center text-[#4B5563] group-hover:text-[#0D6E52] group-hover:border-[#A7F3D0]">
                            <Icon className="w-4 h-4" />
                          </div>
                          <span className="text-sm font-medium text-[#111827] truncate">
                            {item.label}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-[#6B7280] shrink-0">
                          {item.hint}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Subtle Enterprise Toast Stack */}
      <div className="fixed bottom-5 right-5 z-[90] flex flex-col gap-2 pointer-events-none max-w-sm">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30, mass: 0.7 }}
              layout
              className={`pointer-events-auto px-4 py-3 rounded-2xl border shadow-[0_18px_40px_-16px_rgba(10,13,20,0.45)] backdrop-blur-md text-xs font-medium flex items-center gap-2.5 ${
                t.tone === 'error'
                  ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                  : t.tone === 'success'
                    ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                    : 'bg-[#111827] border-[#1F2937] text-white'
              }`}
            >
              {t.tone === 'error' ? (
                <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[#0D6E52] shrink-0" />
              )}
              <span className="leading-snug">{t.message}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}
