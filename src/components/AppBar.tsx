"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ModeToggle } from "./ui/ModeToggle";
import { Button } from "@/components/ui/button";
import OpenCollectionButtons from "./OpenCollectionButtons";
import { useSession, signOut } from "next-auth/react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  LogIn,
  LogOut,
  Camera,
  Search,
  FolderOpen,
  Settings,
  Layers,
  type LucideIcon
} from "lucide-react";
import Image from "next/image";

export default function AppBar() {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session, status } = useSession();

  const handleSignOut = async () => {
    await signOut({ callbackUrl: "/login" });
  };

  const handleSignIn = () => {
    router.push("/login");
  };

  return (
    <header className="bg-background border-b" data-theme-slot="appbar">
      <div className="w-full px-8 py-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            {/* The site name, not a heading: each page has its own h1. */}
            <Link
              href="/search"
              className="text-foreground flex shrink-0 items-center text-2xl font-bold"
              data-theme-slot="wordmark"
            >
              <span className="hidden 2xl:inline">Yet another MTG Database</span>
              <span className="2xl:hidden" title="Yet another MTG Database">
                YAMTG DB
              </span>
            </Link>
            <nav aria-label="Primary" className="flex min-w-0 flex-1 items-center gap-2">
              {status === "authenticated" && <MainNav pathname={pathname} />}
            </nav>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {status === "authenticated" && session?.user ? (
              <Tooltip>
                <DropdownMenu>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <button className="border-border hover:border-primary relative flex size-10 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 transition-colors">
                        {session.user.image ? (
                          <Image
                            src={session.user.image}
                            alt={session.user.name || "User"}
                            fill
                            sizes="40px"
                            className="object-cover"
                          />
                        ) : (
                          <div className="bg-primary/10 flex size-full items-center justify-center text-sm font-semibold">
                            {session.user.name?.charAt(0).toUpperCase() || "?"}
                          </div>
                        )}
                      </button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={handleSignOut}>
                      <LogOut className="mr-2 size-4" />
                      Sign out
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <TooltipContent>
                  <p>{session.user.name || session.user.email}</p>
                </TooltipContent>
              </Tooltip>
            ) : pathname === "/login" ? null : (
              <Button className="cursor-pointer" variant="outline" size="sm" onClick={handleSignIn}>
                <LogIn className="mr-2 size-4" />
                Login
              </Button>
            )}
            {status === "authenticated" && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    asChild
                    variant={pathname === "/custom-sets" ? "default" : "outline"}
                    size="icon"
                    className="size-10"
                  >
                    <Link href="/custom-sets" aria-label="Custom sets">
                      <Layers className="size-4" />
                    </Link>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Custom sets</TooltipContent>
              </Tooltip>
            )}
            {status === "authenticated" && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    asChild
                    variant={pathname === "/settings" ? "default" : "outline"}
                    size="icon"
                    className="size-10"
                  >
                    <Link href="/settings" aria-label="Settings">
                      <Settings className="size-4" />
                    </Link>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Settings</TooltipContent>
              </Tooltip>
            )}
            <ModeToggle />
          </div>
        </div>
      </div>
    </header>
  );
}

/**
 * Main navigation: the page links, then the pinned collection/deck buttons
 */
function MainNav({ pathname }: { pathname: string }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <div className="flex shrink-0 items-center gap-2">
        {NAV_LINKS.map(({ href, label, Icon }) => (
          <NavLink key={href} href={href} label={label} Icon={Icon} active={pathname === href} />
        ))}
      </div>

      <OpenCollectionButtons />
    </div>
  );
}

const NAV_LINKS = [
  { href: "/search", label: "Card Search", Icon: Search },
  { href: "/scan", label: "Scan", Icon: Camera },
  { href: "/my-cards", label: "My cards", Icon: FolderOpen }
] as const;

/**
 * A page link in the app bar. Below `lg` the label is visually hidden (icon only, with a
 * tooltip) so the pinned collections and decks keep some room on narrow windows.
 */
function NavLink({
  href,
  label,
  Icon,
  active
}: {
  href: string;
  label: string;
  Icon: LucideIcon;
  active: boolean;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button asChild variant={active ? "default" : "outline"} size="sm">
          <Link href={href} aria-current={active ? "page" : undefined}>
            <Icon className="size-4" aria-hidden />
            <span className="max-lg:sr-only">{label}</span>
          </Link>
        </Button>
      </TooltipTrigger>
      <TooltipContent className="lg:hidden">{label}</TooltipContent>
    </Tooltip>
  );
}
