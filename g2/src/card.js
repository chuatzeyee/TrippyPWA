// The Dashboard card (the Even app's widget) is drawn by the Even app, not by this plugin: every
// five minutes the app asks the feed for the card and adds what it finds under these three keys of
// its own storage to the request. The plugin's only part is to keep them right.
//   trippy.widget.t     the code of the link, bare ('' when not linked)
//   trippy.widget.trip  the id of the pinned trip, bare ('' is automatic)
//   trippy.widget.z     the IANA zone of the phone
// The app sends a stored value as it is, so these cannot share trippy.g2.link (an envelope). They
// live in the Even app's storage alone: the WebView's own copy would be a place nothing reads.

export const CARD_KEYS = Object.freeze({ code: 'trippy.widget.t', trip: 'trippy.widget.trip', zone: 'trippy.widget.z' });

// What is stored under a key; null when the store could not be read (which is not an empty value).
async function stored(bridge, key) {
  try {
    return (await bridge.getItem(key)) ?? '';
  } catch {
    return null;
  }
}

// True when the key holds this text: already, or after one write that read back.
async function holds(bridge, key, text) {
  if ((await stored(bridge, key)) === text) return true;
  try {
    if ((await bridge.setItem(key, text)) !== true) return false;
  } catch {
    return false;
  }
  return (await stored(bridge, key)) === text;
}

/**
 * Keep the three values of the card. A value left out or not a string is stored empty; the code
 * goes first, so an unlink that is cut short has at least taken it away.
 * @param {{ getItem: Function, setItem: Function }} bridge  the Even app's storage
 * @param {{ code?: string, trip?: string|null, zone?: string }} values
 * @returns {Promise<boolean>} true when all three read back
 */
export async function saveCard(bridge, values) {
  let all = true;
  for (const [name, key] of Object.entries(CARD_KEYS)) {
    const text = typeof values?.[name] === 'string' ? values[name] : '';
    all = (await holds(bridge, key, text)) && all;
  }
  return all;
}
