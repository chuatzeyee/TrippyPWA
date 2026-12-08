// Excerpts of real pages, as pageText gave them to the live run of 2026-12-08 (three trips: a Singapore
// GOMO customer to Japan, the same on 5G+ Value to Thailand and China, a UK family to Japan). Each is the
// passage that made the pipeline store something wrong or leave something out; the tests of
// connectivity-plan, connectivity-facts and connectivity-prompt are built on them. Short passages only,
// never a whole page. Dashes in the pages are written as escapes so this file holds none.
const DASH = '\u2014', DOT = '\u00b7';

const page = (key, url, title, text, snippet = '') => ({ n: 0, key, url, host: new URL(url).hostname.replace(/^www\./, ''), title, snippet, text });
/** Pages in the order given, numbered from 0 as the model cites them. */
export const numbered = (...pages) => pages.map((p, n) => ({ ...p, n }));

// ----- GOMO, Singapore -----

const OFFERS = ' 800 local mins + 800 SMS + 800 IDD mins Limited time offers 60% OFF 2 months for non-Singtel port-ins or 1 month for new sign-ups with promo code GOMO601M . Free 3 months with iPhone 18 Pro Max or any other device. Use promo code GOMO5G100 . Get exclusive GOMO Broadband from $25.49 with eligible mobile plans. Get ';
/** gomo.sg/personal/mobile/5g: the plan cards. Each plan's name, then what it holds for each group of countries. */
export const GOMO_PLANS = page('home', 'https://www.gomo.sg/personal/mobile/5g', 'GOMO 5G+ Plans - Upgrade to Singapore\'s fastest network now',
  `Choose your 5G+ plan GOMO 8 Deal $8.80/mth $21.99/mth thereafter 5G+ Core 700GB SG + 700GB MY ID TH TW AU 36GB in Asia roaming ( 24 destinations ) 12GB in Worldwide roaming ( 210 destinations ) 1000 local mins + 1000 SMS + 800 IDD mins Limited time offers 60% OFF 2 months for non-Singtel port-ins. Get `
  + `GOMO 8 Deal $8.00/mth $19.99/mth thereafter 5G+ Value 400GB SG + 400GB MY ID TH TW AU 28GB Asia ( 24 destinations ) 10GB Worldwide ( 210 destinations )${OFFERS}`
  + '12.12 Deal $12.00/mth $30.99/mth thereafter 5G+ Asia Infinity Unlimited* SG Unlimited* Asia ( 24 destinations ) 18GB Worldwide ( 210 destinations ) Unlimited* local mins + SMS + 800 IDD mins Limited time offers $18.99 OFF 2 months. '
  + 'Widest coverage $20.00/mth $50.00/mth thereafter 5G+ Global Infinity Unlimited* SG Unlimited* Worldwide ( 210 destinations ) Unlimited* local mins + SMS + 800 IDD mins');
/** gomo.sg: the front page, which says in a banner that the Asia group holds China and Japan. */
export const GOMO_FRONT = page('home', 'https://www.gomo.sg/', 'Best Mobile & Broadband Plans | GOMO Singapore',
  '12.12 Deal: Sleigh Across Asia with $12 Unlimited Roaming! Roam UNLIMITED across 24 Asia destinations incl. China & Japan for your festive travels! Only for $12/mth. Promo ends 12 Dec. View GOMO Travel SIM Discover your ideal plan');
/** gomo.sg/personal/mobile/plans/travel: the page every answer cited for the home plan. It names no plan, and prints no price of an add-on. */
export const GOMO_TRAVEL = page('home', 'https://www.gomo.sg/personal/mobile/plans/travel', 'GOMO Travel SIM & Roaming Plans Singapore',
  'For quick getaways across Asia-Pacific Enjoy roaming across Malaysia, Indonesia, Thailand, Taiwan and Australia from $8. For relaxing travels throughout Asia China or Japan in your itinerary? Our Asia Roaming covers 24 destinations . Unlimited roaming data at just $12.00. '
  + 'Discover your ideal travel plan APAC Getaways Unlimited Asia Adventures Unlimited Worldwide Travels GOMO 8 Deal $8.00/mth $19.99/mth thereafter Get 400GB SG + 400GB MY ID TH TW AU 28GB Asia ( 24 destinations ) 10GB Worldwide ( 210 destinations ) 800 local mins + 800 SMS + 800 IDD mins '
  + 'GOMO 8 Deal $8.80/mth $21.99/mth thereafter Get 700GB SG + 700GB MY ID TH TW AU 36GB in Asia roaming ( 24 destinations ) 12GB in Worldwide roaming ( 210 destinations ) 1000 local mins. '
  + 'You\'re all set! Turn on data roaming to get connected automatically as you travel. What if I run out of roaming data while overseas? You can purchase additional roaming add-ons through the GOMO app. '
  + 'this is a recurring GOMO mobile subscription that comes with no-contract. Plan entitlements follow the selected plan\'s billing recurring cycle of 30 days.');
