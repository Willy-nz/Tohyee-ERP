# Features: Farming: security cameras

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Farm security cameras** (tenant migration 0212; built for the Reolink Go PT Plus but **not tried with a camera**; not yet reviewed by the owner; docs/FARM-SECURITY.md): Farm › More ›
  **Security**. Owners and admins add cameras to a farm (name, model,
  place on the farm map, the camera clock's time zone, notes) and make each
  one an upload login (shown once, kept as a hash). Cameras upload photos
  and clips by FTPS to Tohyee's own upload-only receiver, off until the
  server sets `TOHYEE_CAMERA_FTP_PORT` and a certificate; files are type
  checked, size limited, kept once per camera and stored on disk (not in
  the database or its backups). Each file is an event with the camera's
  time and when Tohyee got it. Events show as photo and clip tiles per farm
  or all farms, filtered by camera, kind, dates and kept, each marked
  **Photo only** or **Clip saved**; clips play in the page. Each camera's
  last upload is shown, with "No uploads from … since Tuesday" when quiet.
  Keep (incident, with a note), download and delete (asks first, audited),
  and per-farm retention with an hourly clean-up that skips kept events.
  Who sees cameras is chosen on People and roles (see, download, delete);
  owners and admins have all of it; farm assignments apply; every route
  and media address checks. The page always says cameras record staff and
  visitors. Not built: fetching clips from the camera's SD card, AI tags,
  live view, backing up the media folder. 4G cameras can't upload through
  remote access, so they use a camera post box (below) or, with a public
  address at home, direct uploads.
- **Camera post box** (tenant migration 0213; not tried on a real server or camera; not yet reviewed by the owner; docs/FARM-SECURITY.md): Farm › Security › **Post box** (owners
  and admins) walks through renting a small Ubuntu server, pasting a
  one-command install, and pasting its pairing code, each step with why,
  then shows what to type into the Reolink app per camera. Cameras upload
  by FTPS to the post box (Tohyee's own upload-only receiver, image
  `ghcr.io/willy-nz/tohyee-postbox`); each file is sealed to Tohyee's key
  on arrival. Every minute Tohyee calls out over HTTPS (certificate
  pinned, token kept encrypted), pushes the camera logins as hashes,
  downloads and ingests new files like direct uploads, and only then has
  the post box delete them. Status: connected, last collected, files
  waiting, disk space, errors (a changed certificate stops it loudly).
  Pairing and unpairing are audited.
