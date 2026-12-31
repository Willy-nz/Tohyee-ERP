# Features: Work photos

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Work photos** (Workshop menu; WPH1-WPH6, tenant migration 0363,
  not yet reviewed): browse, watch and download the photos and videos in the
  Work folder of a linked BooBooHome (the family's home program). Tohyee keeps
  only the address and an encrypted key; the files stay in BooBooHome and are
  passed through as they're looked at. Look only. Not tried with a real
  BooBooHome over the internet.
- **Work photos in Analytics** (WPH7, WPH8, not yet reviewed): a data source
  with the list of what's in Work, loaded nightly or on demand, and "Choose
  from work photos" for a report's picture items, page backgrounds and cover.
- **Work photos and the AI** (WPH9, WPH10, not yet reviewed):
  `list_work_photos` and `get_work_photo` look; `add_analytics_image`,
  `add_workshop_job_photo` and `add_workshop_job_photos` take a workPhotoId.
  Not yet: choosing a work photo for a Workshop job on the screen.
- **The fridge at home and the AI** (HKT1-HKT6, not yet reviewed):
  `get_home_kitchen`, `get_home_kitchen_photo` and `update_home_kitchen`, for owners and admins, through
  the same BooBooHome link. AI apps only connect on port 443, which is Tohyee's
  on a server that runs both.
