# Features: Farming: safety records

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Farm safety records** (Farm › Safety, FS1-FS12 in `docs/FARM-SAFETY.md`, tenant migration 0189, not yet reviewed by the owner): each farm's emergency details first (111, WorkSafe,
  address, entrance, assembly point, tap-to-call contacts, first aiders,
  equipment, a no-coverage plan; Print; a copy kept on the phone and shown
  with its age when Tohyee can't be reached), and hazards and no-go zones on
  the farm map (a point or a drawn zone, paddocks, how serious, what's done
  about it, review dates, reviewed and removed). Every record is kept as
  versions dated by the database, nothing can be changed or deleted, a
  mistake is corrected or withdrawn with why, and a hash chain shows changes
  made behind Tohyee's back (**Check the history**, **Compare with a copy**).
  The **WorkSafe pack** is a zip of everything in a date range with its full
  history and a checker that runs anywhere. Restricted incident and medical
  details are for owners, members an owner names, and their author. A
  record-keeping tool, not a compliance claim. Since FS13-FS20: **Report something** (hazard spotted, near miss, incident) on a
  phone, saved on the phone first and sent once; injury details kept apart
  and restricted; WorkSafe's notifiable-event questions prompting a person
  to tell WorkSafe (Tohyee never does) and recording when they did; photos
  with the camera's date and their hash; corrective actions through done
  and checked to a closed report, never closed by an AI or app. Since
  FS21-FS27 (tenant migration 0190): inductions (shared
  or per farm) read with the farm's hazards and emergency details, signed on
  your own login or recorded for someone, kept with the version and hazards
  shown, and "sign again" after a marked change or a new high or no-go
  hazard; On site now (sign in and out, missed sign-outs corrected); and a
  farm sign-in link with a QR code for visitors and contractors without a
  login. Since FS28-FS34: equipment (ours, hired or a
  contractor's, a fixed asset optional) with QR codes and versioned
  checklists; pre-start checks that keep the questions as asked; a failed
  critical check puts a machine out of use with an action until someone
  allowed releases it (only an owner or admin, in person, chooses who besides them may); a training register with expiry and the person
  confirming their own; and each farm's chemicals inventory with safety data
  sheets (a missing one needed; over five years old a prompt to get the
  current one when next supplied). Since FS35-FS38 (tenant migration 0191): a weekly PDF emailed off the farm through the
  organisation's own email, with the latest entry's number and hash, never
  injury details, recorded only when the mail server accepted it; each copy
  picks up after the last entry number a sent copy included, so nothing
  entered between copies is missed; its settings list each
  address, what's in it and left out, and that each address keeps its own
  copy. Since : a report or
  pre-start check saved offline shows the phone's time and when it reached
  Tohyee; screens say Tohyee sends no message and can't tell who has read a
  record; an open report reads "Reported, nothing done yet" or "Actions
  checked, to close"; and the history check, pack and copy say a matching
  hash isn't proof a record is true and doesn't make it privileged. Since
  FS39-FS44: in the farmer's workspace the
  Safety tab, hazards on the map and paddock card, Report a hazard / Near
  miss / Incident in Log, a Safety card on Today and Safety due on the farm
  calendar; farm staff report, check and sign on their assigned farms and
  never see injury or medical details. Since FS45-FS48 (the answers to the open questions; Claude): the five-year keeping period for notifiable-event records (s 57)
  on the report and in the pack, a link to WorkSafe's current guide and
  its site exceptions in the prompt, gate-link sign-offs labelled
  "self-declared, no login" (with the suggestion to invite regular
  contractors as Farm staff), and a short privacy notice on the gate page.
  Since FS49-FS51 (not yet reviewed by the owner): Safety is a small overview (emergency strip with Call
  111 and the address, **Report something**, **Check equipment**, **Sign in
  / induction**, **Needs doing** with links to each record, and **Browse
  safety** with counts) and focused screens with their own addresses and
  Back to Safety; a machine's QR code opens its check directly; reports in
  two short steps, kept in the tab while moving around; WorkSafe's
  questions as Yes / No with unanswered never taken as No; large check
  choices; and actions not on a report listed under Other actions.
