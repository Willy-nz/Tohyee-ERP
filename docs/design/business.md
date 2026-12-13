# Business interface review

These are design studies with sample data. The drawings use the same SVG components as the app. They illustrate layout and colour choices and cannot establish browser behaviour. The examples show two organisations with different preferences. Compare the [default blue overview](accounting-home-blue.svg), [Sales](sales-menu-blue.svg), [CRM](crm-overview-blue.svg), [reports](analytics-reports-blue.svg) and [icons](business-icons-blue.svg) with the berry examples below. Switching modules in one organisation keeps the same accent.

| Area | 0.68.0 | Proposed |
| --- | --- | --- |
| [Sales](sales-menu.svg) | One tall column with nested headings and no pictures | Three columns at desktop width with related links together. Retain all authorised destinations. On phones use one vertical list under the active category. |
| [Financial overview](accounting-home.svg) | Tasks and journal share row heights with an unrelated chart | Independent stacks put recent activity directly below tasks. The single built-in profit series uses the organisation accent. |
| [Sales overview](crm-overview.svg) | Mixed illustrations, pill actions and minimal separation between follow-ups | Compact icons, quiet actions and dividers between tasks. Preserve amounts by currency. |
| [Reports](analytics-reports.svg) | Filters run into the gallery | Separate controls, covers and metadata. Retain report themes and the live editor beside the graph. |

## Shared conventions

Keep one top navigation bar. Pair the page icon with a serif heading between 1.65 and 2.1 rem. Use the existing sans serif for labels, actions and figures with tabular numerals. Leave statement and print conventions alone. Use 12–16 px gaps between cards and 18 px in the review panels. Reserve the accent for actions, selection and the primary balance. Status colours and saved chart series carry their own meanings.

[Business artwork](business-icons.svg) uses a transparent 32-unit grid with round 1.9-unit outlines and 2.25-unit details. Use the theme text and accent tokens, including in dark mode. Use 28 px in menus, 38–40 px on cards and headings. Keep the adjacent label and hide decorative SVGs from assistive technology. Prefer an existing illustration over an unrelated symbol.

## Verification before release

- Compare the current and proposed build in a browser at 390, 768, 1280 and 1440 px and at 200% zoom. Check the longest right-aligned menus, wrapping, focus return, Escape and phone scrolling.
- Switch organisations and system themes with the overview open. Confirm the built-in chart follows the accent and pinned reports keep their colours.
- Check restricted menus, long names, negative balances, multiple currencies, empty activity and report covers.
- Compare statement print output, CRM follow-ups and live Analytics editing before merging. This pass leaves deeper transaction, contact and report editor work open in #161.
