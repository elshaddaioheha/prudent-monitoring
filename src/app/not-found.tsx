import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md px-6 py-24">
      <h1 className="text-xl font-semibold">Record not found</h1>
      <p className="mt-2 text-muted-foreground">It does not exist, or your account does not have access to it.</p>
      <Link href="/" className="mt-4 inline-block font-medium text-primary underline underline-offset-4">Go to your dashboard</Link>
    </main>
  );
}
