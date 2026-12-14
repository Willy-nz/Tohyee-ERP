# Business interface review

These are design studies with sample data. The drawings use the same SVG components as the app. They illustrate layout and colour choices and cannot establish browser behaviour. The examples show two organisations with different preferences. Compare the [default blue overview](accounting-home-blue.svg), [Sales](sales-menu-blue.svg), [CRM](crm-overview-blue.svg), [reports](analytics-reports-blue.svg) and [icons](business-icons-blue.svg) with the berry examples below. Switching modules in one organisation keeps the same accent.

| Area | 0.68.0 | Proposed |
| --- | --- | --- |
| [Sales](sales-menu.svg) | One tall column with nested headings and no pictures | Three columns at desktop width with related links together. Retain all authorised destinations. On phones use one vertical list under the active category. |
| [Financial overview](accounting-home.svg) | Tasks and journal share row heights with an unrelated chart | Independent stacks put recent activity directly below tasks. The single built-in profit series uses the organisation accent. |
| [Sales overview](crm-overview.svg) | Mixed illustrations, pill actions and minimal separation between follow-ups | Compact icons, quiet actions and dividers between tasks. Preserve amounts by currency. |
| [Reports](analytics-reports.svg) | Filters run into the gallery | Separate controls, covers and metadata. Retain report themes and the live editor beside the graph. |

## Shared conventions

Keep one top navigation bar. Pair the page icon with a serif heading at 1.75 rem. Use the existing sans serif for labels, actions and figures with tabular numerals. Leave statement and print conventions alone. Use 12–16 px gaps between cards and 18 px in the review panels. Reserve the accent for actions, selection and the edge of the cash tile. Keep balances neutral. Status colours and saved chart series carry their own meanings.

[Business artwork](business-icons.svg) uses a transparent 32-unit grid with round 1.9-unit outlines and 2.25-unit details. Use the theme text and accent tokens, including in dark mode. Use 28 px in menus, 38–40 px on cards and headings. Keep the adjacent label and hide decorative SVGs from assistive technology. Prefer an existing illustration over an unrelated symbol.

## Verification before release

- Compare the current and proposed build in a browser at 390, 768, 1280 and 1440 px and at 200% zoom. Check the longest right-aligned menus, wrapping, focus return, Escape and phone scrolling.
- Switch organisations and system themes with the overview open. Confirm the built-in chart follows the accent and pinned reports keep their colours.
- Check restricted menus, long names, negative balances, multiple currencies, empty activity and report covers.
- Compare statement print output, CRM follow-ups and live Analytics editing before merging. This pass leaves deeper transaction, contact and report editor work open in #161.

## Browser review, 14 Dec 2026

Run in Chrome against a made-up organisation with a year of books, at 1440, 1024 and 390 px, light and dark, with the default blue, a berry (#a3195b) and a red (#c8102e) accent. Looked at: the overview, the Sales, Purchases, Reports and Accounting menus, Invoices, the CRM overview and pipeline (both empty), the report gallery, organisation settings and the farm's Home.

Corrected in this branch:

- **The cash balance took the accent colour.** With a red, amber or green brand that reads as a status (red looked overdrawn). It stays in the text colour; the accent bar on the tile is kept.
- **Two headings stacked** in menus whose links all sit under sub-headings ("Ledger" over "Ledger", "Assets" over "Fixed assets", "Financial statements" over "Statements"). The column heading is hidden there and still names the group for screen readers.
- **Tile pictures on a phone** landed between the label and the figure. They're hidden in the phone layout of the small tiles.
- **Tile pictures were added to tiles the farm's Home shares.** They now show only in the business look.

Still open, for the owner to decide:

- **Profit bars use the accent.** With a red brand every month looks like a loss. Options: keep the built-in chart in the default chart colour, or keep the accent and refuse accents close to the status colours.
- **Links use the accent too**, so a red brand makes every link look like an error. Same choice.
- **Livestock links keep the farm pictures** beside the new line icons in the Accounting menu (farm menus were out of scope).
- **Some pictures repeat or don't fit**: Fixed assets and Depreciation are a car; Late fees reads as "not allowed"; Balance sheet and Changes in equity share one, as do the three cash links in Reports.
- **The left column of the overview** ends well above the right one, leaving a blank area when there's little activity.
- **At 1024 px the top menus collapse to the phone menu**, so the three-column Sales menu is only seen from about 1100 px up. This was the same before this change.

Not looked at: keyboard and focus order, 200% zoom, print, restricted roles, several currencies, CRM with data, the live Analytics editor.

## Browser review of 0.71.0, 14 Dec 2026

Run in Chrome against the same made-up organisation, at 1440, 1024 and 390 px, light and dark, with the berry accent (#a3195b). The cel look was applied to Home and the top bar but not to list pages, and several parts disagreed with each other. Changed in 0.72.0:

- **The greeting name** was drawn with a text outline. On a heavy variable font that also outlines the joins inside each letter (a line through every W, A and M). It is one solid accent colour now.
- **List pages** (tables, fields, search, tabs) take the panel outline and hard shadow. A table inside a card keeps a thin border, so frames don't nest.
- **The top bar tint** is made by raising lightness and keeping saturation. Mixing with white greyed deep brands (berry became dusty pink). Search is framed again and New takes the brand colour.
- **Dark mode** has its own bar: the brand colour darkened until white labels pass 7:1. Panel outlines are a mid grey rather than pure white, and the cut shadow is black.
- **Main buttons** were a fixed red (#c42138), which reads as "delete" and ignored the brand. They use the accent.
- **Headings**: Home panel headings match card headings (heavy, sentence case; capitals would break terms such as myIR). Menu column and section headings share one style.
- **The date chip** uses the bar tint instead of a fixed yellow.
- **Home layout**: Bank accounts runs full width under the two columns, and the shorter column's last panel grows so both end level.
- **Phone tiles**: the rule hiding tile pictures lost to the illustrated icon's inline display. It has `!important` now.
- **CRM Home** uses the greeting heading before any sales data exists, and so do the loading and error states of both Homes.

Not looked at: keyboard and focus order, 200% zoom, print, restricted roles, several currencies, CRM with data, the live Analytics editor, and every form page (fields changed everywhere in the business apps; only Invoices, the AI page and organisation settings were looked at).

[Continuation prompt, review findings and test plan](business-handoff.md)
