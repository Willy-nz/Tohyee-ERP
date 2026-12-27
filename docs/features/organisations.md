# Features: Organisations, modules and logins

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Organisations**, each with its own PostgreSQL database, created and
  repaired by server admins.
- **The demo farm** (for now, to be taken out
  later: [docs/DEMO-FARM.md](../DEMO-FARM.md)): a server admin adds it where
  organisations are added, on the Windows server
  app's Organisations page or the server settings' Organisations page in the
  browser (or runs `tohyee-admin demo add --owner EMAIL`), for themselves or
  another login, and that person gets their own **Kōwhai Dairies
  Ltd**, a made-up ~300-cow Otago dairy farm, made in the background with a
  progress bar (about 20-40 seconds). It's entered through Tohyee's own
  services from 1 June at least a year back to today: co-op milk invoices
  (kg MS), bills, bank statements imported and reconciled (the last few days
  left to do), two-monthly GST returns filed and paid, opening balances and
  fixed assets with monthly depreciation, fortnightly payroll for two staff
  with PAYE paid (on servers with `TOHYEE_SECRET_KEY`), the herd's calving,
  culls, bulls and year-end counts, two farms with paddock maps, farm walks,
  grazings, supplements, fertiliser plans with applications and linked bills,
  soil tests, co-op shares and dividends, benchmark figures, a season budget,
  the farm calendar and notebook, farm safety (hazards and no-go zones, emergency details, an induction with sign-offs and a gate sign-in, equipment with pre-start checks and one machine out of use, training, chemicals with made-up safety data sheets, a near miss and an incident), this week's mobs, readings and calendar jobs, three
  finished spreader jobs with GPS tracks linked to fertiliser applications
 , and Analytics (the books copied in, a
  shaped table of milk solids beside the ledger, and four reports: Farm
  performance with working expenses per kg MS, Accounts: profit, cash and
  GST, Farm and Business overview). A **DEMO** badge shows on every page.
  It never reaches outside Tohyee: its automatic jobs stay paused, and
  sending email, mailbox, bank, IRD and sales connections and adding people
  are refused with a message saying why. **Reset** makes it again from the
  start, **Delete** removes it (both ask first; server admins, on the same
  Organisations pages); one each. The books' organisation menu doesn't offer
  it. `TOHYEE_DEMO_FARM=off`
  turns it off. Not yet reviewed by the owner.
- **Logins and roles**: server admins; per-organisation owner, admin,
  bookkeeper and viewer; first-time setup; password changes and resets;
  sign-in lockout; admin CLI for recovery.
- **Invite people from People and roles** (as is common practice): an owner or admin enters a name, email and role and presses
  **Invite**. Someone who already has a login is added straight away, as
  before (nothing is sent to them). Someone new gets a login that only
  opens this organisation (never a server admin) and an emailed link to set
  it up: choose a password, or Continue with Google. Until they first sign
  in they show as **Invited**, with **Resend** (a new link; the old one
  stops) and **Cancel** (takes them out, and takes away the login the
  invitation made if nothing else uses it). When the server can't send
  email, the inviter is shown the link to pass on. Only owners invite
  owners. An organisation can add or invite 30 people an hour. Audited.
  The demo farm refuses it. Server › Users still manages every login.
  Each invitation says whether its link was emailed and when it stops. An
  invitation held until the person confirms their address shows under
  **Waiting to join**, with Resend and Cancel.
- **Time-limited access**: when inviting someone, or
  later on People and roles, an owner or admin can choose **Access from**
  and **Access until** (a date, and a time if wanted; New Zealand time).
  Before the start and after the end Tohyee refuses everything they try
  (pages, the API, AI keys and AI apps, farm app keys, calendar links) and
  tells them "Your access to … ended on …. Ask … to extend it." Each person
  shows "Access until 12 Dec", "Ended" or "Starts", with **+1 week**,
  **+1 month**, **Dates** and **End now**, and a filter for access ending
  soon. The member and the owners and admins get an email (when Settings ›
  Email is set up) and a notice 3 days before it ends. Ended members stay
  listed, greyed, with **What they did** (their actions in this organisation, 100 at a time with **Older**; every action shows once, even when many share a time); nothing is deleted. One owner always keeps access with no
  end. There's no way yet to limit someone to one area (for example only
  bank reconciliation): use the role, payroll access and farms.
