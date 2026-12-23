import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { simulateSesame } from "@/lib/market/simulated";
import { toNairaPerTonne } from "@/lib/market/units";
import { parsePinkSheet } from "@/lib/market/world-bank";
import { parseYahoo } from "@/lib/market/yahoo";

describe("unit conversion", () => {
  it("converts soybean cents per bushel to naira per tonne", () => {
    // 1,000 cents = $10 a bushel = $367.437 a tonne
    expect(toNairaPerTonne(1000, "US cents/bushel", 1000)).toBeCloseTo(367_437, 0);
  });
  it("converts dollars per kilogram", () => expect(toNairaPerTonne(12.62, "USD/kg", 1400)).toBeCloseTo(17_668_000, 0));
  it("refuses a unit it does not know", () => expect(() => toNairaPerTonne(1, "USD/lb", 1)).toThrow(/Unknown/));
});

describe("Yahoo parser", () => {
  const body = (meta: object, extra: object = {}) => ({ chart: { result: [{ meta, indicators: { quote: [{}] }, ...extra }], error: null } });
  it("dates a thinly traded contract by its last trade, not by today", () => {
    expect(parseYahoo(body({ regularMarketPrice: 12.62, regularMarketTime: 1794927990 }))).toEqual([{ price: 12.62, asOf: new Date("2026-11-17") }]);
  });
  it("skips empty days", () => {
    const quotes = parseYahoo(body({}, { timestamp: [1790000000, 1790086400], indicators: { quote: [{ close: [null, 1250] }] } }));
    expect(quotes.map((q) => q.price)).toEqual([1250]);
  });
  it("rejects an empty or changed response", () => {
    expect(() => parseYahoo(body({}))).toThrow(/No trades/);
    expect(() => parseYahoo({ finance: {} })).toThrow();
  });
});

describe("World Bank parser", () => {
  const book = (header: string) => zipSync({
    "xl/workbook.xml": strToU8('<sheets><sheet name="Notes" r:id="r1"/><sheet name="Monthly Prices" sheetId="2" r:id="r2"/></sheets>'),
    "xl/_rels/workbook.xml.rels": strToU8('<Relationship Id="r1" Target="worksheets/a.xml"/><Relationship Id="r2" Target="worksheets/b.xml"/>'),
    "xl/sharedStrings.xml": strToU8(`<si><t>${header}</t></si><si><t>2026M10</t></si><si><t>2026M11</t></si><si><t>..</t></si>`),
    "xl/worksheets/b.xml": strToU8('<row r="5"><c r="C5" t="s"><v>0</v></c></row><row r="6"><c r="A6" t="s"><v>1</v></c><c r="C6"><v>470.5</v></c></row><row r="7"><c r="A7" t="s"><v>2</v></c><c r="C7" t="s"><v>3</v></c></row>'),
  });
  it("reads the named column and skips missing months", () => {
    expect(parsePinkSheet(book("Soybeans"), "Soybeans", 12)).toEqual([{ price: 470.5, asOf: new Date("2026-10-31") }]);
  });
  it("fails loudly if the column is renamed", () => expect(() => parsePinkSheet(book("Beans"), "Soybeans", 12)).toThrow(/No Soybeans/));
});

it("simulated prices are repeatable", () => {
  const now = new Date("2026-12-23T10:00:00Z");
  expect(simulateSesame(now)).toEqual(simulateSesame(now));
});
