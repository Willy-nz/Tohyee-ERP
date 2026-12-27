# Features: Server: updates, backups and remote access

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Server settings apart from the books** (organisations, users, remote
  access, email, updates), open only on the server computer itself. On
  Windows they're in the **Tohyee server app**: an icon by the clock (the
  logo with a green, amber or red dot; started when you sign in, like a
  media server's) that shows whether Tohyee is running, restarts it, backs it
  up and opens the logs, and a dark window for the settings with a sidebar
  (Home; Organisations and Users; Backups and Updates; Remote access, Email
  and Analytics; Stats, with a badge where something needs attention). **Home**
  shows whether the server is running (version, how long it's been up), what
  needs attention, the last backup, remote access, the organisations and email at a glance, the latest
  Tohyee news (GitHub releases plus announcements from `website/news.json`,
  fetched at most every four hours and kept for when the computer is
  offline) and a (light-hearted) conference card. On Docker and Linux they're a **command-line tool**
  (`tohyee-admin.cjs` in the image, `npm run admin` from a checkout).
- **Nightly backups** of each organisation (and the server's own database),
  encrypted with the server's backup recovery key, into a folder the server admin
  chooses (a OneDrive folder gets copies off the computer); each checked after
  it's made; 14 daily and 12 monthly kept, or as many days (3 to 90) and
  months (0 to 60) as the server admin sets (BKL1-BKL2); members' private
  mail copies can be left out to make them much smaller, and are copied
  again from the mail provider after a restore (BKL3-BKL4); failures
  retried hourly and emailed to server admins. They can be made **every hour** instead (BKS1-BKS3,
  for a server with a backup server at a second place): the newest 24 are
  kept as well. A fresh Tohyee can be made a **backup server** for another
  one (BKS4-BKS7, Server › Backup server or `backup-server pair`): it takes
  no changes, only server admins can look, and it runs no automatic jobs.
  It **keeps its copy up to date** from the main's backups folder (BKS8-BKS12):
  each newer backup is restored beside the copy in use, checked, then
  swapped in; people and memberships follow the main; it holds the main's
  organisations and no others (one the main removes is archived for 30
  days, then deleted); and the main's Backups page shows what it has taken.
  Each server emails its admins when the other goes quiet (BKS13-BKS14).
  **Switching over** (BKS15-BKS19) is a person's call: a server admin or an
  organisation's Owner types their password again and confirms the old
  main is off; the backup server becomes the main and jobs come on. An old
  main that comes back finds a note in the backups folder and stops, and
  can be paired as the backup server. Given the main's address, the
  backup server asks it every 5 minutes and **offers a switch-over** by email
  after 15 minutes without an answer (BKS20). **Practise a switch-over**
  (BKS21-BKS22) checks every copy opens, the note can be written and the
  outside address answers, without switching.
  **Restoring** makes a copy of the organisation, so
  nothing is overwritten, and works on a new server given the old server's
  recovery kit (below).
- **Remote access (remote access)**, three ways, one on at a time (switching
  asks first and turns the other off), all needing two-step sign-in to be in
  force:
  - **Tohyee address** (recommended for most; Windows server app → Phone
    access, or `remote-access address --on`): one click, no sign-up. The
    server asks the Tohyee address service (a Cloudflare Worker the project
    runs; `TOHYEE_ADDRESS_SERVICE_URL`, placeholder
    `https://relay.tohyee.example` until it's deployed) for an address and a
    Cloudflare tunnel token, stores the token and release key encrypted (and a
    random install id, so asking again gets the same address), and runs
    Cloudflare's connector. Turn off keeps the address; giving it back
    releases it. Says "The Tohyee address service isn't available yet" while
    it can't be reached. Tested against a stand-in for the service; the real
    service isn't built in this repository.
  - **Your own domain (Cloudflare)** (free for businesses; needs a domain on
    Cloudflare): the Windows server app's Connect to Cloudflare signs in to
    Cloudflare in the browser (`cloudflared tunnel login`), asks for the name
    and domain, makes the tunnel, adds the DNS name and hands the tunnel's
    token to the server, which runs Cloudflare's connector pointed at
    Tohyee's port. Pasting a tunnel token from Cloudflare's dashboard still
    works. The cloudflared steps still need trying on a real Windows computer
    with a real Cloudflare account.
  - **Tailscale Funnel** (Windows server app → Remote access): the simplest
    set-up, but Tailscale's free plan is for non-commercial use only;
    businesses need a paid Tailscale plan (from US$8 per user a month). One
    button installs Tailscale from Tailscale's package server if needed
    (checksum checked, unattended mode so it works before anyone signs in to
    Windows), signs in to Tailscale in the browser, records the address on
    the server (which refuses without two-step sign-in), and turns Funnel on
    for Tohyee's port in the background so it survives restarts. Tohyee
    doesn't store any Tailscale login. The server tests cover requests
    arriving through Funnel; the Tailscale steps themselves still need trying
    on a real Windows computer.
  Each shows the address with a QR code, Copy address, Open and Turn off.
  **Paused when someone is guessing**: 20 failed sign-ins
  through remote access within 10 minutes, from any logins and addresses,
  pause signing in and signed-in use through remote access for an hour
  (doubling if it happens again the same day, up to a day) and email the
  server admins. The local network, and customers' payment and form links,
  carry on. A server admin can resume it on the server computer (Remote
  access).
  The Remote access pages say plainly who can see the traffic: with a
  Tohyee address or your own domain, Cloudflare decrypts it on its network;
  with Funnel it stays encrypted to this computer. Through remote access,
  `/api/health` gives only up or down, and a Cloudflare sign-in file left by
  an interrupted Connect to Cloudflare is deleted when the server app starts.
- **Updates**: Tohyee checks GitHub for a new release a
  minute after it starts and then daily. On Windows the server app shows a
  notification and installs it in one click: every organisation is backed
  up first (nothing happens if a backup fails), the installer is downloaded
  and checked against GitHub's SHA-256, it runs silently, Tohyee upgrades
  each organisation's database as it starts, and the app comes back to say
  whether everything came up or which organisations are blocked. Each
  server start is recorded (version, previous version, upgrades). Elsewhere
  the server settings show the update and how to install it by hand. Not
  yet tried on a real Windows computer.
  **Update now in Tohyee** (UPD1-UPD6): a server admin can also update a
  Windows server from any device (their menu, Update Tohyee), without signing
  in to the server computer. Tohyee backs everything up, then the Tohyee
  updater (a scheduled task run as SYSTEM) installs GitHub's latest release
  after checking its SHA-256. Not yet tried on a real Windows computer.
  Check now on that page asks GitHub for the latest release straight away,
  in place of waiting for the daily check.
  **Updates that fail** (UPD7-UPD13): setup stops both services for real
  first (with Windows' restart-on-failure off) and keeps the old program in
  a "previous" folder instead of deleting it. If it can't stop them, nothing
  is changed; if the update fails before the new version starts, the old
  one is put back and started; after that it says what to do. The installer
  writes how it ended for Update now, so the button is never left greyed
  out. Tested on GitHub's Windows machines (a held file, and a failure on
  purpose before the start), not yet on a real Windows computer or with a
  restart in the middle.
  **Signed updates** (UPD14-UPD19): the release build signs the Windows
  installer with the owner's own key (kept offline; a GitHub secret signs
  each release) and uploads a `.sig` beside it. Update now and the server
  app's Install check it against the public keys each install shipped with,
  and refuse an update that isn't signed or doesn't match. A server installed
  before signing keeps the SHA-256 check and says "not signed", so the first
  signed version still installs. Keys can be replaced (the file lists more
  than one). Android release APKs are signed with one permanent key from the
  secrets, checked against the previous release's; without it the release
  has the test build and its notes say so. Setting it up:
  `docs/OWNER-SETUP-SIGNING.md`. Checked on GitHub's Windows machines with
  throwaway keys, not yet with the real key or on a real server.
- **Post-quantum connections**: Tohyee needs Node 22.20 or later, whose
  bundled OpenSSL 3.5 agrees keys with the hybrid post-quantum key exchange
  on the server's own outbound calls where the other side offers it. The
  server app's Stats page says whether it's on. It says nothing about how
  people reach the server: that's the remote access option's own encryption.
- **Server stats** in the Windows server app: CPU, memory,
  requests, people using Tohyee, database connections, disk space and each
  organisation's database size, with graphs of the last 24 hours.
