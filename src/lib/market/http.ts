/** GET with a timeout and one retry; these public feeds time out now and then. */
export async function get(url: string, timeoutMs = 12_000): Promise<Response> {
  let last: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(timeoutMs), headers: { "User-Agent": "Mozilla/5.0 (compatible; price-refresh)" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res;
    } catch (e) {
      last = e;
    }
  }
  throw last instanceof Error ? last : new Error("Request failed");
}
