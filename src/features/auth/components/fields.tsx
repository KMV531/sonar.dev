"use client";

import { type ComponentProps, useId } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** Un champ de formulaire : libellé, saisie, et une aide facultative en dessous. */
export function Field({
  label,
  hint,
  className,
  ...props
}: { label: string; hint?: string } & ComponentProps<typeof Input>) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className={cn("h-10 text-[15px]", className)}
        {...props}
      />
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

/** Le champ du code à 6 chiffres reçu par e-mail. */
export function CodeField({ label = "Code reçu par e-mail" }: { label?: string }) {
  return (
    <Field
      label={label}
      name="code"
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9]{6}"
      maxLength={6}
      required
      placeholder="123456"
      className="h-12 text-center font-mono text-xl tracking-[0.3em]"
    />
  );
}

/** Un message sous le formulaire : une erreur, ou une information. */
export function FormMessage({ error, info }: { error?: string | null; info?: string | null }) {
  if (error) {
    return (
      <p role="alert" className="text-sm text-destructive-foreground">
        {error}
      </p>
    );
  }
  if (info) {
    return (
      <p role="status" className="text-sm text-subtle">
        {info}
      </p>
    );
  }
  return null;
}