/** gomo.sg/personal/mobile/asia-roaming-destinations, whole: the page the words "24 destinations" of a plan card link to. */
export const GOMO_ASIA_LIST = page('list', 'https://www.gomo.sg/personal/mobile/asia-roaming-destinations', 'Asia Roaming Destinations & Coverage | GOMO Singapore',
  'Roam across Asia. From China to Japan and everywhere in between. Discover where you can roam with GOMO across Asia. From quick getaways to your next big adventure, find your destination and check the preferred roaming operators before you go. '
  + '1. Australia 2. Bangladesh 3. Bhutan 4. Brunei 5. Cambodia 6. China 7. Hong Kong 8. India 9. Indonesia 10. Japan 11. Laos 12. Macau 13. Malaysia 14. Myanmar 15. Nepal 16. New Zealand 17. Pakistan 18. Philippines 19. South Korea 20. Sri Lanka 21. Taiwan 22. Thailand 23. Timor-Leste 24. Vietnam '
  + 'View full coverage and operators here . Last Updated: 13 Oct 2026 Home / Mobile / Asia roaming destinations');
/** The HTML of one plan card of gomo.sg/personal/mobile/5g: the count of destinations is a link to the list. */
export const GOMO_CARD_HTML = '<div data-testid="RichText"><p class="a b">28GB Asia (<a href="https://www.gomo.sg/personal/mobile/asia-roaming-destinations?utm_campaign=value-plan-card-asia-roaming" class="c d">24 destinations</a>)</p></div>'
  + '<p class="a b">10GB Worldwide (<a href="https://www.gomo.sg/personal/mobile/worldwide-roaming-destinations?utm_campaign=value-plan-card-worldwide-roaming" class="c d">210 destinations</a>)</p>'
  + '<p>800 IDD mins to <a href="https://www.gomo.sg/personal/mobile/idd-destinations?utm_campaign=value-plan-card-idd-mins">27 destinations</a></p>'
  + '<p class="a b">36GB in Asia roaming (<a href="https://www.gomo.sg/personal/mobile/asia-roaming-destinations?utm_campaign=core-plan-card-asia-roaming" class="c d">24 destinations</a>)</p>'
  + '<a href="https://www.gomo.sg/personal/blog/gomo-roaming-guide?utm_source=gomo-blog">Roaming guide</a><a href="https://evil.example/roaming-destinations">24 destinations</a>';
/** gomo.sg/personal/blog/thailand-data-roaming-guide: roaming on the plan is data only. */
export const GOMO_BLOG_TH = page('home', 'https://www.gomo.sg/personal/blog/thailand-data-roaming-guide', 'Thailand Data Roaming Guide | GOMO',
  'Thailand is covered by GOMO\'s built-in roaming. On GOMO 5G+ Value, you get 400GB of regional roaming data, and on 5G+ Core, 700GB. This allowance is shared across Malaysia, Indonesia, Thailand, Taiwan and Australia. '
  + 'Turn on Mobile Data and Data Roaming. GOMO\'s overseas roaming is data-only, so traditional calls and outgoing SMS aren\'t supported. Incoming SMS depends on local 3G availability, so consider setting up app-based authentication before your trip. '
  + 'Roaming entitlements reset with your plan\'s 30-day billing cycle.');
/** gomo.sg/personal/terms-and-conditions/mobile, section 16: the prices of the roaming add-ons, as a table read row by row. */
export const GOMO_TERMS = page('home', 'https://www.gomo.sg/personal/terms-and-conditions/mobile', 'GOMO Mobile Terms and Conditions',
  'B. Roam More Destinations i. Roam More Destinations (“RMD”) plans are only available up to two hundred and ten (210) destinations. Plans data bundle, validity and price are stated in the table below. '
  + 'RMD Plans Asia 1GB Data Bundle (GB) 1 Validity (Days) 5 Price (SGD) $6 RMD Plans Asia 4GB Data Bundle (GB) 4 Validity (Days) 15 Price (SGD) $15 RMD Plans Asia Unlimited Data Bundle (GB) Unlimited* Validity (Days) 15 Price (SGD) $25 '
  + 'RMD Plans Worldwide 1GB Data Bundle (GB) 1 Validity (Days) 7 Price (SGD) $12 RMD Plans Worldwide 4GB Data Bundle (GB) 4 Validity (Days) 15 Price (SGD) $30 RMD Plans Worldwide Unlimited Data Bundle (GB) Unlimited* Validity (Days) 15 Price (SGD) $35 '
  + 'ii. *Unlimited Quantity subject to Fair Usage Policy. You will enjoy a fixed allowance of roaming at full speed, and thereafter unlimited data at lower speeds.');
