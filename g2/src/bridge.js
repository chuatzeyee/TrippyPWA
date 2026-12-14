// The only file that imports the Even Hub SDK. Everything else takes this small bridge, so it runs
// under a fake one in tests. Never import this file from a test: the SDK patches timers and expects
// the Even app's WebView.
import { waitForEvenAppBridge, ImageRawDataUpdateResult, AppLocationAccuracy } from '@evenrealities/even_hub_sdk';

/** @returns {Promise<object>} the bridge of the Even app, once its WebView has handed it over */
export async function connectBridge() {
  const even = await waitForEvenAppBridge();
  return {
    create: (page) => even.createStartUpPageContainer(page),
    rebuild: (page) => even.rebuildPageContainer(page),
    upgrade: (change) => even.textContainerUpgrade(change),
    // The bytes of one picture for an image container of the page now up; true when it landed.
    image: async (data) => ImageRawDataUpdateResult.isSuccess(ImageRawDataUpdateResult.normalize(await even.updateImageRawData(data))),
    exit: (mode) => even.shutDownPageContainer(mode),
    getItem: (key) => even.getLocalStorage(key),
    setItem: (key, value) => even.setLocalStorage(key, value),
    onEvent: (listener) => even.onEvenHubEvent(listener),
    onLaunch: (listener) => even.onLaunchSource(listener),
    // One reading of the phone's position, never a stream: the best fix the host has within the
    // time given (Here needs better than block level). null when the host has none, was refused
    // or does not know the call. Asked only by position.js, and only after Location is switched on.
    locate: async (timeoutMs) => {
      try {
        return await even.getAppLocation({ accuracy: AppLocationAccuracy.High, timeoutMs });
      } catch {
        return null;
      }
    },
  };
}
