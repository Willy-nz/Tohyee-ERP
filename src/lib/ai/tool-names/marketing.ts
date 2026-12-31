import type { AiToolWords } from "@/lib/ai/tool-names";

export const MARKETING_WORDS: readonly AiToolWords[] = [
  { name: "get_marketing_overview", level: "read", words: "Marketing at a glance: your brand, campaigns and what needs doing" },
  { name: "get_marketing_campaign", level: "read", words: "One campaign, its ads and what it has spent" },
  { name: "get_marketing_ad_picture", level: "read", words: "Look at an ad's picture" },
  { name: "list_marketing_campaigns", level: "read", words: "Marketing campaigns and their plans" },
  { name: "list_marketing_ads", level: "read", words: "Ads being planned and made" },
  { name: "get_marketing_results", level: "read", words: "Views, what ads cost, which are doing well and what to boost" },
  { name: "list_marketing_ideas", level: "read", words: "Hooks, customers' own words and saved posts" },
  { name: "add_marketing_ideas", level: "draft", words: "Add hooks, customers' own words or saved posts" },
  { name: "update_marketing_idea", level: "draft", words: "Change an idea, but never a customer's words" },
  { name: "create_marketing_campaign", level: "draft", words: "Plan a marketing campaign" },
  { name: "update_marketing_campaign", level: "draft", words: "Change a campaign's plan" },
  { name: "create_marketing_ad", level: "draft", words: "Make an ad for you to check" },
  { name: "create_marketing_ads", level: "draft", words: "Plan several ads at once, for you to check" },
  { name: "copy_marketing_ad", level: "draft", words: "Copy an ad, such as in another shape" },
  { name: "update_marketing_ad", level: "draft", words: "Change an ad's words, look or day" },
  { name: "set_marketing_ad_picture", level: "draft", words: "Put a picture on an ad" },
  { name: "discard_marketing_ad", level: "full", words: "Discard an ad an AI made, after confirming" },
  { name: "update_marketing_brand", level: "draft", words: "Save what an AI should know about your brand" },
];
