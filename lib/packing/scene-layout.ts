import type {ViewPreferences} from './view-preferences';
/** Reserve a useful central viewport even when the user has widened both docks. */
export function compactSceneLayout(width:number,prefs:Pick<ViewPreferences,'leftOpen'|'rightOpen'|'leftWidth'|'rightWidth'>,hasResult=true){
  if(!Number.isFinite(width)||width<=0)return false; // SSR/initial observation
  const dockWidth=hasResult?((prefs.leftOpen?prefs.leftWidth+8:0)+(prefs.rightOpen?prefs.rightWidth+8:0)):0;
  return width<Math.max(860,420+dockWidth);
}
