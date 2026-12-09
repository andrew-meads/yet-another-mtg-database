import type { Metadata } from "next";

export const metadata: Metadata = { title: "Scan cards" };

export default function ScanLayout({ children }: React.PropsWithChildren) {
  return children;
}
