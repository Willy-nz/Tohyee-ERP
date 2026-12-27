import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { parseBankAmount } from "@/lib/bank/formats/common";
import { RowError } from "@/lib/spreadsheets/delimited";
import { readCamt053 } from "@/lib/bank/formats/statements";
import { parseDelimited } from "@/lib/spreadsheets/delimited";
import { readXlsxRows } from "@/lib/spreadsheets/xlsx";
import { readDbf, readShp } from "@/lib/farming/formats";
import { htmlToText } from "@/lib/farming/mail-providers";

/** A minimal .xlsx (just the parts Tohyee reads); the reader doesn't check CRCs. */
function xlsx(sheets: Record<string, string | Buffer>): Buffer {
  const parts: Array<{ name: string; data: Buffer; size: number }> = Object.entries(sheets).map(([name, content]) => {
    const raw = typeof content === "string" ? Buffer.from(content) : content;
    return { name, data: typeof content === "string" ? deflateRawSync(raw) : raw, size: typeof content === "string" ? raw.length : 10 };
  });
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const part of parts) {
    const name = Buffer.from(part.name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(part.data.length, 18);
    local.writeUInt32LE(part.size, 22);
    local.writeUInt16LE(name.length, 26);
    locals.push(local, name, part.data);
    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50, 0);
    header.writeUInt16LE(8, 10);
    header.writeUInt32LE(part.data.length, 20);
    header.writeUInt32LE(part.size, 24);
    header.writeUInt16LE(name.length, 28);
    header.writeUInt32LE(offset, 42);
    central.push(header, name);
    offset += 30 + name.length + part.data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(parts.length, 8);
  end.writeUInt16LE(parts.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

const sheet = (rows: string) => `<worksheet><sheetData>${rows}</sheetData></worksheet>`;
const cell = (ref: string, value: string) => `<c r="${ref}" t="inlineStr"><is><t>${value}</t></is></c>`;

describe("reading .xlsx files safely", () => {
  it("reads an ordinary sheet", () => {
    const file = xlsx({ "xl/worksheets/sheet1.xml": sheet(`<row r="1">${cell("A1", "Date")}${cell("B1", "Amount")}</row><row r="2">${cell("A2", "2026-10-01")}<c r="B2"><v>12.5</v></c></row>`) });
    expect(readXlsxRows(file)).toEqual([["Date", "Amount"], ["2026-10-01", "12.5"]]);
  });

  it("doesn't pad up to a huge row number", () => {
    const file = xlsx({ "xl/worksheets/sheet1.xml": sheet(`<row r="1048576">${cell("A1048576", "Last")}</row><row r="99999999">${cell("A1", "Later")}</row>`) });
    expect(readXlsxRows(file)).toEqual([["Last"], ["Later"]]);
  });

  it("refuses a cell past Excel's last column", () => {
    expect(() => readXlsxRows(xlsx({ "xl/worksheets/sheet1.xml": sheet(`<row r="1">${cell("XFE1", "x")}</row>`) }))).toThrow("past Excel's last column");
    expect(() => readXlsxRows(xlsx({ "xl/worksheets/sheet1.xml": sheet(`<row r="1">${cell("AAAAAAAA1", "x")}</row>`) }))).toThrow("past Excel's last column");
    expect(readXlsxRows(xlsx({ "xl/worksheets/sheet1.xml": sheet(`<row r="1">${cell("XFD1", "x")}</row>`) }))[0].length).toBe(16_384);
  });

  it("stops at the row limit, and at too many cells", () => {
    const rows = Array.from({ length: 30 }, (_, index) => `<row r="${index + 1}">${cell(`A${index + 1}`, "x")}</row>`).join("");
    expect(() => readXlsxRows(xlsx({ "xl/worksheets/sheet1.xml": sheet(rows) }), 20)).toThrow("more than 20 rows");
    const wide = Array.from({ length: 200 }, (_, index) => `<row r="${index + 1}">${cell(`XFD${index + 1}`, "x")}</row>`).join("");
    expect(() => readXlsxRows(xlsx({ "xl/worksheets/sheet1.xml": sheet(wide) }))).toThrow("too large to import");
  });

  it("only unpacks the sheet it reads", () => {
    const file = xlsx({
      "xl/worksheets/sheet1.xml": sheet(`<row r="1">${cell("A1", "Kept")}</row>`),
      // Not valid deflate data: unpacking it would fail.
      "xl/worksheets/sheet2.xml": Buffer.from("not deflate data"),
    });
    expect(readXlsxRows(file)).toEqual([["Kept"]]);
  });

  it("reads or refuses sheets with missing closing tags quickly", () => {
    const quickly = (parts: Record<string, string>) => {
      const file = xlsx(parts);
      const started = performance.now();
      try {
        readXlsxRows(file);
      } catch (error) {
        expect(error).toBeInstanceOf(RowError);
      }
      expect(performance.now() - started).toBeLessThan(1000);
    };
    const good = sheet(`<row r="1">${cell("A1", "Kept")}</row>`);
    const many = 200_000;
    quickly({ "xl/sharedStrings.xml": `<sst>${"<si>".repeat(many)}</sst>`, "xl/worksheets/sheet1.xml": good });
    quickly({ "xl/sharedStrings.xml": `<sst><si>${"<t>".repeat(many)}</si></sst>`, "xl/worksheets/sheet1.xml": good });
    quickly({ "xl/worksheets/sheet1.xml": sheet("<row>".repeat(many)) });
    quickly({ "xl/worksheets/sheet1.xml": sheet(`<row>${"<c>".repeat(many)}</row>`) });
    quickly({ "xl/worksheets/sheet1.xml": sheet(`<row><c>${"<v>".repeat(many)}</c></row>`) });
    quickly({ "xl/worksheets/sheet1.xml": sheet(`<row>${"<c ".repeat(many)}`) });
    quickly({ "xl/workbook.xml": "<sheet ".repeat(many), "xl/_rels/workbook.xml.rels": "<Relationship ".repeat(many), "xl/worksheets/sheet1.xml": good });
  });

  it("reads shared strings, formulas, true or false, links between parts and prefixed tags", () => {
    const file = xlsx({
      "xl/workbook.xml": '<x:workbook xmlns:x="m" xmlns:r="r"><x:sheets><x:sheet name="One" sheetId="1" r:id="rId7"/><x:sheet name="Two" r:id="rId1"/></x:sheets></x:workbook>',
      "xl/_rels/workbook.xml.rels": '<Relationships><Relationship Target="worksheets/sheet1.xml" Id="rId1"/><Relationship Id="rId7" Target="/xl/worksheets/first.xml"/></Relationships>',
      "xl/sharedStrings.xml": '<sst><si><t xml:space="preserve">Tom &amp; Co </t></si><si/><si><r><t>Two </t></r><r><rPr/><t>runs</t></r></si></sst>',
      "xl/worksheets/first.xml":
        '<x:worksheet xmlns:x="m"><x:sheetData><x:row r="1"><x:c r="A1" t="s"><x:v>0</x:v></x:c><x:c r="C1" t="s"><x:v>2</x:v></x:c></x:row><x:row r="2"/>' +
        '<x:row r="3"><x:c r="A3"><x:f>A1&gt;2</x:f><x:v>86.250000000000014</x:v></x:c><x:c t="b"><x:v>1</x:v></x:c><x:c t="str"><x:f>x</x:f><x:v>a&lt;b</x:v></x:c><x:c r="E3" t="s"><x:v>1</x:v></x:c></x:row></x:sheetData></x:worksheet>',
      "xl/worksheets/sheet1.xml": sheet(`<row r="1">${cell("A1", "Not this one")}</row>`),
    });
    expect(readXlsxRows(file)).toEqual([["Tom & Co ", "", "Two runs"], ["86.25", "TRUE", "a<b", "", ""]]);
  });
});

describe("reading other files safely", () => {
  const many = 200_000;
  const quickly = <T>(run: () => T): T => {
    const started = performance.now();
    const result = run();
    expect(performance.now() - started).toBeLessThan(1000);
    return result;
  };

  it("reads a CAMT.053 file with missing closing tags quickly", () => {
    for (const tag of ["<Ntry>", "<Bal>", "<Acct>", "<Ntry", "<", "<Amt "]) {
      expect(quickly(() => readCamt053(`<BkToCstmrStmt>${tag.repeat(many)}`)).lines).toEqual([]);
    }
    expect(quickly(() => readCamt053(`<Ntry>${"<Ustrd>".repeat(many)}</Ntry>`)).lines).toEqual([]);
  });

  it("turns HTML into text quickly, and as before", () => {
    for (const tag of ["<script", "<style>", "<", "<br ", "<script></style>"]) quickly(() => htmlToText(tag.repeat(many)));
    expect(htmlToText("<style>p{}</style><p>Hi <b>there</b></p><SCRIPT>x</SCRIPT>1 &lt; 2<br/>end <> a < b")).toBe(" Hi there \n 1 < 2\nend <> a < b");
  });

  it("reads very long cells quickly", () => {
    expect(() => quickly(() => parseBankAmount(`1${" ".repeat(many)}2`))).toThrow("isn't an amount");
    expect(quickly(() => parseDelimited(`${" ".repeat(many)}x${'"'.repeat(many)},b`))[0]).toHaveLength(2);
    expect(parseDelimited('a, "b ""c""",""\nd,"e\nf",g"h')).toEqual([["a", 'b "c"', ""], ["d", "e\nf", 'g"h']]);
  });

  it("refuses damaged shapefiles rather than reading them for ever", () => {
    const shp = Buffer.alloc(120);
    shp.writeInt32BE(9994, 0);
    shp.writeInt32LE(5, 32);
    shp.writeInt32BE(-4, 104);
    expect(() => readShp(shp)).toThrow("damaged");
    const dbf = Buffer.alloc(64);
    dbf.writeUInt32LE(4_000_000_000, 4);
    dbf.writeUInt16LE(33, 8);
    expect(() => readDbf(dbf, "latin1")).toThrow("damaged");
  });
});
