import { ForgottenPasswordForm } from "@/components/auth/recovery-forms";
import { emailedLinksAvailable } from "@/lib/auth/account-recovery";

// Reads the server's email settings; never prerender.
export const dynamic = "force-dynamic";

export default async function ForgottenPasswordPage() {
  return <ForgottenPasswordForm available={await emailedLinksAvailable()} />;
}
