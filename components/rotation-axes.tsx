import {rotationCopy} from "../lib/packing/rotation-copy";
import {angleKey,hasTilt,hasPose,type Angles,type SpinAxis} from "../lib/packing/rotation-math";
import css from "./placement-studio.module.css";

export default function RotationAxes({lang,scope,axis,item,limit,disabled,select,reset}:{
  lang:string;scope:"studio"|"desk";axis:SpinAxis;item?:Angles;limit?:"upright"|"level";disabled:boolean;
  select:(axis:SpinAxis)=>void;reset:()=>void;
}){
  const t=rotationCopy(lang);
  return <div className={css.rotation}>
    <div className={css.rotationHeader}><strong title={t.order}>{t.xyz}</strong>
      <button type="button" data-testid={scope+"-xyz-reset"} disabled={disabled||!item||!hasPose(item)} onClick={reset}>{t.reset}</button>
    </div>
    <div role="group" aria-label={t.axis} dir="ltr" className={css.rotationTabs}>
      {(["x","y","z"] as const).map(k=><button key={k} type="button" aria-pressed={axis===k}
        data-testid={scope+"-rotation-"+k} onClick={()=>select(k)}>
        <b>{k.toUpperCase()}</b><bdi data-testid={scope==="studio"&&axis===k?"studio-current-yaw":undefined}>{item?.[angleKey[k]]??0}°</bdi>
      </button>)}
    </div>
    <small>{axis!=="z"&&limit?t[limit]:t.order}</small>
    {item&&hasTilt(item)&&<small className={css.angleWarning}>{t.review}</small>}
  </div>;
}
