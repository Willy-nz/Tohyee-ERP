import type { AiToolWords } from "@/lib/ai/tool-names";

/** About the organisation. */
export const ORGANISATION_WORDS: readonly AiToolWords[] = [
  { name: "get_organisation", level: "read", words: "The organisation's name, base currency, financial year end and GST settings, and what this connection may do" },
  { name: "get_organisation_directory", level: "read", words: "The organisation's directory: registered office, numbers, directors or trustees, and advisers" },
];

/** The AI's files, tables and dashboards. */
export const AI_WORKSPACE_READ_WORDS: readonly AiToolWords[] = [
  { name: "list_ai_uploads", level: "read", words: "Files left for the AI to read and organise" },
  { name: "read_ai_upload", level: "read", words: "Read a file left for the AI (text, CSV or Excel), or look at a photo" },
  { name: "list_work_photos", level: "read", words: "The photos and videos in the Work folder" },
  { name: "get_work_photo", level: "read", words: "Look at a photo in the Work folder" },
  { name: "get_home_kitchen_photo", level: "read", words: "Look at the photos taken of the fridge at home for the AI (owners and admins)" },
  { name: "get_home_kitchen", level: "read", words: "See the fridge, groceries and meals at home, if BooBooHome shares them (owners and admins)" },
  { name: "list_datasets", level: "read", words: "The AI's own tables in its workspace" },
  { name: "query_dataset", level: "read", words: "Rows and totals from the AI's own tables" },
  { name: "list_ai_dashboards", level: "read", words: "Dashboards over the AI's tables" },
  { name: "get_ai_dashboard", level: "read", words: "One dashboard with its figures" },
];

/** Saving the AI's own tables. */
export const AI_WORKSPACE_CHANGE_WORDS: readonly AiToolWords[] = [
  { name: "save_dataset", level: "draft", words: "Make or change a table in the AI's own workspace" },
  { name: "add_dataset_rows", level: "draft", words: "Add or rebuild rows in the AI's own tables" },
  { name: "update_home_kitchen", level: "draft", words: "Update the fridge and groceries at home, if BooBooHome shares them (owners and admins)" },
];
