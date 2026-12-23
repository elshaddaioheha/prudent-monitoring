import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Opens an evidence file through a one-minute link. Both lookups run as the viewer, so drafts stay private. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await createClient();
  const { data } = await db.from("evidence").select("storage_path").eq("id", id).maybeSingle();
  const signed = data && (await db.storage.from("evidence").createSignedUrl(data.storage_path, 60)).data;
  if (!signed) return new Response("This file does not exist or you do not have access to it.", { status: 404 });
  return NextResponse.redirect(signed.signedUrl);
}
