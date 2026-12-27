# Module boundaries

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
- `private-mail`, `chat`, `signing`, `native`, `client`, `analytics`: a handful of files each. These are the ones to untangle.

## Layers

Every folder in `src/lib` is in one of six layers, listed in `scripts/module-layers.mjs`:
foundations, people and the server, the books' core, accounting, modules, and what goes
across everything (AI, search, demo data). A part may use its own layer and the ones before
it, never a later one.

- Something a lower part needs from a higher one is shared code in the wrong place (move it
  down), or the higher part's job (have it call the lower one, or pass in what's needed).
- What crossed when this was written is in `scripts/module-crossings.json`. That list only
  gets shorter: `node scripts/module-layers.mjs` shows it, and `--write` saves it after some
  are gone. `tests/unit/module-layers.test.ts` fails on a new one.
- Removing a member has to disconnect their farm and CRM mailboxes, which are higher parts. So
  `removeMember` and `cancelInvitation` take that as a required argument, and the route passes
  `disconnectMemberMailboxes` (`src/lib/farming/member-mailboxes.ts`). It won't compile without it.
- Backups ask `private-mail` which tables hold private mail and whose copies a restore holds.
  That stays: only the private mail code may touch its tables (`tests/unit/private-mail.test.ts`).
- Accepting or declining a quote still loads the CRM (to win its deal) and signing (to stop the
  customer's link). Both happen partway through one transaction, so they stay in `quotes/service.ts`
  rather than relying on every caller to remember them.
- Types don't count, as they're gone once Tohyee is built.

## Checks

The tests run as five parts side by side on each Node version, with lint, types and the
build beside them. The two checks `main` requires, "Checks (Node 22)" and "Checks (Node
24)", pass only when every part did. Every test still runs on every change: a change to
the books can break the farm side, so farm tests aren't skipped for it.
