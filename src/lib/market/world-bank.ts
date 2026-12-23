import { strFromU8, unzipSync } from "fflate";
import { get } from "./http";
import type { RawQuote } from "./types";

export const WORLD_BANK_PAGE = "https://www.worldbank.org/en/research/commodity-markets";
const FALLBACK = "https://thedocs.worldbank.org/en/doc/74e8be41ceb20fa0da750cda2f6b9e4e-0050012026/related/CMO-Historical-Data-Monthly.xlsx";

const text = (xml: string) => xml.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").trim();

/** Reads one commodity column from the "Monthly Prices" sheet of the Pink Sheet workbook. */
export function parsePinkSheet(file: Uint8Array, column: string, months: number): RawQuote[] {
  const zip = unzipSync(file);
  const read = (name: string) => {
    const part = zip[name];
    if (!part) throw new Error(`Workbook part missing: ${name}`);
    return strFromU8(part);
  };
  const strings = [...read("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => text(m[1]));
  const rid = /<sheet [^>]*name="Monthly Prices"[^>]*r:id="([^"]+)"/.exec(read("xl/workbook.xml"))?.[1];
  const rel = [...read("xl/_rels/workbook.xml.rels").matchAll(/<Relationship [^>]*>/g)].map((m) => m[0]).find((r) => r.includes(`Id="${rid}"`));
  const target = rel && /Target="([^"]+)"/.exec(rel)?.[1];
  if (!rid || !target) throw new Error("Monthly Prices sheet not found");

  let col: string | undefined;
  const out: RawQuote[] = [];
  for (const [, row] of read(`xl/${target.replace(/^\/?(xl\/)?/, "")}`).matchAll(/<row [^>]*>([\s\S]*?)<\/row>/g)) {
    const cells = new Map<string, string>();
    for (const [, ref, attrs, value] of row.matchAll(/<c r="([A-Z]+)\d+"([^>]*)>[\s\S]*?<v>([^<]*)<\/v>/g)) {
      cells.set(ref, /t="s"/.test(attrs) ? (strings[Number(value)] ?? "") : value);
    }
    col ??= [...cells].find(([, v]) => v === column)?.[0];
    const month = /^(\d{4})M(\d{2})$/.exec(cells.get("A") ?? "");
    const price = col ? Number(cells.get(col)) : NaN;
    // The figure is a monthly average, so it is dated to the end of its month.
    if (month && price > 0) out.push({ price, asOf: new Date(Date.UTC(Number(month[1]), Number(month[2]), 0)) });
  }
  if (!out.length) throw new Error(`No ${column} prices found in the workbook`);
  return out.slice(-months);
}

export async function fetchPinkSheet(column: string): Promise<RawQuote[]> {
  // The file's address changes each year, so look it up and fall back to the last known one.
  const link = await get(WORLD_BANK_PAGE).then((r) => r.text())
    .then((html) => /https:\/\/thedocs\.worldbank\.org\/[^"\s]*CMO-Historical-Data-Monthly\.xlsx/.exec(html)?.[0]).catch(() => undefined);
  const res = await get(link ?? FALLBACK, 25_000);
  return parsePinkSheet(new Uint8Array(await res.arrayBuffer()), column, 36);
}
