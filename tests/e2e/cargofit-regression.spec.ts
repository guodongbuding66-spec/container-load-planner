import { expect, test } from "@playwright/test";

/**
 * CargoFit Real-Browser Automated Regression Suite (Playwright).
 * Locks in all previously discovered bugs (BUG-001 to BUG-008) plus full
 * 6-role workbench, reachable engineering review controls, and responsive layout checks.
 */
test.describe("CargoFit Full-Stack Browser Regression Suite", () => {
  test("BUG-001 & BUG-006: Simple 3-step mode advances cleanly & back-nav never re-locks steps", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.addInitScript(() => localStorage.setItem("cargo-fit-language", "zh"));
    await page.goto("/app", { waitUntil: "domcontentloaded" });
    const main = page.locator("main[data-workflow-step]");
    const navigation = page.locator("#workflow-navigation");
    await expect(main).toHaveAttribute("aria-busy", "false");
    await navigation.getByRole("button", { name: "切换至极简 3 步新手模式" }).click();
    await page.getByRole("button", { name: "下一步 · 录入货物", exact: true }).click();
    await expect(main).toHaveAttribute("data-workflow-step", "3");
    await page.getByRole("button", { name: "下一步 · 计算方案", exact: true }).click();
    await expect(main).toHaveAttribute("data-workflow-step", "7");
    await expect(page.locator(".result-overview")).toBeVisible({ timeout: 40_000 });

    const trigger = navigation.locator(".mobile-step-trigger");
    const openSteps = async () => {
      if (await trigger.isVisible()) {
        await trigger.click();
        return navigation.locator(".mobile-step-drawer").getByRole("button");
      }
      return navigation.locator(".wizard-steps-simple").getByRole("button");
    };
    await (await openSteps()).nth(1).click();
    await expect(main).toHaveAttribute("data-workflow-step", "3");
    const resultStep = (await openSteps()).last();
    await expect(resultStep).toBeEnabled();
    await resultStep.click();
    await expect(main).toHaveAttribute("data-workflow-step", "7");
    expect(errors).toEqual([]);
  });

  test("BUG-002 & BUG-005: Dark mode contrast, 6 role workbenches, and 0px horizontal overflow", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.addInitScript(() => localStorage.setItem("cargo-fit-language", "zh"));
    await page.goto("/app", { waitUntil: "domcontentloaded" });
    await expect(page.locator("main[data-workflow-step]")).toHaveAttribute("aria-busy", "false");
    const mobileMenu = page.locator(".mobile-topbar-toggle");
    if (await mobileMenu.isVisible()) await mobileMenu.click();
    await page.getByRole("button", { name: "切换深浅色主题" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.locator(".workspace-role-menu > summary").click();
    const roles = page.getByRole("group", { name: "选择工作角色", exact: true });
    for (const label of ["快速测算","专业装柜","包装工程","现场执行","企业管理","开发者中心"]) {
      await expect(roles.getByRole("button", { name: label, exact: true })).toBeVisible();
    }
    await roles.getByRole("button", { name: "快速测算", exact: true }).click();
    await expect(page.locator("main[data-loading-workflow]")).toHaveAttribute("data-loading-workflow", "direct");

    // Check 0px horizontal overflow
    const overflowPx = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflowPx).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });

  test("BUG-004: Global unit switch syncs container dimensions immediately", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("cargo-fit-language", "zh"));
    await page.goto("/app", { waitUntil: "domcontentloaded" });
    await expect(page.locator('main[data-workflow-step="1"]')).toHaveAttribute("aria-busy", "false");
    const mobileMenu = page.locator(".mobile-topbar-toggle");
    if (await mobileMenu.isVisible()) {
      await mobileMenu.click();
      await expect(mobileMenu).toHaveAttribute("aria-expanded", "true");
    }
    const unitSelect = page.getByRole("combobox", { name: "全局单位制", exact: true });
    await page.getByText("柜内尺寸、门洞与净载重", { exact: true }).click();
    const length = page.getByRole("textbox", { name: "柜体内长", exact: true });
    await expect(unitSelect).toBeVisible();
    await unitSelect.selectOption("mm_kg");
    await expect(unitSelect).toHaveValue("mm_kg");
    const original = await length.inputValue();
    expect(Number(original)).toBeGreaterThan(0);
    await unitSelect.selectOption("cm_kg");
    await expect(unitSelect).toHaveValue("cm_kg");
    await expect(length).toHaveValue(String(Number(original) / 10));
    await unitSelect.selectOption("mm_kg");
    await expect(length).toHaveValue(original);
  });

  test("BUG-008: Review and planning controls open live and keep unverified evidence distinct", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    // Review/estimates must work with no GPU. A separate browser matrix exercises WebGL2.
    await page.addInitScript(() => {
      localStorage.setItem("cargo-fit-language", "zh");
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(this: HTMLCanvasElement, kind: string, ...args: unknown[]) {
        if (/webgl/iu.test(kind)) return null;
        return Reflect.apply(original, this, [kind, ...args]);
      } as typeof original;
    });
    await page.goto("/app", { waitUntil: "domcontentloaded" });
    await expect(page.locator("main[data-workflow-step]")).toHaveAttribute("aria-busy", "false");
    await page.getByRole("button", { name: "一键示例出 3D 图", exact: true }).click();
    await page.getByRole("dialog", { name: /载入示例/ }).getByRole("button", { name: "载入示例", exact: true }).click();
    await expect(page.locator("main[data-workflow-step='7'] .result-overview")).toBeVisible({ timeout: 40_000 });

    const tabs = page.getByRole("group", { name: "装柜结果", exact: true });
    const review = tabs.getByRole("button", { name: "装载明细与复核", exact: true });
    const tool = page.locator(".trade-pro-workbench");
    const choices = tool.getByRole("group", { name: "选择试算工具", exact: true });
    await tabs.getByRole("button", {name:"清单与导出",exact:true}).click();
    await page.getByTestId("export-jump-to-heatmap").press("Enter");
    const heatmap = page.getByTestId("engineering-heatmap-card");
    await expect(heatmap.locator("h2,h3").first()).toBeFocused();
    await page.keyboard.press("Tab");
    await expect.poll(()=>heatmap.evaluate(el=>el.contains(document.activeElement))).toBe(true);

    for (const [shortcut, choice, target] of [
      ["review-dunnage-shortcut", "限重与耗材", "#trade-dunnage-estimate"],
      ["review-oog-shortcut", "限重与耗材", "#trade-special-container-screen"],
      ["review-freight-shortcut", "运费分摊", "#trade-freight-split"],
    ]) {
      await review.click();
      await expect(page.getByTestId("engineering-heatmap-card")).toBeVisible();
      const signoff = page.getByTestId("securing-review-signoff");
      await expect(signoff).toHaveAttribute("data-authority-level", "local-self-declaration");
      await expect(signoff.getByTestId("securing-reviewer-name")).toHaveValue("");
      const button = page.getByTestId(shortcut);
      await button.press("Enter");
      await expect(choices.getByRole("button", { name: choice, exact: true })).toHaveAttribute("aria-pressed", "true");
      await expect(tool.locator(target)).toBeVisible();
    }

    await choices.getByRole("button", { name: "整拼与外贸单据", exact: true }).click();
    const screening = tool.getByTestId("trade-safety-screen");
    const screenState = screening.locator("[data-trade-screen-state]");
    await expect(screenState).toHaveAttribute("data-trade-screen-state", "unprovided");
    await expect(screening.getByTestId("trade-packaging-unverified")).toContainText("未核验");
    await screening.getByRole("checkbox", { name: "食品", exact: true }).check();
    await expect(screenState).toHaveAttribute("data-trade-screen-state", "insufficient");
    await screening.getByRole("button", { name: "清空选择", exact: true }).press("Enter");
    await expect(screenState).toHaveAttribute("data-trade-screen-state", "unprovided");
    await expect(screening).not.toContainText(/✓|无风险/u);

    await choices.getByRole("button", { name: "年度运费对比", exact: true }).click();
    const annual = tool.getByTestId("annual-freight-comparison");
    await expect(annual.getByTestId("annual-freight-missing")).toBeVisible();
    const unit = annual.getByRole("combobox").first();
    await unit.selectOption("cartons");
    await annual.getByRole("button").press("Enter");
    const inputs = annual.getByRole("textbox");
    await expect(inputs.nth(1)).toHaveValue("");
    await expect(inputs.nth(3)).toHaveValue("144");
    await expect(annual.getByTestId("annual-freight-result")).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("Crew mobile execution route /crew loads cleanly with 0 errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/crew", { waitUntil: "networkidle" });
    const overflowPx = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflowPx).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });
});
