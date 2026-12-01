import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { aReading, anAlert } from '../test/fixtures';
import { isOpenAlert, isReading } from './validate';

const EXAMPLES = resolve(__dirname, '../../../contracts/examples');
const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));

describe('isReading', () => {
  it('accepts every good example in contracts/examples', () => {
    const files = readdirSync(EXAMPLES).filter((f) => f.endsWith('.json'));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      expect(isReading(readJson(resolve(EXAMPLES, file))), file).toBe(true);
    }
  });

  it('rejects every bad example in contracts/examples/bad', () => {
    for (const file of readdirSync(resolve(EXAMPLES, 'bad'))) {
      expect(isReading(readJson(resolve(EXAMPLES, 'bad', file))), file).toBe(false);
    }
  });

  it.each([
    ['a unit from another domain', { unit: 'cm' }],
    ['a negative value', { value: -1 }],
    ['a value that is not a number', { value: 'high' }],
    ['a time not in UTC', { ts: '2026-12-01T09:59:00+01:00' }],
    ['a device id from another domain', { device_id: 'fl-nima-001' }],
    ['a negative sequence number', { seq: -1 }],
  ])('rejects %s', (_, change) => {
    expect(isReading(aReading(change))).toBe(false);
  });
});

describe('isOpenAlert', () => {
  it('accepts an open alert with a reason', () => {
    expect(isOpenAlert(anAlert())).toBe(true);
  });

  it.each([
    ['an empty reason', { reason: '' }],
    ['a closed alert', { status: 'closed' }],
    ['an unknown kind', { kind: 'earthquake' }],
  ])('rejects %s', (_, change) => {
    expect(isOpenAlert(anAlert(change))).toBe(false);
  });
});
