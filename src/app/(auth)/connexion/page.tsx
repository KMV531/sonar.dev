import type { Metadata } from "next";

import { AuthHeading } from "@/features/auth/components/auth-heading";
import { SignInForm } from "@/features/auth/components/sign-in-form";

export const metadata: Metadata = { title: "Connexion" };

export default function SignInPage() {
  return (
    <>
      <AuthHeading title="Connexion">Ton brief t&apos;attend.</AuthHeading>
      <SignInForm />
    </>
  );
}
