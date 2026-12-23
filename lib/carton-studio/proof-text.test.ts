import { expect, it } from "vitest";
import { createArtworkFromMm, exportCartonProofPdf } from "./index";
import { pdfUnicode, proofText, proofFailure } from "./proof-text";
import { SUPPORTED_LANGUAGES } from "../packing/translate-ui";
import { computeFefcoDieline } from "../packing/fefco-dieline";

it("localizes conflicting panel, caliper and lock-slot limits in all languages", () => {
  expect(() => computeFefcoDieline({style:"0201",innerL:500,innerW:20,innerH:300,caliperMm:3,slotWidthMm:15})).toThrow(RangeError);
  for (const {code} of SUPPORTED_LANGUAGES) {
    const slot=proofFailure(code,"0201",500,20,300,3,15);
    expect(slot).toContain("× 2 < 20 mm");
    expect(proofFailure(code,"0203",500,350,20,10,5)).toContain("× 3 < 20 mm");
    expect(proofFailure(code,"0427",500,45,24,3,5)).toContain("H ≥ 25 mm");
    if (code!=="en") expect(slot+proofFailure(code)).not.toMatch(/Check the dieline|Slot width|PDF export failed/);
  }
});

const pdfText = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
const geometryCommands = (pdf: string) => pdf.split("\n").filter(line =>
  /\/MediaBox|\/TrimBox| l S$| re [Sf]| 0 d$/.test(line));

it("preserves 1:1 media, trim boxes and all vector strokes in every localized proof", () => {
  for (const style of ["0201","0203","0427","US_SIDE_SEAL"] as const) {
    const art = createArtworkFromMm({lengthMm:500,widthMm:350,heightMm:300,boxType:style,sku:"CF-001",barcode:"10012345678902"});
    const shape = style === "US_SIDE_SEAL" ? null : computeFefcoDieline({style,innerL:500,innerW:350,innerH:300,caliperMm:3});
    const original = geometryCommands(pdfText(exportCartonProofPdf(art, "proof", shape)));
    expect(original.length).toBeGreaterThan(10);
    if (shape) expect(original.filter(s => s.endsWith(" l S"))).toHaveLength(shape.topology.creaseSegmentCount + shape.topology.cutSegmentCount);
    for (const {code} of SUPPORTED_LANGUAGES) {
      const labels = proofText(code);
      const drawn: string[] = [];
      const pdf = pdfText(exportCartonProofPdf(art, "proof", shape, {
        ...labels, render: text => { drawn.push(text); return "% simulated glyphs"; },
      }));
      expect(geometryCommands(pdf), style + " " + code).toEqual(original);
      expect(drawn.join(" ")).toContain(labels.warning);
      if (shape) {
        expect(drawn[1]).toContain(labels.cut + ": " + shape.topology.cutSegmentCount);
        expect(drawn[1]).toContain(labels.crease + ": " + shape.topology.creaseSegmentCount);
        expect(pdf).toContain(pdfUnicode(drawn[0]));
      } else {
        expect(drawn.join(" ")).toContain(labels.origin);
        expect(drawn.join(" ")).toContain(labels.contract);
      }
      expect(pdf).not.toMatch(/NOT FOR PRODUCTION|Package Meas|Please note the product has/);
    }
  }
});
