/** CF-06: verify canonical services, integration, and browser privacy in a real static build. */
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { startStaticRelease } from './serve-static-release.mjs';

const output = process.env.QA_OUTPUT_DIR || 'outputs/service-navigation';
const release = await startStaticRelease(process.env.QA_EXPORT_DIR || 'out');
let browser;
try {
  await mkdir(output, { recursive: true });
  browser = await chromium.launch({ headless: true, executablePath: process.env.QA_CHROMIUM_EXECUTABLE || undefined });
  for (const [width, height, lang] of [[390,844,'zh'],[1280,720,'en'],[390,844,'en'],[1280,720,'zh']]) {
    const context = await browser.newContext({ viewport: { width, height }, acceptDownloads: true });
    try {
      await context.addInitScript(value => localStorage.setItem('cargo-fit-language', value), lang);
      const page = await context.newPage();
      const path = name => output + '/' + width + '-' + lang + '-' + name + '.png';
      const go = async url => {
        const response = await page.goto(release.url + url);
        assert.equal(response.status(), 200);
        await page.waitForFunction(value => document.documentElement.lang.startsWith(value), lang);
      };
      const menu = async () => {
        const toggle = page.locator('.mobile-topbar-toggle');
        if (await toggle.isVisible() && await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
      };
      await go('/app');
      await page.locator('main[aria-busy="false"]').waitFor();
      await menu();
      await page.locator('.workspace-role-menu summary').click();
      assert.equal(await page.locator('.workspace-role-menu button').count(), 5);
      assert.equal(await page.locator('.workspace-role-menu').getByText(/开发者中心|Developer/).count(), 0);
      await page.locator('.workspace-resources summary').click();
      await page.getByTestId('ext-link-integrations').click();
      await page.waitForURL('**/integrations');
      const sdk = page.getByRole('button', { name: /Python/ }).first();
      await sdk.click();
      assert.equal(await sdk.getAttribute('aria-pressed'), 'true');
      assert.match(await page.locator('main pre').innerText(), /import/);
      await page.screenshot({ path: path('integrations'), fullPage: true });
      await go('/app');
      await page.locator('main[aria-busy="false"]').waitFor();
      await menu();
      await page.locator('.workspace-help-menu > summary').click();
      const exportButton = page.getByRole('button', { name: /导出本项目接口数据|Export project integration data/ });
      await exportButton.click();
      const sourceDialog = page.getByRole('dialog');
      assert.equal(await sourceDialog.getByRole('link', { name: /开发者文档|developer docs/ }).getAttribute('href'), '/integrations');
      const dl = page.waitForEvent('download');
      await sourceDialog.getByRole('button', { name: /下载接口数据样例|Download integration example/ }).click();
      const json = JSON.parse(await readFile(await (await dl).path(), 'utf8'));
      assert.equal(json.schema, 'cargo-fit-integration-v1');
      await page.keyboard.press('Escape');
      await sourceDialog.waitFor({ state: 'hidden' });
      await menu();
      await page.locator('.workspace-help-menu > summary').click();
      await page.locator('.workspace-help-menu').getByRole('link', { name: /服务方案|Service plans/ }).click();
      await page.waitForURL('**/pricing');
      assert.equal(await page.locator('main article').count(), 4);
      assert.equal(await page.locator('main').getByRole('checkbox').count(), 0);
      await page.screenshot({ path: path('pricing'), fullPage: true });
      await go('/app');
      await page.locator('main[aria-busy="false"]').waitFor();
      await menu();
      const openAccount = () => page.getByRole('button', { name: /账号与云项目|Account and cloud projects/ }).click();
      const toggle = page.getByRole('checkbox', { name: /阻止订单和现场资料上传|Block cargo and field data uploads/ });
      await openAccount();
      await toggle.check();
      assert.equal(await page.evaluate(() => localStorage.getItem('cargofit.localPrivacyMode')), '1');
      await page.screenshot({ path: path('privacy'), fullPage: true });
      await page.reload();
      await page.locator('main[aria-busy="false"]').waitFor();
      await menu();
      await openAccount();
      assert.equal(await toggle.isChecked(), true);
      await toggle.uncheck();
      assert.equal(await page.evaluate(() => localStorage.getItem('cargofit.localPrivacyMode')), '0');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2));
      console.log(`PASS ${width}×${height} ${lang}: services, developer docs, project JSON, persistent browser privacy`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser?.close();
  await release.close();
}
