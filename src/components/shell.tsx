"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "@/app/login/actions";
import type { Viewer } from "@/lib/types";
import { cn } from "@/lib/utils";

const NAV = {
  prudent: [["Overview", "/prudent"], ["Transactions", "/prudent/transactions"], ["Clients", "/prudent/clients"], ["Market prices", "/prudent/market"]],
  investor: [["Portfolio", "/investor"], ["Market prices", "/investor/market"]],
  investee: [["My business", "/investee"], ["Market prices", "/investee/market"]],
} as const;
const PORTAL = { prudent: "Management portal", investor: "Investor portal", investee: "Investee portal" };

export function Shell({ viewer, children }: { viewer: Viewer; children: React.ReactNode }) {
  const path = usePathname();
  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[15rem_1fr]">
      <header className="flex flex-col gap-3 bg-rail px-4 py-3 text-rail-foreground lg:sticky lg:top-0 lg:h-dvh lg:gap-8 lg:px-5 lg:py-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-semibold text-white">Prudent Monitoring</p>
            <p className="text-sm">{PORTAL[viewer.role]}</p>
          </div>
          <form action={signOut} className="lg:hidden"><button className="rounded px-2 py-1 text-sm underline underline-offset-4">Sign out</button></form>
        </div>
        <nav aria-label="Main" className="-mx-1 flex gap-1 overflow-x-auto lg:flex-col">
          {NAV[viewer.role].map(([text, href]) => {
            const active = href === `/${viewer.role}` ? path === href : path.startsWith(href);
            return (
              <Link key={href} href={href} aria-current={active ? "page" : undefined}
                className={cn("rounded-md px-3 py-2 text-sm whitespace-nowrap hover:bg-white/10", active && "bg-white/15 font-medium text-white")}>{text}</Link>
            );
          })}
        </nav>
        <div className="mt-auto hidden border-t border-white/15 pt-4 text-sm lg:block">
          <p className="font-medium text-white">{viewer.organisation ?? viewer.name}</p>
          {viewer.organisation !== viewer.name && viewer.organisation && <p>{viewer.name}</p>}
          <form action={signOut}><button className="mt-2 underline underline-offset-4 hover:text-white">Sign out</button></form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl min-w-0 px-4 py-6 sm:px-8 sm:py-8">{children}</main>
    </div>
  );
}
