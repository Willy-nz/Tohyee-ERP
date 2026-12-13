# Business UI review and continuation

Use this with [the design studies and Chrome review](business.md), [#161](https://github.com/Willy-nz/Tohyee-ERP/issues/161) and [#125](https://github.com/Willy-nz/Tohyee-ERP/issues/125). Continue from the latest main after #230 and #231. The original SVG studies show sample data and predate the neutral cash correction. The [editor captures](analytics-live-edit/) came from a running Chromium fixture.

## Prompt for the next design pass

> Review one frequent task in Accounting, CRM or Analytics. Start with the working screen in a populated test organisation. Record what the person needs to compare, where they act, and what forces them to scroll or lose their place. Capture the current screen. Preserve the top bar, the organisation colour, familiar illustrations, visible labels and the existing permissions. Keep figures aligned, keep the primary action easy to find and put occasional tools within reach. Give empty results a useful way back. Respect explicit series colours and financial status meanings. Keep farming out of scope. Test the same task in the revised screen, including keyboard use, narrow screens, zoom and both themes. Show the actual before and after at equal widths and state exactly what remains untested.

## Findings and implementation

- The original one-column menu concealed the overview. The new menu restores illustrations, groups the authorised links and recalculates its position on resize. See app-shell.tsx, business-menu.ts and business-icon.tsx in src/components.
- An accent-coloured balance gave red brands the appearance of an overdraft. Keep the neutral amount and the accent edge in home/home.module.css. Use the built-in profit chart and link colours as specific review cases for red and amber brands. Leave saved reports alone.
- Search, columns and saved views occupied extra lines. The shared document-list-controls component groups them. Check the desktop popover against sticky headers and the inline phone picker with the keyboard open.
- CRM now distinguishes a filtered empty board from a new one. Test populated stages, editing the search before submitting, long names, multiple currencies and locked deals. Inspect crm.tsx and crm-home.module.css.
- The Analytics editor previously pushed the report below the controls on phones. Review analytics-dashboards.tsx, its stylesheet and analytics/text-inspector.tsx. Test a crowded chart and long text with an actual phone keyboard, Save, Cancel and focus return. Confirm that clearing a failed gallery search returns focus to the field.

## Verification still worth doing

Check 390, 1024 and 1440 px with 200% zoom, a restricted role, blue and berry organisations in the same session, and printing. Compare the appearance of similar report icons at 28 px. The next deeper screens in #161 include bank reconciliation, CRM contact timelines and financial report drill-down. Record the specific interactions tested in each PR.

Run the focused tests with `npx vitest run tests/unit/{business-navigation,business-dashboard,home-presentation,brand-colour,document-search,document-toolbar,analytics-text-edit}.test.ts` in Bash. Run full CI on the resulting change.

## References consulted on 14 December 2026

- [OpenAI frontend prompt instructions](https://developers.openai.com/api/docs/guides/frontend-prompt) for scanning, stable layouts and repeated actions.
- [IBM Carbon data tables](https://carbondesignsystem.com/components/data-table/usage/) for control grouping and table density.
- [W3C disclosure navigation](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/examples/disclosure-navigation/) for focus, Tab, Escape and optional arrow interaction.
