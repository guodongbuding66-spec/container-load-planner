// Display-only camera covers; source transforms stay in landing-snapshots.json.
// Per-image identity means a failed overview cannot poison the door/detail views.
export type NightShot = 0 | 1 | 2;
export const NIGHT_SHOTS = [
  {id:0, filename:"night-wide", nameZh:"全柜", nameEn:"Container",
    titleZh:"80 箱的真实摆位", titleEn:"See the actual 80-carton layout",
    lineZh:"一份 20GP 合成样例，5 纵 × 4 横 × 4 层；三幕只换镜头，不移动货物。",
    lineEn:"One synthetic 20GP load: five along, four across, four high. Camera cuts never move the cargo."},
  {id:1, filename:"night-door", nameZh:"门端", nameEn:"Door end",
    titleZh:"放得下，也要看门端", titleEn:"Check the door-end clearance",
    lineZh:"完整方案的物理门端余距 50 mm，按整体货物外沿至柜门计算。",
    lineEn:"This full layout leaves 50 mm between the outer cargo envelope and the door end."},
  {id:2, filename:"night-layer", nameZh:"层次", nameEn:"Layers",
    titleZh:"从排布到现场交接", titleEn:"From box positions to crew handoff",
    lineZh:"柜顶物理净空 475 mm。箱位、装柜顺序、清单和现场复核仍在工作台。",
    lineEn:"Physical headroom is 475 mm. The planner has the positions, sequence, lists and field review."},
] as const;
export const NIGHT_DWELL_MS = 2400;
export const nextNightShot=(shot:NightShot):NightShot => shot===2?0:shot===0?1:2;
export function landingPhoto(presetKey:string,shot:NightShot){
  const night=presetKey==="compact-grid";
  const file=night?`night/${NIGHT_SHOTS[shot].filename}`:presetKey;
  const path=`/landing-studio/${file}`;
  return {key:file,night,src:`${path}.webp`,small:`${path}-small.webp`,width:night?1280:1080,height:night?660:495};
}