/** The same page, section 16 A before it: packs for one country each, the same prices printed for several of them. */
export const GOMO_TERMS_ONE = page('rates', 'https://www.gomo.sg/personal/terms-and-conditions/mobile', 'GOMO Mobile Terms and Conditions',
  'ii. Roam Single Destination plans are only applicable for users roaming in selected overseas networks, data roaming will not be available on other overseas networks. '
  + 'RSD Plans Thailand 12GB Data Bundle (GB) 12 Validity (Days) 7 Price (SGD) $15 RSD Plans Indonesia 4GB Data Bundle (GB) 4 Validity (Days) 3 Price (SGD) $6 '
  + 'RSD Plans Malaysia 4GB Data Bundle (GB) 4 Validity (Days) 3 Price (SGD) $6 RSD Plans Malaysia 12GB Data Bundle (GB) 12 Validity (Days) 7 Price (SGD) $15 RSD Plans Australia 12GB Data Bundle (GB) 12 Validity (Days) 7 Price (SGD) $15 '
  + GOMO_TERMS.text);

// ----- eSIM sellers -----

/** nomadesim.com/japan-eSIM (getnomad.app answers 301 to it): a sale price beside the price it replaced, and the FAQ the first cut of the page lost. */
export const NOMAD_JAPAN = page('esim', 'https://www.getnomad.app/japan-eSIM', 'Japan eSIM | Nomad',
  'Fixed Data Plans Plan Details 1 GB For 7 DAYS SGD 5.18 Plan Details 3 GB For 30 DAYS SGD 7.77 Plan Details 5 GB For 30 DAYS SGD 11.66 Plan Details 10 GB For 30 DAYS ON SALE SGD 20.72 15.54 Plan Details 20 GB For 30 DAYS ON SALE SGD 33.68 27.20 Plan Details 50 GB For 30 DAYS SGD 45.34 '
  + 'How to Install and Activate / Start eSIM ? You can buy and install the eSIM now, but activate or start it only when you need it. Just make sure to activate your plan within 60 days of the purchase date. After that, it will automatically activate and start the expiry. '
  + '01 Install your eSIM Scan the QR code that is provided to install your eSIM. Make sure "Data Roaming" is toggled on. Network for Japan: KDDI / SoftBank '
  + '06 Is hotspot and tethering supported? Yes, Nomad’s eSIMs support tethering / hotspot. 07 Does the Japan eSIM Include a Local Phone Number? Some of Nomad\'s eSIMs include a local phone number. Check the plan details for more information of what your plan includes.');
/** airalo.com/japan-esim: unlimited packs with no cap printed, an app that is offered and not required, renewals that are a setting. */
export const AIRALO_JAPAN = page('esim', 'https://www.airalo.com/japan-esim', 'Japan eSIM | Airalo',
  `Japan Softbank Shows primary network the eSIM uses. +2 others Directs to all networks the eSIM can use. Data Displays all data only eSIMs for the location when selected. Unlimited Displays all unlimited data eSIMs for the location when selected. `
  + 'Choose your package 10 days Unlimited GB S$35.00 Selects current package to proceed to checkout. 15 days Unlimited GB S$49.50 Selects current package to proceed to checkout. 30 days Unlimited GB S$78.00 Selects current package to proceed to checkout. '
  + `When should I install my eSIM? Install your eSIM as soon as you’d like ${DASH} just make sure you have a stable internet connection. Download the Airalo app to easily purchase, manage, and top up eSIMs on-the-go. `
  + `What are renewals? With renewals, you can automatically renew your package when your eSIM has 10% data remaining ${DASH} turn renewals on and off from your eSIM’s details.`);

// ----- Shops -----

