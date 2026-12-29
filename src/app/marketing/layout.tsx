import { AppShell } from "@/components/app-shell";
import { loadPageWorkspace } from "@/lib/auth/page-workspace";

// Reads the session/database on every request; never prerender.
export const dynamic = "force-dynamic";

/** Marketing is its own app: the same sign-in and organisations, its own top bar. */
export default async function MarketingLayout({ children }: LayoutProps<"/marketing">) {
  const workspace = await loadPageWorkspace();
  return (
    <AppShell app="marketing" {...workspace}>
      {children}
    </AppShell>
  );
}
