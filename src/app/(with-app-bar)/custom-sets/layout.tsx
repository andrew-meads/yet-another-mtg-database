import { getAuthSession } from "@/auth";
import { redirect } from "next/navigation";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Custom sets" };

export default async function CustomSetsLayout({ children }: React.PropsWithChildren) {
  const session = await getAuthSession();
  if (!session) return redirect("/login");

  return <main className="mx-auto w-full max-w-3xl p-6">{children}</main>;
}
