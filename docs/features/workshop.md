# Features: Workshop

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Workshop** (WK1-WK16, tenant migration 0329, issue #181): a module
  for made-to-order work, at Sales › Projects and jobs › Workshop. Every
  order line the shop connection holds becomes a job (a piece to make, or
  a kit; a piece uses its order's kit), and jobs can be added by hand.
  Each job shows its stages with their days: invoiced, paid, kit sent,
  impression received, sent to casting, casting received, polished and
  finished, sent to plating, plating received, sent to the client. Most
  are worked out from the invoice, its payment, the shop's shipments and
  the batches; a person records the impression arriving and the
  polishing. Pieces go away for casting or plating in batches with a
  drafted note, and come back right or to redo, with a weight in grams.
  Photos and notes go on each job. It opens on a **dashboard** (open,
  late, to redo, waiting on customers, away, finished each week, what
  needs a look), with a **board** of stage columns whose cards are
  dragged (or moved from a menu) to do what the stage means, a list and a
  panel for one job (WKB1-WKB8). A shop that keeps each order's status as
  a tag is followed: a tag that means a stage moves the order's jobs on,
  and a kit sold on its own finishes when it's sent (WKS1-WKS6, tenant
  migration 0332). Cards are sorted most pressing first, in colour
  (WKB9); each job gets a **due day** from the usual turnaround an admin
  sets (weeks from the impression arriving, more when plated; working
  days to send a kit) unless one is promised on the job, and a job can be
  a **rush**, marked on the job or by a tag on its order (WKD1-WKD6,
  tenant migration 0333). Workshop has its own top-bar menu, and the
  board is crossed from a strip of stages along its top (WKB10, WKB11).
  A piece can be **made again** from anywhere, with its earlier goes
  kept; a stage can be on a **day nobody knows**; and a job that isn't an
  order says what it's for (WKR1-WKR6, tenant migration 0335). Jobs are
  made from **every line the shop has on an order** (a line added by an
  edit, an order from before sales were held), a product can be a piece
  with its kit in the one line, a wrongly sent line is flagged, and a
  hand-added job can be tied back to its order (WKL1-WKL5, tenant
  migration 0336). Each batch has a **printable note** with a numbered
  row and photo for each piece, a due-back day, and an **estimate** from
  the usual rates until its bill arrives, with what's still to pay
  (WKN1-WKN5, WKE1-WKE3, tenant migration 0337). Extras on a piece
  (stones, stamps, engravings) are in the estimate, a batch can be marked
  as having nothing more to pay, the note's photo can be chosen, and a
  job can be tied to an order whose lines the shop won't give (WKL6-WKL7,
  WKN6, WKE4-WKE5, tenant migration 0338). A piece **sent to the
  client** has a casting or plating nobody recorded back marked back, on
  the latest day it can have been (date unknown), so it no longer shows
  as away; undoing "sent" puts it away again, and a person who knows the
  day can record it. An **invoice** shows each line's workshop job and
  the stage it has reached, linked to the job (WKF1-WKF4, WKI1-WKI2,
  tenant migration 0342).
  **Costing** (WKC1-WKC12, tenant
  migration 0330): once an admin chooses a work in progress account and a
  cost of sales account, bill lines coded to work in progress are put on
  a batch (by weight within a metal, or evenly per piece) or on one job;
  each job's cost moves to cost of sales the day the piece is sent, and
  back if it turns out not to be. The Costs tab lists work in progress by
  job and ties it to the ledger. AI tools:
  `list_workshop_jobs`, `get_workshop_job`, `get_workshop_job_photo`,
  `list_workshop_products`, `list_workshop_batches`,
  `get_workshop_batch`, `draft_workshop_batch_note`, `add_workshop_job`,
  `change_workshop_job`, `record_workshop_stage`,
  `set_workshop_product_kind`, `send_workshop_batch`,
  `receive_workshop_batch`, and `undo_workshop_stage`,
  `remove_workshop_job`, `remove_workshop_batch` (after a preview); for
  costing `list_workshop_cost_lines`, `list_workshop_cost_splits`,
  `workshop_work_in_progress`, `split_workshop_bill_line` and
  `remove_workshop_cost_split` (after a preview); and `workshop_summary`,
  `move_workshop_job`, `list_workshop_status_tags`,
  `set_workshop_status_tag`.
