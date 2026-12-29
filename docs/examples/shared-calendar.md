# Worked examples: Shared calendar

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

## The shared calendar and its screens (SC1-SC10; built by Claude 24 Dec 2026: one calendar for family and business that everyone in the organisation sees, and that the home screen changes too, is the owner's; the details follow common practice, not yet reviewed)

Nothing here posts to the ledger.

- **SC1 One calendar, everyone sees it.** The owner adds "Swimming" (Family)
  on 5 January 2027, 3:30 to 4 pm, and "Market stall" (business). A viewer
  sees both. A viewer can't add or change; bookkeepers and up can. Farm staff
  and report viewers don't see it. Sending the same new event twice (a retry)
  adds it once.
- **SC2 Several days.** A trip from 30 December to 8 January shows on every
  day of it, including in a view that starts on 4 January. The last day can't
  be before the first, an end time needs a start time, and a new first day
  keeps the length.
- **SC3 Repeats.** Every week, 2 weeks, 4 weeks, month or year, with an end if
  wanted. Monthly from 31 January falls on 28 February, 31 March and 30 April.
  Yearly from 29 February falls on the 28th in other years. A change is to
  every date.
- **SC4 Removing.** "Bins" every week from 2 March: removing just 9 March
  leaves 2 and 16 March. Removing it all keeps the row, marked removed.
- **SC5 Workshop due days** show while Workshop is on, worked out from the open
  jobs each time. They're changed in Workshop, not here.
- **SC6 Two people at once.** The owner and the kitchen screen both open
  "Pick up milk". The owner saves "Pick up bread". The screen's save is
  refused: "Someone changed this event since you opened it."
- **SC7 A screen's key** is made by a bookkeeper or higher, shown once, and kept
  only as a hash. It works only on `/api/screens`, as the person who made it,
  look only or look and change. History says `calendar screen "Kitchen"`. A
  signed-in browser's cookie doesn't work there.
- **SC8 What a screen is sent.** Events, how many jobs are due each day, and
  counts (orders to send; jobs open, due today, late, away and finished this
  week; kits out). Never a customer or money, or a job's own words (SC10 says
  what it does get).
- **SC9 When a key stops:** at once when it's stopped, when its person leaves
  the organisation, or when their password or two-step sign-in is reset. If
  their role drops to viewer it can still look but not change.
- **SC10 Workshop on a screen** (the owner's, 29 Dec 2026: a summary in the
  kitchen, look only; jobs are moved in Tohyee). How many open jobs wait at
  each stage, and the 8 most pressing, in the board's order: what it is, what
  it's waiting on, its due day and how pressing it is. An order's job says the
  shop's product name, "Paw pendant - Sterling silver". A job typed in as
  "Necklace for Mrs Private", or whose words have its customer's name in them,
  says only "Piece" (and its metal). No order numbers, names, notes, photos or
  money.
