import { ResetPasswordForm } from "@/components/auth/recovery-forms";

// Reads the token from the link; never prerender.
export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({ searchParams }: PageProps<"/login/reset-password">) {
  const params = await searchParams;
  return <ResetPasswordForm token={typeof params.token === "string" ? params.token : ""} />;
}
