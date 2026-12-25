"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

import { authErrorMessage } from "../errors";
import { CodeField, FormMessage } from "./fields";

type Message = { error?: string; info?: string } | null;

/**
 * Confirmer son adresse avec le code reçu. Better Auth ouvre la session dès que le code
 * est bon (autoSignInAfterVerification), puis `onVerified` emmène vers le brief.
 */
export function VerifyEmailStep({ email, onVerified }: { email: string; onVerified: () => void }) {
  // Une seule action pour les deux boutons, donc un seul message : le résultat du dernier
  // clic remplace le précédent (un « Nouveau code envoyé » efface « Ce code n'est pas le bon »).
  const [message, submit, pending] = useActionState(
    async (_: Message, form: FormData): Promise<Message> => {
      if (form.get("intent") === "resend") {
        const { error } = await authClient.emailOtp.sendVerificationOtp({
          email,
          type: "email-verification",
        });
        return error ? { error: authErrorMessage(error) } : { info: "Nouveau code envoyé." };
      }
      const otp = String(form.get("code") ?? "").trim();
      const { error } = await authClient.emailOtp.verifyEmail({ email, otp });
      if (error) return { error: authErrorMessage(error) };
      onVerified();
      return null;
    },
    null,
  );

  return (
    <form action={submit} className="flex flex-col gap-4">
      <p className="text-sm text-subtle">
        Un code à 6 chiffres vient de partir à <b className="font-medium text-foreground">{email}</b>.
        Il est valable 10 minutes.
      </p>
      <CodeField />
      <FormMessage error={message?.error} info={message?.info} />
      <Button type="submit" name="intent" value="verify" disabled={pending} className="h-10">
        {pending ? "Un instant…" : "Confirmer"}
      </Button>
      {/* formNoValidate : renvoyer un code ne demande pas d'avoir tapé le précédent. */}
      <Button
        type="submit"
        name="intent"
        value="resend"
        formNoValidate
        variant="ghost"
        disabled={pending}
        className="h-10"
      >
        Renvoyer un code
      </Button>
    </form>
  );
}
