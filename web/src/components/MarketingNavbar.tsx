'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Menu, Moon, Sun, X } from 'lucide-react';
import { useTheme } from '@/lib/theme-provider';
import { SiliconSafeMark } from '@/components/BrandIcons';

export function SiliconSafeBrand() {
  return (
    <span className="inline-flex items-center gap-2.5 text-[var(--ink)]">
      <SiliconSafeMark size={30} />
      <span className="font-display font-extrabold text-[21px] tracking-[-0.04em] leading-none">
        TapeVault
      </span>
    </span>
  );
}

const LINKS = [
  { href: '#incidents', label: 'Incidents' },
  { href: '#layers', label: 'How it works' },
  { href: '#use-cases', label: 'Use cases' },
  { href: '#pricing', label: 'Pricing' },
  { href: '#verify', label: 'Verify' },
];

/**
 * The hero bleeds to y=0. While the page is at the top the bar borrows the dark stage palette
 * and has no surface; once scrolled it becomes a frosted bar in the active theme.
 */
export function MarketingNavbar() {
  const { theme, toggleTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const overHero = !scrolled && !open;

  return (
    <header className="fixed top-0 left-0 right-0 z-50" style={{ background: 'transparent' }}>
      <div
        data-theme={overHero ? 'dark' : undefined}
        className={scrolled || open ? 'frosted-nav-inner' : 'border-b border-transparent'}
        style={overHero ? { color: 'var(--ink)' } : undefined}
      >
        <div className="max-w-[1240px] mx-auto px-5 sm:px-8 h-[72px] flex items-center justify-between gap-6">
          <Link href="/" className="shrink-0" aria-label="TapeVault home">
            <SiliconSafeBrand />
          </Link>

          <nav className="hidden lg:flex items-center gap-1" aria-label="Sections">
            {LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="px-3.5 py-2 text-[15px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-colors"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="hidden lg:flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="h-10 w-10 inline-flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink)] transition-colors cursor-pointer"
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
            </button>
            <Link
              href="/deploy"
              className="btn-primary h-10 pl-4 pr-3 rounded-[8px] text-[15px] font-semibold inline-flex items-center gap-1.5"
              style={overHero ? { background: 'var(--signal)', color: 'var(--signal-ink)' } : undefined}
            >
              Launch app
              <ArrowUpRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="flex lg:hidden items-center gap-1">
            <button
              type="button"
              onClick={toggleTheme}
              className="h-11 w-11 inline-flex items-center justify-center text-[var(--ink)] cursor-pointer"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
            </button>
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="h-11 w-11 inline-flex items-center justify-center text-[var(--ink)] cursor-pointer"
              aria-label={open ? 'Close menu' : 'Open menu'}
              aria-expanded={open}
            >
              {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {open && (
          <nav className="lg:hidden border-t border-[var(--border-subtle)] px-5 py-3" aria-label="Sections">
            {LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="block py-3 text-[17px] font-medium text-[var(--ink)] border-b border-[var(--border-subtle)] last:border-b-0"
              >
                {item.label}
              </a>
            ))}
            <Link
              href="/deploy"
              className="btn-primary mt-3 mb-2 h-12 rounded-[8px] text-[15px] font-semibold flex items-center justify-center gap-1.5"
            >
              Launch app
              <ArrowUpRight className="w-4 h-4" />
            </Link>
          </nav>
        )}
      </div>
    </header>
  );
}
