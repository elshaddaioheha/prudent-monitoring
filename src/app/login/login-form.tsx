"use client";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";
import { signIn } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(signIn, null);
  const [email, setEmail] = useState("");
  return (
    <div className="w-full max-w-sm">
      <h2 className="text-xl font-semibold">Sign in</h2>
      <form action={action} className="mt-6 grid gap-4">
        <div className="grid gap-1.5">
          <Label htmlFor="email">Email address</Label>
          <Input id="email" name="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="password">Password</Label>
          <Input id="password" name="password" type="password" autoComplete="current-password" required />
        </div>
        {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
        <Button type="submit" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</Button>
      </form>
      <div className="mt-8 border-t pt-5">
        <p className="text-sm text-muted-foreground">Reviewing the demo? Choose an account to fill in its email, then use the password you were given.</p>
        <ul className="mt-3 grid gap-1">
          {DEMO_ACCOUNTS.map((a) => (
            <li key={a.email}>
              <button type="button" onClick={() => { setEmail(a.email); document.getElementById("password")?.focus(); }}
                className="flex w-full justify-between gap-3 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent focus-visible:outline-2">
                <span className="font-medium">{a.name}</span><span className="text-muted-foreground">{a.portal}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
