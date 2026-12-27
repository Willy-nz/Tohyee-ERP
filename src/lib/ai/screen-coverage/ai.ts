import type { ScreenCoverage } from "@/lib/ai/screen-coverage";

/** The AI's own workspace, keys, agents and reviews: part of SCREEN_COVERAGE. */
export const AI_COVERAGE: Record<string, ScreenCoverage> = {
  "DELETE /api/ai-workspace/dashboards/[dashboardId]": {"next": "accounting"},
  "POST /api/ai-workspace/dashboards/[dashboardId]/move": {"person": "A one-off tidy-up a person does on the AI workspace screen; an AI makes the same report itself with create_analytics_dashboard."},
  "DELETE /api/ai-workspace/datasets/[name]": {"next": "accounting"},
  "DELETE /api/ai-workspace/files/[fileId]": {"next": "accounting"},
  "POST /api/ai-workspace/files": {"next": "accounting"},
  "POST /api/ai-workspace/photo-key": {"person": "Only the person setting up their phone can issue its upload key."},
  "DELETE /api/ai-workspace/photo-key": {"person": "The person who paired the phone manages its upload key."},
  "POST /api/ai-workspace/photos": {"person": "A person selects pictures in the phone share sheet. The AI can inspect them with read_ai_upload."},
  "PUT /api/ai/action-approval-settings": {"person": "AI keys and AI settings are set by a person, never by an AI."},
  "POST /api/ai/action-requests/[requestId]/decide": {"person": "A person approves or declines what the AI asked for; the AI can't approve itself."},
  "PUT /api/ai/journal-void-settings": {"person": "AI keys and AI settings are set by a person, never by an AI."},
  "POST /api/ai/reviews": {"person": "Only the person who owns the review queue can change its schedules or request a run."},
  "POST /api/ai/tokens/[tokenId]/revoke": {"person": "AI keys and AI settings are set by a person, never by an AI."},
  "POST /api/ai/organisation-stop": {"person": "Only a human organisation owner or admin can stop or reopen AI for these books."},
  "POST /api/ai/tokens": {"person": "AI keys and AI settings are set by a person, never by an AI."},
  "POST /api/ai/connections": {"person": "AI keys and AI settings are set by a person, never by an AI."},
  "POST /api/ai/agents": {"person": "AI agent accounts are made and looked after by their person, never by an AI."},
  "POST /api/ai/agents/[agentId]": {"person": "AI agent accounts are made and looked after by their person, never by an AI."},
  "POST /api/ai/tokens/[tokenId]/agent": {"person": "AI agent accounts are made and looked after by their person, never by an AI."},
};
