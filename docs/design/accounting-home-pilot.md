# Accounting home — visual pilot for review

**Status:** Design experiment / PR review, not an approved system-wide redesign.
**Scope:** Business Accounting Home only (`/operations` and `/operations?view=business` when Farming is enabled). **Farm Home remains untouched.**

## Design intent

Tohyee's previous redesigns were interpreted as “modern ERP” — blue buttons, generic cards and cold grey surfaces. This pilot aims for a deliberately different *composition*:

1. Editorial welcome area with warm green/stone palette and a serif headline; it is **not a new global colour theme**.
2. A practical “Your next steps” panel anchored in real API summary counts, with familiar existing links.
3. Visually tiered financial snapshot: stronger cash-in-bank card, other existing KPI tiles, a separate attention panel, profit chart, then ledger/activity and bank status.
4. High-density operational information remains available; no invented metrics, fake charts or placeholder balances.
5. **Top navigation is intentionally preserved**, based on owner preference (like Xero).
6. Farming UI is intentionally out of scope; CRM and Analytics follow after explicit visual approval.
7. Organisation-specific brand-colour customization is a **later** implementation stage under issue #161; this PR does not claim to implement it.

## Code touched

- `src/components/home/home.tsx`: new AccountingWelcome component with the existing HomeSummary's reconciliation and overdue counts, and short section heading; no server API or financial calculations changed.
- `src/components/home/home.module.css`: reorganised styling for the accounting landing page only, light/dark handling, mobile responsive layout and reduced-motion support.

## Review with Claude

Please critique the **actual visual result**, not just the diff:

- [ ] Compare before vs after at ~1440px, 1024px, 768px and 390px widths.
- [ ] Check light mode, dark mode (system and user-forced), keyboard navigation and visible focus.
- [ ] Assess whether the page is genuinely more distinctive, warm and clear or still feels like a template.
- [ ] Check every original card and action is still present, especially Customise, cash, receivables, bills, GST, approvals, profit, bank health, recent activity and extra analytics tiles.
- [ ] Check data-richness and currency figures in long currencies and negative numbers.
- [ ] Verify Farm Home is not visually changed.
- [ ] Check the view with 0/very many overdue or bank items.
- [ ] Run ESLint/typecheck and browser screenshot comparisons. This branch has **not** been locally built/tested by the assistant.
- [ ] Do not merge without owner approval of screenshots.

## Known trade-offs

- The introductory panel uses fixed accessible green tones for the design exploration; per-organisation branding tokens and controls still need to be designed and implemented separately.
- Uses Georgia as a reliable system serif to avoid bundling another webfont; revisit typography after visual review.
- This deliberately avoids a global sidebar redesign, general CSS token change, or alterations to accounting data and calculation code.

**Decision point:** If the owner and reviewer prefer this composition, use it as the visual-language baseline for CRM and Analytics, tailoring each module's workflows instead of copying cards wholesale.

## Second design iteration — 5 December 2026

After reviewing the four creator-dashboard screenshots again, the owner requested **Option B: a stronger visual revision**.

V2 changes:
- Compact editorial header rather than an oversized green hero panel.
- Existing configurable *real data* KPIs in varied, softly tinted financial cards; values still come from Tohyee.
- Dedicated pastel **Quick links** and **Needs attention** panels placed side by side, with distinct layouts.
- The profit chart gets its own wide reporting panel; activity and bank lists remain below.
- Familiar top navigation and Farming layout still untouched.

The visual concept created for the owner is **illustrative, not a live browser screenshot**: its sample balances, chart trend, name, company and scenic art do not represent Tohyee data or what this PR implements. The implementation intentionally keeps the existing financial and permission logic.

### Reviewer emphasis for V2
- Ensure the home page is not too tall on a 1366×768 laptop (first useful information should be visible without multiple scrolls).
- Look at two organisations with different card configurations and one with farming enabled but business home selected.
- Verify dark/system themes, pinned analytics tiles, data density and contrast.
- Consider simplifying duplicate CSS created during concept iterations before merge.
- Compare the actual browser rendering with the design reference; **do not approve based on generated visual concept alone**.
