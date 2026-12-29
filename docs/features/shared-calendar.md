# Features: Shared calendar

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Shared calendar** (Sales and Workshop menus; SC1-SC10, tenant migration
  0345, core migration 0037, not yet reviewed): one calendar everyone in the
  organisation sees, with a Family or business label, events of several days,
  repeats, and Workshop due days worked out from the jobs. **Screens** makes a
  key for a screen on a wall, which reads and changes this same calendar over
  `/api/screens/v1` and gets a few counts and a Workshop summary (SC10), never
  customers or money. Not yet:
  AI tools for it, and a link for phone calendar apps.
