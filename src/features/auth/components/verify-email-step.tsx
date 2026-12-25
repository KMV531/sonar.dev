"use client";

import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

import { authErrorMessage } from "../errors";
import { CodeField, FormMessage } from "./fields";

/**
 * Confirmer son adresse avec le code reçu. Better Auth ouvre la session dès que le code
 * est bon (autoSignInAfterVerification), puis `onVerified` emmène vers le brief.
 */
export function VerifyEmailStep({ email, onVerified }: { email: string; onVerified: () => void }) {
  const [info, setInfo] = useState<string | null>(null);

  const [error, verify, pending] = useActionState(async (_: string | null, form: FormData) => {
    const otp = String(form.get("code") ?? "").trim();
    const { error } = await authClient.emailOtp.verifyEmail({ email, otp });
    if (error) return authErrorMessage(error);
    onVerified();
    return null;
  }, null);

  async function resend() {
    setInfo(null);
    const { error } = await authClient.emailOtp.sendVerificationOtp({
      email,
      type: "email-verification",
    });
    setInfo(error ? authErrorMessage(error) : "Nouveau code envoyé.");
  }

  return (
    <form action={verify} className="flex flex-col gap-4">
      <p className="text-sm text-subtle">
        Un code à 6 chiffres vient de partir à <b className="font-medium text-foreground">{email}</b>.
        Il est valable 10 minutes.
      </p>
      <CodeField />
      <FormMessage error={error} info={info} />
      <Button type="submit" disabled={pending} className="h-10">
        {pending ? "Vérification…" : "Confirmer"}
      </Button>
      <Button type="button" variant="ghost" onClick={resend} className="h-10">
        Renvoyer un code
      </Button>
    </form>
  );
}
