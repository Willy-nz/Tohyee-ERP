import type { AiToolWords } from "@/lib/ai/tool-names";

/** Reading chats. */
export const CHAT_READ_WORDS: readonly AiToolWords[] = [
  { name: "read_team_chat", level: "read", words: "The team chat (Everyone): who said what" },
  { name: "list_chats", level: "read", words: "The chats you're in, with what you haven't read" },
  { name: "read_chat", level: "read", words: "One of your chats: who said what" },
];

/** Posting in chats. */
export const CHAT_POST_WORDS: readonly AiToolWords[] = [
  { name: "post_team_chat_message", level: "draft", words: "Post in the team chat when you ask, marked as from your AI" },
  { name: "post_chat_message", level: "draft", words: "Post in one of your chats when you ask, marked as from your AI" },
];
