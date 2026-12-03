import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { pageRange, pdfPages, pdfText } from "@/lib/ai/pdf-parts";

async function madeUpPdf(pages: string[]): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const words of pages) doc.addPage([400, 300]).drawText(words, { x: 30, y: 200, size: 14, font });
  return Buffer.from(await doc.save());
}

describe("reading a PDF in parts for the AI", () => {
  it("gives a PDF's words page by page, with the page count", async () => {
    const read = await pdfText(await madeUpPdf(["Paddock twelve Olsen P 32", "Paddock nine pH 5.8", "Signed by the lab"]));
    expect(read.pages).toBe(3);
    expect(read.text).toBe("## Page 1\nPaddock twelve Olsen P 32\n\n## Page 2\nPaddock nine pH 5.8\n\n## Page 3\nSigned by the lab");
  });

  it("cuts some pages out as a smaller PDF", async () => {
    const whole = await madeUpPdf(["one", "two", "three", "four"]);
    const cut = await pdfPages(whole, pageRange("2-3"));
    expect(cut.pages).toBe(4);
    expect((await pdfText(cut.content)).text).toBe("## Page 1\ntwo\n\n## Page 2\nthree");
    // A run past the end stops at the last page; a start past the end is refused.
    expect((await pdfText((await pdfPages(whole, pageRange("4-9"))).content)).pages).toBe(1);
    await expect(pdfPages(whole, pageRange("5"))).rejects.toThrow("That PDF has 4 pages.");
  });

  it("reads page ranges and refuses ones that make no sense", () => {
    expect(pageRange("3")).toEqual({ first: 3, last: 3 });
    expect(pageRange(" 2 - 5 ")).toEqual({ first: 2, last: 5 });
    expect(() => pageRange("0")).toThrow("counted from 1");
    expect(() => pageRange("5-2")).toThrow("counted from 1");
    expect(() => pageRange("1-11")).toThrow("At most 10 pages at a time.");
    expect(() => pageRange("all")).toThrow('one page ("3")');
  });

  it("says so when a file isn't a PDF it can read", async () => {
    await expect(pdfText(Buffer.from("not a pdf"))).rejects.toThrow("couldn't be read");
    await expect(pdfPages(Buffer.from("not a pdf"), { first: 1, last: 1 })).rejects.toThrow("couldn't be read");
  });
});
