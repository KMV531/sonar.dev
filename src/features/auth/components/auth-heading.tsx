import type { ReactNode } from "react";

/** Le titre des pages de connexion, et sa phrase d'explication. */
export function AuthHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-6">
      <h1 className="font-heading text-2xl leading-tight font-bold tracking-[-0.02em] text-heading">
        {title}
      </h1>
      {children && <p className="mt-1.5 text-sm text-muted-foreground">{children}</p>}
    </div>
  );
}
