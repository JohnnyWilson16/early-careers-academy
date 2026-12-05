import { describe, expect, it } from "vitest";
import { detectFileKind, MATERIAL_UPLOAD_KINDS, sanitizeFileName, SUBMISSION_UPLOAD_KINDS } from "@/lib/validation/files";
import { toCsv } from "@/lib/utils/csv";

describe("detectFileKind", () => {
  it("accepts a matching extension and MIME type", () => {
    expect(detectFileKind("notes.PDF", "application/pdf", MATERIAL_UPLOAD_KINDS)).toBe("PDF");
  });
  it("refuses a mismatched extension and MIME type", () => {
    expect(detectFileKind("notes.pdf", "image/png", MATERIAL_UPLOAD_KINDS)).toBeNull();
  });
  it("refuses executables and kinds outside the allow-list", () => {
    expect(detectFileKind("run.exe", "application/x-msdownload", SUBMISSION_UPLOAD_KINDS)).toBeNull();
    expect(detectFileKind("code.zip", "application/zip", MATERIAL_UPLOAD_KINDS)).toBeNull();
    expect(detectFileKind("code.zip", "application/zip", SUBMISSION_UPLOAD_KINDS)).toBe("ARCHIVE");
  });
});

describe("sanitizeFileName", () => {
  it("removes path segments and unsafe characters", () => {
    expect(sanitizeFileName("../../etc/passwd")).toBe("passwd");
    expect(sanitizeFileName("C:\\temp\\a<b>.txt")).toBe("a_b_.txt");
    expect(sanitizeFileName("")).toBe("file");
  });
});

describe("toCsv", () => {
  it("quotes commas, quotes and new lines", () => {
    expect(toCsv(["a", "b"], [["x,y", 'say "hi"']])).toBe('a,b\r\n"x,y","say ""hi"""\r\n');
  });
  it("neutralizes spreadsheet formulas", () => {
    expect(toCsv(["v"], [["=SUM(A1)"], ["+1"], ["-2"], ["@x"]])).toBe("v\r\n'=SUM(A1)\r\n'+1\r\n'-2\r\n'@x\r\n");
  });
  it("writes empty cells for null values and ISO dates", () => {
    expect(toCsv(["a", "b"], [[null, new Date("2026-01-01T00:00:00Z")]])).toBe("a,b\r\n,2026-01-01T00:00:00.000Z\r\n");
  });
});
