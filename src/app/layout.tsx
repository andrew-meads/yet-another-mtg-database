import type { Metadata } from "next";
import { Fira_Code } from "next/font/google";
import "./globals.css";
import { Providers } from "@/context/Providers";
import { getAuthSession } from "@/auth";
import { Toaster } from "@/components/ui/sonner";
import { getUserAppTheme } from "@/lib/server/userSettings";
import { APP_THEME_ATTRIBUTE, DEFAULT_APP_THEME } from "@/lib/appThemes";
import { themeFontVariables } from "./themeFonts";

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
  // Rendered onto <html> so the first frame is already themed (no flash while settings load).
  const appTheme = session ? await getUserAppTheme(session.user._id) : DEFAULT_APP_THEME;
  const themeAttribute = appTheme === DEFAULT_APP_THEME ? {} : { [APP_THEME_ATTRIBUTE]: appTheme };

  return (
    <html lang="en" className={themeFontVariables} suppressHydrationWarning {...themeAttribute}>
      <body className={`${firaCode.variable} antialiased`}>
        <Providers session={session} appTheme={appTheme}>
          {children}
        </Providers>
        <Toaster />
      </body>
    </html>
  );
}
