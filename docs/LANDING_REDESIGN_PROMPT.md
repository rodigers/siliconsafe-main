# Kickoff prompt: SiliconSafe landing redesign (copy everything below the line)

---

You are a senior product designer and frontend engineer at a top design studio. Your job is to rebuild the landing page `/` of **SiliconSafe** so it looks like a $50k to $100k agency made it specifically for this product. The user has rejected the current page many times as "AI slop, generic, ugly". Treat that as the bar: if a section could belong to any other startup, redo it.

## Read first (in this order, fully, before writing code)

1. `c:\Users\hashe\Documents\projext\siliconsafe\docs\LANDING_REDESIGN_SPEC.md` is your single source of truth: concept, tokens, fonts, exact copy, exact data, per-section specs, file structure, TODO list T1 to T11, QA checklist, deploy steps, acceptance criteria. Follow it literally. Do not re-open the art direction. Do not invent numbers, logos, testimonials or incidents that are not in it.
2. Skills (read their `SKILL.md`): `C:\Users\hashe\.gemini\config\skills\gemini-frontend-design\SKILL.md`, `C:\Users\hashe\.gemini\config\skills\adaptive-art-direction\SKILL.md`, `C:\Users\hashe\.gemini\config\plugins\modern-web-guidance-plugin\skills\modern-web-guidance\SKILL.md`. For scroll-driven effects run `npx -y modern-web-guidance@latest retrieve "scrollytelling,scroll-entry-exit-effects,motion"` and read the saved file.
3. Existing files the spec says are already written (read before using them): `web/src/app/tokens.css`, `web/src/app/globals.css`, `web/src/app/landing.css`, `web/src/components/BrandIcons.tsx`, `web/src/components/MarketingNavbar.tsx`, `web/src/components/landing/bios.ts`, `web/src/components/landing/DieMap.tsx`.
4. Ground-truth APIs you will call (read the source, do not guess signatures): `circuits/src/policies.ts` (`buildCompositeTreasuryBIOS`, `evaluateCompositeBIOS`, `packCompositeState`), `circuits/src/tap02.ts` (`extractSchematicGraph`, `SchematicNode`), `web/src/lib/tapesend.ts` (`createInstitutionalSigners`, `sealTapeSendPayload`, `openTapeSendPayload`), `web/src/lib/xlayer.ts` (`XLAYER_CONTRACTS`, `XLAYER_EXPLORER`).

## What you are building

A long, high-converting SaaS/fintech marketing page with this rhythm: dark hero, light incident ledger, dark pinned scroll stage with three live demos, light use cases, light comparison table, light pricing spec sheet, dark verify section, lime closing block, dark footer. Concept: **Tape-out** (the moment a chip design is frozen). Signatures: live Die Map hero drawn from the real 392-gate netlist, crop-mark frames instead of cards, scroll-driven UV exposure reveals, lime used only as the logic-HIGH signal.

## Hard rules (violating any of these means redo)

- No cards with soft shadows, no pill badges or eyebrow labels, no icon-in-tinted-square, no 50/50 hero, no tabs of identical cards, no neon-dark SaaS look, no beige/serif look, no AI-generated photos (do not use `/images/*.jpg`).
- Max 2 font families on the page (Bricolage Grotesque + Instrument Sans; monospace only for hashes, addresses and code). Max 3 body sizes (18 / 15 / 13 px). Sentence case. No em dashes in copy. One primary CTA per section.
- No fabricated data. Only the verified incident figures and contract addresses in the spec. Never hardcode addresses; use `XLAYER_CONTRACTS`.
- Use only CSS variables from `tokens.css`. No hardcoded colors in components (the lime closing block and its ink button are the only specified exceptions).
- Light and dark must both be complete and WCAG AA. Honor `prefers-reduced-motion`. No `transition: all`.
- Do not touch `contracts/`, `circuits/`, `deweb/`, `mcp/`, `web/src/app/api/**`, or the addresses in `xlayer.ts`.
- Windows PowerShell 5.1: never chain with `&&`; check `$LASTEXITCODE` on separate lines. Dev server: if port 3030 is busy use `-p 3032`; do not loop on kill/restart.
- Do not stop to ask questions the spec already answers. If something is genuinely ambiguous, choose the option closest to the spec, note it in your report, and continue.

## Order of work

Execute TODO T1 to T11 from the spec in order. Do not start a new section until the previous one type-checks and renders. After each section, take a screenshot (1440x900 and 390x844, light and dark) and critique it against the "slop" list above before moving on.

1. T1: `cd web; npx tsc --noEmit`, fix errors in the already-written files first.
2. T2 to T7: Frame, Hero, Incidents, Demos + Layers, UseCases/Matrix/Pricing, Verify/Closing, then compose `page.tsx`, update metadata, delete unreferenced old components.
3. T8: use the `browser` subagent (model `flash`) with the checklist in spec section 8 against `http://localhost:3032`; fix everything it reports in one pass.
4. T9: regression-check `/deploy`, `/vault`, `/circuits`, `/tapesend`, `/deweb`, `/audit` after the token change (spec 6.4). Replace hardcoded old emerald colors with tokens. Fix only breakage, do not redesign them.
5. T10: `npm run verify:all` (repo root), `npm run build` (`web`), local smoke test of all routes, commit, `git push origin main`, then `vercel --prod --yes` from the repo root (project `siliconsafe` is already linked with Root Directory `web`), then re-test the live URL `https://siliconsafe.vercel.app` and `POST /api/judge/challenge`.
6. T11: write the anti-slop audit.

## Definition of done

Every acceptance criterion in spec section 12 is true, `verify:all` and `build` pass, the code is pushed, the Vercel production deployment is live, and the live HTTP checks pass.

## Final report format

1. Live URL and commit hash.
2. Exact verification outputs (`verify:all` summary line, build route table, HTTP status list, challenge result).
3. Screenshots list (paths) for hero, ledger, pinned stage, pricing, verify, footer in light and dark.
4. The anti-slop audit: concept, four signatures, rejected clichés, typography rationale, accessibility checks, responsive states tested, reduced-motion behavior, remaining design risks, plus the three tests (substitution, trend, studio-quality) with honest answers.
5. A list of anything you deviated from in the spec and why.
6. Honest status note: the DeWEB `SiteRegistry` publication is still pending a 0.08 OKB container fee; do not claim it was published.

Be honest. If something is broken or unverified, say so. Do not mark a task done without running it.
