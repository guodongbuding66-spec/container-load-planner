import { readFileSync } from "node:fs";
import { expect, describe, it } from "vitest";
import { auditView } from "../../components/cloud-audit-history";
import { getLanguageMeta, SUPPORTED_LANGUAGES, translateUi } from "../packing/translate-ui";
import { prepareUiLanguage } from "../packing/ui-supplement";
import { cloudFormats } from "./cloud-formats";
import { cloudText } from "./cloud-copy";
import { resendMail } from "./auth";

const copy = new Map<string,string>();
for (const file of ["components/cloud-account.tsx","components/cloud-dialog-body.tsx","components/cloud-client.ts","components/cloud-org-workspace.tsx",
  "components/cloud-membership.tsx","components/cloud-audit-history.tsx","app/integrations/page.tsx"]) {
  const source=readFileSync(new URL("../../"+file,import.meta.url),"utf8");
  for (const hit of source.matchAll(/(?:tr\(|\[)\s*"([^"\n]*[\u4e00-\u9fff][^"\n]*)",\s*"([^"\n]+)"/gu)) {
    copy.set(hit[2],hit[1]);
  }
}
const sharedTerms:Record<string,string[]> = {
  de:["System","Team","E-Commerce"],es:["Editor"],pt:["Editor"],it:["Password"],pl:["System"],nl:["Team"],
};
const at="2026-12-23T21:45:21.000Z";
const address="qa@example.invalid";

describe("account screens, membership, API examples and localized exports", () => {
  it.each(SUPPORTED_LANGUAGES.map(({code})=>code))("resolves human-facing fields in %s",async(language)=>{
    await prepareUiLanguage(language);
    expect(copy.size).toBeGreaterThanOrEqual(190);
    const labels=[cloudText(language,"jobs"),cloudText(language,"jobsNote"),cloudText(language,"jobsReview")];
    for (const [en,zh] of copy) {
      const translated=translateUi(zh,language,en);
      if (!["zh","en"].includes(language)&&!sharedTerms[language]?.includes(en))expect(translated,en).not.toEqual(en);
      expect(translated.match(/\{\d+\}/g),en).toEqual(en.match(/\{\d+\}/g));
      labels.push(translated);
    }
    const formatted=cloudFormats(language);
    expect(formatted.date(at)).toBe(new Date(at).toLocaleString(getLanguageMeta(language).htmlLang));
    const audit=auditView(language,"members",{nextCursor:null,entries:[
      {id:"abc",kind:"member-role-changed",actorId:null,orderId:null,createdAt:at,detail:{
        projectId:"P1",revisionId:"R2",shareId:"S3",assetId:"A4",memberId:"M5",role:"viewer",refunded:1499,
      }},
      {id:"abc2",kind:"future-kind",actorId:"A",orderId:"O4",createdAt:at,detail:{}},
    ]});
    const output=JSON.stringify(audit.download);
    expect(output).not.toMatch(/member-role-changed|future-kind|projectId|assetId|shareId|revisionId|memberId|viewer/);
    expect(output).toContain(translateUi("只读",language,"Viewer"));
    expect(output).toContain(formatted.amount(1499,"USD"));
    expect(output).toContain(at);
    expect(audit.rows[0].date).toEqual(formatted.date(at));
    labels.push(output,...audit.columns);
    const subjects:string[]=[];
    const sender=resendMail("test","qa@example.invalid",async(_url,init)=>{
      const body=JSON.parse(String(init?.body));
      expect(body.to).toEqual([address]);
      expect(body.text).toContain("12345678");
      expect(body.text).toContain("10");
      labels.push(body.subject,body.text);
      subjects.push(body.subject);
      return Response.json({ok:true});
    });
    for(const type of ["sign-in","forget-password"])await sender({email:address,otp:"12345678",type,language});
    expect(subjects[0]).not.toEqual(subjects[1]);
    const text=labels.join("\n");
    if (!["zh","zh-TW","ja"].includes(language))expect(text).not.toMatch(/\p{Script=Han}/u);
    if (language!=="en")expect(text).not.toMatch(/This code expires|Make (viewer|editor|エディタ)|Multi-cabin switching|Verification code/);
    expect(text).not.toMatch(/Wolkenkopf|雲の頭部|구름 머리|tête de nuage|cabeza de nube|головка облака/i);
  });
});
