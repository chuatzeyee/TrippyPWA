// The only file that imports the Even Hub SDK. Everything else takes this small bridge, so it runs
// under a fake one in tests. Never import this file from a test: the SDK patches timers and expects
// the Even app's WebView.
import { waitForEvenAppBridge } from '@evenrealities/even_hub_sdk';

/** @returns {Promise<object>} the bridge of the Even app, once its WebView has handed it over */
export async function connectBridge() {
  const even = await waitForEvenAppBridge();
  return {
    create: (page) => even.createStartUpPageContainer(page),
    rebuild: (page) => even.rebuildPageContainer(page),
    upgrade: (change) => even.textContainerUpgrade(change),
    exit: (mode) => even.shutDownPageContainer(mode),
    getItem: (key) => even.getLocalStorage(key),
    setItem: (key, value) => even.setLocalStorage(key, value),
    onEvent: (listener) => even.onEvenHubEvent(listener),
    onLaunch: (listener) => even.onLaunchSource(listener),
  };
}