/** tokyocheapo.com/business/internet/rent-wifi-router-japan: a rate for the site's readers beside the rate everyone pays. */
export const CHEAPO_WIFI = page('wifi', 'https://tokyocheapo.com/business/internet/rent-wifi-router-japan/', 'Renting a Pocket Wifi Router in Japan | Tokyo Cheapo',
  `Provider and plan Price Delivery fee Download speed Data Limits Devices 5G Highlight Ninja Wifi 4G Infinite Unlimited Plan From ¥ 1,980 /day (* ¥ 396 /day ${DASH} 80% off for Tokyo Cheapo readers ) Free airport pick-up/ ¥ 550 each way Up to 187 Mbps Unlimited ${DASH} truly unlimited Up to 5 devices `
  + 'Telecom Square WiFiBOX From ¥ 300 /day Free pick-up Up to 150 Mbps 200MB/day '
  + 'Ninja Wifi (Infinite Unlimited, reader price) Nothing with free airport pick-up (delivery is ¥ 550 each way) ¥ 396 /day '
  + '(Note: The discount is applied automatically when you order through our special link .) The 5G Unlimited Plan With the discount applied, the 5G plan costs ¥ 440 per day, working out to ¥ 1,320 for three days. '
  + `Runner-up: Telecom Square WiFiBOX Pricing The 1GB plan goes for a reasonable ¥ 660 /day, the Unlimited (3GB per day plan) is ¥ 840 /day, and the Truly Unlimited offering is a very nice ¥ 1,390 /day. Pick-up and drop-off You can pick up and return the device at various airports and train stations around Japan.`);
/** traveltomtom.net, SIM cards at Shanghai airport: three shops, each with its own packs; one price is printed for two of them. */
export const SHANGHAI_SIMS = page('local', 'https://www.traveltomtom.net/destinations/asia/china/sim-card-shanghai', 'Buying a Sim Card at Shanghai Airport',
  'for China in Shanghai you will need a working VPN, without a VPN a local prepaid sim card is USELESS for Western tourists! Make sure your phone is unlocked. '
  + 'Sim card shop Luggage Belt 28 They sell 3 different China prepaid sim cards for tourists at this sim card shop. China Unicom: 20 GB data + 300 minutes for 30 days = 200 RMB - $27 USD China Telecom: 30 GB data + 500 minutes for 30 days = 300 RMB - $41 USD China Unicom: 40 GB data + 700 minutes for 30 days = 500 RMB - $68 USD '
  + 'They only sell physical prepaid sim cards, no eSIMs. On all sim cards 5G is supported and you can use a hotspot. '
  + 'Sim card shop arrival hall They sell 4 different China prepaid sim cards for tourists at this sim card shop. China Mobile 30 GB data + 300 minutes for 30 days = 230 RMB - $31 USD 45 GB data + 300 minutes for 30 days = 259 RMB - $35 USD China Unicom 80 GB data + 500 minutes for 30 days = 350 RMB - $48 USD');
/** therighttour.com, SIM cards for Japan: listings of a booking site, each a price for eight days; the shop is named far from its price. */
export const JAPAN_SIMS = page('local', 'https://therighttour.com/guides/3-best-japan-sim-cards-for-tourists-unlimited-data-airport-pickup', '3 Best Japan SIM Cards for Tourists',
  '5G Japan SIM (Vision) Budget, light data use from about US$16 10GB in 3 days, then 200kbps Haneda, Kansai, Chubu, New Chitose, Fukuoka No Narita pickup; very slow after the limit '
  + 'Prices are the Klook "from" prices shown on 30 November 2026 for the shortest plan; longer plans cost more, and prices change. All three are data-only and support hotspot sharing. '
  + `Japan SIM or eSIM for a week: 5 listings compared Japan Unlimited 4G/5G SIM Card: Airport Pickup by Sakura Mobile ★ 4.5 (6K+ reviews) Free cancellation up to 24 hours before pick-up 90K+ booked US$25.09 Narita T1 pick-up ${DOT} 8 days ${DOT} Unlimited ${DOT} Data only Check on Klook `
  + `eSIM Japan | SoftBank 5G / IIJ (Docomo) 4G LTE ★ 4.6 (52K+ reviews) Full refund before the eSIM connects; after that, refunds depend on usage 2M+ booked US$23.35 Data per day ${DOT} 8 days ${DOT} Unlimited ${DOT} Data only Check on Klook `
  + `5G Japan SIM (Japan Airport Pick Up) Unlimited Data ★ 4.3 (2K+ reviews) Free cancellation up to 24 hours before pick-up 30K+ booked US$22.59 Haneda T3 pick-up ${DOT} 8 days ${DOT} Unlimited ${DOT} Data only Check on Klook `
  + 'Full-speed data 3GB per day, then 1Mbps. Make sure your phone is unlocked. '
  + '5G Japan SIM (Vision): best budget SIM for light users. It runs on NTT Docomo\'s network (MVNO) for 5 to 31 days, with hotspot sharing. Support comes from Vision, the company behind NINJA WiFi. The catch: after 10GB in three days it slows to 200kbps, and there\'s no Narita pickup.');
