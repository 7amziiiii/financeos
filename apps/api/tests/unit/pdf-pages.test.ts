import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { countPdfPages } from "../../src/modules/ai/capture/preprocess.js";

const file = (...objects: Buffer[]) => Buffer.concat([Buffer.from("%PDF-1.7\n", "latin1"), ...objects, Buffer.from("%%EOF\n", "latin1")]);
const packed = (first: number, data: Buffer) =>
  Buffer.concat([Buffer.from(`1 0 obj\n<< /Type /ObjStm /N 1 /First ${first} >>\nstream\n`, "latin1"), data, Buffer.from("\nendstream\nendobj\n", "latin1")]);

describe("counting the pages of a PDF made to waste time", () => {
  it("stops at the first stream that unpacks to more than a document holds", () => {
    const bomb = packed(4, deflateSync(Buffer.alloc(80 * 1024 * 1024, 32)));
    const pdf = file(...Array.from({ length: 150 }, () => bomb));
    const started = performance.now();
    expect(countPdfPages(pdf)).toBeNull();
    expect(performance.now() - started).toBeLessThan(2_000);
  });

  it("does not read the same bytes again for every offset", () => {
    const size = 8 * 1024 * 1024;
    const head = `${Array.from({ length: 4_000 }, (_, i) => `${i} ${i % 2 ? size : 0}`).join(" ")} `;
    const pdf = file(packed(head.length, deflateSync(Buffer.concat([Buffer.from(head, "latin1"), Buffer.alloc(size, 32)]))));
    const started = performance.now();
    expect(countPdfPages(pdf)).toBeNull();
    expect(performance.now() - started).toBeLessThan(2_000);
  });

  it("says it cannot tell when some of the pages are in a part it cannot read", () => {
    const seen = Buffer.from("3 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\n", "latin1");
    expect(countPdfPages(file(seen, packed(4, Buffer.from("not readable"))))).toBeNull();
  });

  it("does not take the number of another object for the page count", () => {
    const page = "<< /Type /Page /Parent 2 0 R >>";
    const pdf = file(
      Buffer.from(`2 0 obj\n<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 15 0 R >>\nendobj\n3 0 obj\n${page}\nendobj\n4 0 obj\n${page}\nendobj\n`, "latin1"),
    );
    expect(countPdfPages(pdf)).toBe(2);
  });
});
