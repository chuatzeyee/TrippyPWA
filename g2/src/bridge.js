// The only file that imports the Even Hub SDK. Everything else takes this small bridge, so it runs
// under a fake one in tests. Never import this file from a test: the SDK patches timers and expects
// the Even app's WebView.
import { waitForEvenAppBridge, ImageRawDataUpdateResult, AppLocationAccuracy } from '@evenrealities/even_hub_sdk';

/** @returns {Promise<object>} the bridge of the Even app, once its WebView has handed it over */
export async function connectBridge() {
  const even = await waitForEvenAppBridge();
  let unsubscribe = null;   // takes the stream listener away again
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
    // One reading of the phone's position: the best fix the host has within the time given (Here
    // needs better than block level). null when the host has none, was refused or does not know
    // the call. Asked only by position.js, and only after Location is switched on. A call that
    // threw still answers null; with Diagnostics on `failed` is told why (diag.js).
    locate: async (timeoutMs, failed = null) => {
      try {
        return await even.getAppLocation({ accuracy: AppLocationAccuracy.High, timeoutMs });
      } catch (error) {
        failed?.(error);
        return null;
      }
    },
    // Diagnostics only (the probe of diag.js, with Location and Diagnostics both on): one reading
    // at another accuracy, or with `raw` what the host answers before the SDK reads it. Throws as
    // the host does. What comes back is read for its shape and dropped.
    probe: (accuracy, timeoutMs, raw = false) => (raw ? even.callEvenApp('getAppLocation', { accuracy, timeoutMs }) : even.getAppLocation({ accuracy, timeoutMs })),
    // Diagnostics only: the model of the glasses (g1, g2), never the serial number beside it.
    device: async () => (await even.getDeviceInfo())?.model ?? null,
    // A stream of readings, for following a walking route: started by position.js only while the
    // Route page is up (Directions and Location both on) and stopped the moment it is left; with
    // Diagnostics on also as the gentle stream of its experiments (app-sight.js). Both
    // calls swallow every error: a host without them leaves the route page with single readings.
    // `tell` (Diagnostics, through position.js) hears whether the host said the stream started.
    watch: (listener, { intervalMs, distanceFilter }, tell = null) => {
      try {
        unsubscribe = even.onAppLocationChanged(listener);
        Promise.resolve(even.startAppLocationUpdates({ accuracy: AppLocationAccuracy.High, intervalMs, distanceFilter }))
          .then((started) => tell?.('stream.start', { started: started === true, type: typeof started, intervalMs, distanceFilter }), (error) => tell?.('stream.start', { error })).catch(() => null);
      } catch (error) { tell?.('stream.start', { error }); }
    },
    unwatch: () => {
      try {
        unsubscribe?.();
        unsubscribe = null;
        Promise.resolve(even.stopAppLocationUpdates()).catch(() => null);
      } catch { /* nothing to stop */ }
    },
  };
}
