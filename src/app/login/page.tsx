import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  const viewer = await getViewer();
  if (viewer) redirect(`/${viewer.role}`);
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <section className="flex flex-col justify-between gap-10 bg-rail px-6 py-8 text-rail-foreground sm:px-12 lg:py-12">
        <p className="font-semibold text-white">Prudent Monitoring</p>
        <div className="max-w-md">
          <h1 className="text-3xl leading-tight font-semibold text-white sm:text-4xl">Verified records of the trades your capital finances</h1>
          <p className="mt-4 leading-relaxed">Prudent inspects each transaction independently. Investors and the businesses they finance see the same published findings.</p>
        </div>
        <p className="text-sm">Demonstration system. All businesses and figures are fictional.</p>
      </section>
      <section className="flex items-center px-6 py-10 sm:px-12"><LoginForm /></section>
    </main>
  );
}
