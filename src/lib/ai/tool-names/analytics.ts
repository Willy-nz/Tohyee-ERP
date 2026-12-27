import type { AiToolWords } from "@/lib/ai/tool-names";

/** Reading Analytics. */
export const ANALYTICS_READ_WORDS: readonly AiToolWords[] = [
  { name: "list_analytics_tables", level: "read", words: "The Analytics tables you can use (the books, Shopify, Google, Meta, files and databases), with their fields" },
  { name: "analytics_format_guide", level: "read", words: "How to lay out and format an Analytics report, with examples and the ready-made templates" },
  { name: "run_analytics_query", level: "read", words: "Ask an Analytics table a question, as a report tile does, saving nothing" },
  { name: "list_analytics_dashboards", level: "read", words: "The Analytics reports you can see" },
  { name: "get_analytics_dashboard", level: "read", words: "One Analytics report with its tiles and figures" },
];

/** Making and changing Analytics reports. */
export const ANALYTICS_CHANGE_WORDS: readonly AiToolWords[] = [
  { name: "create_analytics_dashboard", level: "draft", words: "Make an Analytics report (every tile is checked by running it first)" },
  { name: "create_analytics_dashboard_from_template", level: "draft", words: "Make an Analytics report from a ready-made template" },
  { name: "suggest_analytics_commentary", level: "draft", words: "Add commentary to an Analytics report, for a person to accept" },
  { name: "update_analytics_dashboard", level: "draft", words: "Change an Analytics report: name, dates, add, change and reorder tiles (not take tiles off, share it or delete it); each change is in the report's History" },
  { name: "add_analytics_image", level: "draft", words: "Put a picture on an Analytics report, from a web address or a file" },
  { name: "change_analytics_picture", level: "draft", words: "Fade, move or remove a picture on an Analytics report" },
  { name: "delete_analytics_dashboard", level: "full", words: "Delete an Analytics report with its tiles and pictures, after confirming" },
  { name: "refresh_analytics_sources", level: "draft", words: "Load the latest data into Analytics for a report or tables (owners and admins only; it can't change connections or schedules)" },
];
