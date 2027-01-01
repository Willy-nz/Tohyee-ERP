/** Everyday content's words, for the server and the screens (browser-safe). */

export const POST_TYPES = ["reel", "carousel", "photo", "story", "tiktok", "email"] as const;
export type PostType = (typeof POST_TYPES)[number];
export const POST_TYPE_WORDS: Record<PostType, string> = { reel: "Reel", carousel: "Carousel", photo: "Photo", story: "Story", tiktok: "TikTok", email: "Email" };

/** What a post is for: new people, the people already here, or asking them to buy. A week wants some of each. */
export const POST_JOBS = ["awareness", "community", "conversion"] as const;
export type PostJob = (typeof POST_JOBS)[number];
export const POST_JOB_WORDS: Record<PostJob, string> = { awareness: "Awareness", community: "Community", conversion: "Conversion" };

/** How it was made from another post: the same idea somewhere else, a later go at it, or another hook for a trial reel. */
export const MADE_AS = ["channel", "later", "trial"] as const;
export type MadeAs = (typeof MADE_AS)[number];

/** How far along it is. The person puts it up themselves; Tohyee can tell when a reel, carousel or photo has gone up (MKT24). */
export const POST_STATUSES = ["idea", "drafted", "ready", "scheduled", "posted"] as const;
export type PostStatus = (typeof POST_STATUSES)[number];
export const POST_STATUS_WORDS: Record<PostStatus, string> = { idea: "Idea", drafted: "Drafted", ready: "Ready", scheduled: "Scheduled", posted: "Posted" };

/** Instagram's longest caption; an email can be longer. */
export const CAPTION_LIMIT = 2200;
export const EMAIL_LIMIT = 10_000;
export const captionLimit = (type: PostType) => (type === "email" ? EMAIL_LIMIT : CAPTION_LIMIT);

export const IDEA_KINDS = ["hook", "words", "save"] as const;
export type IdeaKind = (typeof IDEA_KINDS)[number];
export const PERMISSIONS = ["named", "unnamed", "no", "unknown"] as const;
export type Permission = (typeof PERMISSIONS)[number];
export const PERMISSION_WORDS: Record<Permission, string> = { named: "Can share with their name", unnamed: "Can share without their name", no: "Not to be shared", unknown: "Not asked yet" };
