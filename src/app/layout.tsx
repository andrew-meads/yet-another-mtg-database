import type { Metadata } from "next";
import { Roboto, Fira_Code } from "next/font/google";
import "./globals.css";
import { Providers } from "@/context/Providers";
import { getAuthSession } from "@/auth";
import { Toaster } from "@/components/ui/sonner";

const roboto = Roboto({
  variable: "--font-roboto",
  subsets: ["latin"],
  weight: ["300", "400", "500", "700"]
});

const firaCode = Fira_Code({
  variable: "--font-fira-code",
  subsets: ["latin"]
});

export const metadata: Metadata = {
  // Pages set their own title (a segment's `metadata`, or `useDocumentTitle` for
  // collection/deck names); the template appends the site name.
  title: { default: "Yet Another MTG Database", template: "%s · YAMTG DB" },
  description: "Magic: The Gathering card database and collection manager"
};

export default async function RootLayout({ children }: Readonly<React.PropsWithChildren>) {
  const session = await getAuthSession();

  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${roboto.variable} ${firaCode.variable} antialiased`}>
        <Providers session={session}>{children}</Providers>
        <Toaster />
      </body>
    </html>
  );
}
