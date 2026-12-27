import type { ScreenCoverage } from "@/lib/ai/screen-coverage";

/** Workshop: part of SCREEN_COVERAGE. */
export const WORKSHOP_COVERAGE: Record<string, ScreenCoverage> = {
  "PATCH /api/workshop/settings": {"person": "Turning a module on or off, its standing notes and the turnaround customers are told, is an admin's choice."},
  "POST /api/workshop/costs": {"tool": "split_workshop_bill_line"},
  "POST /api/workshop/costs/[splitId]/remove": {"tool": "remove_workshop_cost_split"},
  "POST /api/workshop/jobs": {"tool": "add_workshop_job"},
  "POST /api/workshop/jobs/[jobId]/move": {"tool": "move_workshop_job"},
  "POST /api/workshop/status-tags": {"tool": "set_workshop_status_tag"},
  "PATCH /api/workshop/jobs/[jobId]": {"tool": "change_workshop_job"},
  "POST /api/workshop/jobs/[jobId]/stage": {"tool": "record_workshop_stage"},
  "POST /api/workshop/jobs/[jobId]/undo-stage": {"tool": "undo_workshop_stage"},
  "POST /api/workshop/jobs/[jobId]/remove": {"tool": "remove_workshop_job"},
  "POST /api/workshop/products": {"tool": "set_workshop_product_kind"},
  "POST /api/workshop/batches": {"tool": "send_workshop_batch"},
  "PATCH /api/workshop/batches/[batchId]": {"tool": "change_workshop_batch"},
  "POST /api/workshop/rates": {"tool": "set_workshop_rate"},
  "POST /api/workshop/rates/remove": {"tool": "remove_workshop_rate"},
  "POST /api/workshop/batches/draft-note": {"tool": "draft_workshop_batch_note"},
  "POST /api/workshop/batches/[batchId]/receive": {"tool": "receive_workshop_batch"},
  "POST /api/workshop/batches/[batchId]/remove": {"tool": "remove_workshop_batch"},
};
