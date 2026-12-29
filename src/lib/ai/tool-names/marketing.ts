import type { AiToolWords } from "@/lib/ai/tool-names";

export const MARKETING_WORDS: readonly AiToolWords[] = [
  { name: "list_marketing_campaigns", level: "read", words: "Marketing campaigns and their plans" },
  { name: "list_marketing_ads", level: "read", words: "Ads being planned and made" },
  { name: "get_marketing_results", level: "read", words: "Views, what ads cost, which are doing well and what to boost" },
  { name: "create_marketing_campaign", level: "draft", words: "Plan a marketing campaign" },
  { name: "update_marketing_campaign", level: "draft", words: "Change a campaign's plan" },
  { name: "create_marketing_ad", level: "draft", words: "Make an ad for you to check" },
  { name: "update_marketing_ad", level: "draft", words: "Change an ad's words, look or day" },
  { name: "set_marketing_ad_picture", level: "draft", words: "Put a picture on an ad" },
];
