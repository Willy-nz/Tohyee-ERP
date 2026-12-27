# Worked examples: Server: updates, backups and remote access

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

## Update now in Tohyee (UPD1-UPD6; 22 Nov 2026; asked for by the owner, the details are Claude's, not yet reviewed)

Tested in `tests/unit/remote-update.test.ts`, and on Windows in
`installer/windows/test-install.ps1`. A Windows server runs v1.0.0 and
v1.1.0 is out.

- **UPD1 From any device.** A server admin opens Update Tohyee from their
  menu (on a phone, say) and presses Update now to v1.1.0. This is the one
  server setting that works away from the server computer: the rest stay
  there. Other people get "Only a server admin can update Tohyee."
- **UPD2 Backed up first.** It does what the server app's Install does: checks
  GitHub that v1.1.0 is still the latest and has a Windows installer, then
  backs up every organisation and the server's own database. Only then does
  it leave a request for the updater, and the server's audit trail records
  who asked, from which version to which.
- **UPD3 Nothing half done.** If a backup fails, or a newer version has come
  out since the page was opened, it stops with why and nothing is installed.
- **UPD4 One at a time.** While a request is waiting (up to 10 minutes),
  asking again says it's on its way. After that the page says the updater
  may not be running, and it can be asked again.
- **UPD5 Only where it can work.** Tohyee runs as a limited Windows account
  that can't install anything, so the installing is done by the Tohyee
  updater, a scheduled task Windows runs as SYSTEM, set up by the installer
  from this version on. Within a minute it finds the request and trusts only
  the version number in it: it installs it only if it's newer than what's
  installed and is GitHub's latest release, and only if the download matches
  GitHub's SHA-256. On Docker or Linux servers the page says to update them
  the way they were installed.
- **UPD6 How it went.** The page shows what the updater last said
  (downloading, installing, skipped or failed, with why) and looks again every
  15 seconds while it works. Tohyee is away for a few minutes while it
  installs; when it's back on v1.1.0 the page says so. If it's still on
  v1.0.0 20 minutes after installing started, the page says the update didn't
  finish and names the installer's log.

## Update now and Windows updates that fail (UPD7-UPD13; 25 Nov 2026; following common practice, not yet reviewed)

Tested in `tests/unit/remote-update.test.ts` (UPD7-UPD9) and on Windows in
`installer/windows/test-install.ps1` (UPD7, UPD10, UPD11). UPD12 and UPD13
aren't tested by a machine yet: they need a restart, or a new version that
fails to start. A Windows server runs v1.0.0 and v1.1.0 is out. Nothing here
changes the books: an update never touches the data, and everything is
backed up before Update now starts.

- **UPD7 Done means done.** A server admin presses Update now to v1.1.0, and
  it installs. When Tohyee is back on v1.1.0 the page says "Updated to
  v1.1.0", and when v1.2.0 comes out the Update now button works again.
  (Before, the page kept treating the finished install as still going, and
  the button stayed greyed out for every later release.) The installer now
  writes the last word itself ("installed"); for a server whose installer
  didn't, the page goes by the version Tohyee is running.
