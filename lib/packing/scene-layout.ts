import type {ViewPreferences} from './view-preferences';
/** Use exclusive drawers before side-by-side docks consume the model viewport. */
export function compactSceneLayout(width:number,prefs:Pick<ViewPreferences,'leftOpen'|'rightOpen'|'leftWidth'|'rightWidth'>,hasResult=true,editor=false,externalInspector=false){
  // The renderer can become visible before its first ResizeObserver callback.
  // Start with no side-by-side docks until the host width is known.
  if(!Number.isFinite(width)||width<=0)return hasResult;
  const left=hasResult&&prefs.leftOpen?prefs.leftWidth+8:0;
  const right=hasResult&&!externalInspector&&prefs.rightOpen?prefs.rightWidth+8:0;
  // The editor stacks its list and inspector in the same grid column.
  const used=editor&&right?Math.max(280+8,right):left+right;
  const modelWidth=width-used;
  return width<860||modelWidth<420||modelWidth<width*.55;
}
