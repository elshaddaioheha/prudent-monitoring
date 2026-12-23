"use client";
import { useRef } from "react";
import { addEvidence } from "@/app/prudent/actions";
import { Field, Select, useAction } from "@/components/form";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/browser";
import type { ActionResult } from "@/lib/types";
import { EVIDENCE_MAX, EVIDENCE_TYPES } from "@/lib/validation";

/** The file goes straight to private storage; only its details pass through our server. */
async function upload(reportId: string, form: FormData): Promise<ActionResult> {
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) return { ok: false, message: "Choose a file." };
  if (file.size > EVIDENCE_MAX) return { ok: false, message: "Files can be up to 10 MB." };
  if (!EVIDENCE_TYPES.includes(file.type)) return { ok: false, message: "Use a PDF, Word, Excel, JPG, PNG or WebP file." };
  const path = `${reportId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]+/g, "_").slice(-100)}`;
  const { error } = await createClient().storage.from("evidence").upload(path, file, { contentType: file.type });
  if (error) return { ok: false, message: "The file did not upload. Try again." };
  return addEvidence(reportId, { kind: form.get("kind"), file_name: file.name, storage_path: path, mime_type: file.type, size_bytes: file.size });
}

export function EvidenceUpload({ reportId }: { reportId: string }) {
  const ref = useRef<HTMLFormElement>(null);
  const { run, pending, failure } = useAction(() => ref.current?.reset());
  return (
    <form ref={ref} className="mt-4 grid gap-3 border-t pt-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); run(() => upload(reportId, f)); }}>
      <Select label="Type" name="kind" defaultValue="photograph" options={[["photograph", "Photograph"], ["document", "Document"], ["inspection_report", "Inspection report"]]} />
      <Field label="File" name="file" type="file" required accept={EVIDENCE_TYPES.join(",")} hint="PDF, Word, Excel or image, up to 10 MB." />
      {failure && <p role="alert" className="text-sm text-destructive">{failure.message}</p>}
      <div><Button type="submit" size="sm" variant="outline" disabled={pending}>{pending ? "Uploading…" : "Upload evidence"}</Button></div>
    </form>
  );
}
