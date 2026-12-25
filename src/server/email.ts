import "server-only";

import { getAppEnv } from "@/env";

export type CodePurpose = "email-verification" | "forget-password" | "sign-in" | "change-email";

type Email = { subject: string; text: string; html: string };

const intro: Record<CodePurpose, string> = {
  "email-verification": "Voici ton code pour confirmer ton adresse sur sonar.",
  "forget-password": "Voici ton code pour choisir un nouveau mot de passe sur sonar.",
  "sign-in": "Voici ton code de connexion à sonar.",
  "change-email": "Voici ton code pour changer l'adresse de ton compte sonar.",
};

/** Le contenu de l'e-mail qui porte un code. Sans lien : on tape le code dans sonar. */
export function codeEmail(purpose: CodePurpose, code: string, minutes: number): Email {
  const subject = `${code} est ton code sonar`;
  const outro = `Il expire dans ${minutes} minutes. Si tu n'as rien demandé, ignore cet e-mail.`;
  const text = `${intro[purpose]}\n\n${code}\n\n${outro}`;
  const html = `<div style="font-family:Inter,system-ui,sans-serif;font-size:15px;line-height:1.5;color:#0b1f1a">
<p>${intro[purpose]}</p>
<p style="font:600 28px/1.2 'JetBrains Mono',ui-monospace,monospace;letter-spacing:0.2em;margin:20px 0">${code}</p>
<p style="color:#4a615c">${outro}</p>
</div>`;
  return { subject, text, html };
}

/** Envoie un e-mail avec l'API de Resend. Lève une erreur si Resend refuse. */
export async function sendEmail(to: string, email: Email): Promise<void> {
  const { RESEND_API_KEY, EMAIL_FROM } = getAppEnv();
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: EMAIL_FROM, to: [to], ...email }),
  });
  if (!response.ok) {
    // Le corps de la réponse dit pourquoi (domaine non vérifié, quota…), sans secret.
    throw new Error(`Resend a refusé l'e-mail (${response.status}) : ${await response.text()}`);
  }
}