- **UPD8 An install that didn't finish.** The updater said "installing
  v1.1.0" at 8:30, and Tohyee started again at 8:36 still on v1.0.0. The
  page says the update didn't finish, that the data is safe, and to try
  again (or run the installer on the server computer and read its log). The
  same after 20 minutes of "installing" with no answer, or 45 minutes of
  "downloading" (the updater's time limit).
- **UPD9 One at a time, and never stuck.** While a download or install is
  going, Update now waits and a second request is refused. Once it has
  finished, failed, been skipped or taken too long, it can be asked for
  again. Only one TohyeeSetup can run at a time on the computer.
- **UPD10 Can't stop, changes nothing.** Before copying anything, setup turns
  off Windows' "restart if it stops" for both services and stops them from
  starting by themselves, then stops Tohyee and waits until it really has
  stopped. Anything Tohyee left running from its folder (a tunnel, a backup
  in progress) is stopped; PostgreSQL is only ever asked to shut down
  cleanly, and waited for, never forced. If something can't be stopped or
  the old program can't be moved aside (a file held open, say), setup stops
  there with exit code 7: what it moved goes back, the services are set
  back and started, and the page says "Tohyee couldn't be stopped for the
  update to v1.1.0, so nothing was changed and v1.0.0 is still running".
  A folder that's only in use as some program's current folder isn't a
  reason to stop: the server app's Install starts setup in the app's own
  folder, so setup itself "stands" there. Windows won't rename that folder,
  so what's in it is moved aside instead and the folder stays, empty, for
  the new files (and the same when the old version is put back, UPD11).
- **UPD11 Fails before it starts, the old version comes back.** The old
  program isn't deleted any more: it's moved into a "previous" folder. If
  copying the new one fails, or setting up its services fails, before
  v1.1.0 has started, the new files are removed, v1.0.0 is moved back,
  Windows' list of programs says v1.0.0 again, and v1.0.0 is started. The
  page says "v1.1.0 couldn't be installed, so v1.0.0 was put back and is
  running". Setup's exit code is 20.
- **UPD12 The point of no return.** Once v1.1.0 has started, it may already
  have upgraded the organisations' databases, which v1.0.0 can't open. So a
  problem after that (it doesn't answer within 10 minutes, say) isn't
  undone: the page says v1.1.0 was started but setup didn't finish, not to
  put the old version back by hand, where the backups are, and to run
  TohyeeSetup-1.1.0.exe again (kept in Tohyee's update-download folder) or
  send setup.log to whoever helps. Setup's exit code is 21. When v1.1.0
  answers, the previous folder is removed.
- **UPD13 A restart in the middle.** If the computer restarts while the
  files are being copied, neither service starts by itself. When Windows
  starts, a scheduled task ("Tohyee update recovery", run as SYSTEM from
  Tohyee's data folder, which only Administrators can change) sees the
  unfinished update, puts v1.0.0 back and starts it, as in UPD11. From this
  version on; an update from 0.45.0 doesn't have it yet.

## Signed updates (UPD14-UPD19; 26 Nov 2026; asked for by the owner, the details following common practice, not yet reviewed)

Tested on Windows in `installer/windows/test-release-signature.ps1` (with
Windows PowerShell 5.1 and PowerShell 7, and the server app's own check),
run again by `installer/windows/test-install.ps1` on the installed copies,
and in `tests/unit/release-signing.test.ts` and
`tests/unit/server-update-checker.test.ts`. The keys in the tests are
throwaway keys made during the test. A Windows server runs v1.1.0 and
v1.2.0 is out. Nothing here changes the books.

- **UPD14 A signed update installs.** The release build signs
  TohyeeSetup-1.2.0.exe with the owner's private key (a GitHub secret) and
  puts TohyeeSetup-1.2.0.exe.sig beside it. v1.1.0 was installed with
  `release-keys.txt` listing the owner's public key. Update now (and the
  server app's Install) download both, check the SHA-256, then the
  signature, and install. The page says "Its SHA-256 and signature are
  right".
- **UPD15 A changed installer is refused.** If even one byte of the
  installer differs from what was signed, or the .sig names
  TohyeeSetup-1.1.0.exe (an older signed installer under a newer name), or
  it was signed by a key v1.1.0 doesn't list, nothing is run. The download
  is deleted and the page says why, ending "Nothing was changed". v1.1.0
  keeps running.
- **UPD16 An unsigned release is refused.** If v1.2.0 has no .sig (the
  signing key wasn't set up when it was built), a server that lists a key
  says "Release v1.2.0 isn't signed, and this Tohyee only installs signed
  updates" before downloading anything. The release notes also say the
  installer isn't signed. Someone at the server computer can still run the
  installer by hand.
- **UPD17 A server from before signing.** A server installed before signing
  existed has no public key. Its old updater doesn't look for a .sig at
  all, and a newer one with an empty `release-keys.txt` checks only the
  SHA-256 and says the update "wasn't checked for a signature, because this
  Tohyee was installed before releases were signed". It isn't refused, so
  the first signed version installs; that version brings the public key,
  and from then on every update must be signed.
- **UPD18 Replacing the key.** `release-keys.txt` can list more than one
  key, and an update signed by any of them is accepted. To move to a new
  key: add the new public key on a new line and make a release still signed
  with the old key (servers trust it and pick up the new key); then put the
  new private key in the secret and remove the old line. If the private key
  is lost before that, servers that trust only it refuse every later
  update: install the new version by hand on each server computer once,
  which brings the new key list. If the key is stolen, do the same with a
  new key straight away.
- **UPD19 The Android app updates in place.** Every release APK is signed
  with one permanent key from the secrets, and the release build stops if
  the certificate differs from the previous release's APK, so a phone can
  install v1.2.0 over v1.1.0 and keep its address and saved work. With no
  key set up, the release has only the test build (its own throwaway key,
  installed as "Tohyee (test)"), and the release notes say it can't be
  installed over an earlier version: uninstall that first, which loses
  what it saved on the phone.

## How many backups are kept, and leaving mail out of them (BKL1-BKL4; built by Claude 6 Dec 2026 at the owner's request, the details following common practice, not yet reviewed)

Backups are whole copies, so a big organisation's backups take a lot of
room: each of 26 files is as big as the organisation. Two settings on
Server › Backups (and `backups set`) make them take less.

- **BKL1 How many are kept.** Unless a server admin chooses otherwise:
  the newest backup of each of the last 14 days that have one, and the
  first of each of the last 12 months. Days can be 3 to 90 and months 0
  to 60. At least 3 days, so a mistake found a day or two later can still
  be put back. Set to 7 days and 3 months, the folder settles at up to 10
  files per organisation.
- **BKL2 When the old ones go.** Nothing is deleted when the setting is
  saved. After the next backup has been made and checked, the ones the
  new setting no longer keeps are deleted. With backups on 1 Sep, 1 Oct,
  1 Nov and 1, 2, 3, 4 (twice) and 5 Dec, keeping 3 days and 0 months
  leaves 3 Dec, the later one of 4 Dec, and 5 Dec; keeping 3 days and 2
  months leaves those and 1 Nov and 1 Dec.
- **BKL3 Leaving mail out.** Off unless a server admin turns it on. A
  member's private copy of their own mail (My mail) is a copy of what
  Gmail or Outlook still holds, and is by far the biggest thing in an
  organisation that uses it. With mail left out, a backup holds no emails
  and no attachments, nor the two lists that point at attachments (what
  was filed from mail, and what's waiting to be filed). It keeps the
  mailbox connection, the copy's settings and key, and the filing rules.
  An organisation with a 300 KB attachment makes a backup about 300 KB
  smaller. The file says it was made without mail, and the Backups page
  shows "(without mail)" beside it. The live organisation isn't touched:
  only what goes into the backup. Backups made before the switch keep
  their mail until they age out (BKL1). The server's own backup has no
  mail in it either way.
- **BKL4 Restoring a backup made without mail.** It restores like any
  other. My mail is empty and copies again from Gmail or Outlook at its
  next sync, back as far as the member's read-back setting. What that
  loses, and the switch says so before it's turned on: an email deleted
  at the provider since it was copied (the copy alone had it), the list
  of what was filed from mail, and what was waiting to be filed, so a
  filing rule may offer an attachment again that was filed before.
  Anything already filed into the books from mail (a bill, a soil test, a
  report on a record) is an ordinary record and is in every backup.

- **BKL5 Deleting one backup file** (7 Dec 2026, at the owner's request:
  the disk filled and the update's own backup had no room). On the
  Backups page, and in the server app, a server admin can delete a backup
  file to make room. It asks once more first and can't be undone; who
  deleted which file is in the audit trail. The newest backup that can be
  read of each database can't be deleted: there has to be something to
  restore from. A file that can't be read can always go. Only files in
  the backup folder, and not while a backup or check is running.

Tests: `tests/unit/backup-schedule.test.ts`,
`tests/integration/backup-limits.test.ts`. Not tested: the mail copying
again from a real provider after a restore (the sync adds any email it
doesn't have, which its own tests cover). Not built: a size cap on the
folder, and leaving mail out for one organisation but not another.

## Backup server at a second place (BKS; built by Claude from 27 Nov 2026 to the owner's plan in issue #11, following common practice, not yet reviewed)

No accounting: nothing here posts. The plan is two Tohyee servers, a main
one everyone uses and a backup one at a second place that keeps a copy
from the main's backups and can be switched to by a person. Up to an hour
of work may be lost (the owner's choice). It's built in stages; these
examples are added as each stage is.

**Stage 1a: hourly backups on the main.** Tested in
`tests/unit/backup-schedule.test.ts`.

- **BKS1 What's kept.** Automatic backups are every night (as before) or
  every hour. With hourly, the keep rules are the same 14 days and 12
  months, **plus the newest 24 backups**, so a mistake found in the
  afternoon can be put back from that morning and a backup server always
  finds the last hour's copy. Harbour Club is backed up at ten past every
  hour on 5, 6 and 7 October. After the 23:10 backup on the 7th its folder
  holds 27 files: all 24 of the 7th, the last of the 5th and of the 6th
  (23:10 each), and the month's first (5 October 00:10). At 10:10 on the
  7th the 24 reach back to 11:10 on the 6th; 10:10 on the 6th has gone.
  Nightly keeps what it always did. The 24 is Claude's figure, not the
  owner's: more is safer and takes more room in the folder.
- **BKS2 When one is due.** With hourly, each database is backed up once in
  each clock hour, at any time of day: at 10:05 with none yet, both the
  server's own database and Harbour Club are due; after good backups at
  10:06 and 10:20 (one made by hand counts) nothing is due until 11:00. A
  try that failed at 10:06 waits for 11:00, not five minutes, and a backup
  still running isn't started twice. The first failure of a day is emailed
  to server admins, as before.
- **BKS3 Worth a look.** With hourly backups, a database whose last good
  backup is more than 3 hours old shows as old (36 hours with nightly).

**Stage 1b: backup server mode and pairing.** Tested in
`tests/unit/backup-server-rules.test.ts` and
`tests/integration/backup-server-mode.test.ts`. Keeping the copy up to
date and switching over come in later stages.

- **BKS4 Pairing.** Every Tohyee is a main server until a server admin, on
  the server computer, makes it a backup server: Server › Backup server, or
  `backup-server pair`. They give the folder the main's backups arrive in
  on this computer (a synced folder) and the main's recovery kit (its code,
  or its file and passphrase). It's refused unless this server has **no
  organisations** (its copies will replace what's here: "A backup server
  starts empty"), the folder has Tohyee backups, and the kit opens the
  newest one. Moana's fresh server, pointed at Harbour Club's backups
  folder with the right code, becomes a backup server; an empty folder, a
  folder that isn't a full path, no kit, or Kim (not a server admin) are
  each refused and nothing changes. The main's recovery key is kept
  encrypted with this server's own key. The main's live secret key never
  leaves the main. Nothing is copied at this step.
- **BKS5 Nothing changes on a backup server.** Every change (anything but
  a read) is refused with "This is the backup copy of another Tohyee
  server. Nothing can be changed here." The few exceptions are signing in
  and out, the backup server's own settings, installing updates (it has to
  run the main's version) and checking the backups folder. Only server
  admins can look (the owner's choice): Kim gets "Only server admins can
  look at it. Use the main server." Every page shows a banner saying it's
  a backup copy.
- **BKS6 No jobs.** A backup server starts none of the automatic jobs: no
  bank or payment feeds, sales platform sync, emails, repeating invoices,
  schedules, Analytics loads or camera collection, and no backups of its
  copies. Jobs are chosen when Tohyee starts, so after pairing it says
  "Restart Tohyee to finish"; until then the jobs that go organisation by
  organisation already find none, and a copy's jobs can't be turned on.
- **BKS7 Undoing a pairing.** A backup server that holds no organisations
  yet can stop being one. Once it has copies it can't be unpaired: it
  becomes the main server by switching over (a later stage).

**Stage 1c: keeping the copy up to date.** Tested in
`tests/integration/backup-server-refresh.test.ts`.

- **BKS8 The first look.** Every 5 minutes (or "Take new copies now") the
  backup server reads the main's backups folder. For each organisation the
  main has, it restores the newest backup under the organisation's own ID
  and name. Harbour Club, backed up at 10:00 with one journal, is on the
  backup server after its 10:05 look: one journal, members Moana (Owner)
  and Kim (bookkeeper), as on the main. Nobody is added: the backup server
  itself isn't made an Owner of anyone's books. The copy's jobs are off.
  A look that finds nothing new does nothing.
- **BKS9 A newer backup.** The 11:00 backup (a second journal) is restored
  into a new database **beside** the copy in use and checked there; only
  then is it swapped in, and only after that is the old database dropped.
  Harbour Club keeps its ID and now has two journals. People and who's in
  what come from the main's server backup each time: Kim is now a viewer,
  as on the main; Tama, new on the main, is here; Second Co, new on the
  main, arrives with its members. People already here are brought up to
  the main's password, two-step sign-in, name and active or not. Sessions
  aren't copied: people sign in again.
- **BKS10 A backup that can't be restored.** A damaged newer backup of
  Harbour Club fails its check. The copy from 11:00 stays in use, untouched,
  the page says the newest backup wasn't taken and why, nothing half-made
  is left beside it, and it's tried again at the next look. Other
  organisations carry on.
- **BKS11 The same organisations, always.** The backup server holds the
  organisations in the main's newest server backup and no others. Nobody
  can make one on it. When the main removes Second Co, the 12:05 look
  **archives** the copy here (switched off, still on disk) rather than
  deleting it, so a removal by mistake can be rescued; its old backups in
  the folder aren't taken again. 29 days later it's still there; at **30
  days** it's deleted, database and all (the owner's choice, 27 Nov 2026).
- **BKS12 The main knows.** After each look the backup server writes a
  small file in the main's folder (`_backup-server/status.json`): each
  organisation's ID, what time its copy is as at, and any failure. It names
  no people. The main's Backups page reads it: "A backup server at a second
  place last took copies from this folder at ...". There's no link between
  the two servers: only the folder.

Not copied by this stage, and to be dealt with at switching over: AI and
app connections, sessions, and what the server's own database holds about
groups of organisations (consolidation groups and chart mapping).

**Stage 1d: alerts.** Tested in `tests/unit/backup-server-alerts.test.ts`
and `tests/integration/backup-server-refresh.test.ts`.

- **BKS13 The main has gone quiet.** The backup server emails its server
  admins, and its page says so, when no new backup has come for too long:
  **3 hours** when backups have been arriving an hour or two apart,
  **30 hours** otherwise (it isn't told the main's setting, so it goes by
  the times of the backups it has seen). Copies as at 11:00 with nothing
  newer: fine at 13:00, quiet at 15:00. One email for the quiet spell, not
  one every five minutes; when backups come again it clears, and the next
  quiet spell is emailed again. The email needs email set up on the backup
  server itself (server settings aren't copied); the page says it either
  way.
- **BKS14 The backup server has gone quiet.** The main does the same from
  the status file (BKS12): no report for more than 3 hours with hourly
  backups, 30 with nightly, emails the main's server admins once and shows
  on its Backups page. A main with no backup server (no status file) says
  nothing.

**Stage 2: switching over.** The owner's choices (27 Nov 2026): an Owner
who isn't a server admin gets the one switch-over screen on the backup
server; every organisation's jobs come on at once; and people can still
read their books on an old main that has stopped. Tested in
`tests/integration/backup-server-switch.test.ts`.

- **BKS15 Who can switch over.** A server admin, or an Owner of any
  organisation on the backup server. Aroha owns Harbour Club and isn't a
  server admin: on the backup server she reaches the Switch over screen
  (the banner links to it) and nothing else; any other page still says
  only server admins can look. The screen lists every organisation that
  would move, with what time each copy is as at, and how the server is
  reached from outside (its outside address, and whether it answered).
  Kim, a bookkeeper, is told only that she can't switch over.
- **BKS16 Switching over.** Tohyee never does it by itself. The person
  types their password again, ticks "The old main server is off, or can't
  be reached", and says why. A wrong password, no tick or no reason is
  refused and nothing changes (five wrong passwords in 15 minutes blocks
  it). Then: a note saying the main has moved is left in the backups
  folder; this server becomes the main; changes are taken; and every
  organisation's automatic jobs come on (archived copies stay off). Who,
  when, why and each copy's time are kept in the record. Anything entered
  on the old main after a copy's time isn't here. Afterwards a server
  admin restarts Tohyee, sets where it backs up, saves its recovery kit,
  and reconnects AI and app connections (they aren't copied).
- **BKS17 The old main comes back.** At start, and every few minutes, a
  main looks in its own backups folder for that note. If another server
  was made the main after this one last was, it **stops**: every change is
  refused with "This server is no longer the main one", no jobs run, and a
  banner says so. People can still read their books there. The new main
  isn't stopped by its own note. The note carries a code made with the main's
  recovery key, which both servers hold: one without a right code, or dated
  more than a day ahead, doesn't stop a server. It carries on, and its server
  admins are told by email and on the Backup server page. If the note couldn't be written (the
  folder was unreachable), the switch-over screen says to keep the old
  main off.
- **BKS18 A mistake.** On a stopped old main, a server admin on the server
  computer can say "This is the main server after all". It takes changes
  again, and the same note doesn't stop it a second time.
- **BKS19 Switching back.** The returned old main is paired as the backup
  server (the one case where a server with organisations can be): its
  books become copies, with jobs off, replaced from the new main's backups
  at the next look. To go back to the original computer, switch over
  again from there.

**Stages 3 and 4: the offer to switch, and practising.** Tested in
`tests/integration/backup-server-switch.test.ts`.

- **BKS20 Can the main be reached?** A server admin gives the backup
  server the main's outside address (https only). Every 5 minutes it asks
  that address whether it's up. No answer from 12:05: at 12:15 nothing yet;
  at 12:20, **15 minutes** on, it emails the backup server's admins once
  ("the main server can't be reached: switch over?", with what time the
  newest copy is as at) and its page says so, with a link to Switch over.
  It asks once for the spell, not every 5 minutes, and **never switches by
  itself**. When the main answers again the spell is over. With no address
  given, nothing is checked. Losing the link between the two places looks
  the same as losing the main, which is why a person decides.
- **BKS21 Practise a switch-over.** A server admin on the backup server
  checks everything a switch-over needs, without switching: each copy is
  opened and is the organisation it says; how many minutes of work would
  be lost today (now less the copy's time); that the note which stops the
  old main can be written in the backups folder (a test file, removed
  again); and that this server's outside address answers. It says "Ready",
  or lists what isn't: a server with remote access off is told that after a
  switch only its own network could reach it. Nothing is switched and no
  note is left.
- **BKS22 Every 6 months.** The last practice is kept (when, who, ready or
  not). The page says when none has been done, and again when the last is
  more than 6 months old.

Not built: moving the outside address by itself at a switch-over, and a
page in the Windows server app.
