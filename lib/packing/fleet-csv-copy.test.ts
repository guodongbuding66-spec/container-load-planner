import { describe, expect, it } from "vitest";
import { fleetTailFixture } from "../../tests/fleet-tail-fixture";
import { parseCsvRecords } from "./csv";
import { fleetFieldCsv, fleetFieldLedger, issueFleetVehicle } from "./fleet-field";
import { appendFieldEvent, emptyFieldJournal } from "./field-journal";
import { recordsFromJournal } from "./field-records";
import { appendUnitReading, emptyUnitWeighing, fleetWeightCsv, reconcileFleetWeights } from "./unit-weighing";
import { fleetCsvCopy } from "./fleet-csv-copy";
import { SUPPORTED_LANGUAGES } from "./ui-registry";
import { prepareUiLanguage } from "./ui-supplement";

const fleet = issueFleetVehicle(fleetTailFixture(), 0);
const plan = fleet.result.loads[0].plan;
const revision = plan.deliveryIdentity!.revisionId;
const journal = emptyFieldJournal(plan);
const pallet = journal.context.atoms.find(a => a.children.length)!;
const field = recordsFromJournal(appendFieldEvent(plan, journal, pallet.id, "load", { deviceId: "qa" }).journal);
const weight = appendUnitReading(plan, emptyUnitWeighing(plan), {
  targetId: pallet.id, kg: 62.5, measuredAt: "2026-01-02T08:00:00.000Z",
  source: "秤具, S-2", reference: "QA-0123",
});
const ledger = fleetFieldLedger(fleet.result, new Map([[revision, field]]));
const balance = reconcileFleetWeights(fleet.result, new Map([[revision, weight]]));
const rawField = parseCsvRecords(fleetFieldCsv(ledger));
const rawWeight = parseCsvRecords(fleetWeightCsv(balance));

describe("fleet handoff CSV", () => {
  it("retains both legacy machine schemas", () => {
    expect(rawField[0][1]).toBe("planId");
    expect(rawWeight[0][8]).toBe("acceptedKg");
    expect(rawWeight.some(r => r[13] === "unissued")).toBe(true);
  });
  for (const { code } of SUPPORTED_LANGUAGES) it("localizes statuses, never source fields, in " + code, async () => {
    await prepareUiLanguage(code);
    const copy = fleetCsvCopy(code);
    const sheet = parseCsvRecords(fleetFieldCsv(ledger, copy));
    const weights = parseCsvRecords(fleetWeightCsv(balance, copy));
    expect(sheet).toHaveLength(rawField.length);
    expect(weights).toHaveLength(rawWeight.length);
    expect(sheet[0]).toHaveLength(20);
    expect(weights[0]).toHaveLength(14);
    expect(sheet.some(r => r[18] === copy.state("loaded"))).toBe(true);
    expect(weights.some(r => r[13] === copy.state("unissued"))).toBe(true);
    expect(weights.some(r => r[13] === copy.state("measured") && r[8] === "62.5" && r[11] === "秤具, S-2" && r[12] === "QA-0123")).toBe(true);
    for (const [i, row] of sheet.entries()) if (i > 0) {
      expect(row.slice(0, 6)).toEqual(rawField[i].slice(0, 6));
      expect(row.slice(7, 18)).toEqual(rawField[i].slice(7, 18));
    }
    const headers = [...sheet[0], ...weights[0], ...Object.values(copy.kinds)].join(" ");
    if (!["zh", "zh-TW", "ja"].includes(code)) expect(headers).not.toMatch(/[\u3400-\u9fff]/u);
    if (code !== "en") expect(headers).not.toMatch(/Ticket or evidence|Scale or data source|Accepted readings|Loaded pallet|Measurement time|Base tare|Installed materials/i);
  });
});
