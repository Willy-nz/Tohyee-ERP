import type { Menu } from "@/components/navigation";

/** The Chat app (TCH1, TCH10): the chats, and Review chats for owners and admins (TCH20). */
export const CHAT_MENUS: Menu[] = [
  { label: "Chat", href: "/chat", groups: [], area: ["/chat"] },
  { label: "Review chats", href: "/chat/review", groups: [], area: ["/chat/review"], minRole: "admin" },
];
