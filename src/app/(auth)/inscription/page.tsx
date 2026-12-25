import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { AuthHeading } from "@/features/auth/components/auth-heading";
import { SignUpForm } from "@/features/auth/components/sign-up-form";
import { accountExists } from "@/features/auth/queries";

export const metadata: Metadata = { title: "Créer ton compte" };

export default function SignUpPage() {
  return (
    <>
      <AuthHeading title="Créer ton compte">
        Une seule fois, au premier lancement. Ensuite, cette page se ferme.
      </AuthHeading>
      <Suspense fallback={<div className="h-72" aria-busy="true" />}>
        <SignUpOrClosed />
      </Suspense>
    </>
  );
}

// Lit la base au moment de la requête : derrière un <Suspense>.
async function SignUpOrClosed() {
  await connection();
  if (await accountExists()) redirect("/connexion");
  return <SignUpForm />;
}
