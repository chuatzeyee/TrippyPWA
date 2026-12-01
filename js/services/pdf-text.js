// Plain text of a PDF, read on the device with pdf.js (loaded on demand, so
// only someone importing a PDF downloads it). One line per text line of the
// page, a blank line between pages. A scanned PDF has no text layer and gives "".

const MAX_PAGES = 200; // a plan is a few pages; this only stops an absurd file

let pdfjs;
async function loadPdfjs() {
  if (pdfjs) return pdfjs;
  pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  if (typeof window !== 'undefined') {
    // The legacy build polyfills what older Safari and Android lack. Vite emits the worker as its own file and gives back its URL.
    pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')).default;
  }
  return pdfjs;
}

/**
 * @param {Uint8Array} bytes the .pdf file
 * @returns {Promise<string>} its text; throws when the file is not a PDF
 */
export async function pdfToText(bytes) {
  const { getDocument } = await loadPdfjs();
  // Only the text is wanted: no fonts to fetch, no font warnings.
  const task = getDocument({ data: bytes, isEvalSupported: false, disableFontFace: true, verbosity: 0 });
  try {
    const doc = await task.promise;
    const pages = [];
    for (let n = 1; n <= Math.min(doc.numPages, MAX_PAGES); n++) {
      const { items } = await (await doc.getPage(n)).getTextContent();
      const page = items.map(it => (it.str ?? '') + (it.hasEOL ? '\n' : '')).join('');
      pages.push(page.split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n'));
    }
    return pages.filter(Boolean).join('\n\n');
  } finally {
    await task.destroy();
  }
}
