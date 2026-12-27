import { describe, expect, it, vi } from "vitest";
import { defaultSolidModel } from "./solid-model";
import {
  SOLID_TEMPLATE_KEY,
  editSolidTemplates,
  parseSolidTemplate,
  readSolidTemplates,
  serializeSolidTemplate,
  validateSolidTemplates,
  type SolidTemplate,
} from "./solid-templates";

function sample(id: string): SolidTemplate {
  return {
    id, name: id, updated: "2026-12-22T00:00:00Z",
    model: defaultSolidModel("box", [100, 200, 300]),
  };
}

function library(initial: string | null) {
  let value = initial;
  return {
    getItem: vi.fn(() => value),
    setItem: vi.fn((key: string, text: string) => {
      expect(key).toBe(SOLID_TEMPLATE_KEY);
      value = text;
    }),
  };
}

describe("solid model library integrity", () => {
  it("rejects a valid template envelope without an attached model", () => {
    const src = JSON.parse(serializeSolidTemplate("Test", sample("one").model));
    delete src.model;
    expect(() => parseSolidTemplate(JSON.stringify(src))).toThrow("实体模板格式无效");
    expect(() => parseSolidTemplate("{")).toThrow("实体模板格式无效");
  });

  it.each(["", "{", "null", JSON.stringify([{ id: "saved", name: "old", updated: "2025" }])])(
    "does not overwrite an unreadable library (%s)", original => {
      const storage = library(original);
      expect(() => editSolidTemplates(storage, () => [sample("new")])).toThrow();
      expect(storage.setItem).not.toHaveBeenCalled();
      expect(storage.getItem()).toBe(original);
    },
  );

  it("preserves templates added after opening the editor", () => {
    const storage = library(null);
    expect(readSolidTemplates(storage)).toEqual([]);
    editSolidTemplates(storage, () => [sample("first")]);
    editSolidTemplates(storage, rows => [...rows, sample("external")]);
    editSolidTemplates(storage, rows => rows.filter(row => row.id !== "first"));
    expect(readSolidTemplates(storage).map(row => row.name)).toEqual(["external"]);
  });

  it("rejects duplicate IDs before an ambiguous deletion is possible", () => {
    const storage = library(JSON.stringify([sample("one")]));
    expect(() => editSolidTemplates(storage, rows => [...rows, sample("one")])).toThrow();
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(() => validateSolidTemplates([sample("  ")])).toThrow();
  });

  it("validates the edited library before writing beyond capacity", () => {
    const storage = library(JSON.stringify(Array.from({length: 50}, (_, i) => sample(String(i)))));
    expect(() => editSolidTemplates(storage, rows => [...rows, sample("51")])).toThrow("50");
    expect(storage.setItem).not.toHaveBeenCalled();
  });
});
