import { createAuthClient } from "better-auth/react";

// Same-origin: requests go to /api/auth/* and are rewritten to the Elysia API.
export const authClient = createAuthClient();
export const { signIn, signUp, signOut, useSession } = authClient;
