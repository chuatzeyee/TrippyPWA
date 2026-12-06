// The copy rule enforced on the screen itself: whatever a stored plan, an AI answer or a new feature
// writes, no text drawn in the page keeps an em or en dash, a middle dot or a bullet (plain-text.js).
// ponytail: one observer over the whole document, not a call at every place text is drawn. It rewrites
// text only: attributes (links, saved keys) and stored data stay as they are, so no saved tick or
// link changes. An editable area is left alone, and so is the text of a form box: what a person saves
// stays what they wrote.
import { plainDashes, BANNED_GLYPH } from './plain-text.js';

const LEFT_ALONE = 'script, style, textarea, [contenteditable]:not([contenteditable="false"])';

/** Rewrites one text node by the copy rule. Writes only when the text changes, so it cannot loop. */
export function plainNode(node) {
  const text = node.nodeValue;
  if (!BANNED_GLYPH.test(text) || node.parentElement?.closest(LEFT_ALONE)) return;
  const plain = plainDashes(text);
  if (plain !== text) node.nodeValue = plain;
}

function plainTree(node) {
  if (node.nodeType === 3) { plainNode(node); return; }
  if (node.nodeType !== 1) return;
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  for (let text = walker.nextNode(); text; text = walker.nextNode()) plainNode(text);
}

/** Cleans what is on the page now and everything drawn into it from here on. */
export function keepScreenPlain(root = document.documentElement) {
  plainTree(root);
  new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === 'characterData') plainTree(record.target);
      else record.addedNodes.forEach(plainTree);
    }
  }).observe(root, { subtree: true, childList: true, characterData: true });
}
