"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

import { authErrorMessage } from "../errors";
import { Field, FormMessage } from "./fields";
import { VerifyEmailStep } from "./verify-email-step";

export function SignUpForm() {
  const router = useRouter();
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);

  const [error, signUp, pending] = useActionState(async (_: string | null, form: FormData) => {
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    // Better Auth veut un nom : la partie avant @ suffit, sonar ne l'affiche pas.
    const name = email.split("@")[0] ?? email;
    const { error } = await authClient.signUp.email({ email, password, name });
    if (error) return authErrorMessage(error);
    setPendingEmail(email);
    return null;
  }, null);

  if (pendingEmail) {
    return (
      <VerifyEmailStep
        email={pendingEmail}
        onVerified={() => {
          router.replace("/");
          router.refresh();
        }}
      />
    );
  }

  return (
    <form action={signUp} className="flex flex-col gap-4">
      <Field
        label="E-mail"
        name="email"
        type="email"
        autoComplete="email"
        required
        hint="Celle qui est dans ALLOWED_EMAIL : aucune autre ne passe."
      />
      <Field
        label="Mot de passe"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={10}
        required
        hint="10 caractères au moins."
      />
      <FormMessage error={error} />
      <Button type="submit" disabled={pending} className="h-10">
        {pending ? "Création…" : "Créer le compte"}
      </Button>
      <p className="text-sm text-muted-foreground">
        Déjà un compte ? <Link href="/connexion">Se connecter</Link>
      </p>
    </form>
  );
}
