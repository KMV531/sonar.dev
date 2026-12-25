"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

import { authErrorMessage } from "../errors";
import { Field, FormMessage } from "./fields";
import { VerifyEmailStep } from "./verify-email-step";

export function SignInForm() {
  const router = useRouter();
  // Rempli si l'adresse n'est pas encore confirmée : Better Auth vient d'envoyer un code.
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);

  function goToBrief() {
    router.replace("/");
    router.refresh();
  }

  const [error, signIn, pending] = useActionState(async (_: string | null, form: FormData) => {
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const { error } = await authClient.signIn.email({ email, password, rememberMe: true });
    if (error?.code === "EMAIL_NOT_VERIFIED") {
      setUnverifiedEmail(email);
      return null;
    }
    if (error) return authErrorMessage(error);
    goToBrief();
    return null;
  }, null);

  if (unverifiedEmail) {
    return <VerifyEmailStep email={unverifiedEmail} onVerified={goToBrief} />;
  }

  return (
    <form action={signIn} className="flex flex-col gap-4">
      <Field label="E-mail" name="email" type="email" autoComplete="email" required />
      <Field label="Mot de passe" name="password" type="password" autoComplete="current-password" required />
      <FormMessage error={error} />
      <Button type="submit" disabled={pending} className="h-10">
        {pending ? "Connexion…" : "Se connecter"}
      </Button>
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <Link href="/mot-de-passe-oublie">Mot de passe oublié ?</Link>
        <Link href="/inscription">Premier lancement</Link>
      </div>
    </form>
  );
}
