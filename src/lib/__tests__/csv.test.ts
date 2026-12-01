import { describe, expect, it } from "vitest";
import { toCsv, todayStamp } from "../csv";

describe("toCsv", () => {
  it("joins rows with CRLF and escapes separators, quotes and newlines", () => {
    const csv = toCsv([
      ["Name", "Note"],
      ["Plain", "ok"],
      ["Comma, Inc.", 'He said "hi"'],
      ["Multi", "line1\nline2"],
      [null, undefined],
    ]);

    expect(csv).toBe(
      [
        "Name,Note",
        "Plain,ok",
        '"Comma, Inc.","He said ""hi"""',
        "Multi,\"line1\nline2\"",
        ",",
      ].join("\r\n")
    );
  });

  it("stringifies booleans and numbers", () => {
    expect(toCsv([[true, false, 0, 12.5]])).toBe("true,false,0,12.5");
  });

  it("handles an empty dataset", () => {
    expect(toCsv([])).toBe("");
  });
});

describe("todayStamp", () => {
  it("returns a YYYY-MM-DD date", () => {
    expect(todayStamp()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
