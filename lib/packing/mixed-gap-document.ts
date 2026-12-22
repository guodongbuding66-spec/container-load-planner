import {gapFindingText} from "./gap-finding-copy";
import {mixedGapText} from "./mixed-gap-copy";
import type {DraftStamp,ReleasePolicyEvaluation} from "./release-policy";
import {needsPartialCartonScreen} from "./transport-gaps";
import type {PackingResult} from "./types";
import type {UiLanguage} from "./ui-locales";

/** A stamp supplied by a caller can be stricter, but cannot clear the current mixed-shape gate. */
export function mixedGapDocument(plan:PackingResult,p:ReleasePolicyEvaluation,requested:DraftStamp|undefined,language:UiLanguage){
 if(p.canFormalRelease||!needsPartialCartonScreen(plan))return;
 const stamp:DraftStamp=requested==="DRAFT_REVIEW_FAILED"||p.draftStamp==="DRAFT_REVIEW_FAILED"?"DRAFT_REVIEW_FAILED":"DRAFT_UNVERIFIED";
 const known=p.failedReviewChecks.find(c=>c.id==="securing");
 const reason=known?.model==="blocking-internal-cargo-gap"?gapFindingText(language,"internal")
   :known?.model==="blocking-wall-void"?gapFindingText(language,"wall")
   :p.unverifiedReviewChecks.some(c=>c.id==="securing"&&c.model==="mixed-geometry-gap-review")?mixedGapText(language):undefined;
 return {stamp,reason};
}
