(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.CartonPdf = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const PT_PER_MM = 72 / 25.4;

  function escPdfText(v) {
    return String(v ?? "")
      .replace(/\\/g, "\\\\")
      .replace(/\(/g, "\\(")
      .replace(/\)/g, "\\)");
  }

  function escXml(v) {
    return String(v ?? "").replace(/[&<>"']/g, (ch) => ({
      "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"
    })[ch]);
  }

  function mm(v) {
    return Number(v) * PT_PER_MM;
  }


  function u16be(bytes, offset) {
    return (bytes[offset] << 8) | bytes[offset + 1];
  }

  function i16be(bytes, offset) {
    const v = u16be(bytes, offset);
    return v & 0x8000 ? v - 0x10000 : v;
  }

  function u32be(bytes, offset) {
    return ((bytes[offset] * 0x1000000) + (bytes[offset + 1] << 16) + (bytes[offset + 2] << 8) + bytes[offset + 3]) >>> 0;
  }

  function sfntTable(bytes, tag) {
    if (!(bytes instanceof Uint8Array) || bytes.length < 12) throw new Error("FONT_INVALID_SFNT");
    const numTables = u16be(bytes, 4);
    for (let i = 0; i < numTables; i += 1) {
      const p = 12 + i * 16;
      if (p + 16 > bytes.length) throw new Error("FONT_INVALID_TABLE_DIRECTORY");
      const name = String.fromCharCode(bytes[p], bytes[p + 1], bytes[p + 2], bytes[p + 3]);
      if (name !== tag) continue;
      const offset = u32be(bytes, p + 8);
      const length = u32be(bytes, p + 12);
      if (offset + length > bytes.length) throw new Error(`FONT_TABLE_OUT_OF_BOUNDS:${tag}`);
      return { offset, length };
    }
    throw new Error(`FONT_TABLE_MISSING:${tag}`);
  }

  function parseCmap(bytes) {
    const table = sfntTable(bytes, "cmap");
    const base = table.offset;
    if (base + 4 > bytes.length) throw new Error("FONT_CMAP_INVALID");
    const count = u16be(bytes, base + 2);
    const candidates = [];
    for (let i = 0; i < count; i += 1) {
      const p = base + 4 + i * 8;
      if (p + 8 > base + table.length) throw new Error("FONT_CMAP_RECORD_INVALID");
      const platform = u16be(bytes, p);
      const encoding = u16be(bytes, p + 2);
      const subOffset = u32be(bytes, p + 4);
      const sub = base + subOffset;
      if (sub + 2 > bytes.length) continue;
      const format = u16be(bytes, sub);
      let score = 0;
      if (format === 12 && platform === 3 && encoding === 10) score = 100;
      else if (format === 12 && platform === 0) score = 90;
      else if (format === 4 && platform === 3 && encoding === 1) score = 80;
      else if (format === 4 && platform === 0) score = 70;
      if (score) candidates.push({ format, sub, score });
    }
    candidates.sort((a, b) => b.score - a.score);
    if (!candidates.length) throw new Error("FONT_CMAP_UNSUPPORTED");
    const chosen = candidates[0];

    if (chosen.format === 12) {
      const nGroups = u32be(bytes, chosen.sub + 12);
      const start = chosen.sub + 16;
      return function glyphForCodePoint(cp) {
        let lo = 0, hi = nGroups - 1;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          const p = start + mid * 12;
          const first = u32be(bytes, p);
          const last = u32be(bytes, p + 4);
          if (cp < first) hi = mid - 1;
          else if (cp > last) lo = mid + 1;
          else return (u32be(bytes, p + 8) + (cp - first)) >>> 0;
        }
        return 0;
      };
    }

    const segCount = u16be(bytes, chosen.sub + 6) / 2;
    const endBase = chosen.sub + 14;
    const startBase = endBase + segCount * 2 + 2;
    const deltaBase = startBase + segCount * 2;
    const rangeBase = deltaBase + segCount * 2;
    return function glyphForCodePoint(cp) {
      if (cp > 0xffff) return 0;
      for (let i = 0; i < segCount; i += 1) {
        const end = u16be(bytes, endBase + i * 2);
        if (cp > end) continue;
        const start = u16be(bytes, startBase + i * 2);
        if (cp < start) return 0;
        const delta = i16be(bytes, deltaBase + i * 2);
        const rangeOffset = u16be(bytes, rangeBase + i * 2);
        if (rangeOffset === 0) return (cp + delta) & 0xffff;
        const rangeAddress = rangeBase + i * 2;
        const glyphAddress = rangeAddress + rangeOffset + (cp - start) * 2;
        if (glyphAddress + 2 > bytes.length) return 0;
        let gid = u16be(bytes, glyphAddress);
        if (gid !== 0) gid = (gid + delta) & 0xffff;
        return gid;
      }
      return 0;
    };
  }

  function utf16beHex(codePoint) {
    if (codePoint <= 0xffff) return codePoint.toString(16).padStart(4, "0").toUpperCase();
    const n = codePoint - 0x10000;
    const hi = 0xd800 + (n >> 10);
    const lo = 0xdc00 + (n & 0x3ff);
    return hi.toString(16).padStart(4, "0").toUpperCase() + lo.toString(16).padStart(4, "0").toUpperCase();
  }

  function parseTrueTypeFont(fontBytes) {
    const bytes = fontBytes instanceof Uint8Array ? fontBytes : new Uint8Array(fontBytes || []);
    const sig = bytes.length >= 4 ? String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) : "";
    const trueType = bytes.length >= 4 && bytes[0] === 0 && bytes[1] === 1 && bytes[2] === 0 && bytes[3] === 0;
    if (!trueType && sig !== "true") throw new Error("FONT_EMBEDDING_REQUIRES_TRUETYPE_OUTLINES");

    const head = sfntTable(bytes, "head");
    const hhea = sfntTable(bytes, "hhea");
    const hmtx = sfntTable(bytes, "hmtx");
    const maxp = sfntTable(bytes, "maxp");
    const glyphForCodePoint = parseCmap(bytes);

    const unitsPerEm = u16be(bytes, head.offset + 18);
    if (!unitsPerEm) throw new Error("FONT_UNITS_PER_EM_INVALID");
    const bbox = [
      i16be(bytes, head.offset + 36),
      i16be(bytes, head.offset + 38),
      i16be(bytes, head.offset + 40),
      i16be(bytes, head.offset + 42)
    ];
    const ascent = i16be(bytes, hhea.offset + 4);
    const descent = i16be(bytes, hhea.offset + 6);
    const numberOfHMetrics = u16be(bytes, hhea.offset + 34);
    const numGlyphs = u16be(bytes, maxp.offset + 4);
    if (!numberOfHMetrics || !numGlyphs) throw new Error("FONT_METRICS_INVALID");

    function advanceWidth(gid) {
      if (!Number.isInteger(gid) || gid < 0 || gid >= numGlyphs) return 0;
      const metricIndex = Math.min(gid, numberOfHMetrics - 1);
      const p = hmtx.offset + metricIndex * 4;
      if (p + 2 > hmtx.offset + hmtx.length) throw new Error("FONT_HMTX_INVALID");
      return u16be(bytes, p);
    }

    const used = new Map();
    function encodeText(text) {
      let hex = "";
      for (const ch of String(text ?? "")) {
        const cp = ch.codePointAt(0);
        const gid = glyphForCodePoint(cp);
        if (!gid) throw new Error(`FONT_GLYPH_MISSING:U+${cp.toString(16).toUpperCase().padStart(4, "0")}`);
        if (gid > 0xffff) throw new Error("FONT_GLYPH_ID_EXCEEDS_CID16");
        hex += gid.toString(16).padStart(4, "0").toUpperCase();
        if (!used.has(gid)) used.set(gid, cp);
      }
      return hex;
    }

    function scale1000(v) {
      return Math.round(Number(v) * 1000 / unitsPerEm);
    }

    return {
      bytes,
      unitsPerEm,
      numGlyphs,
      bbox: bbox.map(scale1000),
      ascent: scale1000(ascent),
      descent: scale1000(descent),
      encodeText,
      used,
      width1000(gid) { return scale1000(advanceWidth(gid)); }
    };
  }

  function embeddedTextOp(xMm, yMm, sizePt, text, rotateDeg, fontModel) {
    const x = mm(xMm), y = mm(yMm);
    const r = (Number(rotateDeg) || 0) * Math.PI / 180;
    const c = Math.cos(r), s = Math.sin(r);
    const hex = fontModel.encodeText(text);
    return [
      "BT",
      `/F1 ${Number(sizePt).toFixed(2)} Tf`,
      `${c.toFixed(6)} ${s.toFixed(6)} ${(-s).toFixed(6)} ${c.toFixed(6)} ${x.toFixed(3)} ${y.toFixed(3)} Tm`,
      `<${hex}> Tj`,
      "ET"
    ].join("\n");
  }

  function textOp(xMm, yMm, sizePt, text, rotateDeg = 0) {
    const x = mm(xMm), y = mm(yMm);
    const r = (Number(rotateDeg) || 0) * Math.PI / 180;
    const c = Math.cos(r), s = Math.sin(r);
    return [
      "BT",
      `/F1 ${Number(sizePt).toFixed(2)} Tf`,
      `${c.toFixed(6)} ${s.toFixed(6)} ${(-s).toFixed(6)} ${c.toFixed(6)} ${x.toFixed(3)} ${y.toFixed(3)} Tm`,
      `(${escPdfText(text)}) Tj`,
      "ET"
    ].join("\n");
  }

  function rectOp(xMm, yMm, wMm, hMm, fill = true) {
    const op = `${mm(xMm).toFixed(3)} ${mm(yMm).toFixed(3)} ${mm(wMm).toFixed(3)} ${mm(hMm).toFixed(3)} re`;
    return fill ? `${op} f` : `${op} S`;
  }

  function lineOp(x1Mm, y1Mm, x2Mm, y2Mm, dash = false) {
    return [
      dash ? "[6 4] 0 d" : "[] 0 d",
      `${mm(x1Mm).toFixed(3)} ${mm(y1Mm).toFixed(3)} m ${mm(x2Mm).toFixed(3)} ${mm(y2Mm).toFixed(3)} l S`
    ].join("\n");
  }

  function dataUrlBytes(dataUrl) {
    const value=String(dataUrl||"");
    const m=/^data:([^;,]+);base64,(.+)$/i.exec(value);
    if(!m) return null;
    const binary=(typeof atob==="function"?atob(m[2]):null);
    if(binary===null) return null;
    const bytes=new Uint8Array(binary.length);
    for(let i=0;i<binary.length;i+=1) bytes[i]=binary.charCodeAt(i)&255;
    return {mimeType:m[1].toLowerCase(),bytes};
  }

  function elementRotationMatrix(element, geometry) {
    const w=mm(Math.max(1,Number(element.w||1)));
    const h=mm(Math.max(1,Number(element.h||1)));
    const cx=mm(Math.max(0,Number(element.x||0))+Math.max(1,Number(element.w||1))/2);
    const cy=mm(geometry.totalHeight-(Math.max(0,Number(element.y||0))+Math.max(1,Number(element.h||1))/2));
    const angle=-(Number(element.rotation||0))*Math.PI/180;
    const co=Math.cos(angle),si=Math.sin(angle);
    const localCx=w/2,localCy=h/2;
    const e=cx-co*localCx+si*localCy;
    const f=cy-si*localCx-co*localCy;
    return {co,si,e,f,w,h};
  }

  function handlingSymbolPdfOps(key,w,h) {
    const ops=["1.2 w"];
    const ln=(x1,y1,x2,y2)=>ops.push(lineOp(x1,y1,x2,y2,false));
    if(key==="THIS_WAY_UP"){
      const x1=w*.34,x2=w*.66,top=h*.88,bottom=h*.15,headH=h*.18,headW=w*.11;
      ln(x1,bottom,x1,top-headH);ln(x1,top-headH,x1-headW,top-headH*1.55);ln(x1,top-headH,x1+headW,top-headH*1.55);
      ln(x2,bottom,x2,top-headH);ln(x2,top-headH,x2-headW,top-headH*1.55);ln(x2,top-headH,x2+headW,top-headH*1.55);
      return ops;
    }
    if(key==="KEEP_DRY"){
      const cx=w/2,base=h*.52,rx=w*.34;
      ln(cx-rx,base,cx-rx*.55,base+h*.15);
      ln(cx-rx*.55,base+h*.15,cx,base+h*.22);
      ln(cx,base+h*.22,cx+rx*.55,base+h*.15);
      ln(cx+rx*.55,base+h*.15,cx+rx,base);
      ln(cx,base,cx,h*.2);ln(cx,h*.2,cx+w*.09,h*.12);
      ln(w*.18,h*.88,w*.12,h*.72);ln(w*.82,h*.88,w*.88,h*.72);
      return ops;
    }
    if(key==="FRAGILE"){
      ln(w*.28,h*.86,w*.72,h*.86);ln(w*.28,h*.86,w*.36,h*.52);ln(w*.72,h*.86,w*.64,h*.52);
      ln(w*.36,h*.52,w*.45,h*.39);ln(w*.64,h*.52,w*.55,h*.39);
      ln(w*.45,h*.39,w*.55,h*.39);ln(w*.5,h*.39,w*.5,h*.17);ln(w*.32,h*.14,w*.68,h*.14);
      return ops;
    }
    if(key==="DO_NOT_STACK"){
      ops.push(rectOp(w*.22,h*.20,w*.56,h*.28,false));
      ops.push(rectOp(w*.28,h*.58,w*.44,h*.24,false));
      ln(w*.15,h*.12,w*.85,h*.88);ln(w*.85,h*.12,w*.15,h*.88);
      return ops;
    }
    if(key==="KEEP_AWAY_FROM_HEAT"){
      const cx=w*.72,cy=h*.74,r=Math.min(w,h)*.12;
      // Review-only sun + carton + diagonal separation mark.
      for(let i=0;i<8;i+=1){
        const a=i*Math.PI/4;
        ln(cx+Math.cos(a)*r*1.35,cy+Math.sin(a)*r*1.35,cx+Math.cos(a)*r*1.8,cy+Math.sin(a)*r*1.8);
      }
      ops.push(rectOp(w*.18,h*.20,w*.48,h*.28,false));
      ln(w*.12,h*.12,w*.88,h*.88);
      return ops;
    }
    if(key==="NO_HOOKS"){
      ln(w*.55,h*.86,w*.55,h*.45);
      ln(w*.55,h*.45,w*.47,h*.26);
      ln(w*.47,h*.26,w*.34,h*.22);
      ln(w*.34,h*.22,w*.22,h*.38);
      ln(w*.14,h*.86,w*.86,h*.14);
      return ops;
    }
    ops.push(rectOp(1,1,Math.max(1,w-2),Math.max(1,h-2),false));
    return ops;
  }

  function controlledSvgPrimitiveOps(element) {
    const model=element?.vectorModel;
    const vb=model?.viewBox;
    const primitives=Array.isArray(model?.primitives)?model.primitives:[];
    if(!vb||!primitives.length) return [];
    const boxW=Math.max(0.001,Number(element.w||1));
    const boxH=Math.max(0.001,Number(element.h||1));
    const sx=boxW/Number(vb.w||1),sy=boxH/Number(vb.h||1);
    const mapX=(x)=>(Number(x)-Number(vb.x||0))*sx;
    const mapY=(y)=>boxH-(Number(y)-Number(vb.y||0))*sy;
    const strokeScale=Math.min(Math.abs(sx),Math.abs(sy));
    const K=.5522847498307936;
    const out=[];

    const paintOp=(p)=>{
      const fill=p.fill!=="none",stroke=p.stroke!=="none";
      if(fill) out.push("0 g");
      if(stroke){
        out.push("0 G");
        out.push(`${mm(Math.max(.01,Number(p.strokeWidth||1)*strokeScale)).toFixed(3)} w`);
      }
      if(fill&&stroke) return p.fillRule==="evenodd"?"B*":"B";
      if(fill) return p.fillRule==="evenodd"?"f*":"f";
      return "S";
    };
    const pathOps=(commands,p)=>{
      for(const cmd of commands){
        if(cmd.op==="M") out.push(`${mm(mapX(cmd.x)).toFixed(3)} ${mm(mapY(cmd.y)).toFixed(3)} m`);
        else if(cmd.op==="L") out.push(`${mm(mapX(cmd.x)).toFixed(3)} ${mm(mapY(cmd.y)).toFixed(3)} l`);
        else if(cmd.op==="C") out.push(
          `${mm(mapX(cmd.x1)).toFixed(3)} ${mm(mapY(cmd.y1)).toFixed(3)} `+
          `${mm(mapX(cmd.x2)).toFixed(3)} ${mm(mapY(cmd.y2)).toFixed(3)} `+
          `${mm(mapX(cmd.x)).toFixed(3)} ${mm(mapY(cmd.y)).toFixed(3)} c`
        );
        else if(cmd.op==="Z") out.push("h");
      }
      out.push(paintOp(p));
    };

    out.push("q");
    out.push(`0 0 ${mm(boxW).toFixed(3)} ${mm(boxH).toFixed(3)} re W n`);
    for(const p of primitives){
      if(p.kind==="path"){
        pathOps(p.commands,p);
      }else if(p.kind==="rect"){
        const x=mapX(p.x),y=mapY(Number(p.y)+Number(p.h));
        out.push(`${mm(x).toFixed(3)} ${mm(y).toFixed(3)} ${mm(Number(p.w)*sx).toFixed(3)} ${mm(Number(p.h)*sy).toFixed(3)} re`);
        out.push(paintOp(p));
      }else if(p.kind==="line"){
        out.push(`${mm(mapX(p.x1)).toFixed(3)} ${mm(mapY(p.y1)).toFixed(3)} m ${mm(mapX(p.x2)).toFixed(3)} ${mm(mapY(p.y2)).toFixed(3)} l`);
        out.push(paintOp({...p,fill:"none"}));
      }else if(p.kind==="polyline"||p.kind==="polygon"){
        const pts=Array.isArray(p.points)?p.points:[];
        if(!pts.length) continue;
        out.push(`${mm(mapX(pts[0][0])).toFixed(3)} ${mm(mapY(pts[0][1])).toFixed(3)} m`);
        for(let i=1;i<pts.length;i+=1) out.push(`${mm(mapX(pts[i][0])).toFixed(3)} ${mm(mapY(pts[i][1])).toFixed(3)} l`);
        if(p.kind==="polygon") out.push("h");
        out.push(paintOp(p.kind==="polyline"?{...p,fill:"none"}:p));
      }else if(p.kind==="ellipse"){
        const cx=mapX(p.cx),cy=mapY(p.cy);
        const rx=Math.abs(Number(p.rx)*sx),ry=Math.abs(Number(p.ry)*sy);
        const x0=cx-rx,x1=cx-rx*K,x2=cx+rx*K,x3=cx+rx;
        const y0=cy-ry,y1=cy-ry*K,y2=cy+ry*K,y3=cy+ry;
        out.push(`${mm(x3).toFixed(3)} ${mm(cy).toFixed(3)} m`);
        out.push(`${mm(x3).toFixed(3)} ${mm(y2).toFixed(3)} ${mm(x2).toFixed(3)} ${mm(y3).toFixed(3)} ${mm(cx).toFixed(3)} ${mm(y3).toFixed(3)} c`);
        out.push(`${mm(x1).toFixed(3)} ${mm(y3).toFixed(3)} ${mm(x0).toFixed(3)} ${mm(y2).toFixed(3)} ${mm(x0).toFixed(3)} ${mm(cy).toFixed(3)} c`);
        out.push(`${mm(x0).toFixed(3)} ${mm(y1).toFixed(3)} ${mm(x1).toFixed(3)} ${mm(y0).toFixed(3)} ${mm(cx).toFixed(3)} ${mm(y0).toFixed(3)} c`);
        out.push(`${mm(x2).toFixed(3)} ${mm(y0).toFixed(3)} ${mm(x3).toFixed(3)} ${mm(y1).toFixed(3)} ${mm(x3).toFixed(3)} ${mm(cy).toFixed(3)} c h`);
        out.push(paintOp(p));
      }
    }
    out.push("Q");
    return out;
  }

  function customElementOps(elements, geometry, writeText) {
    const ops=[];
    for(const element of Array.isArray(elements)?elements:[]) {
      if(element.visible===false) continue;
      const m=elementRotationMatrix(element,geometry);
      if(element.type==="text") {
        const fontSizePt=Math.max(1,Number(element.fontSizePt||12));
        const fontSizeMm=fontSizePt*25.4/72;
        const lines=Array.isArray(element.renderLines)&&element.renderLines.length
          ? element.renderLines.map(x=>String(x??""))
          : String(element.text||"").split(/\r?\n/);
        const widths=Array.isArray(element.renderLineWidthsMm)?element.renderLineWidthsMm:[];
        const boxW=Math.max(1,Number(element.w||1));
        const boxH=Math.max(1,Number(element.h||1));
        const lineHeight=Math.max(.8,Math.min(3,Number(element.lineHeight||1.2)));
        const lineHeightMm=fontSizeMm*lineHeight;
        const approxWidth=(line)=>line.length*fontSizePt*0.52*25.4/72;
        ops.push("q");
        ops.push(`${m.co.toFixed(8)} ${m.si.toFixed(8)} ${(-m.si).toFixed(8)} ${m.co.toFixed(8)} ${m.e.toFixed(3)} ${m.f.toFixed(3)} cm`);
        for(let i=0;i<lines.length;i+=1){
          const line=lines[i];
          const measured=Math.max(0,Number(widths[i]??approxWidth(line)));
          let x=0;
          if(element.textAlign==="center") x=(boxW-measured)/2;
          if(element.textAlign==="right") x=boxW-measured;
          const y=boxH-fontSizeMm-(i*lineHeightMm);
          ops.push(writeText(x,y,fontSizePt,line,0));
        }
        ops.push("Q");
      } else if(element.type==="image"&&element.vectorModel?.profile==="CAS_SVG_K_ONLY_1") {
        ops.push("q");
        ops.push(`${m.co.toFixed(8)} ${m.si.toFixed(8)} ${(-m.si).toFixed(8)} ${m.co.toFixed(8)} ${m.e.toFixed(3)} ${m.f.toFixed(3)} cm`);
        ops.push(...controlledSvgPrimitiveOps(element));
        ops.push("Q");
      } else if(element.type==="barcode"&&element.barcodeModel?.bars?.length) {
        const model=element.barcodeModel;
        const sym=String(element.symbology||model.symbology||"CODE128B").toUpperCase();
        const hri=element.humanReadable!==false;
        const bearer=model.bearerBars?Number(model.bearerBarThicknessMm||0):0;
        const hriFontMm=sym==="ITF14"?4:3.2;
        const hriGapMm=sym==="ITF14"?1.02:1;
        const hriBlock=hri?hriGapMm+hriFontMm*1.35:0;
        const barY=hriBlock+bearer;
        ops.push("q");
        ops.push(`${m.co.toFixed(8)} ${m.si.toFixed(8)} ${(-m.si).toFixed(8)} ${m.co.toFixed(8)} ${m.e.toFixed(3)} ${m.f.toFixed(3)} cm`);
        ops.push("0 g");
        if(model.bearerBars&&bearer>0){
          ops.push(rectOp(0,hriBlock,Number(model.widthMm||1),bearer,true));
          ops.push(rectOp(0,hriBlock+bearer+Number(model.heightMm||1),Number(model.widthMm||1),bearer,true));
        }
        for(const b of model.bars){
          ops.push(rectOp(Number(b.x||0),barY+Number(b.y||0),Math.max(.01,Number(b.w||0)),Math.max(.01,Number(b.h||0)),true));
        }
        if(hri){
          const label=String(model.hri||model.payload||element.payload||"");
          const fontPt=hriFontMm*72/25.4;
          ops.push(writeText(0,.35,fontPt,label,0));
        }
        ops.push("Q");
      } else if(element.type==="symbol"&&element.symbolKey) {
        ops.push("q");
        ops.push(`${m.co.toFixed(8)} ${m.si.toFixed(8)} ${(-m.si).toFixed(8)} ${m.co.toFixed(8)} ${m.e.toFixed(3)} ${m.f.toFixed(3)} cm`);
        ops.push(...handlingSymbolPdfOps(String(element.symbolKey),Number(element.w||1),Number(element.h||1)));
        ops.push("Q");
      } else if(element.type==="qr-generated"&&Array.isArray(element.matrix)&&element.matrix.length) {
        const matrix=element.matrix,quiet=4,n=matrix.length;
        const size=Math.min(Number(element.w||1),Number(element.h||1));
        const ox=(Number(element.w||1)-size)/2,oy=(Number(element.h||1)-size)/2;
        const cell=size/(n+quiet*2);
        ops.push("q");
        ops.push(`${m.co.toFixed(8)} ${m.si.toFixed(8)} ${(-m.si).toFixed(8)} ${m.co.toFixed(8)} ${m.e.toFixed(3)} ${m.f.toFixed(3)} cm`);
        ops.push("0 g");
        for(let row=0;row<n;row+=1) for(let col=0;col<n;col+=1) {
          if(!matrix[row][col]) continue;
          const x=ox+(col+quiet)*cell;
          const y=Number(element.h||1)-(oy+(row+quiet+1)*cell);
          ops.push(rectOp(x,y,cell,cell,true));
        }
        ops.push("Q");
      } else if((element.type==="image"||element.type==="qr-image"||element.type==="symbol-image")&&element.pdfName) {
        ops.push("q");
        const a=m.co*m.w,b=m.si*m.w,c2=-m.si*m.h,d=m.co*m.h;
        const e=m.e,f2=m.f;
        ops.push(`${a.toFixed(3)} ${b.toFixed(3)} ${c2.toFixed(3)} ${d.toFixed(3)} ${e.toFixed(3)} ${f2.toFixed(3)} cm`);
        ops.push(`/${element.pdfName} Do`);
        ops.push("Q");
      }
    }
    return ops;
  }

  function buildArtworkOps(artwork, geometry, computed, codeModel, options = {}) {
    const proof = options.mode === "proof";
    const fontModel = options.fontModel || null;
    const labels = options.proofLabels || {};
    const writeText = labels.render || (fontModel
      ? (x,y,size,text,rotate=0) => embeddedTextOp(x,y,size,text,rotate,fontModel)
      : textOp);
    const qrMatrix = options.qrMatrix || null;
    const ops = ["0 g", "0 G", "0.35 w"];
    const H = geometry.H, L = geometry.L, W = geometry.W, tab = geometry.closingTab;

    if (proof) {
      const x0 = H, x1 = H + L;
      const y = [0, H, H + W, H + W + H, H + W + H + W, H + W + H + W + tab];
      ops.push(lineOp(x0, 0, x0, geometry.totalHeight));
      ops.push(lineOp(x1, 0, x1, geometry.totalHeight));
      ops.push(lineOp(0, H, geometry.totalWidth, H));
      ops.push(lineOp(0, H + W, geometry.totalWidth, H + W));
      ops.push(lineOp(0, H + W + H, geometry.totalWidth, H + W + H));
      ops.push(lineOp(0, H + W + H + W, geometry.totalWidth, H + W + H + W));
      for (const yy of y) {
        if (yy > 0 && yy < geometry.totalHeight) ops.push(lineOp(H, yy, H + L, yy, true));
      }
    }

    const baseX = H + 26;
    const baseY = geometry.totalHeight - H - 58;

    ops.push(writeText(baseX, baseY, 13, artwork.sku));
    ops.push(writeText(baseX, baseY - 9, 10, labels.weights || `N.W. ${artwork.netWeight} LBS   G.W. ${artwork.grossWeight} LBS`));
    ops.push(writeText(baseX, baseY - 17, 10, labels.dimensions || `Package Meas ${computed.packageMeas}`));
    ops.push(writeText(baseX, baseY - 25, 10, `CRN ${computed.crn}`));
    ops.push(writeText(baseX, baseY - 33, 10, labels.contract || `Contract No ${artwork.contractNo}`));
    ops.push(writeText(baseX, baseY - 41, 10, labels.origin || computed.originText));
    ops.push(writeText(baseX, baseY - 49, 10, artwork.market || "US"));

    if (computed.packageNote) {
      ops.push(writeText(baseX, baseY - 63, 9, labels.note || computed.packageNote));
    }

    // Second CRN occurrence on a side panel.
    ops.push(writeText(H * 0.55, H + W * 0.5, 9, `CRN ${computed.crn}`, 90));

    const blockW = artwork.codeBlockProfile === "200x64" ? 200 : 250;
    const blockH = artwork.codeBlockProfile === "200x64" ? 64 : 80;
    const codeX = H + L - blockW - 26;
    const codeY = H + W + H + W - blockH - 24;

    if (codeModel?.bars?.length) {
      const barcodeMaxW = Math.max(40, blockW - 78);
      const scale = Math.min(1, barcodeMaxW / Math.max(1, codeModel.widthMm));
      for (const b of codeModel.bars) {
        ops.push(rectOp(codeX + 10 + b.x * scale, codeY + 16, b.w * scale, b.h, true));
      }
      ops.push(writeText(codeX + 10, codeY + 7, 7.5, artwork.barcode));
    }

    if (Array.isArray(qrMatrix) && qrMatrix.length) {
      const quiet = 4;
      const n = qrMatrix.length;
      const qrSize = Math.min(52, blockH - 12);
      const cell = qrSize / (n + quiet * 2);
      const qx = codeX + blockW - qrSize - 8;
      const qy = codeY + (blockH - qrSize) / 2;
      for (let row = 0; row < n; row += 1) {
        for (let col = 0; col < n; col += 1) {
          if (qrMatrix[row][col]) {
            ops.push(rectOp(qx + (col + quiet) * cell, qy + (row + quiet) * cell, cell, cell, true));
          }
        }
      }
    }

    ops.push(...customElementOps(options.customElements||[],geometry,writeText));

    if (proof) {
      ops.push("0.78 g");
      ops.push(writeText(H + L * 0.25, geometry.totalHeight * 0.52, 34, labels.warning || "NOT FOR PRODUCTION", 15));
      ops.push("0 g");
    }

    return ops.join("\n");
  }


  function joinBytes(chunks) {
    const total = chunks.reduce((n, x) => n + x.length, 0);
    const out = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      out.set(chunk, offset);
      offset += chunk.length;
    }
    return out;
  }

  function toBytes(value) {
    return value instanceof Uint8Array ? value : new TextEncoder().encode(String(value ?? ""));
  }

  function makeStream(dict, bytes) {
    return { stream:true, dict:String(dict || "").trim(), bytes:toBytes(bytes) };
  }

  function buildBinaryPdf(objects, version = "1.4", trailerExtras = "") {
    const chunks = [];
    let length = 0;
    const offsets = [0];
    const push = (value) => {
      const bytes = toBytes(value);
      chunks.push(bytes);
      length += bytes.length;
    };
    push(`%PDF-${version}\n%CASB\n`);
    for (let i = 1; i < objects.length; i += 1) {
      offsets[i] = length;
      push(`${i} 0 obj\n`);
      const obj = objects[i];
      if (obj && obj.stream) {
        const dict = obj.dict ? obj.dict + " " : "";
        push(`<< ${dict}/Length ${obj.bytes.length} >>\nstream\n`);
        push(obj.bytes);
        push("\nendstream\n");
      } else {
        push(String(obj ?? ""));
        push("\n");
      }
      push("endobj\n");
    }
    const xref = length;
    push(`xref\n0 ${objects.length}\n`);
    push("0000000000 65535 f \n");
    for (let i = 1; i < objects.length; i += 1) {
      push(String(offsets[i]).padStart(10, "0") + " 00000 n \n");
    }
    push(`trailer\n<< /Size ${objects.length} /Root 1 0 R ${trailerExtras ? trailerExtras + " " : ""}>>\nstartxref\n${xref}\n%%EOF\n`);
    return joinBytes(chunks);
  }

  function makeWidths(fontModel) {
    const gids = [...fontModel.used.keys()].sort((a, b) => a - b);
    return gids.map((gid) => `${gid} [${fontModel.width1000(gid)}]`).join(" ");
  }

  function makeToUnicode(fontModel) {
    const entries = [...fontModel.used.entries()].sort((a, b) => a[0] - b[0]);
    const lines = [
      "/CIDInit /ProcSet findresource begin",
      "12 dict begin",
      "begincmap",
      "/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def",
      "/CMapName /CAS-Identity-UCS def",
      "/CMapType 2 def",
      "1 begincodespacerange",
      "<0000> <FFFF>",
      "endcodespacerange"
    ];
    for (let i = 0; i < entries.length; i += 100) {
      const chunk = entries.slice(i, i + 100);
      lines.push(`${chunk.length} beginbfchar`);
      for (const [gid, cp] of chunk) {
        lines.push(`<${gid.toString(16).padStart(4, "0").toUpperCase()}> <${utf16beHex(cp)}>`);
      }
      lines.push("endbfchar");
    }
    lines.push(
      "endcmap",
      "CMapName currentdict /CMap defineresource pop",
      "end",
      "end"
    );
    return lines.join("\n");
  }

  function iccColorSpace(bytesLike) {
    const bytes=bytesLike instanceof Uint8Array?bytesLike:new Uint8Array(bytesLike||[]);
    if(bytes.length<20) return "";
    return String.fromCharCode(bytes[16],bytes[17],bytes[18],bytes[19]).trim();
  }

  function makePdfX4Xmp({ title="", outputConditionIdentifier="" } = {}) {
    const t=escXml(title||"Carton Artwork");
    const out=escXml(outputConditionIdentifier||"Custom");
    return [
      '<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>',
      '<x:xmpmeta xmlns:x="adobe:ns:meta/">',
      '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
      '<rdf:Description rdf:about=""',
      ' xmlns:pdf="http://ns.adobe.com/pdf/1.3/"',
      ' xmlns:xmp="http://ns.adobe.com/xap/1.0/"',
      ' xmlns:dc="http://purl.org/dc/elements/1.1/"',
      ' xmlns:pdfxid="http://www.npes.org/pdfx/ns/id/"',
      ' pdf:Producer="Carton Artwork Studio"',
      ' xmp:CreatorTool="Carton Artwork Studio"',
      ' pdfxid:GTS_PDFXVersion="PDF/X-4">',
      '<dc:title><rdf:Alt><rdf:li xml:lang="x-default">'+t+'</rdf:li></rdf:Alt></dc:title>',
      '<pdf:Keywords>PDF/X-4 candidate; '+out+'</pdf:Keywords>',
      '</rdf:Description>',
      '</rdf:RDF>',
      '</x:xmpmeta>',
      '<?xpacket end="w"?>'
    ].join("\n");
  }

  function inspectPdfX4Candidate(bytesLike) {
    const bytes=bytesLike instanceof Uint8Array?bytesLike:new Uint8Array(bytesLike||[]);
    const text=new TextDecoder("latin1").decode(bytes);
    const requirements=[
      ["PDF 1.6 header",text.startsWith("%PDF-1.6")],
      ["OutputIntents",text.includes("/OutputIntents")],
      ["GTS_PDFX output intent",text.includes("/S /GTS_PDFX")],
      ["ICC DestOutputProfile",text.includes("/DestOutputProfile")],
      ["XMP Metadata",text.includes("/Type /Metadata")&&text.includes("pdfxid:GTS_PDFXVersion=\"PDF/X-4\"")],
      ["TrimBox",text.includes("/TrimBox")],
      ["BleedBox",text.includes("/BleedBox")],
      ["Embedded font",text.includes("/FontFile2")&&text.includes("/CIDFontType2")],
      ["PDF/X Info",text.includes("/GTS_PDFXVersion (PDF/X-4)")],
      ["No core Helvetica fallback",!text.includes("/BaseFont /Helvetica")]
    ];
    return {
      ok:requirements.every(([,ok])=>ok),
      checks:requirements.map(([name,ok])=>({name,ok}))
    };
  }

  function createEmbeddedPdfBytes({
    artwork, geometry, computed, codeModel, qrMatrix, customElements = [], mode = "production", fontBytes,
    iccBytes = null, pdfxProfile = "", outputConditionIdentifier = "", documentTitle = ""
  }) {
    const fontModel = parseTrueTypeFont(fontBytes);
    const widthPt = mm(geometry.totalWidth);
    const heightPt = mm(geometry.totalHeight);
    const streamText = buildArtworkOps(artwork, geometry, computed, codeModel, { mode, qrMatrix, fontModel, customElements });
    const stream = new TextEncoder().encode(streamText);
    const toUnicode = new TextEncoder().encode(makeToUnicode(fontModel));
    const fontFile = fontModel.bytes;
    const widths = makeWidths(fontModel);
    const bbox = fontModel.bbox.join(" ");
    const wantsPdfX4=String(pdfxProfile||"").toUpperCase()==="PDF/X-4";
    const pdfx=wantsPdfX4&&iccBytes;
    if(wantsPdfX4&&!iccBytes) throw new Error("PDFX4_ICC_PROFILE_REQUIRED");
    if(pdfx&&iccColorSpace(iccBytes)!=="CMYK") throw new Error("PDFX4_CMYK_OUTPUT_PROFILE_REQUIRED");
    if(pdfx&&!String(outputConditionIdentifier||"").trim()) throw new Error("PDFX4_OUTPUT_CONDITION_IDENTIFIER_REQUIRED");

    const objects = new Array(pdfx?14:10);
    objects[1] = pdfx
      ? "<< /Type /Catalog /Pages 2 0 R /Metadata 10 0 R /OutputIntents [11 0 R] >>"
      : "<< /Type /Catalog /Pages 2 0 R >>";
    objects[2] = "<< /Type /Pages /Kids [3 0 R] /Count 1 >>";
    const boxes=pdfx
      ? ` /TrimBox [0 0 ${widthPt.toFixed(3)} ${heightPt.toFixed(3)}] /BleedBox [0 0 ${widthPt.toFixed(3)} ${heightPt.toFixed(3)}]`
      : "";
    objects[3] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${widthPt.toFixed(3)} ${heightPt.toFixed(3)}]${boxes} /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>`;
    objects[4] = makeStream("", stream);
    objects[5] = "<< /Type /Font /Subtype /Type0 /BaseFont /CASEmbeddedFont /Encoding /Identity-H /DescendantFonts [6 0 R] /ToUnicode 9 0 R >>";
    objects[6] = `<< /Type /Font /Subtype /CIDFontType2 /BaseFont /CASEmbeddedFont /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor 7 0 R /CIDToGIDMap /Identity /DW 1000 /W [${widths}] >>`;
    objects[7] = `<< /Type /FontDescriptor /FontName /CASEmbeddedFont /Flags 32 /FontBBox [${bbox}] /ItalicAngle 0 /Ascent ${fontModel.ascent} /Descent ${fontModel.descent} /CapHeight ${fontModel.ascent} /StemV 80 /FontFile2 8 0 R >>`;
    objects[8] = makeStream(`/Length1 ${fontFile.length}`, fontFile);
    objects[9] = makeStream("", toUnicode);

    if(pdfx){
      const title=documentTitle||artwork?.sku||"Carton Artwork";
      const xmp=makePdfX4Xmp({title,outputConditionIdentifier});
      objects[10]=makeStream("/Type /Metadata /Subtype /XML",new TextEncoder().encode(xmp));
      objects[11]=`<< /Type /OutputIntent /S /GTS_PDFX /OutputConditionIdentifier (${escPdfText(outputConditionIdentifier)}) /Info (${escPdfText(outputConditionIdentifier)}) /RegistryName (http://www.color.org) /DestOutputProfile 12 0 R >>`;
      objects[12]=makeStream("/N 4",iccBytes);
      objects[13]=`<< /Title (${escPdfText(title)}) /Producer (Carton Artwork Studio) /GTS_PDFXVersion (PDF/X-4) /Trapped /False >>`;
      return buildBinaryPdf(objects,"1.6","/Info 13 0 R");
    }
    return buildBinaryPdf(objects, "1.4");
  }

  function createPdfBytes({
    artwork, geometry, computed, codeModel, qrMatrix, customElements = [],
    mode = "production", fontBytes = null, iccBytes = null, pdfxProfile = "", proofLabels = null,
    outputConditionIdentifier = "", documentTitle = ""
  }) {
    if (fontBytes) {
      return createEmbeddedPdfBytes({
        artwork, geometry, computed, codeModel, qrMatrix, customElements, mode,
        fontBytes, iccBytes, pdfxProfile, outputConditionIdentifier, documentTitle
      });
    }

    const prepared=[];
    const imageObjects=[];
    let imageIndex=0;
    for(const element of Array.isArray(customElements)?customElements:[]) {
      if((element.type==="image"||element.type==="qr-image"||element.type==="symbol-image")&&element.dataUrl) {
        const decoded=dataUrlBytes(element.dataUrl);
        if(decoded?.mimeType==="image/jpeg"&&decoded.bytes.length) {
          imageIndex+=1;
          const pdfName=`Im${imageIndex}`;
          prepared.push({...element,pdfName});
          imageObjects.push({
            pdfName,
            width:Math.max(1,Number(element.pixelWidth||1)),
            height:Math.max(1,Number(element.pixelHeight||1)),
            bytes:decoded.bytes
          });
          continue;
        }
      }
      prepared.push({...element});
    }

    const widthPt = mm(geometry.totalWidth);
    const heightPt = mm(geometry.totalHeight);
    const stream = buildArtworkOps(artwork, geometry, computed, codeModel, {
      mode, qrMatrix, customElements:prepared, proofLabels
    });
    const objects = [];
    const xObjects=imageObjects.map((img,i)=>`/${img.pdfName} ${6+i} 0 R`).join(" ");

    objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
    objects[2] = "<< /Type /Pages /Kids [3 0 R] /Count 1 >>";
    objects[3] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${widthPt.toFixed(3)} ${heightPt.toFixed(3)}] /Resources << /Font << /F1 5 0 R >> ${xObjects?`/XObject << ${xObjects} >>`:""} >> /Contents 4 0 R >>`;
    objects[4] = makeStream("",new TextEncoder().encode(stream));
    objects[5] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
    for(let i=0;i<imageObjects.length;i+=1) {
      const img=imageObjects[i];
      objects[6+i]=makeStream(
        `/Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`,
        img.bytes
      );
    }
    return buildBinaryPdf(objects,"1.4");
  }

  function createPdfBlob(args) {
    return new Blob([createPdfBytes(args)], { type: "application/pdf" });
  }

  return {
    PT_PER_MM,
    mmToPt: mm,
    textOp,
    rectOp,
    lineOp,
    parseTrueTypeFont,
    inspectPdfX4Candidate,
    createEmbeddedPdfBytes,
    createPdfBytes,
    createPdfBlob
  };
});
