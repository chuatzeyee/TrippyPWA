# Weather and Location on the glasses (0.4.0)

## Typical temperatures

Feed version 2 gives each day a seasonal estimate (low, high, condition) and `tempUnit: "F"` for a
traveller who chose Fahrenheit. The glasses show the range only, as text: `-9° to -3°`, or
`16°F to 27°F`. It is what the season usually brings, never a reading for the date.

| Where | What |
|---|---|
| Header of Home and of a day | the range after the day number, when it fits beside the pips, the sync mark and the clock; decided once for the whole trip, never cut |
| All days | a column between the date and the title, when any day has a range |
| Menu | a line under the day, beside a thermometer (the word "Typical" on a page without pictures) |

A day without an estimate shows nothing. The Dashboard card is unchanged.

## Location, off until switched on

The fourth switch of the phone page. With it on, a stop that has coordinates gains one fact:
`About 400 m NE`, `About 2 km S`, or `Here`. It is the straight line from the phone to the stop,
not a route. It stands first on the Stop page and beside the countdown of the next stop on Home.

What the plugin does, and never does:

- It asks the Even app for one position (`getAppLocation`, high accuracy, 10 seconds) through
  `src/bridge.js`, only while the plugin is open and only on a screen that shows a distance: a Stop
  page whose stop has coordinates, Home when the next stop has them, the Location page of the
  Display test, and once when the switch goes on.
- At most one request a minute, one at a time, counted from the end of the last one. On the test
  page and at the switch the pause is five seconds: the test page takes a new reading on the
  15 second tick or on a tap, never back to back.
- A reading that comes later than 12 seconds (a slow answer to the permission prompt) is still kept.
- The position lives in memory (`src/position.js`). It is never sent, never stored, never logged.
  The link token, the feed address and the storage keys are as before. Closing the plugin, Unlink
  and switching Location off drop it; a reading that lands while the glasses page is closed is dropped too.
- A reading older than 3 minutes, or with an accuracy worse than 1000 m, is not used. "Here" is
  within 75 m, or within the accuracy when that is larger, up to 150 m.
- No tracking while closed, no writes to the trip, no map.

Refused permission, no fix and Location off all look the same: the screens show no distance
line. The SDK cannot say which of the three it was.

`app.json` asks for the `location` permission with a line that says why. The Even app shows its
own prompt; when exactly is check 1 below.

## Checks only the phone and the glasses can answer

The simulator has no position, so everything below is untested on hardware.

1. Switch Location on: when does the Even app ask, and what does its prompt say?
2. Display test, page 4 Location: "Fix" Yes or None, "First fix" in seconds, "Accuracy" in metres,
   "Heading" in degrees, "Age". Try outdoors, indoors and in a station.
3. Is the heading a number at rest, or only while moving? (The plugin shows the compass direction
   to the stop from north, not from where you face, so it does not depend on the heading.)
4. Does the distance on Home change within about a minute while walking?
5. After refusing the permission: every screen as before, and no second prompt on each screen.
6. Battery over a day with Location on, compared with off.
7. The header with a range: does it clear the pips with room to spare (the fit is measured to a few pixels)?

## Develop

`npm run mock` serves weather and coordinates on its invented trips: 64 times the digit 2 is a trip
of 14 days (no pips, so the header shows the range), 64 times the digit 9 answers in Fahrenheit.
In the dev server `&location=true` switches Location on and `&fix=<lat>,<lng>,<accuracy>,<heading>`
stands in for the phone's position. Neither door is in a built plugin.
