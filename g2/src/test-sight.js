// A fake of the phone page for the plugin tests: in front or out of sight, as the test says. A test helper only.
/** @param {boolean} [visible]  whether the page starts in front */
export function fakeSight(visible = true) {
  const heard = [];
  const sight = {
    visible: () => visible,
    listen: (listener) => { heard.push(listener); },
    /** The page comes to the front or goes out of sight, and the listeners hear of it. */
    turn(next) { visible = next === true; heard.forEach((listener) => listener()); },
  };
  return sight;
}
