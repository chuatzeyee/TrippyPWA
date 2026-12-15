# The Dashboard card

The widget of Trippy on the Dashboard of the glasses. Moved out of `README.md` (step 8 of the first run).

A card for the Dashboard of the glasses (the screen with the clock): the trip, and what is left.
The Even app draws it, not this plugin. Every 5 minutes the app asks
`<project>/functions/v1/trip-calendar/widget.json` and adds three values the plugin keeps in the
app's storage: the code of the link (`trippy.widget.t`), the pinned trip (`trippy.widget.trip`)
and the zone of the phone (`trippy.widget.z`). It needs Even app 2.5.0 or later; `app.json` says so.

| When | Card (352 by 288) | Expanded (576 by 288) |
|---|---|---|
| Before the trip | Starts, To book, then Book by (else Overdue, Stays or Flights) | the same facts on one line, then up to five rows still to book |
| During the trip | Day, Next (or Tomorrow), Left (stops today, days after today) | the next stops by time, then Tonight or Check in |
| Up to 14 days after | Ended, Days | the same |
| No trip, or not linked | Trip None upcoming, or Glasses Not linked with the two steps | the same |

Every card ends with "As of" and the time it was made. The Even app keeps the last card when it
cannot fetch and marks nothing, so that line and the clock of the Dashboard beside it are the only
way to see that a card is old. Times, titles and place names only: never a booking reference,
even with "Show booking references" on, and never an address or a note.

**Deploy first, and upload 0.3.0 in the same sitting.** The card is one more path of the calendar
function (step 1, the same command), and from 0.3.0 its logo and icons come from it. A 0.2.0 card
keeps its words after the deploy but has no logo box, so its title is blank on the Not linked and
no trip cards until 0.3.0 is installed. After the deploy:

    curl -s "<project>/functions/v1/trip-calendar/widget.json?t=<64 times the digit 0>"
    curl -s "<project>/functions/v1/trip-calendar/widget.json?t=<the code of your link>&z=Asia/Singapore"

Expect `"state":"not-linked"` for the first and your trip for the second. The code is the 64
characters before `.ics` in the calendar link. Keep it out of shell history.

**Add it, as a Private build** (the way to keep it):

1. `npm run pack`, then `npx evenhub upload trippy.ehpk -m "Dashboard card"` (or upload the file
   under Builds at hub.evenrealities.com). It lands under Private builds.
2. On the phone: Even app, Even Hub tab, Me, Apps, Private builds, Install. An installed Beta
   build of the same app wins over a Private one: if 0.2.0 is installed as Beta, promote 0.3.0 to
   Beta instead (`npx evenhub promote 0.6.0 --to beta`) and update.
3. Open Trippy in the Even app once. The Status reads `Dashboard card   Ready`. If the phone was
   not linked in this install mode, paste the calendar link first (step 4). Close the page: that
   is when the Even app reads the three values.
4. Even app home, Dashboard, turn Widgets on, tap the widgets card, Add widget, Trippy. The
   Dashboard has five slots, shared with the built-in widgets.
5. On the glasses, open the Dashboard and swipe to the Trippy card if another one is shown.

**Or look at it first by QR** (Widget preview, nothing to upload):

1. `npm run dev:phone` and `npm run qr -- http://<the address of this computer>:5174/`, as in 3a.
   `dev:phone` writes `public/widget/manifest.json` first.
2. Even app, Even Hub, profile, Developer hub, Widget preview, scan. It shows Card and Expanded,
   the packed first paint (an invented trip, marked "Sample card") and then the live card. Reload fetches again; the
   settings button opens the phone page; Add to Dashboard puts it on the glasses.
3. A preview has its own storage, kept by the full address: open the phone page from the preview's
   settings button and paste the link there. Keep the address, port and trailing slash the same.

The preview by QR is for layout, wrapping, first paint and Reload after an edit; only the Private
build proves the package, the 5 minute refresh and a locked phone.

Afterwards: a trip picked under "Trip on the glasses" moves the card to it (a trip that has ended
is opened for the session only and does not). Unlink empties the code and the card reads Not
linked at its next fetch; resetting or turning off the link in Trippy does the same with nothing
to do on the phone. `Dashboard card   Not saved` means the Even app refused the values; `Not
cleared`, after Unlink, means the code is still in the app's storage: press Link and Unlink again,
or reset the link in Trippy.

**Checks only the glasses and the phone can answer, in order** (note the app and firmware versions).

1. Does Trippy appear under Add widget after a Private install? A bad declaration can leave it
   absent with no error.
2. Is the card visible with no touch, or does it need a swipe each time? Does the Dashboard
   remember the last card shown?
3. Does the system draw an app name or title on the card? If so the title line is doubled and the
   boxes of `public/widget/layout.json` need to move down.
4. Text fit: do "Tomorrow" in the label column and "In 31 days   Wed 13 Jan" in the value column
   fit on one line? Does a long title lose its tail cleanly at the box edge?
5. Do two-line values wrap inside their boxes, and does a third line stay hidden?
6. Blanks: when a line drops on the next fetch, is the old text cleared (a single space is sent)?
7. Japanese and accented names in titles: drawn, blank or a box?
8. First paint: is the sample ("Sample card") shown, and for how long? Do the logo and the icons
   draw on both views, and do the two icon strips of the expanded view sit on their rows?
9. Refresh: does "As of" advance every 5 minutes with the Even app open? After 60 minutes with
   the phone locked? With the app in the background? After the glasses restart?
10. With the phone in flight mode: does the last card stay, and is the old "As of" time enough to
    notice?
11. Not linked: after Unlink on the phone page, and after turning the link off in Trippy
    Settings, does the card change to Not linked within one poll?
12. Trip choice: after picking another trip on the phone page, does the card follow?
13. Does the phone page still open and work with the widget on the Dashboard (two readers of the
    same storage)?
14. On a trip day: is the next stop right at the local time, including the day of departure?
15. Which trip leads today: the automatic one is chosen by date alone. Pick the trip on the phone
    page if the card shows the wrong one.

Known limits. The code of the link travels in the query of each request (the calendar link
carries it in its path already); a leak is undone only by resetting the link, which also resets
the calendar. An install that is not linked still asks every 5 minutes; that request reads no
database. During a trip the clock is read in the zone of the trip, so on the day of departure
and on a trip across zones "Next" can be off by the difference. The card counts the checklist
only: trains, luggage and entry requirements are not on it.
