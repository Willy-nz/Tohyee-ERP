/** One photo or video in the linked BooBooHome's Work folder. */
export type WorkPhoto = { id: string; kind: "photo" | "video"; name: string; takenAt: string; bytes: number; hasPicture: boolean };
export type WorkPhotoPage = { linked: true; items: WorkPhoto[]; more: string | null; problem: string | null } | { linked: false };
