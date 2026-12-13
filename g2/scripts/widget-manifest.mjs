// The manifest of the Dashboard card, from widget.manifest.template.json and the project origin.
// Pure: manifest.mjs reads the files and writes the result (public/widget/manifest.json, not
// committed, since it names the project address).
export const WIDGET_PATH = '/functions/v1/trip-calendar/widget.json';
const PLACE = 'FEED_ORIGIN';
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

/**
 * @param {object} template  the parsed template; its endpoint and request url start with FEED_ORIGIN
 * @param {string} origin    scheme and host of the project, no path
 * @param {{ preview?: boolean }} [given]  preview: an http origin on this machine is taken too
 *   (Widget preview allows http; a packed widget does not)
 * @returns {object} the manifest to pack
 */
export function widgetManifest(template, origin, { preview = false } = {}) {
  const text = typeof origin === 'string' ? origin : '';
  const https = /^https:\/\/[^/\s]+$/.test(text);
  if (!https && !(preview && LOCAL.test(text))) throw new Error('The widget endpoint needs an https origin');
  const filled = (value) => String(value).replace(PLACE, text);
  const endpoint = filled(template.data.endpoint);
  if (endpoint !== `${text}${WIDGET_PATH}` || filled(template.data.request.url) !== endpoint) throw new Error('The widget template names another address');
  return { ...template, data: { ...template.data, endpoint, request: { ...template.data.request, url: endpoint } } };
}
