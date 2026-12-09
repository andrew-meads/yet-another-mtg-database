import type { Metadata } from "next";

export const metadata: Metadata = { title: "Card search" };

export default function SearchLayout({ children }: React.PropsWithChildren) {
  return children;
}
