import type { AiToolWords } from "@/lib/ai/tool-names";

/** Jobs, batches and costs. */
export const WORKSHOP_READ_WORDS: readonly AiToolWords[] = [
  { name: "list_workshop_jobs", level: "read", words: "Made-to-order jobs and the stage each is at" },
  { name: "get_workshop_job", level: "read", words: "One workshop job: its stages, batches, photos and notes" },
  { name: "get_workshop_job_photo", level: "read", words: "Look at a photo or file on a workshop job" },
  { name: "list_workshop_products", level: "read", words: "Which products become workshop jobs, kits or neither" },
  { name: "list_workshop_batches", level: "read", words: "Casting and plating batches, and what's still away" },
  { name: "get_workshop_batch", level: "read", words: "One casting or plating batch with its pieces and weights" },
  { name: "draft_workshop_batch_note", level: "read", words: "Draft the note that goes with a casting or plating batch" },
  { name: "workshop_summary", level: "read", words: "Workshop at a glance: open, late, finished, what needs a look" },
  { name: "list_workshop_status_tags", level: "read", words: "What each of the shop's order tags means as a stage" },
  { name: "list_workshop_cost_lines", level: "read", words: "Bill lines in work in progress not on a job yet" },
  { name: "list_workshop_cost_splits", level: "read", words: "Bill lines put on workshop jobs and each job's share" },
  { name: "workshop_work_in_progress", level: "read", words: "Work in progress by job, tied to the ledger" },
];

/** Changing jobs and batches. */
export const WORKSHOP_CHANGE_WORDS: readonly AiToolWords[] = [
  { name: "move_workshop_job", level: "draft", words: "Move a workshop job to a stage, as the board does" },
  { name: "add_workshop_job_photo", level: "draft", words: "Put a photo on a workshop job" },
  { name: "add_workshop_job_photos", level: "draft", words: "Put photos on several workshop jobs" },
  { name: "change_workshop_batch", level: "draft", words: "Change a batch's note details and due-back day" },
  { name: "list_workshop_rates", level: "read", words: "List the usual casting and plating rates" },
  { name: "workshop_still_to_pay", level: "read", words: "See what's still to pay casters and platers" },
  { name: "set_workshop_rate", level: "full", words: "Set a usual casting or plating rate" },
  { name: "remove_workshop_rate", level: "full", words: "Take a usual rate off, after confirming" },
  { name: "link_workshop_job_to_order", level: "draft", words: "Tie a hand-added workshop job to its shop order" },
  { name: "set_workshop_status_tag", level: "draft", words: "Say which stage a shop's order tag means" },
  { name: "add_workshop_job", level: "draft", words: "Add a workshop job for an order taken outside the shop" },
  { name: "change_workshop_job", level: "draft", words: "Change a workshop job's metal, plating, kit, promised day or note" },
  { name: "record_workshop_stage", level: "draft", words: "Record a workshop stage once you say it's happened" },
  { name: "set_workshop_product_kind", level: "draft", words: "Say whether a product is a piece to make, a kit or not a job" },
  { name: "send_workshop_batch", level: "draft", words: "Record pieces sent away for casting or plating" },
  { name: "receive_workshop_batch", level: "draft", words: "Record pieces back from casting or plating, with weights" },
];

/** Sharing out costs. */
export const WORKSHOP_COST_WORDS: readonly AiToolWords[] = [
  { name: "split_workshop_bill_line", level: "post", words: "Put a bill line's cost on workshop jobs" },
];

/** Undoing and removing. */
export const WORKSHOP_REMOVE_WORDS: readonly AiToolWords[] = [
  { name: "undo_workshop_stage", level: "full", words: "Undo a recorded workshop stage, after confirming" },
  { name: "remove_workshop_job", level: "full", words: "Remove a workshop job, after confirming" },
  { name: "set_workshop_turnaround", level: "full", words: "Set a workshop's usual turnaround" },
  { name: "remove_workshop_batch", level: "full", words: "Remove a casting or plating batch, after confirming" },
  { name: "remove_workshop_cost_split", level: "full", words: "Take a bill line's cost off workshop jobs, after confirming" },
];
