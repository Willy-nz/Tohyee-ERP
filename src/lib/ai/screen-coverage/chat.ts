import type { ScreenCoverage } from "@/lib/ai/screen-coverage";

/** Chat: part of SCREEN_COVERAGE. */
export const CHAT_COVERAGE: Record<string, ScreenCoverage> = {
  "POST /api/chat": {"tool": "post_team_chat_message"},
  "DELETE /api/chat/[messageId]": {"person": "Taking a message down is for whoever posted it, or an owner or admin, in the Chat app."},
  "POST /api/chat/read": {"person": "Read markers are the screen's."},
  "PATCH /api/chat/settings": {"person": "Turning Chat on or off is an admin's, in Settings, Modules."},
  "POST /api/chat/rooms": {"person": "Starting a direct message or making a space, and choosing who's in it, is for a person in the Chat app."},
  "PATCH /api/chat/rooms/[roomId]": {"person": "Renaming or closing a space is for whoever made it, or an owner or admin, in the Chat app."},
  "POST /api/chat/rooms/[roomId]/members": {"person": "Adding people to a space is for someone in it, in the Chat app."},
  "POST /api/chat/rooms/[roomId]/leave": {"person": "Leaving a space is for the person themselves, in the Chat app."},
  "POST /api/chat/rooms/[roomId]/messages": {"tool": "post_chat_message"},
  "POST /api/chat/rooms/[roomId]/read": {"person": "Read markers are the screen's."},
  "POST /api/chat/review/[roomId]/join": {"person": "Review chats is for owners and admins in the Chat app, never an AI (TCH20, TCH25)."},
  "DELETE /api/chat/review/messages/[messageId]": {"person": "Review chats is for owners and admins in the Chat app, never an AI (TCH20, TCH25)."},
};
