import { expect, it } from "vitest";
import { generateBatchMarks } from "./batch-marks";
import { codeLayout, type CodeConfig } from "./code-generator";
import { markCodeMessage } from "./mark-code-copy";
import { markLanguage } from "./mark-language";
import { SUPPORTED_LANGUAGES } from "./ui-registry";

const errors = [
  ["SKU,SKU\nA,A", "{{SKU}}", "SKU"],
  ["SKU,NO\nA", "{{SKU}}", "2"],
  ["SKU\nA", "{{ABSENT}}", "{{ABSENT}}"],
  ["SKU,NO\nA,", "{{NO}}", "{{NO}}"],
  ["SKU\nA", "{{", ""],
  ["SKU\n\"A", "{{SKU}}", ""],
  ["SKU\nA", "A".repeat(65537), "64 KiB"],
] as const;

it.each(SUPPORTED_LANGUAGES)("renders batch errors in $code and preserves user fields", ({code}) => {
  const { diagnostic, row, title, carton, order } = markLanguage(code);
  for (const text of [row, title, carton, order]) expect(text.length).toBeGreaterThan(0);
  const workerFailed = diagnostic("unrecognized failure");
  expect(workerFailed).not.toContain("unrecognized failure");
  for (const [csv, template, expected] of errors) {
    const result = generateBatchMarks(csv, template);
    expect(result.errors.length).toBeGreaterThan(0);
    const message = diagnostic(result.errors[0].message);
    expect(message).not.toBe(workerFailed);
    expect(message).toContain(expected);
    if (code !== "en") expect(message).not.toMatch(/Duplicate column header|Unknown template|Missing required|Expected|Unterminated|unclosed quoted|exceeding/i);
  }
});

const config: CodeConfig = {codeType:"code128", value:"X", width:100, height:32, showText:true};
it.each(SUPPORTED_LANGUAGES)("localizes invalid code content and dimensions in $code", ({code}) => {
  function issue(patch: Partial<CodeConfig>) {
    try { codeLayout({...config, ...patch}); }
    catch (error) {
      const message = markCodeMessage(error, code);
      expect(message).not.toMatch(/bwipp\.|\{[01]\}| \//);
      if (code !== "en") expect(message).not.toMatch(/Invalid code|Unknown variable|Increase the|Module width|digits|must each/i);
      return message;
    }
    throw Error("invalid code was unexpectedly accepted");
  }
  expect(issue({value:"{{sku}}"})).toContain("sku");
  expect(issue({codeType:"ean13", value:"1"})).toMatch(/12.*13/);
  expect(issue({value:""})).toContain("2048");
  expect(issue({height: 1})).toContain("1500");
  expect(issue({value: "X".repeat(100), width: 8})).toContain("0.254");
  expect(issue({codeType:"ean13", value:"6901234567891"})).toBe(markCodeMessage(new Error("vendor error"), code));
});
