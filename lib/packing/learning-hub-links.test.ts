import { expect, it } from "vitest";
import { learningHubLinks } from "./learning-hub-links";
import { SUPPORTED_LANGUAGES } from "./ui-locales";

it("localizes integration filenames and contact subjects without changing recipients", () => {
  const files = new Set<string>();
  for (const { code } of SUPPORTED_LANGUAGES) {
    const monthly = learningHubLinks(code, false);
    const yearly = learningHubLinks(code, true);
    expect(monthly.filename).toMatch(/^CargoFit_.+\.json$/);
    expect(monthly.filename).not.toMatch(/[\\/:*?"<>|]/);
    expect(monthly.filename).toBe(yearly.filename);
    files.add(monthly.filename);
    expect(monthly.download).toBe(yearly.download);
    if (code !== "en") expect(monthly.download).not.toContain("Download");
    expect(monthly.integration).toBe(yearly.integration);
    expect(monthly.team).not.toBe(yearly.team);
    expect(monthly.custom).not.toBe(yearly.custom);
    for (const link of [monthly.integration, monthly.team, yearly.team, monthly.custom, yearly.custom]) {
      const parsed = new URL(link);
      expect(parsed.protocol).toBe("mailto:");
      expect(parsed.pathname).toBe("1906761042@qq.com");
      const subject = parsed.searchParams.get("subject");
      expect(subject).toMatch(/^CargoFit · .+/);
      if (code !== "en") expect(subject).not.toMatch(/Monthly|Yearly|ERP integration|Team collaboration|Enterprise customization/);
    }
  }
  expect(files.size).toBe(14);
});
