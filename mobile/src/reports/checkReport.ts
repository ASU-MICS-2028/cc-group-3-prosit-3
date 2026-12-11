/** Checks a report before it is saved, with messages a resident understands. Mirrors CitizenReport. */
import type { CitizenReport, ReportCategory } from '../api/types';
import { REPORT_MAX_CHARS } from '../config';

export const CATEGORIES: { id: ReportCategory; label: string }[] = [
  { id: 'flooding', label: 'Flooding' },
  { id: 'waste', label: 'Waste' },
  { id: 'air', label: 'Air' },
  { id: 'other', label: 'Something else' },
];

/** What the form holds while the resident fills it in. */
export interface ReportDraft {
  category: ReportCategory | '';
  description: string;
  location: { lat: number; lon: number } | null;
}

export type ReportErrors = Partial<Record<keyof ReportDraft, string>>;

export type CheckResult = { ok: true; report: CitizenReport } | { ok: false; errors: ReportErrors };

export function checkReport(draft: ReportDraft): CheckResult {
  const errors: ReportErrors = {};
  const description = draft.description.trim();

  if (!draft.category) {
    errors.category = 'Choose what the problem is about.';
  }
  if (description.length === 0) {
    errors.description = 'Say what you see, in a few words.';
  } else if (description.length > REPORT_MAX_CHARS) {
    errors.description = `Please keep it under ${REPORT_MAX_CHARS} characters.`;
  }
  if (!draft.location || !isValidLocation(draft.location)) {
    errors.location = 'Choose where the problem is.';
  }

  if (Object.keys(errors).length > 0 || !draft.category || !draft.location) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    report: { category: draft.category, description, lat: draft.location.lat, lon: draft.location.lon },
  };
}

function isValidLocation({ lat, lon }: { lat: number; lon: number }): boolean {
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
}
