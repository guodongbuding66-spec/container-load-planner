import { describe, expect, it } from "vitest";
import { loadReviewCopy } from "./load-review-copy";
import { translateUi } from "./translate-ui";
import { SUPPORTED_LANGUAGES } from "./ui-registry";
import { prepareUiLanguage } from "./ui-supplement";

describe("per-container handling review", () => {
  for (const { code } of SUPPORTED_LANGUAGES) {
    it(code + " provides distinct review actions and equipment constraints", async () => {
      const copy = loadReviewCopy(code);
      const english = loadReviewCopy("en");
      expect(Object.keys(copy).sort()).toEqual(Object.keys(english).sort());
      expect(new Set([copy.previous, copy.next, copy.select, copy.onlyRisk, copy.nextRisk, copy.prevIssue]).size).toBe(6);
      expect(new Set([copy.shift, copy.offset, copy.truckMax, copy.reach, copy.reachMax, copy.usedFork, copy.minFork, copy.loadMin]).size).toBe(8);
      for (const [key, text] of Object.entries(copy)) {
        expect(text.trim()).toBeTruthy();
        expect(text).not.toMatch(/undefined|\ufffd|\[object Object\]/);
        if (!["zh", "zh-TW", "ja"].includes(code)) expect(text).not.toMatch(/[\u3400-\u9fff]/);
        if (code !== "en") expect(text).not.toBe(english[key as keyof typeof english]);
      }
      await prepareUiLanguage(code);
      const zoneVolume = translateUi("并集占用", code, "Union occupied");
      expect(zoneVolume).not.toMatch(/占領|점령|оккупирован|okupowana|Unie bezet|الاتحاد المحتل|Union besetzt|Union occupée|Unión ocupada|Unione occupata|União ocupada/);
      const freeMotion = translateUi("自由", code, "Free movement");
      expect(freeMotion).not.toBe(translateUi("免费版", code, "Free"));
      expect(translateUi("剩余有效容积", code, "Remaining usable volume")).not.toBe(translateUi("待打托", code, "Remaining"));
      expect(new Set([copy.scene, copy.back, copy.apply, copy.steps, copy.current, copy.loaded, copy.field, copy.unit]).size).toBe(8);
      expect(new Set([copy.rejected, copy.discard, copy.locked, copy.draft, copy.palletOutline]).size).toBe(5);
      const securing = translateUi("运输固定", code, "Transport securing");
      const terms = { zh:"运输固定", "zh-TW":"運輸固定", en:"Transport securing", de:"Ladungssicherung", fr:"Arrimage de la cargaison", es:"Sujeción de la carga", pt:"Fixação da carga", ja:"貨物の固縛", ko:"화물 고정", ar:"تثبيت الحمولة", ru:"Крепление груза", it:"Fissaggio del carico", pl:"Mocowanie ładunku", nl:"Ladingzekering" };
      expect(securing).toBe(terms[code]);
      const labels = [
        ["运输固定及空隙复核", "Transport securing and gap review"],
        ["车辆运输固定不适用", "No vehicle transport securing task applies."],
        ["普通装载不得将运输固定标为不适用", "Transport securing cannot be marked not-applicable on an ordinary container/vehicle loading plan."],
        ["几何与放置约束", "Geometry and placement rules"],
        ["并集占用", "Union occupied"],
        ["裁剪至柜内", "Clip to bounds"],
        ["清除越界区", "Remove invalid"],
        ["剩余有效容积", "Remaining usable volume"],
        ["自由", "Free movement"],
        ["订单号 PO", "PO No."],
        ["20GP 盈亏平衡点", "20GP Break-Even"],
        ["多方案分支 (A/B/C)", "Branches (A/B/C)"],
        ["三维偏移", "3D offset"],
        ["批量箱唛 PDF（连续箱号）", "Batch Shipping Marks PDF (Sequential C/NO.)"],
        ["FREE 免费版", "FREE"],
        ["PRO 专业版", "PRO"],
        ["BUSINESS 企业团队版", "BUSINESS"],
        ["ENTERPRISE 企业定制版", "ENTERPRISE"],
        ["按每托数量分配", "Split by quantity per pallet"],
        ["柜内障碍与禁占区", "Obstacles and keep-clear regions"],
        ["待现场复核签核", "Awaiting Site Sign-Off"],
        ["撤销当前签核", "Revoke Sign-Off"],
        ["更新现场复核签核", "Update Site Sign-Off"],
        ["现场记录已登记 · 动态固定未核验", "Site Record Saved · Dynamic Securing Unverified"],
        ["整托与尾数散箱", "Pallets and loose tails"],
      ];
      for (const [zh, en] of labels) {
        const text = translateUi(zh, code, en);
        if (code !== "en") {
          expect(text).not.toBe(en);
          expect(text).not.toMatch(/郵便番号|네, 맞습니다|Даже без перерыва|船舶標識|支部|Zweigstellen|Dynamic Securing|Unverified|Site Record|Abmeldung|разминированию|サインアウト|로그아웃|청소 지역|выхода сайта|подписки|lo[s]e Schwänze|colas sueltas/i);
        }
      }
    });
  }
});
