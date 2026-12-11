# Module boundaries: the books and the farm side

Tohyee is one repository and one app. Inside it, the farm side is kept apart from the
books so a change to accounting can be made and checked without reading farm code.

## The rule

- **The farm side builds on the books.** Code under `src/lib/farming`, `livestock`,
  `effluent`, `spreading`, `virtual-fencing`, `farm-apps`, `safety`, `security-cameras`,
  `camera-postbox` and `weather` may import anything it needs from the rest of `src/lib`.
- **The books don't build on the farm side.** Code elsewhere in `src/lib` doesn't import
  from those folders. When the books need something to happen on the farm side, the farm
  side calls the books, or the caller passes in what's needed.

ESLint checks this (`eslint.config.mjs`). The files that crossed the line when the rule
was written are listed there as `FARM_CROSSINGS`. That list only gets shorter.

## What still crosses, and why

- `src/lib/ai/*` farm tool files and `src/lib/demo/build/*`: these are lists of what each
  module offers (AI tools, demo data). They stay until each module registers its own.
- `private-mail`, `chat`, `reports`, `records`, `signing`, `native`, `client`,
  `ai-workspace`, `analytics`: a handful of files each. These are the ones to untangle.

## Checks

The tests run as five parts side by side on each Node version, with lint, types and the
build beside them. The two checks `main` requires, "Checks (Node 22)" and "Checks (Node
24)", pass only when every part did. Every test still runs on every change: a change to
the books can break the farm side, so farm tests aren't skipped for it.
