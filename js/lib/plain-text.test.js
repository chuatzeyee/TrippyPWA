import { describe, it, expect } from 'vitest';
import { plainDashes } from './plain-text.js';

describe('plainDashes', () => {
  it('reads ranges, separators and stray dashes by the copy rule', () => {
    expect(plainDashes('OMO7, La Vista (21–23 Jan)')).toBe('OMO7, La Vista (21 to 23 Jan)');
    expect(plainDashes('Hotel Sosei Sapporo – MGallery')).toBe('Hotel Sosei Sapporo, MGallery');
    expect(plainDashes('Fly to Sapporo · Jingisukan night')).toBe('Fly to Sapporo, Jingisukan night');
    expect(plainDashes('Sapporo—Otaru')).toBe('Sapporo-Otaru');
    expect(plainDashes('10:00-18:00')).toBe('10:00-18:00');
    expect(plainDashes(null)).toBe('');
  });
});
