import './landing.css';
import { MarketingNavbar } from '@/components/MarketingNavbar';
import { Hero } from '@/components/landing/Hero';
import { Incidents } from '@/components/landing/Incidents';
import { Layers } from '@/components/landing/Layers';
import { UseCases } from '@/components/landing/UseCases';
import { Matrix } from '@/components/landing/Matrix';
import { Pricing } from '@/components/landing/Pricing';
import { Verify } from '@/components/landing/Verify';
import { Closing } from '@/components/landing/Closing';

export default function HomePage() {
  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--ink)]">
      <MarketingNavbar />
      <main>
        <Hero />
        <Incidents />
        <Layers />
        <UseCases />
        <Matrix />
        <Pricing />
        <Verify />
        <Closing />
      </main>
    </div>
  );
}
