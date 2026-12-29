/**
 * Work photos in Analytics (WPH7): the linked BooBooHome's Work folder as a
 * table of what's in it. Names and dates only, never the pictures.
 *
 * Browser-safe.
 */

/** Every table from it starts with this; other sources can't use it. */
export const WORK_PHOTOS_TABLE_PREFIX = "booboohome_";
/** How a load is recorded in the load history. */
export const WORK_PHOTOS_LOAD_TABLE_NAME = "booboohome_*";
export const WORK_PHOTOS_SOURCE_NAME = "Work photos";
export const WORK_PHOTOS_FILE_NAME = "(the Work folder in BooBooHome)";

export const WORK_PHOTOS_TABLES = [
  { table: "booboohome_work_photos", label: "Work photos", noun: "photos and videos", description: "Each photo and video in BooBooHome's Work folder: its name, whether it's a photo or a video, when it was taken and its size. Not the pictures themselves." },
];

export const isWorkPhotosTable = (table: string) => table.startsWith(WORK_PHOTOS_TABLE_PREFIX);
