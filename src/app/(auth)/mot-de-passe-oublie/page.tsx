import type { Metadata } from "next";

import { AuthHeading } from "@/features/auth/components/auth-heading";
import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";

export const metadata: Metadata = { title: "Mot de passe oublié" };

export default function ResetPasswordPage() {
  return (
    <>
      <AuthHeading title="Mot de passe oublié">
        Un code par e-mail, puis tu choisis le nouveau.
      </AuthHeading>
      <ResetPasswordForm />
    </>
  );
}
