import { emailOTPClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

// Better Auth côté navigateur. Les formulaires passent par lui, donc par /api/auth :
// c'est là que Better Auth compte les tentatives (pas dans les appels directs côté serveur).
export const authClient = createAuthClient({
  plugins: [emailOTPClient()],
});
