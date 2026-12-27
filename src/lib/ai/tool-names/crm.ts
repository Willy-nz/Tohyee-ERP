import type { AiToolWords } from "@/lib/ai/tool-names";

/** The CRM and its messages. */
export const CRM_WORDS: readonly AiToolWords[] = [
  { name: "list_social_conversations", level: "read", words: "Instagram and Facebook Page conversations in CRM › Messages, if you may see them" },
  { name: "read_social_conversation", level: "read", words: "One Instagram or Facebook conversation: who wrote what" },
  { name: "list_crm_people", level: "read", words: "People in the CRM, with their company, email and phone" },
  { name: "list_leads", level: "read", words: "CRM leads, by status" },
  { name: "get_lead", level: "read", words: "One CRM lead" },
  { name: "create_lead", level: "draft", words: "Add a CRM lead" },
  { name: "update_lead", level: "draft", words: "Change a CRM lead, or mark it unqualified" },
  { name: "create_crm_person", level: "draft", words: "Add a person to the CRM, e.g. a Shopify customer" },
  { name: "update_crm_person", level: "draft", words: "Change a CRM person" },
  { name: "log_crm_activity", level: "draft", words: "Note a call, meeting or note on the CRM" },
  { name: "link_social_conversation", level: "draft", words: "Link an Instagram or Facebook conversation to a CRM person or lead" },
  { name: "start_lead_from_conversation", level: "draft", words: "Start a lead from an Instagram or Facebook conversation" },
  { name: "archive_crm_person", level: "full", words: "Archive a CRM person, after confirming" },
];
