# Helping with Tohyee

Thanks for wanting to help. Tohyee is free, self-hosted accounting from New
Zealand, with farm records, a CRM and analytics. Any of these helps:

- **Ask or answer a question** in [Discussions](https://github.com/Willy-nz/Tohyee-ERP/discussions).

- **Tell us something's wrong.** Open a [bug report](https://github.com/Willy-nz/Tohyee-ERP/issues/new?template=bug.yml).
  If it could expose data or let someone past a permission, don't post it:
  follow [SECURITY.md](SECURITY.md) instead.
- **Ask for something.** Talk it over in [Ideas](https://github.com/Willy-nz/Tohyee-ERP/discussions/categories/ideas), or open an [idea](https://github.com/Willy-nz/Tohyee-ERP/issues/new?template=idea.yml) when it's clear.
  Say what you're trying to get done, not only the button you want.
- **Check a worked example.** Every accounting rule is written out with
  numbers, one file per area: [docs/ACCOUNTING-EXAMPLES.md](docs/ACCOUNTING-EXAMPLES.md) is the index.
  Ones marked "following common practice, not yet reviewed" haven't been
  checked by an accountant yet. If you're one, say whether an example
  matches New Zealand law and practice in
  [Checking the worked examples](https://github.com/Willy-nz/Tohyee-ERP/discussions/categories/checking-the-worked-examples).
- **Try it on a real farm, shop or club** and say what didn't fit.
- **Send a change** as a pull request.

## Sending a change

1. Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and
   [docs/STYLE-GUIDE.md](docs/STYLE-GUIDE.md). Coding agents also read
   [.github/copilot-instructions.md](.github/copilot-instructions.md).
2. Accounting behaviour needs a worked example in its area's file in
   `docs/examples/` and a test before it's built. Add what's built to its
   area's file in `docs/features/`. The index pages
   ([examples](docs/ACCOUNTING-EXAMPLES.md), [features](docs/FEATURES.md))
   say which file has which area.
3. Money and quantities use `src/lib/money/decimal.ts`, never floats.
4. One PostgreSQL database per organisation: don't change that.
5. Write in plain words, in Tohyee's own way. Don't copy other products'
   text, screens or help pages, and don't name them as the model.
6. Run these and make sure they all pass:

   ```sh
   npm run lint
   npm run typecheck
   npm test
   npm run build
   ```

   Integration tests need PostgreSQL: set `TEST_DATABASE_URL`.

Keep a pull request to one change, and say in it what you checked and what
you didn't.

By sending a change you agree it's released under the
[GNU AGPL v3](LICENSE), like the rest of Tohyee.

## Being decent

See the [code of conduct](CODE_OF_CONDUCT.md).
