import { getAuthSession } from "@/auth";
import { redirect } from "next/navigation";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsLayout({ children }: React.PropsWithChildren) {
  const session = await getAuthSession();
  if (!session) return redirect("/login");

  return <main className="mx-auto w-full max-w-2xl p-6">{children}</main>;
}
