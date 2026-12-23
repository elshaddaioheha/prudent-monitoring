"use client";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="max-w-md py-10">
      <h1 className="text-xl font-semibold">This page could not be loaded</h1>
      <p className="mt-2 text-muted-foreground">Your records are unaffected. Check your connection and try again.</p>
      <Button className="mt-4" onClick={reset}>Try again</Button>
    </div>
  );
}
