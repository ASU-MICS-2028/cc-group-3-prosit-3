import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPORT_MAX_CHARS } from '../config';
import { CATEGORIES, checkReport, type ReportDraft } from './checkReport';

const draft = (change: Partial<ReportDraft> = {}): ReportDraft => ({
  category: 'flooding',
  description: 'Drain blocked outside the clinic',
  location: { lat: 5.566, lon: -0.206 },
  ...change,
});

/** The CitizenReport block of the API contract, read as text so the test fails if the contract changes. */
function contractReport() {
  const yaml = readFileSync(resolve(__dirname, '../../../contracts/api.openapi.yaml'), 'utf8');
  const start = yaml.indexOf('    CitizenReport:');
  const rest = yaml.slice(start + 1);
  const nextSchema = rest.search(/^ {4}\w+:/m); // the next schema at the same indent ends this block
  const block = nextSchema === -1 ? rest : rest.slice(0, nextSchema);
  const required =
    /required: \[([^\]]+)\]/
      .exec(block)?.[1]
      .split(',')
      .map((s) => s.trim()) ?? [];
  const categories =
    /category: \{enum: \[([^\]]+)\]/
      .exec(block)?.[1]
      .split(',')
      .map((s) => s.trim()) ?? [];
  const maxLength = Number(/description: \{type: string, maxLength: (\d+)\}/.exec(block)?.[1]);
  const properties = [...block.matchAll(/^ {8}(\w+):/gm)].map((m) => m[1]);
  return { required, categories, maxLength, properties };
}

describe('checkReport', () => {
  it('turns a complete draft into a report with only the contract fields', () => {
    const result = checkReport(draft({ description: '  Drain blocked  ' }));

    expect(result).toEqual({
      ok: true,
      report: { category: 'flooding', description: 'Drain blocked', lat: 5.566, lon: -0.206 },
    });
  });

  it('says what is missing, field by field', () => {
    const result = checkReport({ category: '', description: '   ', location: null });

    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(Object.keys(result.errors).sort()).toEqual(['category', 'description', 'location']);
  });

  it('refuses a description over the limit and an impossible location', () => {
    const tooLong = checkReport(draft({ description: 'x'.repeat(REPORT_MAX_CHARS + 1) }));
    const offMap = checkReport(draft({ location: { lat: 91, lon: 0 } }));

    expect(tooLong.ok).toBe(false);
    expect(offMap.ok).toBe(false);
  });
});

describe('matches the contract (CitizenReport)', () => {
  const contract = contractReport();

  it('sends every required field and nothing the contract does not allow', () => {
    const result = checkReport(draft());
    if (!result.ok) throw new Error('draft should be valid');
    const sent = Object.keys(result.report);

    expect(contract.required.every((field) => sent.includes(field))).toBe(true);
    expect(sent.every((field) => contract.properties.includes(field))).toBe(true);
  });

  it('offers exactly the contract categories and its length limit', () => {
    expect(CATEGORIES.map((c) => c.id).sort()).toEqual([...contract.categories].sort());
    expect(REPORT_MAX_CHARS).toBe(contract.maxLength);
  });
});
