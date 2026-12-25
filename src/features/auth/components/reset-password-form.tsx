"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

import { authErrorMessage } from "../errors";
import { CodeField, Field, FormMessage } from "./fields";

/** Mot de passe oublié : l'adresse, puis le code reçu et le nouveau mot de passe. */
export function ResetPasswordForm() {
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  // Vrai quand le mot de passe est changé mais que la connexion automatique a échoué :
  // le code est consommé, il ne faut plus proposer de le renvoyer.
  const [passwordChanged, setPasswordChanged] = useState(false);

  const [requestError, requestCode, requesting] = useActionState(
    async (_: string | null, form: FormData) => {
      const value = String(form.get("email") ?? "").trim();
      const { error } = await authClient.emailOtp.requestPasswordReset({ email: value });
      if (error) return authErrorMessage(error);
      setEmail(value);
      return null;
    },
    null,
  );

  const [resetError, reset, resetting] = useActionState(async (_: string | null, form: FormData) => {
    if (!email) return null;
    const otp = String(form.get("code") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const { error } = await authClient.emailOtp.resetPassword({ email, otp, password });
    if (error) return authErrorMessage(error);
    // Le mot de passe est changé et les autres sessions fermées : on se connecte avec le nouveau.
    const signIn = await authClient.signIn.email({ email, password, rememberMe: true });
    if (signIn.error) {
      setPasswordChanged(true);
      return null;
    }
    router.replace("/");
    router.refresh();
    return null;
  }, null);

  if (passwordChanged) {
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="text-sm text-subtle">
          Ton mot de passe est changé. Connecte-toi avec le nouveau.
        </p>
        <Link href="/connexion" className="text-sm">
          Aller à la connexion
        </Link>
      </div>
    );
  }

  if (!email) {
    return (
      <form action={requestCode} className="flex flex-col gap-4">
        <Field label="E-mail" name="email" type="email" autoComplete="email" required />
        <FormMessage error={requestError} />
        <Button type="submit" disabled={requesting} className="h-10">
          {requesting ? "Envoi…" : "Recevoir un code"}
        </Button>
        <p className="text-sm text-muted-foreground">
          <Link href="/connexion">Retour à la connexion</Link>
        </p>
      </form>
    );
  }

  return (
    <form action={reset} className="flex flex-col gap-4">
      <p className="text-sm text-subtle">
        Si un compte existe pour <b className="font-medium text-foreground">{email}</b>, un code
        à 6 chiffres vient de partir. Il est valable 10 minutes.
      </p>
      <CodeField />
      <Field
        label="Nouveau mot de passe"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={10}
        required
        hint="10 caractères au moins."
      />
      <FormMessage error={resetError} />
      <Button type="submit" disabled={resetting} className="h-10">
        {resetting ? "Enregistrement…" : "Changer le mot de passe"}
      </Button>
      <Button type="button" variant="ghost" onClick={() => setEmail(null)} className="h-10">
        Changer d&apos;adresse
      </Button>
    </form>
  );
}
