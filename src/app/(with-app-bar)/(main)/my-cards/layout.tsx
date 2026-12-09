import type { Metadata } from "next";

export const metadata: Metadata = { title: "My cards" };

export default function MyCardsLayout({ children }: React.PropsWithChildren) {
  return <div className="h-full flex-1 p-1">{children}</div>;
}
