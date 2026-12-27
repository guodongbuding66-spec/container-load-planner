import { describe, expect, it } from "vitest";
import { translateDiagnostic } from "./translate-ui";
import { SUPPORTED_LANGUAGES } from "./ui-locales";
import { prepareUiLanguage } from "./ui-supplement";

const diagnostics = [
  "Excel 读取超过 30 秒，请精简清单后重试。",
  "Excel 读取线程异常，当前输入未修改。",
  "Excel 文件不能超过 5 MB。",
  "Excel 文件不是完整的 XLSX 文件。",
  "不支持分卷、ZIP64 或过多条目的 Excel 文件。",
  "Excel 压缩目录损坏。",
  "Excel 文件加密或解压后过大，请使用精简清单。",
  "Excel 压缩目录越界。",
  "Excel 数据数量无效，最多支持 10,000 行和 100 列。",
  "Excel 不能包含公式，请粘贴为数值后再导入。",
  "Excel 含不支持的单元格类型。",
  "CSV 中没有可导入的数据行。",
] as const;

describe("spreadsheet import diagnostics", () => {
  it("translates ZIP, worker and cell validation errors at display time", async () => {
    for (const { code } of SUPPORTED_LANGUAGES) {
      await prepareUiLanguage(code);
      const messages = diagnostics.map((text) => translateDiagnostic(text, code));
      expect(new Set(messages).size).toBe(diagnostics.length);
      for (const [index, text] of diagnostics.entries()) {
        const message = messages[index];
        expect(message).toBeTruthy();
        if (code === "zh") expect(message).toBe(text);
        else expect(message).not.toBe(text);
        if (code !== "zh" && code !== "en") expect(message).not.toBe(translateDiagnostic(text, "en"));
        if (!["zh", "zh-TW", "ja"].includes(code)) expect(message).not.toMatch(/[一-鿿]/u);
        for (const identifier of ["Excel", "XLSX", "CSV", "ZIP64"]) {
          if (text.includes(identifier)) expect(message).toContain(identifier);
        }
      }
      expect(translateDiagnostic("SKU-ABC-42", code)).toBe("SKU-ABC-42");
    }
  });
});
