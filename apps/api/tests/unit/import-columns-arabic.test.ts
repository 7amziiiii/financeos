import { describe, expect, it } from "vitest";
import { decodeText, guessMapping, parseImportFile } from "../../src/modules/integrations/imports/parse.js";

it.each(["التصنيف", "الفئة"])("recognises %s as the category column", (header) => {
  expect(guessMapping(["التاريخ", "البيان", "المبلغ", header])).toMatchObject({ category: header });
});

/** The bytes a program saves `text` as in an older Windows encoding. */
function encode(text: string, encoding: "windows-1256" | "windows-1252"): Buffer {
  const table = new Map(Array.from({ length: 256 }, (_, byte) => [new TextDecoder(encoding).decode(Uint8Array.of(byte)), byte]));
  return Buffer.from(
    [...text].map((char) => {
      const byte = table.get(char);
      if (byte === undefined) throw new Error(`${char} is not in ${encoding}`);
      return byte;
    }),
  );
}

describe("CSV files saved by Excel on Windows", () => {
  it("reads an Arabic statement", async () => {
    const text = "التاريخ,الوصف,المبلغ,النوع\r\n2026-09-10,راتب شهر أيلول,1200.00,دائن\r\n2026-09-11,فاتورة كهرباء,90.50,مدين\r\n";
    const parsed = await parseImportFile("csv", encode(text, "windows-1256"));
    expect(guessMapping(parsed.headers)).toEqual({ date: "التاريخ", description: "الوصف", amount: "المبلغ", type: "النوع" });
    expect(parsed.rows[1]?.raw).toMatchObject({ الوصف: "فاتورة كهرباء", النوع: "مدين" });
  });

  it("reads Arabic descriptions under English headers", () => {
    const text = "Date,Description,Amount\r\n2026-09-10,Café,-5.00\r\n2026-09-11,سوبرماركت القدس VISA,-90.50\r\n";
    expect(decodeText(encode(text, "windows-1256"))).toBe(text);
  });

  it.each([
    "Datum,Beschreibung,Betrag\r\n2026-09-10,Bäckerei Müller Größe Straße,-5.00\r\n2026-09-11,Gebühr für Überweisung,-1.00\r\n",
    "Date,Libellé,Montant\r\n2026-09-10,Prélèvement à crédit reçu,-5.00\r\n2026-09-11,Créée,2.00\r\n",
    "Fecha,Descripción,Importe\r\n2026-09-10,Año Nuevo Peluquería,-5.00\r\n",
    "Datum,Text,Belopp\r\n2026-09-10,Köp på Åhléns Malmö,-5.00\r\n",
    "Data,Descrição,Valor\r\n2026-09-10,Transferência às nove não,-5.00\r\n",
  ])("keeps reading Western European files as before: %s", (text) => {
    expect(decodeText(encode(text, "windows-1252"))).toBe(text);
  });

  it("keeps reading UTF-8", () => {
    expect(decodeText(Buffer.from("\ufeffالتاريخ,المبلغ", "utf8"))).toBe("التاريخ,المبلغ");
  });
});
