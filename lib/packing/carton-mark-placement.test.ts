import { describe, expect, it } from 'vitest';
import { BoxGeometry } from 'three';
import { CARTON_FACE_BASES } from './carton-mark-placement';

describe('signed carton artwork UV integration',()=>{
  it('matches the actual installed Three.js BoxGeometry material indices and UV directions',()=>{
    const box=new BoxGeometry(1,1,1);
    try{
      const position=box.getAttribute('position'),uv=box.getAttribute('uv'),index=box.getIndex()!;
      expect(box.groups).toHaveLength(6);
      for(const group of box.groups){
        const face=CARTON_FACE_BASES[group.materialIndex!];
        for(let i=group.start;i<group.start+group.count;i++){
          const vertex=index.getX(i),p=[position.getX(vertex),position.getY(vertex),position.getZ(vertex)];
          expect(p[face.normal]).toBeCloseTo(group.materialIndex!%2===0?.5:-.5);
          expect(uv.getX(vertex)).toBeCloseTo(.5+p[face.horizontal]*face.u);
          expect(1-uv.getY(vertex)).toBeCloseTo(.5+p[face.vertical]*face.v);
        }
      }
    }finally{box.dispose();}
  });
});
