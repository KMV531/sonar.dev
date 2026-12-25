import { z } from "zod";

// Les variables de l'app, vérifiées au démarrage : next.config.ts importe ce fichier,
// donc `next dev`, `next build` et `next start` s'arrêtent si l'une manque.
// Chaque étape ajoute les siennes ici et dans .env.example.

const postgresUrl = z.url({
  protocol: /^postgres(ql)?$/,
  error: "doit être une URL postgresql://",
});

const schema = z.object({
  // Neon, URL poolée : l'app et les tâches de fond.
  DATABASE_URL: postgresUrl,
});

export type Env = z.infer<typeof schema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source);
  if (!result.success) {
    const lines = result.error.issues.map((issue) => {
      const name = issue.path.join(".");
      const missing = issue.code === "invalid_type" && source[name] === undefined;
      return `  - ${name} : ${missing ? "manquante" : issue.message}`;
    });
    throw new Error(
      `Variables d'environnement invalides :\n${lines.join("\n")}\n` +
        "Copie .env.example en .env et remplis les valeurs.",
    );
  }
  return result.data;
}

export const env = parseEnv(process.env);
