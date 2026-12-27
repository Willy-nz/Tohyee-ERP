import { ConfirmEmailForm } from "@/components/auth/recovery-forms";
import { getPageSession } from "@/lib/auth/page-session";

// Reads the session on every request; never prerender.
export const dynamic = "force-dynamic";

export default async function ConfirmEmailPage({ params }: PageProps<"/login/confirm-email/[token]">) {
  const session = await getPageSession();
  return <ConfirmEmailForm token={(await params).token} email={session?.user.email ?? null} />;
}
