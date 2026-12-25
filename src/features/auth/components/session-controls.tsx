"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

/**
 * Prolonge la session quand tu reviens. Les pages lisent la session sans la réécrire
 * (un Server Component ne peut pas poser de cookie) : cet appel à /api/auth/get-session
 * le fait, au plus une fois par jour côté Better Auth.
 */
export function SessionRefresh() {
  useEffect(() => {
    void authClient.getSession();
  }, []);
  return null;
}

export function SignOutButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  return (
    <div className="flex items-center gap-3">
      {failed && (
        <p role="alert" className="text-sm text-destructive-foreground">
          La déconnexion n&apos;a pas marché. Réessaie.
        </p>
      )}
      <Button
        variant="ghost"
        className="h-10"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setFailed(false);
            const { error } = await authClient.signOut();
            // Tant que la session n'est pas fermée côté serveur, on reste ici.
            if (error) {
              setFailed(true);
              return;
            }
            router.replace("/connexion");
            router.refresh();
          })
        }
      >
        {pending ? "Déconnexion…" : "Se déconnecter"}
      </Button>
    </div>
  );
}
