import { describe, expect, it } from 'vitest';
import { accraTime, deviceLabel } from './domains';

describe('deviceLabel', () => {
  it('turns a device id into a place name officials recognise', () => {
    expect(deviceLabel('fl-asylum-down-001')).toBe('Asylum Down 001');
    expect(deviceLabel('aq-nima-001')).toBe('Nima 001');
    expect(deviceLabel('wb-makola-014')).toBe('Makola 014');
  });
});

describe('accraTime', () => {
  it('shows Accra time (GMT), whatever the computer clock is set to', () => {
    expect(accraTime(new Date('2026-12-04T09:05:07Z'))).toBe('09:05:07');
  });
});
