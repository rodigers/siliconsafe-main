import React from 'react';
import type { Metadata } from 'next';
import './tokens.css';
import './globals.css';
import { ThemeProvider } from '@/lib/theme-provider';
import { VaultProvider } from '@/lib/vault-store';
import { CommandPaletteAndToasts } from '@/components/CommandPalette';

export const metadata: Metadata = {
  title: 'SiliconSafe: Tape out your treasury',
  description:
    'Multisig custody on OKX X Layer where the spending policy is a pinned on-chain logic circuit. Blocks DELEGATECALL, caps outflow per epoch, verifies the signing page and keeps signer coordination encrypted.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Instrument+Sans:wght@400..700&family=JetBrains+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-dvh antialiased selection:bg-[var(--accent-soft)] selection:text-[var(--accent)]">
        <ThemeProvider>
          <VaultProvider>
            {children}
            <CommandPaletteAndToasts />
          </VaultProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
