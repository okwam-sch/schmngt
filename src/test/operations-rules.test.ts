import { describe, it, expect } from "vitest";
import { admissionAgeReason, defaultOpsRules, opsList, opsRulesSchema, opsValue, parseOpsRules } from "@/lib/operations-rules";
import { admissionNumberingSchema, employeeNumberingSchema } from "@/lib/config.schemas";

describe("operations rules", () => {
  it('enforces the configured minimum admission age, including its exact birthday boundary', () => {
    const rules = defaultOpsRules();
    rules.admissions = [{ key: 'min-age', label: 'Minimum age', value: 5 }];
    expect(admissionAgeReason(rules, '2021-11-10', '2026-11-09')).not.toBeNull();
    expect(admissionAgeReason(rules, '2021-11-09', '2026-11-09')).toBeNull();
  });
  it('does not apply a deleted minimum-age rule', () => {
    const rules = defaultOpsRules(); rules.admissions = [];
    expect(admissionAgeReason(rules, undefined, '2026-11-09')).toBeNull();
  });
  it('does not bypass an active age rule with missing or invalid birth dates', () => {
    const rules = defaultOpsRules();
    expect(admissionAgeReason(rules, null, '2026-11-09')).not.toBeNull();
    expect(admissionAgeReason(rules, '2025-02-30', '2026-11-09')).toBe('Enter a valid date of birth.');
  });
  it("defaults are valid and version 0", () => {
    expect(opsRulesSchema.safeParse(defaultOpsRules()).success).toBe(true);
    expect(parseOpsRules(undefined).version).toBe(0);
  });
  it("deleted rule is not applied", () => {
    const r = defaultOpsRules();
    r.library = r.library.filter((x) => x.key !== "loan-days");
    expect(opsValue(r, "library", "loan-days")).toBeNull();
  });
  it("emptied list falls back to defaults", () => {
    expect(opsList({ ...defaultOpsRules(), genders: [] }, "genders")).toContain("Female");
  });
  it("rejects duplicate list items", () => {
    expect(opsRulesSchema.safeParse({ ...defaultOpsRules(), audiences: ["Staff", "staff"] }).success).toBe(false);
  });
  it("admission and employee numbering validate independently", () => {
    const id = "00000000-0000-4000-8000-000000000000";
    expect(admissionNumberingSchema.safeParse({ schoolId: id, admissionFormat: "{SCHOOL}{YY}{SEQ}", admissionTotalDigits: 10, admissionYearDigits: 2, admissionSequenceDigits: 4, admissionSequenceStart: 1 }).success).toBe(true);
    expect(employeeNumberingSchema.safeParse({ schoolId: id, schoolCode: "12", employeeFormat: "{SEQ}", employeeTotalDigits: 7, employeeYearDigits: 2, employeeSequenceDigits: 1, employeeSequenceStart: 1, employeeAllocationMode: "compact" }).success).toBe(false);
  });
});
