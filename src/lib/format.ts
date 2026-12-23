const LAGOS = "Africa/Lagos";
const whole = new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat("en-NG", { maximumFractionDigits: 2 });

export const naira = (n: number) => `${n < 0 ? "−" : ""}₦${whole.format(Math.abs(n))}`;
/** ₦130m style, for headline figures. Falls back to the full amount below a million. */
export const nairaShort = (n: number) => {
  const a = Math.abs(n), sign = n < 0 ? "−" : "";
  if (a >= 1e9) return `${sign}₦${compact.format(a / 1e9)}bn`;
  if (a >= 1e6) return `${sign}₦${compact.format(a / 1e6)}m`;
  return naira(n);
};
export const tonnes = (n: number) => `${compact.format(n)} t`;
export const pct = (n: number) => `${compact.format(n)}%`;
export const amount = (n: number) => compact.format(n);
export const date = (d: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: d.length === 10 ? "UTC" : LAGOS }).format(new Date(d));
export const dateTime = (d: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: LAGOS }).format(new Date(d));
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: LAGOS }).format(new Date());
export const fileSize = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
export const label = (s: string) => (s.charAt(0).toUpperCase() + s.slice(1)).replaceAll("_", " ");
