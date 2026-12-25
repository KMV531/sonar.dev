import "server-only";

import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError } from "better-auth/api";
import { emailOTP } from "better-auth/plugins/email-otp";

import { getAppEnv } from "@/env";
import { getDb } from "@/server/db";
import { codeEmail, sendEmail } from "@/server/email";

// La connexion de sonar : e-mail et mot de passe, codes envoyés par e-mail pour
// confirmer l'adresse et pour un mot de passe oublié. Un seul compte possible : le tien.

const { BETTER_AUTH_SECRET, BETTER_AUTH_URL, ALLOWED_EMAIL } = getAppEnv();

const DAY = 60 * 60 * 24;
const CODE_MINUTES = 10;

export const auth = betterAuth({
  appName: "sonar",
  secret: BETTER_AUTH_SECRET,
  baseURL: BETTER_AUTH_URL,
  database: prismaAdapter(getDb(), { provider: "postgresql" }),

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 10,
    // Un nouveau mot de passe ferme les sessions ouvertes ailleurs.
    revokeSessionsOnPasswordReset: true,
  },
  emailVerification: {
    sendOnSignUp: true,
    // Si l'adresse n'est pas encore confirmée, la connexion renvoie un code.
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
  },
  session: {
    expiresIn: 90 * DAY,
    // Prolongée au plus une fois par jour, quand tu reviens.
    updateAge: DAY,
  },
  rateLimit: {
    // Le compteur de tentatives vit en base : sur Vercel, la mémoire ne survit pas.
    // Better Auth limite déjà la connexion à 3 essais par 10 s et les codes à 3 par minute.
    storage: "database",
  },
  // La connexion par code seul : inutile, le code ne sert qu'à vérifier ou réinitialiser.
  disabledPaths: ["/sign-in/email-otp"],

  databaseHooks: {
    user: {
      create: {
        // Le verrou : aucune autre adresse ne peut créer de compte, quelle que soit la route.
        // 400 et pas 403 : Better Auth change un 403 en faux succès (« code envoyé ») pour
        // ne pas révéler quelles adresses existent. Ici, mieux vaut dire non clairement.
        async before(user) {
          if (user.email.toLowerCase() !== ALLOWED_EMAIL) {
            throw new APIError("BAD_REQUEST", {
              code: "SIGN_UP_NOT_ALLOWED",
              message: "Cette adresse ne peut pas créer de compte.",
            });
          }
        },
      },
    },
  },

  plugins: [
    emailOTP({
      overrideDefaultEmailVerification: true,
      disableSignUp: true,
      otpLength: 6,
      expiresIn: CODE_MINUTES * 60,
      allowedAttempts: 3,
      storeOTP: "hashed",
      async sendVerificationOTP({ email, otp, type }) {
        await sendEmail(email, codeEmail(type, otp, CODE_MINUTES));
      },
    }),
  ],
});