- **Hire help**: Settings › Hire help writes a job
  brief for hiring a bookkeeper or other help. Tick what needs doing (bank
  reconciliation, GST return, catch-up, year-end, payroll, set-up); Tohyee
  adds facts from the books as counts and periods only (lines not
  reconciled and which months, bank accounts, GST period and basis, modules
  on). Choose the access and how long, check and edit the brief, copy it and
  post it on the hiring site you use. **Invite them** opens the invite on
  People and roles with the role and dates filled in. No names, amounts or
  bank details go in the brief.
- **Accounting as a module** (MOD2-MOD7 approved by the owner 8 Oct 2026, tenant migration 0111): a server admin chooses an
  organisation's modules when creating it (Accounting, Tax = registered for
  GST, CRM, Analytics), and admins change them under Modules (account menu,
  every app). With Accounting off the organisation is CRM or Analytics
  only: no Accounting menus, its pages say it's off, an opportunity can't
  make an invoice, the books copy has only CRM tables, and bank feeds,
  sales platform syncs, repeating documents and the other Accounting jobs
  pause until it's back on. At least one of Accounting, CRM or Analytics
  stays on; Advanced reporting and Not-for-profit need Accounting.
- **Modules**: Accounting and Tax are always on; the **CRM**, **Advanced
  reporting** and **Not-for-profit** modules are switched on per organisation
  in Settings. Their module-specific menus show only while on (MOD1, NFP1).
  Not-for-profit reuses tracking categories, budgets and custom reports for
  fund activity. Fund equity carryforward, conditional grant accounting and
  donation tax-credit receipts are not supported; see the NFP examples and
  questions in `docs/ACCOUNTING-EXAMPLES.md`.
- **Two-step sign-in** for everyone: an authenticator app (QR code set-up)
  plus 10 one-use backup codes; wrong-code limits and lockout; lost-phone
  reset by emailed link, by a server admin, or from the command line; new
  backup codes from your profile.
- **Forgotten password**: a link on the sign-in page emails the login's own
  address (30 minutes, one use). It replaces the password only: the
  authenticator app and backup codes stay, and one of them is still needed
  to sign in. Until it has been, two-step sign-in can't also be reset by
  email, so reading someone's mail is never enough. The answer never says
  whether an address has a login. Needs server email and the public address;
  otherwise a server admin resets it from Users.
- **Confirm your email address** from Your account, or from an invitation,
  by an emailed link opened while signed in. It changes nothing about how
  the person signs in, and any organisation waiting for them adds them.
- **Sign in with Google for invited people**:
  a setup link offers **Continue with Google** (for the Google account with
  the invited address) instead of a password; people with a password link a
  Google account on Your account (password again) and can unlink it while
  they still have their password; the sign-in page shows **Sign in with
  Google**. Linked by Google's account ID, with a verified email; an
  uninvited Google account can never make a login. A Google sign-in relies
  on Google's own checks; password sign-ins keep two-step. Server admins
  always keep a password. Set up per server in Server settings › Sign in
  with Google (client ID and secret, or an organisation's existing Google
  app), with the sign-in address to add to the app and a warning when the
  server has no web address Google accepts. OpenID Connect with state,
  nonce, PKCE and a browser-bound cookie; only `openid email profile`.
  A server admin removing someone's Google sign-in also disconnects their
  AI apps, AI keys, farm app keys and PowerPoint add-in sign-ins; their
  password keeps working. Unlinking your own leaves
  them connected and the email says how to disconnect them.
  Tested against a made-up Google only; not yet tried with a real Google
  account.
- **Sign in with a passkey**: Face ID, a
  fingerprint or Windows Hello. Under **Your account › Passkeys**, enter
  your password, name the passkey ("Jade's iPhone") and **Add a passkey**;
  the sign-in page then has **Sign in with a passkey** (and offers passkeys
  in the email box where the browser can). The face or finger never leaves
  the device: Tohyee keeps only the passkey's public key. A passkey sign-in
  counts as two-step. Passkeys can be renamed and removed; a server admin
  can remove someone's under Users (which also disconnects their apps).
  Resetting a password or two-step, a setup link, changing your password or
  turning a login off ends them. Only on Tohyee's web address (Remote
  access) or on the server computer as localhost; on a home-network
  address the page says why. Recorded in the sign-in monitor and limited
  per address like other sign-ins; a security email for each added or
  removed passkey. Tested with a software authenticator only; not yet tried
  with a real phone.
