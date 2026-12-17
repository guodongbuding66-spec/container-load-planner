"use client";

import { useEffect } from "react";
import { tr, useLanguage } from "./language";
import { NumericInput } from "./numeric-input";
import type { ContainerSpec } from "../lib/packing/types";
import { contourZones, measuredShoulder, uldProfile, ULD_PREFIX } from "../lib/packing/uld-profile";
import { MAX_SITE_EXCLUSIONS } from "../lib/packing/site-exclusions";
import { topProfile, rackProfile } from "../lib/packing/sea-profiles";
import { TRANSPORT_PRESETS } from "../lib/packing/transport-library";

type Props = {
  space: ContainerSpec;
  onChange?: (c: ContainerSpec) => void;
  onValid?: (ok: boolean) => void;
  resetToken?: number;
};

export function TransportProfileNote({space, onChange, onValid, resetToken}: Props) {
  useLanguage();
  const uld = uldProfile(space), top = topProfile(space), rack = rackProfile(space);
  const extra=space.exclusions?.filter(z=>!z.id.startsWith(ULD_PREFIX)) ?? [];
  const noRoom=extra.length+6*(uld?.sides??0)>MAX_SITE_EXCLUSIONS;
  const canMeasure=!!uld?.sides && !!onChange && !noRoom;
  useEffect(()=>{
    if (!canMeasure) onValid?.(true);
  },[canMeasure,onValid]);
  const current = TRANSPORT_PRESETS.find(p=>p.id===space.id);
  if (current && !uld && !top && !rack && /^(air-|20ot|40ot|20fr|40fr|45hq)/.test(space.id)
      && (space.length!==current.length || space.width!==current.width || space.height!==current.height)) {
    return <div className="feature-note">
      {tr("此订单沿用旧尺寸。切换到新版规格前，请核对原有预留区。","This order retains earlier dimensions. Check reserved zones before switching.")}
      {onChange && <button type="button" className="button small" onClick={()=>onChange({...current})}>
        {tr("切换到新版预设","Use current preset")}
      </button>}
    </div>;
  }
  if (top) return <p className="feature-note">
    Hapag-Lloyd · {tr("顶口","Roof opening")} {top.hatchLength} × {top.hatchWidth} mm · {tr("柜内高","Inside height")} {top.height} mm<br/>
    {space.loadingAccess==="open"
      ? tr("4 米仅为超高试算上限。吊装前需复核顶口、系固及超限许可。","4 m planning limit only. Check hatch access, securing and OOG approval.")
      : tr("按尾门进货校验。吊装时请另核顶口。","Checks rear entry. Verify roof opening separately for crane loading.")}
  </p>;
  if (rack) return <p className="feature-note">
    Hapag-Lloyd · {tr("底板宽","Deck width")} {rack.deckWidth} mm · {tr("端柱间净宽","Between posts")} {rack.width} mm<br/>
    {tr("按最小净宽规划，请另核系固和集中载荷。","Uses minimum width. Check securing and point loads.")}
  </p>;
  if (!uld) return null;
  const rise=measuredShoulder(space);
  const update=(value?:number)=>{
    if(!value || !noRoom) onChange?.({...space,exclusions:[...contourZones(uld,value),...extra]});
  };
  return <div className="feature-note" data-uld-profile={uld.id}>
    <strong>{tr("底板净宽","Clear base")} {uld.base} mm · {tr("顶部净宽","Clear top")} {uld.width} mm</strong><br/>
    {space.id===uld.id && <>Lufthansa Cargo · {tr("限重","Gross")} {uld.gross} − {tr("自重","Tare")} {uld.tare} = {tr("净载","Payload")} {uld.gross-uld.tare} kg</>}
    {uld.sides>0 && <>
      <p>{rise
        ? tr("已按实测高度分段预留斜面。请按实际内轮廓复核。","The measured slope is reserved in steps. Verify the actual contour.")
        : tr("切角为示意，默认仅装底板上方。实测后可利用斜面上方空间。","Illustrative slope. Only the base footprint is used until measured.")}</p>
      {onChange && <label className="select-wrap">
        <span>{tr("底板到斜面上沿的垂直高度（可选，mm）","Floor to top of slope (optional, mm)")}</span>
        <NumericInput key={uld.id + (noRoom ? "-disabled" : "-active")} ariaLabel={tr("切角实测高度","Measured shoulder height")}
          empty={!rise} value={rise??0} min={1} max={space.height-1} integer showError
          placeholder={tr("未实测，留空","Leave blank if unknown")} resetToken={resetToken}
          disabled={noRoom} onValidityChange={onValid} onValueChange={update} onEmpty={()=>update()}/>
      </label>}
      {noRoom && onChange && <p role="alert">{tr("预留区数量已达上限，请先减少自定义区域。","Remove custom zones to make room for the contour.")}</p>}
    </>}
  </div>;
}
