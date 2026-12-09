"use client";

import { getProviders, signIn } from "next-auth/react";
import type { ClientSafeProvider } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { TerminalSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function LoginPage() {
  const searchParams = useSearchParams();
  const error = searchParams.get("error");

  // The dev-login button is shown only when the server registered the dev-only
  // Credentials provider (AUTH_DEV_LOGIN, never in production) — mirrored here
  // via /api/auth/providers so no flag needs threading to the client.
  const [providers, setProviders] = useState<Record<string, ClientSafeProvider> | null>(null);
  useEffect(() => {
    getProviders().then(setProviders);
  }, []);
  const hasDevLogin = Boolean(providers?.["dev-login"]);

  const handleGoogleSignIn = async () => {
    await signIn("google", { callbackUrl: "/search" });
  };

  const handleDevSignIn = async () => {
    await signIn("dev-login", { callbackUrl: "/search" });
  };

  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1 text-center">
          <CardTitle>
            <h1 className="text-2xl font-bold">Welcome</h1>
          </CardTitle>
          <CardDescription>
            Sign in to access your Magic: The Gathering card collection
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col items-center space-y-4">
          {error && (
            <div className="bg-destructive/10 border-destructive/20 text-destructive w-full rounded-md border p-3 text-center text-sm">
              {error === "AccessDenied"
                ? "Access denied. Your account is not authorized to access this application."
                : "An error occurred during sign in. Please try again."}
            </div>
          )}
          <Button
            onClick={handleGoogleSignIn}
            className="flex w-full max-w-xs cursor-pointer items-center justify-center gap-3"
            size="lg"
            variant="outline"
          >
            <svg className="size-5" viewBox="0 0 24 24">
              <path
                fill="currentColor"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="currentColor"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="currentColor"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="currentColor"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            Sign in with Google
          </Button>
          {hasDevLogin && (
            <Button
              onClick={handleDevSignIn}
              className="flex w-full max-w-xs cursor-pointer items-center justify-center gap-3"
              size="lg"
              variant="secondary"
            >
              <TerminalSquare className="size-5" />
              Continue as dev user
            </Button>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
