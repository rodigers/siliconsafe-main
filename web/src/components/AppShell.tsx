'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Vault,
  Cpu,
  Radio,
  ShieldCheck,
  Terminal,
  Rocket,
  ArrowLeft,
  Menu,
  Moon,
  Search,
  Sun,
  Wallet,
  X,
  LogOut,
} from 'lucide-react';
import { useVault } from '@/lib/vault-store';
import { useTheme } from '@/lib/theme-provider';
import { SiliconSafeBrand } from './MarketingNavbar';

const NAV_GROUPS = [
  {
    label: 'Workspace',
    items: [
      { href: '/deploy', label: 'Deploy Vault', icon: Rocket },
      { href: '/vault', label: 'Vault Terminal', icon: Vault },
      { href: '/circuits', label: 'Policy Studio', icon: Cpu },
    ],
  },
  {
    label: 'Security & Audit',
    items: [
      { href: '/tapesend', label: 'TapeSend E2E', icon: Radio },
      { href: '/deweb', label: 'DeWEB Integrity', icon: ShieldCheck },
      { href: '/audit', label: 'Audit & API', icon: Terminal },
    ],
  },
];

export function AppShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const {
    executionMode,
    setExecutionMode,
    telemetry,
    walletAddress,
    connectWallet,
    disconnectWallet,
    realOkbBalance,
    domTampered,
    vaultFrozen,
    setCommandPaletteOpen,
  } = useVault();
  const { theme, toggleTheme } = useTheme();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const healthy = !domTampered && !vaultFrozen;

  const SidebarInner = (
    <div className="flex flex-col h-full justify-between">
      {/* Top: Brand + Search + Grouped Nav */}
      <div>
        <div className="h-16 px-5 flex items-center justify-between border-b border-[var(--border-subtle)]">
          <Link href="/" aria-label="SiliconSafe home">
            <SiliconSafeBrand />
          </Link>
        </div>

        <div className="p-4 space-y-6">
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            className="w-full h-9 px-3 rounded-[12px] bg-[var(--surface-inset)]/80 border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-[13px] text-[var(--ink-muted)] flex items-center justify-between cursor-pointer transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
              Quick jump...
            </span>
            <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--border-subtle)] text-[var(--ink-muted)]">
              ⌘K
            </kbd>
          </button>

          <nav className="space-y-5" aria-label="Dashboard navigation">
            {NAV_GROUPS.map((group) => (
              <div key={group.label}>
                <p className="px-3 mb-2 text-[11px] font-medium text-[var(--ink-muted)]">
                  {group.label}
                </p>
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const active = pathname === item.href;
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileNavOpen(false)}
                        className={`flex items-center gap-2.5 px-3 h-9 rounded-[12px] text-[13.5px] font-medium transition-colors ${
                          active
                            ? 'bg-[var(--ink)] text-[var(--bg)]'
                            : 'text-[var(--ink-secondary)] hover:bg-[var(--surface-inset)] hover:text-[var(--ink)]'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            active ? 'text-[var(--signal)]' : 'text-[var(--ink-muted)]'
                          }`}
                          aria-hidden="true"
                        />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>
      </div>

      {/* Bottom: Compact live telemetry + Back to landing */}
      <div className="p-4 border-t border-[var(--border-subtle)] space-y-3">
        <div className="px-3 py-2.5 rounded-[14px] bg-[var(--surface-inset)]/70 border border-[var(--border-subtle)] space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[12px]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink)]">
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full"
                style={{ background: healthy ? '#22c55e' : 'var(--danger)' }}
              />
              {domTampered ? 'DOM Tampered' : vaultFrozen ? 'LATCH Frozen' : 'X Layer Live'}
            </span>
            <span className="font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
              {telemetry.blockNumber ? `#${telemetry.blockNumber.toLocaleString()}` : 'Syncing'}
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[var(--ink-muted)] font-mono">
            <span>TapeOut CPUs</span>
            <span>{telemetry.cpuCount ?? '—'}</span>
          </div>
        </div>

        <Link
          href="/"
          className="flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to overview
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--ink)] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 bg-[var(--surface)] border-r border-[var(--border-subtle)] sticky top-0 h-dvh">
        {SidebarInner}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-68 max-w-[85vw] bg-[var(--surface)] h-full border-r border-[var(--border-subtle)] z-10">
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-inset)]"
              aria-label="Close navigation"
            >
              <X className="w-4 h-4" />
            </button>
            {SidebarInner}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Slim Unified Top Utility Bar */}
        <header className="sticky top-0 z-30 h-16 bg-[var(--surface)]/90 backdrop-blur-md border-b border-[var(--border-subtle)] px-5 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden h-9 w-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] inline-flex items-center justify-center shrink-0"
              aria-label="Open sidebar"
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="text-[13px] font-medium text-[var(--ink-muted)] truncate hidden sm:inline">
              SiliconSafe Console
            </span>
            <span className="text-[var(--border-strong)] hidden sm:inline">/</span>
            <span className="text-[13.5px] font-semibold text-[var(--ink)] truncate">
              {title}
            </span>
          </div>

          {/* Right Global Controls: Mode + Wallet + Theme */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden md:inline-flex p-0.5 rounded-[12px] bg-[var(--surface-inset)] border border-[var(--border-subtle)] text-[12px] font-medium">
              <button
                type="button"
                onClick={() => setExecutionMode('mainnet')}
                className={`h-8 px-3 rounded-[7px] transition-colors cursor-pointer whitespace-nowrap ${
                  executionMode === 'mainnet'
                    ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                Live X Layer
              </button>
              <button
                type="button"
                onClick={() => setExecutionMode('sandbox')}
                className={`h-8 px-3 rounded-[7px] transition-colors cursor-pointer whitespace-nowrap ${
                  executionMode === 'sandbox'
                    ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                Sandbox
              </button>
            </div>

            {walletAddress ? (
              <div className="inline-flex items-center gap-2 h-9 pl-3 pr-2 rounded-[12px] bg-[var(--surface-inset)] border border-[var(--border-subtle)] text-[12.5px]">
                <span className="font-mono font-semibold text-[var(--ink)]">
                  {walletAddress.slice(0, 6)}...{walletAddress.slice(-4)}
                </span>
                <span className="hidden sm:inline text-[var(--ink-muted)] font-mono tabular-nums">
                  {realOkbBalance ?? '—'} OKB
                </span>
                <button
                  type="button"
                  onClick={disconnectWallet}
                  className="p-1 rounded hover:bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                  aria-label="Disconnect wallet"
                  title="Disconnect wallet"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={connectWallet}
                className="btn-primary h-9 px-3.5 rounded-[12px] text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Connect Wallet</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              className="h-9 w-9 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--surface)] hover:bg-[var(--surface-inset)] inline-flex items-center justify-center cursor-pointer transition-colors"
              aria-label="Toggle Light/Dark theme"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-[var(--signal)]" />
              ) : (
                <Moon className="w-4 h-4 text-[var(--ink-secondary)]" />
              )}
            </button>
          </div>
        </header>

        {/* Main Content Canvas */}
        <main className="flex-1 px-5 sm:px-8 py-8">
          <div className="max-w-6xl mx-auto">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-7 mb-7 border-b border-[var(--border-subtle)]">
              <div>
                <h1 className="font-display text-2xl sm:text-[28px] font-bold text-[var(--ink)] tracking-[-0.03em] leading-tight">
                  {title}
                </h1>
                <p className="text-[14px] text-[var(--ink-muted)] mt-1.5 max-w-[60ch]">
                  {subtitle}
                </p>
              </div>
              {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
            </div>

            <div key={pathname} className="panel-in">
              {children}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
