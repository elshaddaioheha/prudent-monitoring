"use client";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { naira } from "@/lib/format";
import type { ActionResult } from "@/lib/types";

/** Runs a server action, reports the outcome and keeps what was typed if it fails. */
export function useAction(onSuccess?: () => void) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [failure, setFailure] = useState<Extract<ActionResult, { ok: false }> | null>(null);
  const run = (action: () => Promise<ActionResult>) => start(async () => {
    setFailure(null);
    try {
      const result = await action();
      if (!result.ok) { setFailure(result); toast.error(result.message); return; }
      toast.success(result.message);
      onSuccess?.();
      if (result.redirectTo) router.push(result.redirectTo);
    } catch {
      toast.error("The server could not be reached. Nothing was saved.");
    }
  });
  return { run, pending, failure };
}

export function ActionButton({ action, children, confirm, ...props }: { action: () => Promise<ActionResult>; confirm?: string } & Omit<React.ComponentProps<typeof Button>, "onClick">) {
  const { run, pending } = useAction();
  return <Button type="button" {...props} disabled={pending || props.disabled} onClick={() => { if (!confirm || window.confirm(confirm)) run(action); }}>{pending ? "Working…" : children}</Button>;
}

export function FormDialog({ trigger, title, description, submit, action, children, variant = "outline" }: {
  trigger: string; title: string; description?: string; submit: string; action: (form: FormData) => Promise<ActionResult>; children: React.ReactNode; variant?: "outline" | "default" | "ghost";
}) {
  const [open, setOpen] = useState(false);
  const { run, pending, failure } = useAction(() => setOpen(false));
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant={variant}>{trigger}</Button></DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription className={description ? undefined : "sr-only"}>{description ?? title}</DialogDescription></DialogHeader>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const form = new FormData(e.currentTarget); run(() => action(form)); }}>
          {children}
          {failure && <p role="alert" className="text-sm text-destructive">{failure.message}</p>}
          <Button type="submit" disabled={pending}>{pending ? "Saving…" : submit}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type FieldProps = { label: string; hint?: string; error?: string };
function Wrap({ id, label, hint, error, children }: FieldProps & { id: string; children: React.ReactNode }) {
  return (
    <div className="grid content-start gap-1.5">
      <Label htmlFor={id}>{label}</Label>{children}
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
export function Field({ label, hint, error, ...props }: FieldProps & React.ComponentProps<typeof Input>) {
  const id = useId();
  return <Wrap {...{ id, label, hint, error }}><Input id={id} aria-invalid={!!error} step={props.type === "number" ? "any" : undefined} {...props} /></Wrap>;
}
/** Large naira amounts are easy to mistype, so the grouped figure is echoed below. */
export function MoneyField({ label, hint, error, ...props }: FieldProps & React.ComponentProps<typeof Input>) {
  const [value, setValue] = useState(String(props.defaultValue ?? props.value ?? ""));
  const n = Number(value);
  return <Field label={label} error={error} hint={n > 0 ? naira(n) : hint} {...props} type="number" min={0} inputMode="decimal" onChange={(e) => { setValue(e.target.value); props.onChange?.(e); }} />;
}
export function Area({ label, hint, error, ...props }: FieldProps & React.ComponentProps<typeof Textarea>) {
  const id = useId();
  return <Wrap {...{ id, label, hint, error }}><Textarea id={id} aria-invalid={!!error} {...props} /></Wrap>;
}
export function Select({ label, hint, error, options, placeholder, ...props }: FieldProps & { options: [string, string][]; placeholder?: string } & Omit<React.ComponentProps<typeof NativeSelect>, "size">) {
  const id = useId();
  return (
    <Wrap {...{ id, label, hint, error }}>
      <div className="*:w-full"><NativeSelect id={id} aria-invalid={!!error} defaultValue={props.value === undefined ? (props.defaultValue ?? "") : undefined} {...props}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </NativeSelect></div>
    </Wrap>
  );
}
