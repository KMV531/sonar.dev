// Les erreurs de Better Auth, en français. Elles arrivent sous la forme { code, status }.

export type AuthError = { code?: string; status?: number; message?: string } | null | undefined;

const messages: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "E-mail ou mot de passe incorrect.",
  INVALID_PASSWORD: "E-mail ou mot de passe incorrect.",
  INVALID_EMAIL: "Cette adresse e-mail n'est pas valide.",
  EMAIL_NOT_VERIFIED: "Ton adresse n'est pas encore confirmée. Un code vient de partir.",
  PASSWORD_TOO_SHORT: "Le mot de passe doit faire au moins 10 caractères.",
  PASSWORD_TOO_LONG: "Le mot de passe est trop long (128 caractères au plus).",
  USER_ALREADY_EXISTS: "Le compte existe déjà : connecte-toi.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Le compte existe déjà : connecte-toi.",
  SIGN_UP_NOT_ALLOWED: "Cette adresse ne peut pas créer de compte.",
  INVALID_OTP: "Ce code n'est pas le bon.",
  OTP_EXPIRED: "Ce code a expiré. Demande-en un nouveau.",
  TOO_MANY_ATTEMPTS: "Trop d'essais avec ce code. Demande-en un nouveau.",
  USER_NOT_FOUND: "Aucun compte avec cette adresse.",
  // Coupure réseau : voir fetchOrNetworkError dans src/lib/auth-client.ts.
  NETWORK_ERROR: "Impossible de joindre sonar. Vérifie ta connexion, puis réessaie.",
};

export function authErrorMessage(error: AuthError): string {
  if (error?.status === 429) {
    return "Trop de tentatives. Attends une minute avant de réessayer.";
  }
  return (error?.code && messages[error.code]) || "Ça n'a pas marché. Réessaie dans un instant.";
}
