# Releasing Trippy 1.1.9 on Even Hub

Build 1.1.0 was the first with Transit. `listing/description.txt` and the privacy answers in section D
describe Transit, so they go to Even Hub with this build and never with 1.0.4.

1.1.9 is a beta for testers (the Diagnostics switch and the reading taken whenever the phone page is
in front, `LOCATION.md`): the `trip-diag` server function of 1.1.8 must be live, it needs no new
deploy; do steps 1 to 8, and stop there. Sections C to F are for a build that goes public.

The owner's steps, in order. Commands run in the `g2` folder of the clone on the Mac. The flags are
those of `npx evenhub --help` on 15 Dec 2026. Nothing here has been run against Even Hub.

## A. Before

1. Commit and push the work, then on the Mac: `git pull`, `cd g2`, `npm install`.
2. `npx evenhub login`
3. `npx evenhub ls io.github.chuatzeyee.trippyglasses --verbose` and read the status of each build.

## B. Pack and upload (terminal)

4. `npm run pack`
   It runs `evenhub pack app.json dist -o trippy.ehpk --sdk-ver 0.0.16` and writes `trippy.ehpk`
   at version 1.1.9. A version number cannot be used twice.
5. `npx evenhub upload trippy.ehpk -m "$(cat listing/changelog-1.1.9.txt)"`
   The changelog may be 500 characters at most; the file is 323.
6. `npx evenhub update --description-file listing/description.txt`
   The command updates an unpublished app. If it refuses, paste the file in the portal (step 10).
7. `npx evenhub promote 1.1.9 --to beta`
   The CLI promotes to beta only. Public publishing stays in the portal.
8. Update Trippy in the Even app and try 1.1.9 on the glasses once more before going on.

## C. The listing (portal, https://hub.evenrealities.com)

9. My projects, Trippy, Cover and screenshots: remove the old screenshots, then Add screenshots and
   add the eight files of `listing/` in this order:
   1. `1-menu.png`
   2. `2-home.png`
   3. `3-stop.png`
   4. `4-options.png`
   5. `5-journey.png`
   6. `6-step.png`
   7. `7-route.png`
   8. `8-days.png`
   Pick one cover from Even's environments, wait until it has loaded, Confirm.
10. Edit description: Category `Travel`. About: the text of `listing/description.txt`, if step 6 did
    not set it. Tags: itinerary, trip planner, day plan, offline, dashboard card. Confirm.

## D. Privacy and terms (portal, Fill out privacy and terms)

Developer name `Ty Chua`. The form asks for a contact email, a telephone and an address, and prints
them in the public policy: enter the ones you are willing to publish. Answer the questions from
what the plugin does:

| Question | Answer |
|---|---|
| Location | Used. Only when the wearer has switched Location and Directions on, and only on the wearer's press for a route, a start or public transport directions |
| Where it goes | To Trippy's server, and from there to Geoapify (walking and driving routes, place search), or to Google (Routes API) and, when Google gives no route, Transitous (public transport directions) |
| Stored | No. Neither Trippy's server nor the plugin keeps the position. Transitous keeps request logs, which include the start and the end, for up to two days (its published policy). Google processes them under its own terms |
| Sold or shared for advertising | No. No data is sold |
| Diagnostics | Off by default, for testers. When switched on: how the phone answers a request for its position (the shape of the answer, timings, page states, the app and system versions, the phone model, the time zone and language of the phone, the model of the glasses), sent to Trippy's server (the `trip-diag` function), which keeps it with the account the link belongs to for 14 days and then deletes it. Never a position, a stop or a trip |
| Kept on the phone | The link code and the trips last read, cached so they open with no network |
| Account data | The plugin reads the wearer's own trips through the private calendar link. It never changes a trip |
| Map data | OpenStreetMap contributors, routes by Geoapify, public transport directions by Google and Transitous |
| Privacy policy | https://chuatzeyee.github.io/TrippyPWA/#/privacy |

## E. Submit for public review (portal)

11. Builds, the tag of build 1.1.9, Public, Submit for review. The button stays grey until every
    item of the checklist (screenshots, cover, category, description, privacy) is done.
    If the form has a field for notes to the reviewer, say there: no account is needed, a press on
    the Not linked screen (after the four tutorial pages, or a double press to skip them) or Try
    demo trip on the phone page loads a demo trip. The description has no room for it.
12. Wait for the answer of the review. A refusal names what to change.

## F. Last, once the store page exists: the switch in the PWA

13. In `js/glasses/intro-model.js` (the folder above `g2`), line 11 reads today
    `export const G2_STORE = Object.freeze({ state: 'beta', url: '' });`
    Change it to `{ state: 'public', url: '<the https address of the store page>' }`. The install
    slide of the glasses guide then names the store and links to `url` (only an https address).
14. Run the tests, build, and deploy the PWA as usual. Do not do this before the page is public:
    the popup would send people to an address that does not open.

## Not confirmed

- The portal was not opened for this note. Its menu names come from `listing/README.md`.
- Whether `evenhub update` still works once a build is approved or published: the help says
  "unpublished".
