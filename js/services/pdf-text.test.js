import { describe, it, expect } from 'vitest';
import { jsPDF } from 'jspdf';
import { pdfToText } from './pdf-text.js';

const pdf = (pages) => {
  const doc = new jsPDF();
  pages.forEach((lines, i) => {
    if (i) doc.addPage();
    lines.forEach((line, j) => doc.text(line, 20, 20 + j * 10));
  });
  return new Uint8Array(doc.output('arraybuffer'));
};

describe('pdfToText', () => {
  it('reads every page, one line per text line', async () => {
    const text = await pdfToText(pdf([['Day 1: Porto', 'Walk the Ribeira'], ['Day 2: Gaia']]));
    expect(text).toBe('Day 1: Porto\nWalk the Ribeira\n\nDay 2: Gaia');
  });

  it('gives no text for a page with none, and throws on a file that is not a PDF', async () => {
    expect(await pdfToText(pdf([[]]))).toBe('');
    await expect(pdfToText(new TextEncoder().encode('not a pdf'))).rejects.toThrow();
  });
});
