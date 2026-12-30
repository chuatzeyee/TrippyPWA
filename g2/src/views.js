// The glasses screens, one function each. Every one is pure and takes
//   (model, view, measure, look) -> page spec
// model: a HudModel (js/lib/hud-model.js); view: what the plugin is showing ({ syncing, synced },
// plus `facts` and `page` for the detail and `trips` for the trips list); measure: the font
// metrics; look: { rail: 'drawn'|'dots', dim: boolean }. In dots mode no screen has an image.
// A page spec is { name, containers, images, pages, page, picks } and render.js draws it;
// picks[i] is what item i of the page's list stands for (a menu id, a row key, a date, a trip id).
export { dayScreen } from './screen-day.js';
export { selectScreen } from './screen-select.js';
export { menuScreen } from './screen-menu.js';
export { daysScreen, tripsScreen } from './screen-lists.js';
export { detailScreen, fixedScreen } from './screen-detail.js';
export { probeScreen } from './screen-probe.js';
export { routeScreen, stepsPageOf } from './screen-route.js';
export { optionsScreen, optionScreen } from './screen-options.js';
export { startScreen } from './screen-start.js';
export { transitScreen } from './screen-transit.js';
export { ridesScreen, rideScreen } from './screen-rides.js';
export { tutorialScreen } from './screen-tutorial.js';
