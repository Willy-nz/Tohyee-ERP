# Features: Phones, Android and offline work

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Tohyee for Android** (see
  [MOBILE-APP.md](../MOBILE-APP.md#the-android-app)): an optional Android app
  (APK, from GitHub releases; not on the Play Store yet) built with
  Capacitor in `android/`. The first time, **Your Tohyee address** checks
  the address is HTTPS and a Tohyee server (`GET /api/app/identify`), keeps
  it and opens that server's own pages, so the offline pages, farm
  information and queue work as in the web app; Get Tohyee on this device
  changes it. Links to other sites open in the phone's browser; the back
  button closes dialogs and goes back. In the app: **tractor mode keeps
  recording with the screen locked** (Android's foreground service, "Tohyee
  is recording a tractor job"; permissions asked at Start after saying why;
  gaps still recorded), **reminders as notifications** when turned on
  (pods and irrigator shifts, pond readings, effluent checks and servicing,
  your safety actions, the LINZ key; from `GET /api/app/reminders`,
  scheduled on the phone for two weeks, no push server), and the phone's
  **camera and photo picker** into the same photo path, **Share › Tohyee
  from the gallery** (AIW22-AIW24: up to 20 pictures go to Files for the
  AI in the open organisation after the person confirms, with an optional
  note; signed in, so no key; nothing is attached to a job), and **the app
  updates itself**: once a day it asks GitHub whether a newer release is
  out and offers it; Update the app downloads that release's APK, checks
  it against the release's `.sha256`, and opens Android's installer, which
  asks before installing (and, the first time, to allow Tohyee to install
  its own updates). Only Tohyee's own releases are downloaded, never an
  address from a page. A workflow builds
  `Tohyee-<version>.apk` and `.sha256` on release tags, signed in its own
  job from repository secrets, or a clearly labelled test build without
  them. Get Tohyee on this device has the Android download and install
  steps beside the home-screen web app. Not yet tried on a real Android
  phone. Not in the app yet: downloads, connecting farm mail, iPhone, push.
- **Tohyee on phones and tablets: install** (see
  [MOBILE-APP.md](../MOBILE-APP.md)): **Get Tohyee on this device**
  (`/get-tohyee`) gives each device's steps (iPhone and iPad: Safari ›
  Share › Add to Home Screen; Android: Chrome › Install), with the app icon
  and a web app manifest, so Tohyee opens from the Home Screen on the server
  it was added from. A service worker keeps the farm pages (Today, Map, Log,
  Safety, More) so they open with no signal, for 14 days after the last
  online sign-in; other pages say they need a connection. Copies are kept
  per server and account; signing out deletes them after offering to send
  anything not sent, which is kept. A durable queue in IndexedDB
  (`src/lib/offline/queue.ts`) holds work recorded on the device with
  Unsaved / Saved on this device / Waiting to send / Synced / Needs
  attention, sending each once by its operation id; approvals are never
  queued. Needs HTTPS (Remote access or Tailscale HTTPS); a home-network
  http address works in the browser but not offline. Not yet tried on a
  real iPhone or Android phone. Next: offline farm information, then offline safety and Log work through the queue (stage 4).
- **Offline farm information, kept automatically**: every farm the person can see is kept on the device after an
  online sign-in and whenever Tohyee is open with a connection, a part at a
  time: safety (emergency details, hazards, reports without injury
  details), map and paddocks, pasture, grazing and feed for 12 months, the
  calendar, equipment, inductions and training, fertiliser plans, soil,
  the notebook and small copies of photos. Built on the server from the
  farm screens' own reads as the person, so permissions match; never
  injury or medical details, restricted photos, farm mail, the books or
  payroll. With no connection the farm screens show it, labelled **Last
  known information**. The last good copy of each part stays until a new
  one has arrived. Farm › More › **Offline on this device** shows what's
  kept, when and how big, with extras (3 years, original photos), Update
  now and removal (never of unsent work). Not yet tried on a real phone.
- **Phone app fixes from ChatGPT's review**: queued work and farm pack reads name the account they're
  for, and Tohyee refuses them when someone else is signed in, so work is
  never recorded as another person; an old tab whose account changed is
  held and says so. Only Tohyee confirming the same account renews the 14
  offline days (never a public page). Offline histories honour dates,
  paddock and paging, and say what's on the device; a past day's summary
  isn't shown from today's copy. Tractor mode and the farm sections
  (pasture, soil, calendar, fertiliser, notebook, Farms and paddocks) open
  offline with what they read kept in the pack; Ready offline needs both.
  A tractor fix the device refused is kept trying, in order, and a job
  isn't sent until its whole track is kept. Not yet tried on a real phone.
- **Bookkeeping on a phone, and not losing what's typed**:
  - Bank lines to reconcile are cards on a phone, and Review opens the form
    at full width under the line. Bills and invoices are two-line rows, with
    a Sort choice. The GST return shows its result and amount first, and
    every box's amount stays on screen. Pay runs show the latest 10, with
    Show more.
  - Leaving a half-typed invoice, bill, credit note, supplier credit note,
    quote, order, journal, bank line or GST adjustment asks first. An
    invoice or bill is also kept on the device as it's typed, and comes back
    after Back, a reload or a closed browser: only for the same person and
    organisation, for 30 days, and never over a version saved since. It's
    deleted once saved, on signing out, and when someone else signs in there.
    It isn't sent by itself.
  - Amounts can be typed or pasted as `$1,250.50`; `1,25` is marked beside
    its box. The server still takes plain numbers only.
  - The Contacts page shows 50 at a time, and invoices, bills and
    reconciling search for a contact as you type.
  - A page that's slow for 30 seconds says "Tohyee is taking a while"; only
    a lost connection says offline. The offline banner says records are kept
    on the device only where a form on the page keeps them, and not when the
    device's storage is refusing them.
  - Not yet tried on a real phone.
- **Offline work and safety without a signal**: safety reports with photos, pre-start checks, marking your
  action done, induction sign-offs, signing in and out, and the Log's
  records are kept on the device first and sent once when Tohyee can be
  reached, through the one queue (the Log's and safety's old localStorage
  drafts move into it). Photos are compressed copies with the phone's time
  and, if asked, where the phone was (tenant migration 0193); a photo's
  operation id is its file id, so it's never kept twice. A failed critical
  check shows **Fault on this device** at once; a changed checklist or
  induction makes a queued check or sign-off need attention; sign-ins keep
  the phone's time and show as **Pending**. Releasing machines and
  checking or closing actions always need a connection. Not yet tried on a
  real phone.
