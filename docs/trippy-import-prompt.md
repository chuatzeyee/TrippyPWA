# Trippy import prompt

Paste everything below into ChatGPT, Claude or Gemini, then paste or attach your plan, bookings and notes after the last line. The reply is a Trippy file you can import on the site (Trips, Import). This is the same prompt the app shows under Import; it is generated from js/services/trip-import-guide.js, so regenerate it with: node -e "import('./js/services/trip-import-guide.js').then(m => process.stdout.write(m.AI_PROMPT))"

```
I want to import my trip into a travel app called Trippy. Read everything I give you after this message (booking confirmation emails, notes, documents, screenshots) and turn it into one Trippy import file.

Follow these rules exactly:
1. Reply with only the JSON, inside one ```json code block. No other text, and no comments inside the JSON.
2. Use only the keys shown in the template below, with the same spelling and nesting. Leave out a key when you don't know its value. Never invent bookings, booking references, prices, times, addresses or links.
3. Write dates as YYYY-MM-DD and times as 24 hour HH:MM, for example 19:30.
4. Write money as a whole number without currency symbols or commas, for example 7000, and put the 3 letter currency code (for example JPY, SGD, EUR) in the matching currency field.
5. Set "booked" to true only when I gave you a confirmation for it, and copy booking references exactly as written.
6. Add one entry to "days" for every date from startDate to endDate, numbered from 1, each with its "date". If nothing is planned for a day, give it an empty "activities" list.
7. List activities in the order they happen. Every activity needs a short "title". Add "venueName" and "venueAddress" whenever you can, so the app can find photos and maps. Keep "description" and "tips" under 200 characters.
8. "timeSlot" is "morning" (before 12:00), "afternoon" (12:00 to 17:59) or "evening" (18:00 or later).
9. "category" is one of: food, cafe, culture, museum, art, nature, park, shopping, market, sightseeing, entertainment, nightlife, wellness, beach, adventure, walking tour, transport, flight, check-in, check-out.
10. Put flights in "flights": "outbound" is the first flight of the trip and "inbound" is the flight home. Write "route" as airport codes joined by " > ", for example "SIN > TPE > CTS".
11. Put every place I sleep in "accommodation" with its "checkIn" and "checkOut" dates, and its "city" if the trip has more than one city. Include "bookingRef" and "address" when the confirmation shows them.
12. Put deadlines (book by, pay by, free cancellation until) in "bookingChecklist", with the date in "by".
13. If bags are sent ahead between hotels (Yamato or another courier), put one entry per send in "luggage": the hotel it leaves from, the hotel it goes to, the carrier, "sendOn" and "arrives" as dates, "sendBy" as the latest drop-off time, and the cost. Leave "luggage" out when nothing is forwarded.
14. "destination" is the main city of the trip. Give "lat" and "lng" only if you are sure. "dailyBudget" is my spending budget per person per day in the destination currency; leave it out if I didn't give one.
15. Do not include passport numbers, card numbers or phone numbers.
16. Do not use em dashes, en dashes or middle dots anywhere in the text (titles, descriptions, tips, notes or any other value). Use a comma, "and" or "to" instead, for example "Sapporo to Otaru" or "Ramen, then a night walk".
17. If your reply gets cut off, I will type continue. Then carry on from the exact character where you stopped, in a new ```json code block, without repeating anything.

Template:
{
  "trippy": 1,
  "trip": {
    "title": "Hokkaido in Winter",
    "subtitle": "Snow, onsen and seafood",
    "emoji": "❄️",
    "destination": {
      "name": "Sapporo",
      "country": "Japan",
      "flag": "jp",
      "currencyCode": "JPY",
      "currencySymbol": "¥",
      "timezone": "Asia/Tokyo",
      "lat": 43.0618,
      "lng": 141.3545
    },
    "startDate": "2027-01-13",
    "endDate": "2027-01-15",
    "travelers": 2,
    "dailyBudget": 20000
  },
  "flights": {
    "outbound": {
      "route": "SIN > CTS",
      "airline": "Scoot",
      "flightNumber": "TR892",
      "depart": "Wed 13 Jan 06:10",
      "arrive": "Wed 13 Jan 17:00",
      "duration": "9h 50m",
      "booked": true,
      "bookingRef": "ABC123",
      "seats": "31A, 31B",
      "baggage": "30kg each",
      "priceRange": "S$1,700 return for two",
      "manageUrl": ""
    },
    "inbound": {
      "route": "CTS > SIN",
      "airline": "Scoot",
      "flightNumber": "TR893",
      "depart": "Fri 15 Jan 18:40",
      "arrive": "Sat 16 Jan 01:20",
      "duration": "8h 40m",
      "booked": true,
      "bookingRef": "ABC123",
      "seats": "",
      "baggage": "30kg each",
      "priceRange": "",
      "manageUrl": ""
    }
  },
  "accommodation": [
    {
      "name": "Example Hotel Susukino",
      "area": "Susukino",
      "type": "Hotel",
      "city": "Sapporo",
      "address": "Minami 4 Nishi 4, Chuo Ward, Sapporo",
      "checkIn": "2027-01-13",
      "checkOut": "2027-01-15",
      "booked": true,
      "bookingRef": "HX55821",
      "priceRange": "¥18,000 per night",
      "highlights": "Next to Susukino station, breakfast included",
      "url": ""
    }
  ],
  "luggage": [
    {
      "from": "Example Hotel Susukino",
      "to": "Example Hotel Otaru",
      "carrier": "Yamato",
      "sendOn": "2027-01-15",
      "sendBy": "10:00",
      "arrives": "2027-01-16",
      "cost": "2,500 yen per case",
      "note": "Two cases, labelled with the booking name",
      "ref": ""
    }
  ],
  "bookingChecklist": [
    {
      "group": "Must Book Ahead",
      "items": [
        {
          "label": "Jozankei onsen day pass",
          "by": "2026-12-20",
          "day": 2,
          "note": "Sells out on weekends",
          "url": ""
        }
      ]
    }
  ],
  "days": [
    {
      "dayNumber": 1,
      "date": "2027-01-13",
      "title": "Arrive in Sapporo",
      "theme": "Arrival",
      "activities": [
        {
          "title": "Check in",
          "timeSlot": "evening",
          "startTime": "18:00",
          "category": "check-in",
          "venueName": "Example Hotel Susukino",
          "venueAddress": "Susukino, Chuo Ward, Sapporo",
          "durationMinutes": 30
        },
        {
          "title": "Lamb barbecue dinner",
          "timeSlot": "evening",
          "startTime": "19:30",
          "category": "food",
          "venueName": "Daruma Honten",
          "venueAddress": "Minami 5 Nishi 4, Chuo Ward, Sapporo",
          "durationMinutes": 75,
          "costAmount": 7000,
          "costCurrency": "JPY",
          "costNote": "for two",
          "tips": "No reservations, queue from 18:30"
        }
      ]
    },
    {
      "dayNumber": 2,
      "date": "2027-01-14",
      "title": "Jozankei day trip",
      "activities": [
        {
          "title": "Onsen afternoon",
          "timeSlot": "afternoon",
          "startTime": "13:00",
          "category": "wellness",
          "venueName": "Jozankei Onsen",
          "venueAddress": "Jozankei, Minami Ward, Sapporo",
          "durationMinutes": 180,
          "description": "Hot spring town in the mountains, about an hour from the city by bus.",
          "costAmount": 3000,
          "costCurrency": "JPY",
          "bookingUrl": ""
        }
      ]
    },
    {
      "dayNumber": 3,
      "date": "2027-01-15",
      "title": "Fly home",
      "activities": []
    }
  ]
}

My trip information:

```
