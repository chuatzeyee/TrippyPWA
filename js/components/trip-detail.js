import { navigate, onRouteLeave } from '../router.js';
import { fetchTripById, deleteTrip, cachedListRole } from '../data/trip-repository.js';
import { comparisonOf } from '../lib/trip-compare.js';
import { compareEntryHtml } from './trip-compare-html.js';
import { getUser } from '../lib/supabase.js';
import { formatNumber, formatDateRange, formatWeekdayDate, getLocale, formatCityList, to12h, formatClock } from '../lib/locale.js';
import { convert, canConvert } from '../data/currencies.js';
import { getHomeCurrency, setHomeCurrency } from '../data/user-prefs.js';
import { fetchPlacePhotoByQuery } from '../services/generate.js';
import { shortenTransitName } from '../data/transit-lines.js';
import { hotelSearchLinks, flightSearchLink, trackBookingClick } from '../services/booking-links.js';
import { safeUrl, stayInfo, isBookedLeg, isBookedStay, flightTimeLine } from '../lib/trip-extras.js';
import { logger } from '../lib/logger.js';
import { showToast } from './toast.js';
import { isSquareMode } from '../lib/square-mode.js';
import { wrapChildrenIntoDeck } from '../lib/card-deck.js';
import { renderSquareItinerary } from './square-itinerary.js';
import { bindAlternatives } from './alternatives.js';
import { mountItineraryChat } from './itinerary-chat.js';
import {
  resolveTripPhotos, isResolvingPhotos, getPhotoProgress, isPhotoOnlyChange, fetchTripPhotos, PHOTO_FIELDS,
  wantsActivityPhoto, isPendingPhoto, reportBrokenPhoto,
} from '../services/trip-photos.js';
import { souvenirsHtml } from './souvenirs.js';
import { parkGuideHtml, parkBlockHtml, bindParkMapImages, needsParkGuides, fetchParkGuides } from './park-guide.js';
import { heroCover, coverNeedsPick } from '../lib/trip-cover.js';
import { requestTripCover } from '../services/trip-cover.js';
import { heroHtml, swapHeroCover } from './trip-hero.js';
import { bindModalA11y } from '../lib/modal-a11y.js';
import { groundJourney, journeyMode, transportJourneyHtml, transportIcon as journeyIcon } from './transport-card.js';
import { mountEntryCard, ENTRY_ICON } from './entry-card.js';
import { luggageHtml } from './trip-luggage.js';
import { trainsHtml } from './trip-trains.js';
import { trainLegs } from '../lib/trains.js';
import { reservationsHtml, syncReservationCounts, reservationGroups, reservationEntry } from './trip-reservations.js';
import { bookingActionHtml, stopBookingHtml, BOOK_ICON, EDIT_ICON } from './booking-sheet-html.js';
import { hasEntryCard, countSectionCards, findActivity } from '../lib/trip-shape.js';
import { QUICK_KEYS } from '../lib/tick-keys.js';
import { tripCurrencyCode, foreignCurrency, costInTripCurrency, sumCosts } from '../lib/cost-sum.js';
import { weatherText } from '../lib/weather.js';
import { scrollBehavior, prefersReducedMotion } from '../lib/motion.js';
import { effectiveTheme } from '../lib/theme.js';
import { normaliseTransportExtras } from '../lib/journey.js';
import { tripPhase, zonedToday } from '../lib/trip-status.js';
import { TICKS_EVENT, readTicks } from '../data/tick-store.js';
import { mountReplanOffers, renderReplanReminders } from './replan-preview.js';
import { getPrefs, prefsReady } from '../data/prefs-store.js';
import { activeViewId, loadView } from '../views/registry.js';
import { confirmDialog } from '../views/shared/confirm-dialog.js';
import { getProfileSummary, profileSummaryReady, mergeProfileSummary } from '../data/profile-cache.js';
import { nationalityName } from '../data/nationalities.js';
import {
  notesHtml, statusCardHtml, assemblePlanPanel, assembleSidePanels, assembleLandingWrap, shouldJumpToToday, isRebuild, openSectionFrom,
  classicSkeletonHtml, landingSkeletonHtml, buildLanding, SECTION_TARGETS, spendingFigures, budgetRingHtml,
  setTripViewFlag, syncSectionJumps, showTab, bindTabKeys, markActiveDay,
} from './trip-landing.js';
import {
  mountLanding, holdLanding, landingChanged, setLandingRole, setLandingProfile, focusLandingDay, swapLandingCover, pagePlace, placeScrollY,
  viewLoadHeals, claimFallbackNotice, menuTriggerFor, pdfProgress,
} from './trip-landing-mount.js';

function mdIcon(d, size = 18) {
  return `<svg class="td-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor"><path d="${d}"/></svg>`;
}

const MD = {
  hotel: 'M7 13c1.66 0 3-1.34 3-3S8.66 7 7 7s-3 1.34-3 3 1.34 3 3 3zm12-6h-8v7H3V5H1v15h2v-3h18v3h2v-9c0-2.21-1.79-4-4-4z',
  restaurant: 'M11 9H9V2H7v7H5V2H3v7c0 2.12 1.66 3.84 3.75 3.97V22h2.5v-9.03C11.34 12.84 13 11.12 13 9V2h-2v7zm5-3v8h2.5v8H21V2c-2.76 0-5 2.24-5 4z',
  cafe: 'M20 3H4v10c0 2.21 1.79 4 4 4h6c2.21 0 4-1.79 4-4v-3h2c1.11 0 2-.9 2-2V5c0-1.11-.89-2-2-2zm0 5h-2V5h2v3zM4 19h16v2H4z',
  bar: 'M21 5V3H3v2l8 9v5H6v2h12v-2h-5v-5l8-9zM7.43 7L5.66 5h12.69l-1.78 2H7.43z',
  museum: 'M4 10h3v7H4ZM10.5 10h3v7h-3ZM2 19h20v3H2ZM17 10h3v7h-3ZM12 1L2 6v2h20V6Z',
  palette: 'M12 3c-4.97 0-9 4.03-9 9s4.03 9 9 9c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c2.76 0 5-2.24 5-5 0-4.42-4.03-8-9-8zm-5.5 9c-.83 0-1.5-.67-1.5-1.5S5.67 9 6.5 9 8 9.67 8 10.5 7.33 12 6.5 12zm3-4C8.67 8 8 7.33 8 6.5S8.67 5 9.5 5s1.5.67 1.5 1.5S10.33 8 9.5 8zm5 0c-.83 0-1.5-.67-1.5-1.5S13.67 5 14.5 5s1.5.67 1.5 1.5S15.33 8 14.5 8zm3 4c-.83 0-1.5-.67-1.5-1.5S16.67 9 17.5 9s1.5.67 1.5 1.5-.67 1.5-1.5 1.5z',
  park: 'M17 12l2 0-5-10-5.05 10 2 0-3.9 6 7.92 0 0 4 3.96 0 0-4 7.02 0Z',
  spa: 'M15.49 9.63c-.18-2.79-1.31-5.51-3.43-7.63-2.14 2.14-3.32 4.86-3.55 7.63 1.28.68 2.46 1.56 3.49 2.63 1.03-1.06 2.21-1.94 3.49-2.63zM12 15.45C9.85 12.17 6.18 10 2 10c0 5.32 3.36 9.82 8.03 11.49.63.23 1.29.4 1.97.51.68-.12 1.33-.29 1.97-.51C18.64 19.82 22 15.32 22 10c-4.18 0-7.85 2.17-10 5.45z',
  shopping: 'M19 6h-2c0-2.76-2.24-5-5-5S7 3.24 7 6H5c-1.1 0-1.99.9-1.99 2L3 20c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-7-3c1.66 0 3 1.34 3 3H9c0-1.66 1.34-3 3-3zm0 10c-2.76 0-5-2.24-5-5h2c0 1.66 1.34 3 3 3s3-1.34 3-3h2c0 2.76-2.24 5-5 5z',
  camera: 'M9 2L7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z',
  terrain: 'M14 6l-3.75 5 2.85 3.8-1.6 1.2C9.81 13.75 7 10 7 10l-6 8h22L14 6z',
  beach: 'M13.13 14.56l1.43-1.43 6.44 6.44L19.57 21zm4.29-5.73l2.86-2.86c-3.95-3.95-10.35-3.96-14.3-.02 3.93-1.3 8.31-.25 11.44 2.88zM5.95 5.98c-3.94 3.95-3.93 10.35.02 14.3l2.86-2.86C5.7 14.29 4.65 9.91 5.95 5.98zm.02-.02l-.01.01c-.38 3.01 1.17 6.88 4.3 10.02l5.73-5.73c-3.13-3.13-7.01-4.68-10.02-4.3z',
  ticket: 'M20 12c0-1.1.9-2 2-2V6c0-1.1-.9-2-2-2H4c-1.1 0-1.99.9-1.99 2v4c1.1 0 1.99.9 1.99 2s-.89 2-2 2v4c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2v-4c-1.1 0-2-.9-2-2zm-4.42 4.8L12 14.5l-3.58 2.3 1.08-4.12-3.29-2.69 4.24-.25L12 5.8l1.54 3.95 4.24.25-3.29 2.69 1.09 4.11z',
  place: 'M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z',
  travelExplore: 'M12 2C8.14 2 5 5.14 5 9c0 4.17 4.42 9.92 6.24 12.11.4.48 1.13.48 1.53 0C14.58 18.92 19 13.17 19 9c0-3.86-3.14-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z',
  walk: 'M13.5 5.5c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zM9.8 8.9L7 23h2.1l1.8-8 2.1 2v6h2v-7.5l-2.1-2 .6-3C14.8 12 16.8 13 19 13v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5.1-.8.1L6 8.3V13h2V9.6l1.8-.7',
  flightTakeoff: 'M2.5 19h19v2h-19v-2zm19.57-9.36c-.21-.8-1.04-1.28-1.84-1.06L14.92 10l-6.9-6.43-1.93.51 4.14 7.17-4.97 1.33-1.97-1.54-1.45.39 2.59 4.49s7.12-1.9 16.57-4.43c.81-.23 1.28-1.05 1.07-1.85z',
  flightLand: 'M2.5 19h19v2h-19v-2zm7.18-5.73l4.35 1.16 5.31 1.42c.8.21 1.62-.26 1.84-1.06.21-.8-.26-1.62-1.06-1.84l-5.31-1.42-2.76-9.02L10.12 2v8.28L5.15 8.95l-.93-2.32-1.45-.39v5.17l1.6.43 5.31 1.43z',
  seat: 'M4 18v3h3v-3h10v3h3v-6H4zm15-8h3v3h-3zM2 10h3v3H2zm15 3H7V5c0-1.1.9-2 2-2h6c1.1 0 2 .9 2 2v8z',
  luggage: 'M17 6h-2V3c0-.55-.45-1-1-1h-4c-.55 0-1 .45-1 1v3H7c-1.1 0-2 .9-2 2v11c0 1.1.9 2 2 2 0 .55.45 1 1 1s1-.45 1-1h6c0 .55.45 1 1 1s1-.45 1-1c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zM9.5 18H8V9h1.5v9zm3.25 0h-1.5V9h1.5v9zm.75-12h-3V3.5h3V6zM16 18h-1.5V9H16v9z',
  tram: 'M19 16.94V8.5c0-2.79-2.61-3.4-6.01-3.49l.76-1.51H17V2H7v1.5h4.75l-.76 1.52C7.86 5.11 5 5.73 5 8.5v8.44c0 1.45 1.19 2.66 2.59 2.97L6 21.5v.5h2.23l2-2H14l2 2h2v-.5L16.5 20h-.08c1.69 0 2.58-1.37 2.58-3.06zm-7 1.56c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm5-4.5H7V9h10v5z',
  bus: 'M4 16c0 .88.39 1.67 1 2.22V20c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h8v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1.78c.61-.55 1-1.34 1-2.22V6c0-3.5-3.58-4-8-4s-8 .5-8 4v10zm3.5 1c-.83 0-1.5-.67-1.5-1.5S6.67 14 7.5 14s1.5.67 1.5 1.5S8.33 17 7.5 17zm9 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm1.5-6H6V6h12v5z',
  train: 'M12 2c-4 0-8 .5-8 4v9.5C4 17.43 5.57 19 7.5 19L6 20.5v.5h2.23l2-2H14l2 2h2v-.5L16.5 19c1.93 0 3.5-1.57 3.5-3.5V6c0-3.5-3.58-4-8-4zM7.5 17c-.83 0-1.5-.67-1.5-1.5S6.67 14 7.5 14s1.5.67 1.5 1.5S8.33 17 7.5 17zm3.5-7H6V6h5v4zm2 0V6h5v4h-5zm3.5 7c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z',
  taxi: 'M18.92 6.01C18.72 5.42 18.16 5 17.5 5H15V3H9v2H6.5c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z',
  car: 'M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z',
  ferry: 'M20 21c-1.39 0-2.78-.47-4-1.32-2.44 1.71-5.56 1.71-8 0C6.78 20.53 5.39 21 4 21H2v2h2c1.38 0 2.74-.35 4-.99 2.52 1.29 5.48 1.29 8 0 1.26.65 2.62.99 4 .99h2v-2h-2zM3.95 19H4c1.6 0 3.02-.88 4-2 .98 1.12 2.4 2 4 2s3.02-.88 4-2c.98 1.12 2.4 2 4 2h.05l1.89-6.68c.08-.26.06-.54-.06-.78s-.34-.42-.6-.5L20 10.62V6c0-1.1-.9-2-2-2h-3V1H9v3H6c-1.1 0-2 .9-2 2v4.62l-1.29.42c-.26.08-.48.26-.6.5s-.15.52-.06.78L3.95 19zM6 6h12v3.97L12 8 6 9.97V6z',
  subway: 'M17.8 2.8C16 2.09 13.86 2 12 2c-1.86 0-4 .09-5.8.8C3.53 3.84 2 6.05 2 8.86V22h20V8.86c0-2.81-1.53-5.02-4.2-6.06zm.2 13.08c0 1.45-1.18 2.62-2.63 2.62l1.13 1.12V20H15l-1.5-1.5h-2.83L9.17 20H7.5v-.38l1.12-1.12C7.18 18.5 6 17.32 6 15.88V9c0-2.63 3-3 6-3 3.32 0 6 .38 6 3v6.88z',
  bike: 'M15.5 5.5c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zM5 12c-2.8 0-5 2.2-5 5s2.2 5 5 5 5-2.2 5-5-2.2-5-5-5zm0 8.5c-1.9 0-3.5-1.6-3.5-3.5s1.6-3.5 3.5-3.5 3.5 1.6 3.5 3.5-1.6 3.5-3.5 3.5zm5.8-10l2.4-2.4.8.8c1.3 1.3 3 2.1 5.1 2.1V9c-1.5 0-2.7-.6-3.6-1.5l-1.9-1.9c-.5-.4-1-.6-1.6-.6s-1.1.2-1.4.6L7.8 8.4c-.4.4-.6.9-.6 1.4 0 .6.2 1.1.6 1.4L11 14v5h2v-6.2l-2.2-2.3zM19 12c-2.8 0-5 2.2-5 5s2.2 5 5 5 5-2.2 5-5-2.2-5-5-5zm0 8.5c-1.9 0-3.5-1.6-3.5-3.5s1.6-3.5 3.5-3.5 3.5 1.6 3.5 3.5-1.6 3.5-3.5 3.5z',
  checklist: 'M19 3h-4.18C14.4 1.84 13.3 1 12 1c-1.3 0-2.4.84-2.82 2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-7 0c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm2 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z',
  tripOrigin: 'M2 12C2 6.48 6.48 2 12 2s10 4.48 10 10-4.48 10-10 10S2 17.52 2 12zm10 6c3.31 0 6-2.69 6-6s-2.69-6-6-6-6 2.69-6 6 2.69 6 6 6z',
  flag: 'M14.4 6L14 4H5v17h2v-7h5.6l.4 2h7V6z',
  calendarToday: 'M20 3h-1V1h-2v2H7V1H5v2H4c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 18H4V8h16v13z',
  checkCircle: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z',
  arrowBack: 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z',
  delete: 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM8 9h8v10H8V9zm7.5-5l-1-1h-5l-1 1H5v2h14V4z',
  info: 'M11 7h2v2h-2V7zm0 4h2v6h-2v-6zm1-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z',
  openInNew: 'M19 19H5V5h7V3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z',
  chevronDown: 'M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41z',
};

const ICONS = {
  arrowBack: mdIcon(MD.arrowBack, 18),
  delete: mdIcon(MD.delete, 16),
  info: mdIcon(MD.info, 14),
  openInNew: mdIcon(MD.openInNew, 13),
  chevronDown: mdIcon(MD.chevronDown, 16),
};

const CATEGORY_ICONS = {
  accommodation: mdIcon(MD.hotel), hotel: mdIcon(MD.hotel),
  food: mdIcon(MD.restaurant), dining: mdIcon(MD.restaurant),
  restaurant: mdIcon(MD.restaurant), 'food & drink': mdIcon(MD.restaurant),
  breakfast: mdIcon(MD.cafe), lunch: mdIcon(MD.restaurant),
  dinner: mdIcon(MD.bar), coffee: mdIcon(MD.cafe), 'coffee & culture': mdIcon(MD.cafe),
  cafe: mdIcon(MD.cafe), 'coffee break': mdIcon(MD.cafe), snack: mdIcon(MD.cafe),
  culture: mdIcon(MD.museum), museum: mdIcon(MD.museum),
  art: mdIcon(MD.palette), nature: mdIcon(MD.spa), park: mdIcon(MD.park),
  garden: mdIcon(MD.spa), shopping: mdIcon(MD.shopping), market: mdIcon(MD.shopping),
  transport: mdIcon(MD.taxi), flight: mdIcon(MD.flightTakeoff),
  wellness: mdIcon(MD.spa), spa: mdIcon(MD.spa),
  beach: mdIcon(MD.beach), sport: mdIcon(MD.terrain),
  entertainment: mdIcon(MD.ticket), nightlife: mdIcon(MD.bar),
  bar: mdIcon(MD.bar), sightseeing: mdIcon(MD.camera),
  'walking tour': mdIcon(MD.walk), walk: mdIcon(MD.walk),
  adventure: mdIcon(MD.terrain), history: mdIcon(MD.museum),
  'check-in': mdIcon(MD.hotel), 'check-out': mdIcon(MD.hotel),
  arrival: mdIcon(MD.flightTakeoff), departure: mdIcon(MD.flightTakeoff),
  default: mdIcon(MD.place)
};

const TRANSPORT_ICONS = {
  walk: mdIcon(MD.walk), tram: mdIcon(MD.tram), bus: mdIcon(MD.bus),
  train: mdIcon(MD.train), mrt: mdIcon(MD.subway), taxi: mdIcon(MD.taxi),
  uber: mdIcon(MD.car), grab: mdIcon(MD.car), didi: mdIcon(MD.car),
  gojek: mdIcon(MD.car), bolt: mdIcon(MD.car), lyft: mdIcon(MD.car),
  ferry: mdIcon(MD.ferry), drive: mdIcon(MD.car),
  metro: mdIcon(MD.subway), subway: mdIcon(MD.subway),
  bicycle: mdIcon(MD.bike), default: mdIcon(MD.place)
};

function addThousandSeps(str) {
  return (str || '').replace(/\d{4,}/g, m => formatNumber(m));
}

// Flag codes come from stored trip data; only a real ISO-style code (e.g. "jp",
// "gb-sct") may reach the image URL.
const FLAG_CODE = /^[a-z]{2}(-[a-z]{2,3})?$/i;

function flagImg(code, size = 24) {
  if (!code || !FLAG_CODE.test(String(code))) return '';
  const w = size <= 20 ? 40 : 80;
  return `<img src="https://flagcdn.com/w${w}/${String(code).toLowerCase()}.png" width="${size}" height="${Math.round(size * 0.75)}" alt="" class="td-flag-img">`;
}

const IATA_TO_FLAG = {
  SIN: 'sg', KUL: 'my', PEN: 'my', BKI: 'my', MEL: 'au', SYD: 'au', BNE: 'au',
  PER: 'au', ADL: 'au', AKL: 'nz', CHC: 'nz', WLG: 'nz',
  NRT: 'jp', HND: 'jp', KIX: 'jp', FUK: 'jp', CTS: 'jp', NGO: 'jp',
  ICN: 'kr', GMP: 'kr', BKK: 'th', CNX: 'th', HKT: 'th', DPS: 'id', CGK: 'id',
  HKG: 'hk', TPE: 'tw', PVG: 'cn', PEK: 'cn', CAN: 'cn', MNL: 'ph', CEB: 'ph',
  LHR: 'gb', LGW: 'gb', STN: 'gb', EDI: 'gb', MAN: 'gb',
  CDG: 'fr', ORY: 'fr', NCE: 'fr', FCO: 'it', MXP: 'it', VCE: 'it',
  BCN: 'es', MAD: 'es', AMS: 'nl', FRA: 'de', MUC: 'de', BER: 'de',
  ZRH: 'ch', GVA: 'ch', VIE: 'at',
  HEL: 'fi', TLL: 'ee', ARN: 'se', GOT: 'se', CPH: 'dk', OSL: 'no', KEF: 'is',
  SVO: 'ru', DME: 'ru', LED: 'ru',
  WAW: 'pl', KRK: 'pl', PRG: 'cz', BUD: 'hu', OTP: 'ro', SOF: 'bg',
  ATH: 'gr', LIS: 'pt', OPO: 'pt', DUB: 'ie', BRU: 'be', LUX: 'lu',
  RIX: 'lv', VNO: 'lt',
  IST: 'tr', SAW: 'tr', DXB: 'ae', AUH: 'ae', DOH: 'qa',
  JFK: 'us', LAX: 'us', SFO: 'us', ORD: 'us', MIA: 'us', EWR: 'us', ATL: 'us',
  SEA: 'us', BOS: 'us', DFW: 'us', DEN: 'us',
  YVR: 'ca', YYZ: 'ca', YUL: 'ca', DEL: 'in', BOM: 'in', BLR: 'in', CMB: 'lk',
  HAN: 'vn', SGN: 'vn', RGN: 'mm', PNH: 'kh', REP: 'kh', VTE: 'la',
  GRU: 'br', EZE: 'ar', SCL: 'cl', LIM: 'pe', BOG: 'co', MEX: 'mx', CUN: 'mx',
  JNB: 'za', CPT: 'za', NBO: 'ke', CAI: 'eg', ADD: 'et',
};

// Airline name (lower case) to IATA code. Vetted by hand: the logo service
// answers an unknown code with some other airline's logo rather than an error,
// so only a real code may reach it.
const AIRLINE_CODES = {
  'singapore airlines': 'SQ', scoot: 'TR', jetstar: 'JQ', qantas: 'QF',
  'air asia': 'AK', airasia: 'AK', 'malaysia airlines': 'MH', 'cathay pacific': 'CX',
  'thai airways': 'TG', emirates: 'EK', 'qatar airways': 'QR', 'british airways': 'BA',
  lufthansa: 'LH', 'air france': 'AF', ana: 'NH', 'all nippon airways': 'NH',
  'japan airlines': 'JL', jal: 'JL', 'korean air': 'KE', 'garuda indonesia': 'GA',
  'virgin australia': 'VA', 'air new zealand': 'NZ', finnair: 'AY', aeroflot: 'SU',
  sas: 'SK', 'scandinavian airlines': 'SK', norwegian: 'DY', icelandair: 'FI', klm: 'KL',
  'turkish airlines': 'TK', etihad: 'EY', 'etihad airways': 'EY', swiss: 'LX',
  lot: 'LO', 'lot polish airlines': 'LO', 'air baltic': 'BT', airbaltic: 'BT',
  'vietnam airlines': 'VN', 'cebu pacific': '5J', 'air india': 'AI',
  'china airlines': 'CI', 'eva air': 'BR',
};

// "TR892" or "TR 892": a two-character IATA prefix followed by the number.
const FLIGHT_NUMBER_PREFIX = /^([A-Z0-9]{2})\s?\d/;

// The leg's IATA airline code from the vetted name map, else from its flight
// number (a code needs at least one letter: "5J" yes, "12" no). '' when unsure.
function airlineCode(airline, flightNumber) {
  const named = AIRLINE_CODES[String(airline || '').trim().toLowerCase()];
  if (named) return named;
  const m = String(flightNumber || '').trim().toUpperCase().match(FLIGHT_NUMBER_PREFIX);
  return m && /[A-Z]/.test(m[1]) ? m[1] : '';
}

const AIRLINE_LOGO_PX = 28;

// Square airline logo, or '' when the airline can't be identified. A logo that
// fails to load is swapped for the airline name (bindAirlineLogos).
function airlineLogo(airline, flightNumber) {
  const code = airlineCode(airline, flightNumber);
  if (!code) return '';
  const name = String(airline || '').trim();
  return `<img class="td-airline-logo" src="https://pics.avs.io/al_square/64/64/${code}@2x.png" alt="${esc(name)}" data-airline="${esc(name)}" width="${AIRLINE_LOGO_PX}" height="${AIRLINE_LOGO_PX}" decoding="async">`;
}

function swapBrokenLogo(img) {
  const name = img.dataset.airline || '';
  if (!name) { img.remove(); return; }
  const text = document.createElement('span');
  text.className = 'td-flight-airline-name';
  text.textContent = name;
  img.replaceWith(text);
}

// Image errors don't bubble, so listen in the capture phase on the render root.
function bindAirlineLogos(root, signal) {
  root.addEventListener('error', (e) => {
    const img = e.target;
    if (img instanceof HTMLImageElement && img.classList.contains('td-airline-logo')) swapBrokenLogo(img);
  }, { capture: true, signal });
  // Any that already failed before the listener was attached.
  root.querySelectorAll('img.td-airline-logo').forEach((img) => {
    if (img.complete && img.naturalWidth === 0) swapBrokenLogo(img);
  });
}

function airportFlag(code) {
  if (!code) return '';
  const flag = IATA_TO_FLAG[code.toUpperCase().trim()];
  return flag ? flagImg(flag, 16) : '';
}

function esc(str) {
  const el = document.createElement('span');
  el.textContent = str || '';
  // innerHTML escapes & < > but not quotes; values also land in attributes.
  return el.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function nowInTz(tz) {
  if (!tz) return new Date();
  const s = new Date().toLocaleString('en-US', { timeZone: tz });
  return new Date(s);
}

function formatDate(dateStr) {
  return formatWeekdayDate(dateStr);
}

function formatDuration(minutes) {
  if (!minutes) return '';
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

// Returns HTML-safe text (the symbol comes from stored trip data).
function formatCost(amount, symbol) {
  if (!amount || amount === 0) return 'Free';
  return `${esc(symbol || '$')}${formatNumber(amount)}`;
}

// ===== Per-activity currency =====
// Activities carry their own cost_currency. Totals are shown in the trip's
// currency, so other currencies are converted when both rates are known and
// otherwise left out (and counted) rather than added up as if they matched.

// Cost badge for one activity: its own currency code when it differs from the
// trip's, otherwise the trip symbol. HTML-safe.
function activityCostLabel(activity, sym, tripCode) {
  const code = foreignCurrency(activity, tripCode);
  if (code && activity.cost_amount) return `${esc(code)} ${formatNumber(activity.cost_amount)}`;
  return formatCost(activity.cost_amount, sym);
}

function catIcon(category) {
  if (!category) return CATEGORY_ICONS.default;
  return CATEGORY_ICONS[category.toLowerCase().trim()] || CATEGORY_ICONS.default;
}

function transportIcon(mode) {
  if (!mode) return TRANSPORT_ICONS.default;
  return TRANSPORT_ICONS[mode.toLowerCase().trim()] || TRANSPORT_ICONS.default;
}

const ACCOM_LABELS = {
  hotel: '🏨 Hotel', hostel: '🏠 Hostel', airbnb: '🏡 Airbnb',
  resort: '🏖️ Resort', villa: '🏡 Villa', boutique: '🏨 Boutique'
};

// From 768px the trip footer is pinned to the bottom edge. Publish its height
// as --td-footer-h on the root so fixed buttons (chat, back to top) sit above it.
function publishFooterHeight(app) {
  const footer = app.querySelector(':scope > .td-footer');
  if (!footer || typeof ResizeObserver !== 'function') return null;
  const root = document.documentElement;
  const observer = new ResizeObserver(() => {
    root.style.setProperty('--td-footer-h', `${footer.offsetHeight}px`);
  });
  observer.observe(footer);
  return () => {
    observer.disconnect();
    root.style.removeProperty('--td-footer-h');
  };
}

function renderTripFooter(trip) {
  const ws = trip.wizard_state;
  if (!ws) return '';
  const pills = [];
  const dest = ws.multiCity ? ws.destinations?.[0] : ws.destination;
  if (dest?.name) {
    const label = ws.multiCity && ws.destinations?.length > 1
      ? ws.destinations.map(d => d.name).join(', ')
      : dest.name;
    pills.push(`<span class="td-footer-pill">${flagImg(dest.flag, 14)} <strong>${esc(label)}</strong></span>`);
  }
  if (trip.start_date && trip.end_date) {
    const fmt = d => { const p = new Date(d + 'T00:00:00'); return p.toLocaleDateString(getLocale(), { day: 'numeric', month: 'short' }); };
    pills.push(`<span class="td-footer-pill">${mdIcon(MD.calendarToday, 12)} ${fmt(trip.start_date)} - ${fmt(trip.end_date)}</span>`);
  }
  if (ws.budget?.dailyAmount > 0) {
    const sym = dest?.currencySymbol || '$';
    pills.push(`<span class="td-footer-pill">${mdIcon(MD.restaurant, 12)} ${esc(sym)}${formatNumber(Number(ws.budget.dailyAmount) || 0)}/day</span>`);
  }
  if (ws.accommodation?.type) {
    pills.push(`<span class="td-footer-pill">${esc(ACCOM_LABELS[ws.accommodation.type] || ws.accommodation.type)}</span>`);
  }
  if (ws.style?.activities?.length > 0) {
    const label = ws.style.activities.length <= 3
      ? ws.style.activities.join(', ')
      : ws.style.activities.slice(0, 2).join(', ') + ` +${ws.style.activities.length - 2}`;
    pills.push(`<span class="td-footer-pill">${mdIcon(MD.place, 12)} ${esc(label)}</span>`);
  }
  if (Number(trip.travelers) > 1) {
    pills.push(`<span class="td-footer-pill">${mdIcon(MD.walk, 12)} ${Number(trip.travelers)}</span>`);
  }
  // Photo-source attribution. Per-photo credits (creator + licence) are shown on
  // each photo; this line credits the free providers overall.
  const credit = `<div class="td-footer-credit">Photos via
    <a href="https://commons.wikimedia.org" target="_blank" rel="noopener">Wikimedia Commons</a>,
    <a href="https://openverse.org" target="_blank" rel="noopener">Openverse</a> (Creative Commons),
    venue websites, Google Maps, the web pages credited on each photo &amp;
    <a href="https://www.pexels.com" target="_blank" rel="noopener">Pexels</a></div>`;
  if (pills.length === 0) return `<div class="td-footer">${credit}</div>`;
  return `<div class="td-footer"><div class="td-footer-pills">${pills.join('')}</div>${credit}</div>`;
}

function classifyTransportType(mode) {
  if (!mode) return 'private';
  const m = mode.toLowerCase().trim();
  if (m === 'walk' || m === 'bicycle') return 'walk';
  if (['tram', 'bus', 'train', 'metro', 'mrt', 'subway', 'ferry'].includes(m)) return 'public';
  return 'private';
}

function parseTransportLeg(text) {
  if (!text) return null;
  const trimmed = text.trim();
  if (!trimmed) return null;

  if (/^walk\b/i.test(trimmed)) {
    const toMatch = trimmed.match(/^walk\s+to\s+(.+)/i);
    return {
      service: 'Walk', from: null,
      to: toMatch ? toMatch[1].trim() : null,
      route: !toMatch ? trimmed.replace(/^walk\s*/i, '') : null
    };
  }

  const modeRe = /^(Tram|Bus|Train|Metro|MRT|Ferry|Subway|Line|Route)\s+/i;
  const modeMatch = trimmed.match(modeRe);

  if (modeMatch) {
    const mode = modeMatch[1];
    let rest = trimmed.slice(modeMatch[0].length);
    const ftIdx = rest.search(/\bfrom\b|\bto\b/i);

    let service;
    if (ftIdx > 0) {
      service = (mode + ' ' + rest.slice(0, ftIdx).trim()).trim();
      rest = rest.slice(ftIdx);
    } else if (ftIdx === 0) {
      service = mode;
    } else {
      return { service: (mode + ' ' + rest).trim(), from: null, to: null, route: null };
    }

    const fromTo = rest.match(/^from\s+(.+?)\s+to\s+(.+)$/i);
    if (fromTo) return { service, from: fromTo[1].trim(), to: fromTo[2].trim(), route: null };
    const toOnly = rest.match(/^to\s+(.+)$/i);
    if (toOnly) return { service, from: null, to: toOnly[1].trim(), route: null };
    const fromOnly = rest.match(/^from\s+(.+)$/i);
    if (fromOnly) return { service, from: fromOnly[1].trim(), to: null, route: null };
    return { service, from: null, to: null, route: rest || null };
  }

  const namedLine = trimmed.match(/^(.+?)\s+from\s+(.+?)\s+to\s+(.+)$/i);
  if (namedLine) return { service: namedLine[1].trim(), from: namedLine[2].trim(), to: namedLine[3].trim(), route: null };

  const namedLineTo = trimmed.match(/^(.+?)\s+to\s+(.+)$/i);
  if (namedLineTo && /[a-z]{2}/i.test(namedLineTo[1])) {
    return { service: namedLineTo[1].trim(), from: null, to: namedLineTo[2].trim(), route: null };
  }

  return { service: null, from: null, to: null, route: trimmed };
}

function parseTransportLegs(text) {
  if (!text) return [];
  const normalized = text
    .replace(/\.\s+(?=[A-Z])/g, ', ')
    .replace(/[.\s]+$/, '');

  const segments = normalized.split(/,\s*(?=then\s|take\s|change\s+to\s|Walk\s)/i);

  return segments
    .map(s => s.trim())
    .filter(s => s && !/^walk from (?:there|here)\.?$/i.test(s))
    .map(s => {
      const cleaned = s
        .replace(/^then\s+change\s+to\s+/i, '')
        .replace(/^then\s+take\s+/i, '')
        .replace(/^then\s+/i, '')
        .replace(/^take\s+/i, '')
        .replace(/^change\s+to\s+/i, '')
        .trim();
      return parseTransportLeg(cleaned);
    })
    .filter(Boolean);
}

function parseTransportText(text) {
  if (!text) return null;
  const parts = text.split(/,?\s+then\s+/i);
  const main = parts[0];
  const extra = parts.length > 1 ? parts.slice(1).join(', then ') : null;
  const parsed = parseTransportLeg(main);
  if (!parsed) return { service: null, from: null, to: null, route: main, extra };
  return { ...parsed, extra };
}

function titleCase(s) {
  if (!s) return s;
  return s.replace(/\b[a-z]/g, c => c.toUpperCase());
}

function renderTransportLeg(leg) {
  const isWalk = leg.service === 'Walk';
  const pillClass = isWalk ? ' td-transport-pill--walk' : '';
  const { short, full } = shortenTransitName(leg.service);
  const label = titleCase(short);
  const titleAttr = full !== short ? ` title="${esc(titleCase(full))}"` : '';
  return `<div class="td-getting-there-step">
    ${leg.service ? `<span class="td-transport-pill${pillClass}"${titleAttr}>${esc(label)}</span>` : ''}
    ${leg.from && leg.to
      ? `<div class="td-transport-stops">
          <div class="td-transport-stop"><span class="td-transport-stop-icon td-transport-stop-icon--board">${mdIcon(MD.tripOrigin, 12)}</span> ${esc(leg.from)}</div>
          <div class="td-transport-stop"><span class="td-transport-stop-icon td-transport-stop-icon--alight">${mdIcon(MD.flag, 12)}</span> ${esc(leg.to)}</div>
        </div>`
      : leg.to
        ? `<span class="td-transport-route-text">${esc(leg.to)}</span>`
        : leg.route
          ? `<span class="td-transport-route-text">${esc(leg.route)}</span>`
          : ''}
  </div>`;
}

function renderGettingThere(activity) {
  const opts = activity.transport_options;
  const hasOpts = Array.isArray(opts) && opts.length > 0;

  if (!hasOpts && !activity.getting_there) return '';

  if (hasOpts) {
    return `
      <div class="td-getting-there">
        <div class="td-getting-there-gutter"></div>
        <div class="td-getting-there-line"></div>
        <div class="td-getting-there-card">
          <div class="td-getting-there-header">
            <span class="td-getting-there-icon">${ICONS.chevronDown}</span>
            <span class="td-getting-there-label">Getting There</span>
            ${opts.length > 1 ? `<span class="td-getting-there-count">${opts.length} options</span>` : ''}
          </div>
          <div class="td-transport-grid">
            ${opts.map((o, oi) => {
              const type = classifyTransportType(o.mode);
              const legs = parseTransportLegs(o.label);
              const modeIcon = TRANSPORT_ICONS[o.mode?.toLowerCase()] || TRANSPORT_ICONS.default;

              const legsHtml = legs.length > 0
                ? `<div class="td-getting-there-steps">${legs.map(renderTransportLeg).join('')}</div>`
                : `<span class="td-transport-route-text">${esc(o.label)}</span>`;

              return `
                <div class="td-transport-option td-transport-option--${type}">
                  ${opts.length > 1 ? `<span class="td-transport-option-num">${oi + 1}</span>` : ''}
                  <div class="td-transport-option-top">
                    <span class="td-transport-option-icon">${modeIcon}</span>
                    <div class="td-transport-option-label">
                      ${legsHtml}
                    </div>
                  </div>
                  <div class="td-transport-option-meta">
                    <span>${esc(o.duration)}</span>
                    <span>${esc(o.cost)}</span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;
  }

  const icon = transportIcon(activity.transport_mode);
  const hasMeta = activity.transport_duration || activity.transport_cost;
  const legs = parseTransportLegs(activity.getting_there);

  const stepsHtml = legs.length > 0
    ? `<div class="td-getting-there-steps">${legs.map(renderTransportLeg).join('')}</div>`
    : `<div class="td-getting-there-route">${esc(activity.getting_there)}</div>`;

  return `
    <div class="td-getting-there">
      <div class="td-getting-there-gutter"></div>
      <div class="td-getting-there-line"></div>
      <div class="td-getting-there-card">
        <div class="td-getting-there-header">
          <span class="td-getting-there-icon">${icon}</span>
          <span class="td-getting-there-label">Getting There</span>
        </div>
        ${stepsHtml}
        ${hasMeta ? `
          <div class="td-getting-there-meta">
            ${activity.transport_duration ? `<span class="td-getting-there-chip">${esc(activity.transport_duration)}</span>` : ''}
            ${activity.transport_cost ? `<span class="td-getting-there-chip">${esc(activity.transport_cost)}</span>` : ''}
          </div>
        ` : ''}
      </div>
    </div>
  `;
}

// ===== Locality waypoints (Plan tab orientation) =====
// extras.towns (pre-computed at generation) carries the geocoded cell
// coordinates per town. Flatten them once, then label each activity with the
// nearest town cell — a pure lookup, no geocoding at render time.

function collectTownCells(extras) {
  const out = [];
  for (const g of extras?.towns || []) {
    for (const t of g.towns || []) {
      for (const c of t.cells || []) {
        if (Array.isArray(c) && c.length === 2) out.push({ lat: c[0], lng: c[1], name: t.name });
      }
    }
  }
  return out;
}

// ~2km matching radius: activities can sit at a cell's edge, but a venue much
// further than that belongs to no known town — better unlabeled than wrong.
const LOCALITY_MAX_KM = 2;

function localityForActivity(activity, townCells) {
  if (!townCells?.length) return null;
  const lat = Number(activity.latitude);
  const lng = Number(activity.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return null;
  let best = null;
  let bestKm = LOCALITY_MAX_KM;
  for (const cell of townCells) {
    // Cheap pre-filter before haversine: ~0.02° ≈ 2.2km latitude.
    if (Math.abs(cell.lat - lat) > 0.03) continue;
    const km = localityHaversineKm(lat, lng, cell.lat, cell.lng);
    if (km < bestKm) { bestKm = km; best = cell.name; }
  }
  return best;
}

function localityHaversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const NO_COST_CATEGORIES = new Set(['departure', 'arrival', 'flight', 'check-in', 'landing', 'transfer']);

// Photo credits for the trip being rendered (extras.photoCredits[activityId]).
let _photoCredits = {};
// Labelled area photos for venues with no photo of their own (extras.areaPhotos[activityId]).
let _areaPhotos = {};
// Booked flight legs of the trip on screen, by flight number ("TR892"), so a stop that is that
// flight shows as booked and edits the flight, not a separate booking (spec 003).
let _bookedFlights = new Map();
const flightKey = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
function bookedFlightOf(activity) {
  if (!_bookedFlights.size) return null;
  const words = flightKey(`${activity.title || ''} ${activity.venue_name || ''}`);
  for (const [number, found] of _bookedFlights) if (number.length >= 3 && words.includes(number)) return found;
  return null;
}
// The trip on screen, for reporting a linked photo that stopped loading (owner only).
let _photoTripId = '';
let _photoOwner = false;
// Owner or editor (spec 003): the booking buttons are drawn. Set per render, from the cached role.
let _canBook = false;
/** Trips this user was found to edit (fetchMyRole), so a redraw keeps the buttons. */
const _editorTrips = new Set();
let _parkGuides = {}; // extras.parkGuides of the trip on screen

// Visible attribution for a Creative Commons photo ("Photo: creator, licence,
// via"). Formatted here so the separator follows the app's copy rules.
function creditText(credit) {
  if (!credit || typeof credit !== 'object') return '';
  const parts = [credit.creator, credit.license, credit.via].map(v => String(v || '').trim()).filter(Boolean);
  return parts.length ? `Photo: ${parts.join(', ')}` : '';
}

// "10:30 AM" stacks as "10:30" over a small "AM" so it fits the narrow time
// column. A non-clock value ("Morning") shows as typed.
function activityTimeHtml(time) {
  const [clock, meridiem] = to12h(time).split(' ');
  return meridiem && /^[AP]M$/.test(meridiem)
    ? `${esc(clock)}<span class="td-activity-meridiem">${meridiem}</span>`
    : esc(to12h(time));
}

function renderActivity(activity, currencySymbol, isFirst, tripCode = '') {
  const icon = catIcon(activity.category);
  const cat = (activity.category || '').toLowerCase();
  const cost = NO_COST_CATEGORIES.has(cat) && !activity.cost_amount ? '' : activityCostLabel(activity, currencySymbol, tripCode);
  const credit = creditText(_photoCredits[activity.id]);
  const duration = formatDuration(activity.duration_minutes);
  const time = activity.start_time || '';
  const lat = Number(activity.latitude);
  const lng = Number(activity.longitude);
  const mapsUrl = !isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0
    ? `https://maps.google.com/?q=${lat},${lng}`
    : '';

  return `
    ${!isFirst ? renderGettingThere(activity) : ''}
    <div class="td-activity">
      ${time ? `<div class="td-activity-time">${activityTimeHtml(time)}</div>` : '<div class="td-activity-time"></div>'}
      <div class="td-activity-dot" data-time="${esc(time)}"></div>
      <div class="td-activity-card" data-activity-id="${esc(activity.id || '')}">
        <div class="td-activity-card-top">
          <span class="td-activity-icon">${icon}</span>
          <div class="td-activity-card-cost">
            <span class="td-cost-badge">${cost}</span>
            ${duration ? `<span class="td-duration">${duration}</span>` : ''}
          </div>
        </div>
        <div class="td-activity-title">${esc(activity.title)}</div>
        ${bookedFlightOf(activity) ? stopBookingHtml({ booking: { booked: true, ref: bookedFlightOf(activity).ref } }) : stopBookingHtml(activity)}
        ${activity.venue_name ? `<div class="td-activity-venue">${esc(activity.venue_name)}${mapsUrl ? ` <a href="${mapsUrl}" target="_blank" rel="noopener" class="td-maps-link">Map ${ICONS.openInNew}</a>` : ''}</div>` : ''}
        ${activity.description ? `<div class="td-activity-desc">${esc(to12h(activity.description))}</div>` : ''}
        ${activity.tips ? `<div class="td-activity-tip">${esc(to12h(activity.tips))}</div>` : ''}
        ${activity.notes ? `<div class="td-activity-note"><span class="td-note-label">Your note</span> ${esc(to12h(activity.notes))}</div>` : ''}
        ${wantsActivityPhoto(activity) ? `<div class="td-activity-photo" data-venue="${esc(activity.venue_name)}" data-category="${esc(activity.category || '')}" ${activity.photo_url ? `data-photo="${esc(activity.photo_url)}"` : ''} ${activity.photo_source ? `data-photo-source="${esc(activity.photo_source)}"` : ''} ${credit ? `data-photo-credit="${esc(credit)}"` : ''} ${safeUrl(_photoCredits[activity.id]?.link || '') ? `data-photo-link="${esc(safeUrl(_photoCredits[activity.id].link))}"` : ''} ${lat ? `data-lat="${lat}"` : ''} ${lng ? `data-lng="${lng}"` : ''}${areaPhotoAttrs(_areaPhotos[activity.id])}></div>` : ''}
        ${parkGuideHtml(activity, _parkGuides)}
        ${activity.id ? `<button type="button" class="td-alt-btn" data-alt-for="${esc(activity.id)}" title="Suggest alternatives" aria-expanded="false">${mdIcon(MD.travelExplore, 13)} Alternatives</button>` : ''}
        ${bookedFlightOf(activity) ? (_canBook ? bookingActionHtml({ kind: 'flight', way: bookedFlightOf(activity).way, booked: true, look: 'td-alt-btn', icon: EDIT_ICON, words: 'Edit booking' }) : '') : _canBook && activity.id ? bookingActionHtml({ kind: 'stop', activityId: activity.id, booked: Boolean(activity.booking?.booked), look: 'td-alt-btn', icon: (activity.booking?.booked ? EDIT_ICON : BOOK_ICON), words: activity.booking?.booked ? 'Edit booking' : 'I booked this' }) : ''}
      </div>
    </div>
  `;
}

function tripHeader(trip) {
  const days = trip.itinerary_days || [];
  const ws = trip.wizard_state;
  const wsDest = ws?.multiCity ? ws?.destinations?.[0] : ws?.destination;
  const sym = wsDest?.currencySymbol || trip.budget_currency_symbol || '$';
  const tripCode = tripCurrencyCode(trip);
  const shortTitle = ws?.multiCity && ws?.destinations?.length > 0
    ? formatCityList(ws.destinations.map(d => d.name))
    : ws?.destination?.name || trip.title || 'My Trip';

  let totalCost = 0;
  let totalActivities = 0;
  let excludedCosts = 0;
  for (const d of days) {
    const { total, excluded } = sumCosts(d.activities, tripCode);
    totalCost += total;
    excludedCosts += excluded;
    totalActivities += (d.activities || []).length;
  }

  const flag = ws?.multiCity
    ? ws?.destinations?.[0]?.flag
    : ws?.destination?.flag;
  // The stored cover (a v2 pick has a 1280px and a large copy), else the
  // wizard's destination thumbnail; null when the picker found nothing good.
  const hero = heroCover(trip);

  // Ranges read "1 to 5 Jun" (copy rule: no en dash), whatever the formatter emits.
  const dateRange = plainDashes(formatDateRange(trip.start_date, trip.end_date));

  const dayCount = days.length || (trip.start_date && trip.end_date
    ? Math.round((new Date(trip.end_date + 'T00:00:00') - new Date(trip.start_date + 'T00:00:00')) / 86400000) + 1
    : 0);

  return { days, dayCount, sym, tripCode, shortTitle, totalCost, totalActivities, excludedCosts, flag, hero, dateRange };
}

// Copy rule for text this view doesn't own (shared formatters, visa data
// files): ranges read "5 to 7", and an em dash becomes a comma.
function plainDashes(text) {
  return String(text || '').replace(/\s*\u2013\s*/g, ' to ').replace(/\s*\u2014\s*/g, ', ');
}

// ===== View lifecycle =====
// One trip view is live at a time. Everything a render attaches outside its own
// DOM (window listeners, observers, the realtime channel, timers) is registered
// on _view and torn down before the next render and when the route changes.
// _renderToken guards async work: a fetch that resolves after the user moved
// on (another trip, Back, or a newer refresh) is dropped instead of painting.
let _renderToken = 0;
let _view = null;
let _unregisterLeave = null;
/** Where the user was when the route was last left ({ tripId, tab, open cards, place }): a rebuild in place resumes there. */
let _leftAt = null;
/** The trip whose draw was finished since the last navigation: only then is a redraw of the route a rebuild. */
let _openedTripId = null;

function isTripRoute(tripId) {
  const path = location.hash.slice(1).split('?')[0];
  return path === `/trip/${tripId}` || path === `/trip/${encodeURIComponent(tripId)}`;
}

function isCurrentRender(token, tripId) {
  return token === _renderToken && isTripRoute(tripId);
}

function teardownView() {
  const view = _view;
  if (!view) return;
  _view = null;
  view.controller.abort();
  clearTimeout(view.refreshTimer);
  for (const fn of view.cleanups.splice(0)) {
    try { fn(); } catch { /* one failing cleanup must not block the rest */ }
  }
  view.chat?.destroy();
}

function ensureLeaveHandler() {
  if (_unregisterLeave) return;
  _unregisterLeave = onRouteLeave(() => {
    _unregisterLeave = null;
    _renderToken++;
    // Read before the teardown, which unpins the bar and lets the map go: both move the page.
    const wrap = _view?.wrap;
    _leftAt = wrap?.isConnected && wrap.querySelector('.td-day-grid') ? { tripId: _view.tripId, ...captureViewState(wrap), place: pagePlace(wrap) } : null;
    if (_openedTripId && !isTripRoute(_openedTripId)) _openedTripId = null;
    teardownView();
    setTripViewFlag(null);
  });
}

// A view that cannot load, or whose renderer throws, gives the classic page and one toast a session
// (not while the registry is reloading the page to heal a failed import: `quiet`).
function viewFellBack(viewId, error, quiet = false) {
  setTripViewFlag(null);
  logger.warn('ui', 'Trip view unavailable, classic rendered', { view: viewId, error: error?.message });
  if (!quiet && claimFallbackNotice()) showToast('That view could not load, so this is the standard layout');
}

// Register a cleanup on the live view (observers created after first paint).
function addViewCleanup(fn) {
  if (fn && _view) _view.cleanups.push(fn);
}

function trackObserver(observer) {
  if (observer) addViewCleanup(() => observer.disconnect());
}

function renderTripError(app, rawTripId, kind) {
  const notFound = kind === 'not_found';
  setTripViewFlag(null);
  app.innerHTML = `
    <div class="td-wrap">
      <button class="td-back" data-action="back">${ICONS.arrowBack} Back</button>
      <div class="td-error-state" role="alert">
        <div class="td-error-icon">${ICONS.info}</div>
        <h2 class="td-error-title">${notFound ? "We couldn't find this trip" : 'Something went wrong'}</h2>
        <p class="td-error-msg">${notFound ? 'It may have been deleted, or the link is no longer valid.' : 'Check your connection and try again.'}</p>
        <div class="td-error-actions">
          ${notFound ? '' : '<button class="btn btn--primary btn--pill" data-action="retry">Try again</button>'}
          <button class="btn btn--ghost btn--pill" data-action="back">Back to Trips</button>
        </div>
      </div>
    </div>
  `;
  app.querySelector('[data-action="retry"]')?.addEventListener('click', () => renderTripDetail(rawTripId));
  app.querySelectorAll('[data-action="back"]').forEach(b => b.addEventListener('click', () => navigate('/')));
}

async function ensureHomeCurrency() {
  if (getHomeCurrency()) return;
  try {
    const { fetchProfile } = await import('../data/profile-repository.js');
    const { data: profile } = await fetchProfile();
    if (profile?.home_currency) {
      setHomeCurrency(profile.home_currency, profile.home_currency_symbol || '$');
    }
  } catch (err) {
    logger.warn('data', 'Home currency lookup failed', { error: err?.message });
  }
}

/**
 * @param {string} rawTripId the trip id, with the query of the address when there is one
 * @param {{ reload?: boolean }} [opts] reload: the route is being drawn again (square flip, prefs or
 *   auth change), so the page does not jump to today a second time
 */
export async function renderTripDetail(rawTripId, opts = {}) {
  const [tripId, qs] = String(rawTripId || '').split('?');
  const reload = isRebuild(opts.reload, _openedTripId, tripId); // a redraw that overtook the first draw is the first draw
  const query = new URLSearchParams(qs || '');
  const app = document.getElementById('app');
  // The route may have changed while this chunk was loading.
  if (!app || !tripId || !isTripRoute(tripId)) return;

  const token = ++_renderToken;
  teardownView();
  ensureLeaveHandler();
  // A rebuild in place (a view switch, a square flip) keeps the tab, the open cards and the user's place.
  const resume = reload && _leftAt?.tripId === tripId ? _leftAt : null;
  _leftAt = null;
  // Square mode is always classic; otherwise the view the registry names (a dev view included).
  const wantsView = !isSquareMode();
  const heals = wantsView && viewLoadHeals();
  setTripViewFlag(wantsView ? activeViewId() : null); // before the skeleton paints
  app.innerHTML = wantsView ? landingSkeletonHtml() : classicSkeletonHtml();

  try {
    const [{ data: trip, error, stale, cachedAt }, viewMod] = await Promise.all([
      fetchTripById(tripId),
      wantsView ? prefsReady().then(() => loadView(activeViewId())).catch(() => null) : null,
    ]);
    if (!isCurrentRender(token, tripId)) return;

    if (error || !trip) {
      const notFound = error === 'not_found' || (!error && !trip);
      if (error && !notFound) logger.error('data', 'Trip load failed', { tripId, error });
      renderTripError(app, rawTripId, notFound ? 'not_found' : 'error');
      return;
    }

    // A comparison trip has no page of its own: it is read next to its imported trip.
    const comparedWith = comparisonOf(trip.wizard_state);
    if (comparedWith && trip.user_id === getUser()?.id) {
      location.replace(`#/trip/${encodeURIComponent(comparedWith)}/compare`);
      return;
    }

    await ensureHomeCurrency();
    if (!isCurrentRender(token, tripId)) return;

    if (wantsView && !viewMod) viewFellBack(activeViewId(), null, heals);
    renderDayPicker(app, trip, { query, reload, stale: Boolean(stale), cachedAt, viewMod, resume });
  } catch (err) {
    logger.error('data', 'Trip render failed', { tripId, error: err?.message, stack: err?.stack });
    if (isCurrentRender(token, tripId)) {
      teardownView();
      renderTripError(app, rawTripId, 'error');
    }
  }
}

// What the user is looking at, so a refresh can put it back.
function captureViewState(app) {
  const grid = app.querySelector('.td-day-grid');
  return {
    scrollY: window.scrollY,
    tab: app.querySelector('.td-tab--active')?.dataset.tab || 'plan',
    gridOpen: Boolean(grid?.classList.contains('td-day-grid--has-open')),
    openDays: [...(grid?.querySelectorAll('.td-day-card--open[data-day-index]') || [])].map(c => c.dataset.dayIndex),
    openSections: [...(grid?.querySelectorAll('.td-day-card--open[data-section]') || [])].map(c => c.dataset.section),
  };
}

/**
 * Brings a day or section card to the top of the page. In a view the card itself is the target: it
 * rests under the pinned bar (its scroll margin, trip-reset.css), so the bar and the pinned day header
 * cover nothing of the card. Classic scrolls the header, as it always did.
 */
function scrollCardToTop(card) {
  const target = card.closest('.td-wrap[data-view]') ? card : card.querySelector('.td-day-card-header') || card;
  target.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
}

function restoreViewState(app, trip, state) {
  if (!state) return;
  if (state.tab && state.tab !== 'plan') activateTab(app, trip, state.tab);
  const grid = app.querySelector('.td-day-grid');
  if (grid && state.gridOpen) {
    grid.classList.add('td-day-grid--has-open');
    for (const i of state.openDays) grid.querySelector(`.td-day-card[data-day-index="${i}"]`)?.classList.add('td-day-card--open');
    for (const name of state.openSections) grid.querySelector(`.td-day-card[data-section="${name}"]`)?.classList.add('td-day-card--open');
    syncDayHeaderExpanded(grid);
    grid.querySelectorAll('.td-day-card--open[data-day-index]').forEach(injectNowKnob);
  }
  // The same layout: the same scroll position. Another layout (resume): the same block, where it was,
  // one frame later, so what loads near the top of a first render (the map) loads here too.
  const wrap = app.querySelector('.td-wrap');
  if (!('place' in state)) requestAnimationFrame(() => window.scrollTo(0, state.scrollY));
  else requestAnimationFrame(() => requestAnimationFrame(() => { if (wrap?.isConnected) window.scrollTo(0, placeScrollY(wrap, state.place) ?? 0); }));
}

// Anything the user is typing into or in the middle of. A refresh would throw
// it away, so remote updates wait behind a "Refresh" notice instead.
function isEditorOpen(root) {
  if (!root) return false;
  // Edit mode sits on .td-wrap itself, which querySelector never matches.
  if (root.matches?.('.td-edit-mode')) return true;
  if (root.querySelector('.td-edit-mode, .td-activity-card--editing, .td-chat-drawer--open, .td-alt-panel, [data-map-full="on"], dialog[open]')) return true;
  const active = document.activeElement;
  return Boolean(active && root.contains(active)
    && active.matches('input:not([type="checkbox"]):not([type="radio"]), textarea, select'));
}

/**
 * Re-fetch the open trip and re-render it without the loading screen, keeping
 * scroll position, the active tab, open days and the chat drawer.
 */
async function refreshTripInPlace({ force = false } = {}) {
  const view = _view;
  const app = document.getElementById('app');
  if (!view || !app) return;
  const tripId = view.tripId;
  const token = ++_renderToken;
  try {
    const { data: trip, error, stale } = await fetchTripById(tripId);
    if (!isCurrentRender(token, tripId) || _view !== view) return;
    if (error === 'not_found') { teardownView(); renderTripError(app, tripId, 'not_found'); return; }
    // Offline or failed: keep what is on screen rather than swapping in a cache.
    if (error || !trip || stale) {
      if (error) logger.warn('data', 'Trip refresh failed', { tripId, error });
      return;
    }
    if (!force && isEditorOpen(app)) { showUpdateNotice(view); return; }
    await ensureHomeCurrency();
    if (!isCurrentRender(token, tripId) || _view !== view) return;
    const state = captureViewState(app);
    const chat = view.chat;
    view.chat = null; // handed over to the new render
    try {
      renderDayPicker(app, trip, { restore: state, chat, viewMod: view.viewMod, carry: holdLanding(view) });
    } catch (err) {
      // A half-built view is worse than an honest error with Retry.
      logger.error('data', 'Trip re-render failed', { tripId, error: err?.message, stack: err?.stack });
      chat?.destroy();
      teardownView();
      renderTripError(app, tripId, 'error');
    }
  } catch (err) {
    logger.warn('data', 'Trip refresh failed', { tripId, error: err?.message });
  }
}

function showUpdateNotice(view) {
  const wrap = view.wrap;
  if (!wrap?.isConnected || wrap.querySelector('.td-update-notice')) return;
  const bar = document.createElement('div');
  bar.className = 'td-update-notice';
  bar.setAttribute('role', 'status');
  bar.innerHTML = '<span>This trip was updated.</span><button type="button" class="td-update-notice-btn">Refresh</button>';
  bar.querySelector('button').addEventListener('click', () => {
    bar.remove();
    refreshTripInPlace({ force: true });
  });
  wrap.prepend(bar);
}

// A realtime row change for this trip. Our own writes are ignored, photo and
// coordinate fills are patched onto the card, and anything else (a
// collaborator's edit) triggers a debounced silent refresh.
function handleActivityChange(view, payload, isLocalWrite) {
  if (_view !== view) return;
  const row = payload?.new && Object.keys(payload.new).length ? payload.new : null;
  const id = row?.id || payload?.old?.id;
  const type = payload?.eventType;
  const keys = type === 'INSERT' && row?.day_id ? [id, `day:${row.day_id}`] : [id];
  if (isLocalWrite(keys)) return;

  if (type === 'UPDATE' && row) {
    const found = findActivity(view.trip, row.id);
    if (found && isPhotoOnlyChange(found.activity, row)) {
      patchActivityPhoto(view, found.activity, row);
      return;
    }
  }

  clearTimeout(view.refreshTimer);
  view.refreshTimer = setTimeout(() => {
    if (_view !== view) return;
    if (isEditorOpen(view.wrap)) showUpdateNotice(view);
    else refreshTripInPlace();
  }, 1200);
}

function parseFlightRoute(route) {
  if (!route) return { stops: [] };

  const extractCode = (text) => {
    const m = text.match(/\(([A-Z]{3})\)/);
    return m ? m[1] : text.trim();
  };

  const arrowParts = route.split(/\s*[→➔>]\s*/).filter(Boolean);
  if (arrowParts.length >= 2) {
    return { stops: arrowParts.map(extractCode) };
  }

  const viaSplit = route.split(/\s+via\s+/i);
  const mainRoute = viaSplit[0];
  const viaStops = viaSplit.slice(1).map(v => {
    const parts = v.split(/\s*[,&]\s*/).map(extractCode);
    return parts;
  }).flat();

  const toParts = mainRoute.split(/\s+to\s+/i);
  if (toParts.length >= 2) {
    const origin = extractCode(toParts[0]);
    const dest = extractCode(toParts[toParts.length - 1]);
    return { stops: [origin, ...viaStops, dest] };
  }

  const dashParts = mainRoute.split(/\s*[-–—]\s*/).filter(Boolean);
  if (dashParts.length >= 2) {
    const origin = extractCode(dashParts[0]);
    const dest = extractCode(dashParts[dashParts.length - 1]);
    return { stops: [origin, ...viaStops, dest] };
  }

  const iataPattern = /\(([A-Z]{3})\)/g;
  const codes = [];
  let m;
  while ((m = iataPattern.exec(route)) !== null) codes.push(m[1]);
  if (codes.length >= 2) {
    if (viaStops.length > 0) {
      return { stops: [codes[0], ...viaStops, codes[codes.length - 1]] };
    }
    return { stops: codes };
  }

  return { stops: codes.length === 1 ? codes : [route.trim()] };
}

// "Booked" pill and the booking reference, shared by booked flights and stays.
function bookingRowHtml(ref, extraClass = '') {
  const code = plainText(ref).slice(0, 40);
  return `
    <div class="td-booking-row${extraClass ? ` ${extraClass}` : ''}">
      <span class="td-booked-badge">Booked</span>
      ${code ? `<span class="td-booking-ref">Ref <span class="td-booking-ref-code">${esc(code)}</span></span>` : ''}
    </div>`;
}

// Flight details (mostly from an imported booking), each under an icon; the
// label stays in the markup for screen readers and as a hover title.
// Imported values sometimes repeat the label ("Departs Wed 13 Jan 06:10"), so a
// leading label word is dropped.
const FLIGHT_DETAILS = [
  ['depart', 'Depart', /^(?:departure|departs?)\b[\s:,]*/i, MD.flightTakeoff],
  ['arrive', 'Arrive', /^(?:arrival|arrives?)\b[\s:,]*/i, MD.flightLand],
  ['seats', 'Seats', /^seats?\b[\s:,]*/i, MD.seat],
  ['baggage', 'Baggage', /^baggage\b[\s:,]*/i, MD.luggage],
];

// A stored string or number as trimmed text; anything else (objects from a
// malformed trip) as ''.
function plainText(value) {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
}

// "Wed 13 Jan 06:10, SIN T1" splits after the time into when ("Wed 13 Jan
// 06:10") and where ("SIN T1"). A value with no time before a comma stays whole.
const WHEN_WHERE = /^(.*?\d{1,2}[:.]\d{2}(?:\s?[ap]\.?m\.?)?)\s*,\s*(\S.*)$/i;

function splitWhenWhere(text) {
  const m = WHEN_WHERE.exec(text);
  return m ? [m[1], m[2]] : [text, ''];
}

// Depart and Arrive read boarding-pass style: the time leads on its own line,
// the airport sits under it. Both legs then take two lines per row and line up.
function flightDetailValueHtml(key, value) {
  if (key !== 'depart' && key !== 'arrive') return esc(value);
  const [when, where] = splitWhenWhere(value);
  return `<span class="td-flight-when">${esc(when)}</span>${where ? `<span class="td-flight-where">${esc(where)}</span>` : ''}`;
}

function flightDetailsHtml(leg) {
  const rows = FLIGHT_DETAILS
    .map(([key, label, lead, icon]) => [key, label, icon, formatClock(plainText(leg[key]).replace(lead, '').trim())])
    .filter(([, , , value]) => value);
  if (!rows.length) return '';
  return `
    <dl class="td-flight-details">
      ${rows.map(([key, label, icon, value]) => `<dt title="${label}">${mdIcon(icon, 16)}<span class="td-sr-only">${label}</span></dt><dd>${flightDetailValueHtml(key, value)}</dd>`).join('')}
    </dl>`;
}

// The figure in a price line ("S$3,430", "SGD 450", "~¥19-32k"): a currency
// mark, then digits, optionally a range.
const PRICE_AMOUNT = /~?(?:[A-Z]{0,3}[$€£¥₩₹฿]|\b[A-Z]{3}\s?)\d(?:[\d,.]*\d)?[kKmM]?(?:\s?[-\u2013]\s?(?:[A-Z]{0,3}[$€£¥₩₹฿])?\d(?:[\d,.]*\d)?[kKmM]?)?/;

// A flight price line in the body font, with only the amount in mono (the
// design system sets costs in mono; the words around it are prose).
function flightPriceHtml(priceRange) {
  const text = addThousandSeps(plainText(priceRange));
  const m = PRICE_AMOUNT.exec(text);
  if (!m) return esc(text);
  const end = m.index + m[0].length;
  return `${esc(text.slice(0, m.index))}<span class="td-flight-price-amount">${esc(m[0])}</span>${esc(text.slice(end))}`;
}

const FLIGHT_CLOCK_ICON = '<svg class="td-flight-duration-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';

function renderFlightContent(extras, trip) {
  const flights = extras?.flights;
  if (!flights) return '';

  const renderLeg = (leg, label, trip) => {
    if (!leg) return '';
    const { stops } = parseFlightRoute(leg.route);
    const from = stops[0] || '???';
    const to = stops.length > 1 ? stops[stops.length - 1] : '???';
    const viaStops = stops.length > 2 ? stops.slice(1, -1) : [];
    const isConnecting = viaStops.length > 0;

    const flightNo = plainText(leg.flightNumber);
    const airlineName = plainText(leg.airline);
    const logo = airlineLogo(airlineName, flightNo);
    const airlineHtml = `${logo || (airlineName ? `<span class="td-flight-airline-name">${esc(airlineName)}</span>` : '')}${flightNo ? `<span class="td-flight-number">${esc(flightNo)}</span>` : ''}`;
    const gfDate = label === 'Outbound' ? trip?.start_date : trip?.end_date;
    const gfParams = new URLSearchParams({ q: `Flights from ${from} to ${to}${gfDate ? ` on ${gfDate}` : ''}` });
    const gfLink = `https://www.google.com/travel/flights?${gfParams.toString()}`;
    const skyLink = flightSearchLink({
      fromCity: from, toCity: to,
      departDate: gfDate, returnDate: null,
      adults: trip?.wizard_state?.travelers || 2,
    });

    const renderEndpoint = (code) => `
      <div class="td-flight-endpoint">
        <div class="td-flight-code">${esc(code)}</div>
        <div class="td-flight-flag">${airportFlag(code)}</div>
      </div>`;

    const renderSegmentLine = () => `
      <div class="td-flight-route-line">
        <span class="td-flight-route-dash"></span>
        <span class="td-flight-route-plane">${SECTION_ICONS.flights}</span>
        <span class="td-flight-route-dash"></span>
      </div>`;

    // The stop's ring marker is drawn by CSS above the code, out of flow, so
    // the stopover's flag sits at the same height as the endpoints' flags.
    const renderStopover = (code) => `
      <div class="td-flight-stopover">
        <div class="td-flight-stopover-code">${esc(code)}</div>
        <div class="td-flight-stopover-flag">${airportFlag(code)}</div>
      </div>`;

    let routeHtml;
    if (isConnecting) {
      // Two or more stops get a tighter route so every code fits the leg.
      const multiStopClass = viaStops.length > 1 ? ' td-flight-route--multistop' : '';
      routeHtml = `
        <div class="td-flight-route td-flight-route--connecting${multiStopClass}">
          ${renderEndpoint(from)}
          ${viaStops.map(s => `${renderSegmentLine()}${renderStopover(s)}`).join('')}
          ${renderSegmentLine()}
          ${renderEndpoint(to)}
        </div>`;
    } else {
      routeHtml = `
        <div class="td-flight-route">
          ${renderEndpoint(from)}
          ${renderSegmentLine()}
          ${renderEndpoint(to)}
        </div>`;
    }

    // One line under the route: the time, with any layover folded in.
    const timeLine = flightTimeLine(leg.duration, viaStops);
    const booked = isBookedLeg(leg);
    const manageUrl = safeUrl(leg.manageUrl);
    const priceHtml = flightPriceHtml(leg.priceRange);
    // The booking button lives in the price row: the leg is a fixed six-row grid
    // (see .td-flight-legs--flights), so a seventh child would land on the tip.
    const bookBtn = _canBook ? bookingActionHtml({ kind: 'flight', way: label === 'Outbound' ? 'outbound' : 'inbound', booked, look: 'td-flight-book', icon: (booked ? EDIT_ICON : BOOK_ICON), words: booked ? 'Edit booking' : 'I booked this' }) : '';
    let bottomHtml = '';
    if (!booked) {
      bottomHtml = `
        <div class="td-flight-bottom">
          <div class="td-flight-price">${priceHtml}</div>
          <div class="td-flight-book-group">
            <a class="td-flight-book" href="${esc(skyLink.url)}" target="_blank" rel="noopener noreferrer" data-booking-click="skyscanner" data-booking-kind="flight">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              ${esc(skyLink.label)}
            </a>
            <a class="td-flight-book" href="${esc(gfLink)}" target="_blank" rel="noopener noreferrer" data-booking-click="google-flights" data-booking-kind="flight">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              Google Flights
            </a>
            ${bookBtn}
          </div>
        </div>`;
    } else if (priceHtml || manageUrl || bookBtn) {
      // A booked leg with no price, manage link or button gets no empty strip.
      bottomHtml = `
        <div class="td-flight-bottom">
          <div class="td-flight-price">${priceHtml}</div>
          <div class="td-flight-book-group">
            ${manageUrl ? `<a class="td-flight-book" href="${esc(manageUrl)}" target="_blank" rel="noopener noreferrer">Manage booking ${ICONS.openInNew}</a>` : ''}
            ${bookBtn}
          </div>
        </div>`;
    }

    // Fixed slots (header, booking, journey, details, price row, tip) so the two
    // leg cards line up row by row (see .td-flight-legs--flights in the CSS).
    return `
      <div class="td-flight-leg${isConnecting ? ' td-flight-leg--connecting' : ''}${booked ? ' td-flight-leg--booked' : ''}">
        <div class="td-flight-leg-header">
          <span class="td-flight-leg-label">${esc(label)}</span>
          ${airlineHtml ? `<span class="td-flight-leg-airline">${airlineHtml}</span>` : ''}
        </div>
        ${booked ? bookingRowHtml(leg.bookingRef, 'td-flight-booking') : ''}
        <div class="td-flight-journey">
          ${routeHtml}
          ${timeLine ? `<div class="td-flight-duration">${FLIGHT_CLOCK_ICON}<span class="td-flight-duration-text">${esc(timeLine)}</span></div>` : ''}
        </div>
        ${flightDetailsHtml(leg)}
        ${bottomHtml}
        ${leg.tips ? `<div class="td-flight-tip"><span class="td-tip-icon">${ICONS.info}</span> ${esc(to12h(leg.tips))}</div>` : ''}
      </div>
    `;
  };

  return `
    <div class="td-flight-legs td-flight-legs--flights">
      ${renderLeg(flights.outbound, 'Outbound', trip)}
      ${renderLeg(flights.inbound, 'Return', trip)}
    </div>
  `;
}


const ACCOM_ICON_SEARCH = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>';
const ACCOM_ICON_EXTERNAL = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>';

function accomBookingLinks(a, trip) {
  // Pre-fill check-in/out and party size so the handoff lands on an
  // availability page (research.md §1 Phase A). A stay's own dates win over
  // the whole trip's, so multi-stay trips don't search 12 nights per hotel.
  const stay = stayInfo(a.checkIn, a.checkOut);
  const links = hotelSearchLinks({
    query: `${a.name} ${a.area || ''}`.trim(),
    checkIn: stay ? a.checkIn : trip?.start_date || null,
    checkOut: stay ? a.checkOut : trip?.end_date || null,
    adults: trip?.wizard_state?.travelers || 2,
  });
  const official = safeUrl(a.url);
  return links.map(l => ({
    ...l,
    url: l.label === 'Direct' && official ? official : l.url,
    icon: l.label === 'Direct' ? ACCOM_ICON_EXTERNAL : ACCOM_ICON_SEARCH,
  }));
}

function renderAccommodationContent(extras, trip) {
  const accom = extras?.accommodation;
  if (!Array.isArray(accom) || accom.length === 0) return '';
  const BADGE_COLORS = {
    'Recommended': 'var(--terracotta)',
    'Best Value': 'var(--teal)',
    'Best Location': 'var(--teal)',
    'Luxury Pick': '#B68D40'
  };

  function parseFeatures(highlights) {
    if (!highlights) return [];
    // Usually a sentence; some model fallbacks send a list instead.
    const text = Array.isArray(highlights) ? highlights.join(', ') : String(highlights);
    return text
      .split(/[.,;]\s*/)
      .map(s => s.trim())
      .filter(s => s.length > 2)
      .map(s => s.charAt(0).toUpperCase() + s.slice(1));
  }

  // "12 Jun to 15 Jun, 3 nights" (formatted here: the shared helper's label
  // uses an arrow and a middle dot).
  const stayLabel = (a) => {
    const stay = stayInfo(a.checkIn, a.checkOut);
    if (!stay) return '';
    const fmt = (iso) => new Date(iso + 'T00:00:00').toLocaleDateString(getLocale(), { day: 'numeric', month: 'short' });
    return `${fmt(a.checkIn)} to ${fmt(a.checkOut)}, ${stay.nights} night${stay.nights === 1 ? '' : 's'}`;
  };

  const renderOption = (a) => {
    const index = accom.indexOf(a);
    const features = parseFeatures(a.highlights);
    const stay = stayLabel(a);
    const ref = String(a.bookingRef || '').trim().slice(0, 40);
    const address = String(a.address || '').trim().slice(0, 300);
    // A booked stay needs its own page, not hotel search results.
    const booked = isBookedStay(a);
    const links = accomBookingLinks(a, trip).filter(l => !booked || l.label === 'Direct');
    return `
      <div class="td-accom-option">
        <div class="td-accom-head">
          ${a.badge && !(booked && /booked/i.test(a.badge)) ? `<span class="td-accom-badge" style="background: ${BADGE_COLORS[a.badge] || 'var(--terracotta)'}">${esc(a.badge)}</span>` : ''}
          ${booked ? bookingRowHtml(ref) : ''}
          <div class="td-accom-name">${esc(a.name)}</div>
          ${a.area || a.type ? `<div class="td-accom-area">${esc([a.area, a.type].filter(Boolean).join(', '))}</div>` : ''}
          ${address ? `<div class="td-accom-address">${esc(address)} <a class="td-maps-link" href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(address)}" target="_blank" rel="noopener noreferrer">Map ${ICONS.openInNew}</a></div>` : ''}
          ${stay ? `<div class="td-accom-stay">${esc(stay)}</div>` : ''}
          ${a.note ? `<div class="td-activity-note"><span class="td-note-label">Your note</span> ${esc(to12h(String(a.note).slice(0, 300)))}</div>` : ''}
        </div>
        <div class="td-accom-price">${esc(a.priceRange)}</div>
        ${features.length > 0 ? `
          <ul class="td-accom-features">
            ${features.map(f => `<li>${esc(to12h(f))}</li>`).join('')}
          </ul>
        ` : ''}
        <div class="td-accom-links">
          ${_canBook ? bookingActionHtml({ kind: 'stay', index, booked, look: 'td-accom-link', icon: (booked ? EDIT_ICON : BOOK_ICON), words: booked ? 'Edit booking' : 'I booked this' }) : ''}
          ${links.map(l => `
            <a class="td-accom-link" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer" data-booking-click="${esc(l.label.toLowerCase())}" data-booking-kind="hotel">${l.icon} ${esc(l.label)}</a>
          `).join('')}
        </div>
      </div>
    `;
  };

  // Group by city when the itinerary spans multiple cities, so each city's stays
  // are shown under their own heading. Legacy/single-city data has no city field
  // (or one distinct value) and renders as a single flat grid.
  const cities = [...new Set(accom.map(a => (a.city || '').trim()).filter(Boolean))];
  if (cities.length > 1) {
    return cities.map(city => {
      const forCity = accom.filter(a => (a.city || '').trim() === city);
      return `
        <div class="td-accom-city-group">
          <h4 class="td-accom-city-heading">${esc(city)}</h4>
          <div class="td-accom-grid">${forCity.map(renderOption).join('')}</div>
        </div>
      `;
    }).join('');
  }

  return `<div class="td-accom-grid">${accom.map(renderOption).join('')}</div>`;
}

// Every writer of a tick says so, and a landing recounts (TICKS_EVENT, js/data/tick-store.js).
function announceTick(input, tripId, store, key) {
  input.dispatchEvent(new CustomEvent(TICKS_EVENT, { bubbles: true, detail: { tripId, store, key, checked: input.checked } }));
}

// The classic page's booking list: the same model as view mode's (reservationGroups, reservationEntry
// in trip-reservations.js) in classic markup, so the order, the travel group, the derived book-by dates
// and the tick keys match. bindChecklist binds the boxes.
const CHECK_CLOCK = '<svg class="td-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/></svg>';

function checklistItemHtml(entry, ctx, group) {
  const { key, done, label, note, day, due, url } = reservationEntry(entry, ctx);
  const chips = [
    day ? `<span class="td-check-chip"><span aria-hidden="true">${mdIcon(MD.calendarToday, 13)}</span>${esc(day)}</span>` : '',
    due ? `<span class="td-check-chip td-check-chip--${esc(due.state)}"><span aria-hidden="true">${CHECK_CLOCK}</span>${esc(due.label)}${due.state === 'overdue' ? ', overdue' : ''}</span>` : '',
  ].join('');
  const link = url ? `<a class="td-check-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${group.counted ? 'Book online' : 'Website'}<span class="td-check-vh">: ${esc(label)} (opens in a new tab)</span><span aria-hidden="true">${ICONS.openInNew}</span></a>` : '';
  const head = group.info
    ? `<span class="td-check-row"><span class="td-check-info" aria-hidden="true">${mdIcon(MD.info, 20)}</span><span class="td-check-label">${esc(label)}</span></span>`
    : `<label class="td-check-row"><input type="checkbox" class="td-check-box" data-check-key="${esc(key)}"${done ? ' checked' : ''}><span class="td-check-label">${esc(label)}</span></label>`;
  return `
    <li class="td-check-item${group.info ? ' td-check-item--info' : ''}${done && !group.info ? ' td-check-item--done' : ''}">
      ${head}
      ${note ? `<p class="td-check-note">${esc(note)}</p>` : ''}
      ${chips || link ? `<div class="td-check-foot"><span class="td-check-chips">${chips}</span>${link}</div>` : ''}
    </li>`;
}

function renderBookingChecklist(extras, tripId, startDate) {
  const shown = reservationGroups(extras?.bookingChecklist, { startDate });
  if (shown.length === 0) return '';
  const ctx = { stored: readTicks(tripId).checklist, startDate };
  return `
    <div class="td-section-card" data-section="checklist">
      <div class="td-section-header">
        <span class="td-section-icon">${mdIcon(MD.checklist, 20)}</span>
        <h3 class="td-section-title">Booking checklist</h3>
      </div>
      ${shown.map((g, i) => `
        <div class="td-checklist-group${g.info ? ' td-checklist-group--info' : g.counted ? '' : ' td-checklist-group--extra'}">
          <h4 class="td-checklist-group-label" id="td-checklist-g${i}">${esc(g.title)}${g.counted || g.info ? '' : '<span class="td-checklist-opt">Optional</span>'}</h4>
          <ul class="td-checklist-items" aria-labelledby="td-checklist-g${i}">
            ${g.entries.map((entry) => checklistItemHtml(entry, ctx, g)).join('')}
          </ul>
        </div>
      `).join('')}
    </div>
  `;
}

function bindChecklist(container, tripId) {
  const list = container.querySelector('.ui-res');
  syncReservationCounts(list);
  container.querySelectorAll('input[data-check-key]').forEach(cb => {
    cb.addEventListener('change', () => {
      const key = cb.dataset.checkKey;
      const stored = readTicks(tripId).checklist;
      // Store false explicitly so an old label-slug tick can't re-check it.
      stored[key] = cb.checked;
      localStorage.setItem(`checklist-${tripId}`, JSON.stringify(stored));
      cb.closest('.td-check-item')?.classList.toggle('td-check-item--done', cb.checked);
      cb.closest('.ui-res-item')?.classList.toggle('is-done', cb.checked);
      syncReservationCounts(list);
      announceTick(cb, tripId, 'checklist', key);
    });
  });
}

function renderTripQuickChecklist(extras, tripId) {
  const stored = readTicks(tripId).quick;
  const items = [];
  if (extras?.flights && !groundJourney(extras)) {
    items.push({ key: QUICK_KEYS.flights, label: 'Flights', icon: MD.flightTakeoff, target: 'flights' });
  } else if (groundJourney(extras)) {
    items.push({ key: QUICK_KEYS.transport, label: 'Transport', icon: MD.tram, target: 'transport' });
  }
  if (Array.isArray(extras?.accommodation) && extras.accommodation.length > 0) {
    items.push({ key: QUICK_KEYS.accommodation, label: 'Accommodation', icon: MD.hotel, target: 'accommodation' });
  }
  if (Array.isArray(extras?.bookingChecklist) && extras.bookingChecklist.length > 0) {
    items.push({ key: QUICK_KEYS.reservations, label: 'Reservations', icon: MD.ticket, target: 'checklist' });
  }
  if (items.length === 0) return '';
  const doneCount = items.filter(i => stored[i.key]).length;
  return `
    <div class="td-quick-checklist">
      <div class="td-quick-checklist-header">
        <span class="td-quick-checklist-title">Trip prep</span>
        <span class="td-quick-checklist-progress">${doneCount}/${items.length}</span>
      </div>
      <div class="td-quick-checklist-bar">
        <div class="td-quick-checklist-fill" style="width: ${items.length > 0 ? (doneCount / items.length * 100) : 0}%"></div>
      </div>
      <div class="td-quick-checklist-items">
        ${items.map(item => {
          const done = stored[item.key];
          return `
            <div class="td-quick-check ${done ? 'td-quick-check--done' : ''}" data-scroll-to="${item.target}">
              <div class="td-quick-check-icon ${done ? 'td-quick-check-icon--done' : ''}">${done ? mdIcon(MD.checkCircle, 20) : mdIcon(item.icon, 20)}</div>
              <span class="td-quick-check-label">${item.label}</span>
              ${_canBook ? bookingActionHtml({ kind: 'prep', target: item.target, words: item.target === 'checklist' ? 'Add a booking' : 'Add details' }) : ''}
              <input type="checkbox" class="td-check-box" data-quick-key="${item.key}" ${done ? 'checked' : ''} aria-label="${item.label} done">
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

function bindQuickChecklist(container, tripId) {
  const checklist = container.querySelector('.td-quick-checklist');
  container.querySelectorAll('.td-quick-check').forEach(row => {
    const checkbox = row.querySelector('input[type="checkbox"]');
    checkbox.addEventListener('change', () => {
      const key = checkbox.dataset.quickKey;
      const stored = readTicks(tripId).quick;
      if (checkbox.checked) stored[key] = true;
      else delete stored[key];
      localStorage.setItem(`trip-quick-${tripId}`, JSON.stringify(stored));
      row.classList.toggle('td-quick-check--done', checkbox.checked);
      const iconEl = row.querySelector('.td-quick-check-icon');
      iconEl.classList.toggle('td-quick-check-icon--done', checkbox.checked);
      if (checkbox.checked) iconEl.innerHTML = mdIcon(MD.checkCircle, 20);
      else iconEl.innerHTML = mdIcon(MD[{ [QUICK_KEYS.flights]: 'flightTakeoff', [QUICK_KEYS.transport]: 'tram', [QUICK_KEYS.accommodation]: 'hotel', [QUICK_KEYS.reservations]: 'ticket' }[key]] || 'place', 20);
      if (checklist) {
        const total = checklist.querySelectorAll('.td-quick-check').length;
        const done = checklist.querySelectorAll('.td-quick-check--done').length;
        const prog = checklist.querySelector('.td-quick-checklist-progress');
        const fill = checklist.querySelector('.td-quick-checklist-fill');
        if (prog) prog.textContent = `${done}/${total}`;
        if (fill) fill.style.width = `${total > 0 ? (done / total * 100) : 0}%`;
      }
      announceTick(checkbox, tripId, 'trip-quick', key);
    });
    row.addEventListener('click', (e) => {
      if (e.target !== checkbox) jumpToSection(container, row.dataset.scrollTo);
    });
  });
}

// The scroll spy must not open or mark days while a jump or a tap is moving the page.
function holdScrollSpy() {
  dayCardManualSwitch = true;
  setTimeout(() => { dayCardManualSwitch = false; }, 600);
}

// Which control opened a section card, so focus can go back to it when the card is closed again.
const sectionOpeners = new WeakMap();

// Opens a section card (or the booking checklist in Prep) and scrolls to it. A quick-checklist row,
// a data-section-jump control of a landing and open=<section> in the address all end here. `from` is
// the landing control that asked: focus moves to the card it opened.
function jumpToSection(container, target, from = null) {
  if (!SECTION_TARGETS.includes(target)) return;
  // The Prep tab carries its own entry rules: its Entry card scrolls to them, not to the plan's copy.
  const prepEntry = target === 'entry' && from?.closest('[data-panel="prep"]') ? container.querySelector('.ui-prep-entry:not([hidden])') : null;
  if (prepEntry) { scrollCardToTop(prepEntry); return; }
  holdScrollSpy();
  const tab = target === 'checklist' ? 'prep' : 'plan';
  if (!container.querySelector(`.td-tab--active[data-tab="${tab}"]`)) container.querySelector(`.td-tab[data-tab="${tab}"]`)?.click();
  setTimeout(() => {
    const section = container.querySelector(`[data-section="${target}"]`);
    if (!section) return;
    if (section.classList.contains('td-day-card')) {
      openDayCard(section.closest('.td-day-grid'), section);
    } else {
      section.classList.remove('td-section-card--collapsed');
    }
    setTimeout(() => {
      const header = section.querySelector('.td-day-card-header') || section;
      scrollCardToTop(section);
      if (!from) return;
      sectionOpeners.set(section, from);
      if (!header.hasAttribute('tabindex')) header.setAttribute('tabindex', '-1');
      header.focus({ preventScroll: true });
    }, 100);
  }, 50);
}

// Opens a day card and scrolls to it: a row of the classic sidebar, or a data-day-jump control. `from`
// is the landing control that asked: focus follows to the card's header, so it is not left off screen.
function jumpToDay(container, dayIndex, from = null) {
  const grid = container.querySelector('.td-day-grid');
  const card = /^\d+$/.test(dayIndex) ? grid?.querySelector(`.td-day-card[data-day-index="${dayIndex}"]`) : null;
  if (!card || !grid) return;
  if (!container.querySelector('.td-tab--active[data-tab="plan"]')) container.querySelector('.td-tab[data-tab="plan"]')?.click();
  holdScrollSpy();
  openDayCard(grid, card);
  updateSidebarActive(container, dayIndex);
  setTimeout(() => {
    scrollCardToTop(card);
    injectNowKnob(card);
    if (from) card.querySelector('.td-day-card-header')?.focus({ preventScroll: true });
  }, 100);
}

// Entry requirements (visas, arrival cards, travel authorisations) for every
// passport in the group, in the plan right after Flights / Transport and in the
// Prep tab. Loads after render: it needs the profile and per-passport data.
async function mountEntryCards(container, view) {
  const { trip } = view;
  const slots = [container.querySelector('[data-entry-slot]'), container.querySelector('#td-visa-slot')].filter(Boolean);
  if (!slots.length) return;
  let profile = null;
  try {
    const { fetchProfile } = await import('../data/profile-repository.js');
    ({ data: profile } = await fetchProfile());
  } catch (e) {
    logger.warn('data', 'Profile unavailable for entry requirements', { error: e?.message });
  }
  const own = profile?.nationality ? [profile.nationality] : [];
  let passports = Array.isArray(trip.wizard_state?.passports) && trip.wizard_state.passports.length
    ? trip.wizard_state.passports : own;
  let cards = [];
  const savePassports = async (next) => {
    const { updateTripPassports } = await import('../data/trip-repository.js');
    const { data, error } = await updateTripPassports(trip.id, trip.wizard_state, next);
    if (error) { showToast("Couldn't save passports. Try again.", 'error'); return; }
    passports = data;
    trip.wizard_state = { ...(trip.wizard_state || {}), passports: data };
    // The traveller's own passport, if the profile has none yet.
    if (!profile?.nationality && data[0]) {
      profile = { ...(profile || {}), nationality: data[0] };
      // The saved summary takes it too, so the other plans stop asking for a passport in this session.
      import('../data/profile-repository.js').then(({ updateProfile }) => updateProfile({ nationality: data[0] }))
        .then((result) => { if (!result?.error) mergeProfileSummary({ nationality: data[0] }); }).catch(() => {});
    }
    cards.forEach(c => c?.refresh());
  };
  cards = await Promise.all(slots.map(slot => mountEntryCard(slot, {
    trip, homeFlag: profile?.home_flag, getPassports: () => passports, savePassports, haveTick: Boolean(view.landing),
    onPlan: (plan, reason) => { view.entry = { plan, reason }; landingChanged(view, 'entry'); },
    onEmpty: () => {
      const card = slot.closest('.td-day-card--section, .ui-prep-entry');
      if (card) card.hidden = true; else slot.hidden = true;
      container.querySelector('[data-sidebar-section="entry"]')?.remove();
    },
  })));
}

function bindCollapsibleSections(container) {
  container.querySelectorAll('[data-toggle-section]').forEach(header => {
    header.addEventListener('click', () => {
      const card = header.closest('.td-section-card');
      card.classList.toggle('td-section-card--collapsed');
    });
  });
}

function calendarIcon(dayNum) {
  return `<div class="td-day-num"><svg class="td-cal-svg" width="44" height="44" viewBox="0 0 44 44" fill="none"><rect x="4" y="8" width="36" height="32" rx="6" stroke="currentColor" stroke-width="1.5" fill="currentColor" opacity=".08"/><rect x="4" y="8" width="36" height="32" rx="6" stroke="currentColor" stroke-width="1.5" fill="none"/><line x1="4" y1="16" x2="40" y2="16" stroke="currentColor" stroke-width="1.5"/><rect x="13" y="3" width="2" height="8" rx="1" fill="currentColor"/><rect x="29" y="3" width="2" height="8" rx="1" fill="currentColor"/></svg><span class="td-cal-num">${dayNum}</span></div>`;
}

const SECTION_ICONS = {
  flights: mdIcon(MD.flightTakeoff, 28),
  transport: mdIcon(MD.tram, 28),
  accommodation: mdIcon(MD.hotel, 28)
};

// Entry stagger for the wallet cards: short and capped so the last card is in
// place quickly, and skipped entirely on a refresh.
function cardAnimStyle(n, animate) {
  return animate ? `animation-delay: ${Math.min(Math.max(n, 0), 5) * 40}ms` : 'animation: none';
}

function buildSectionCards(extras, totalCards, trip, animate = true, inView = false) {
  const cards = [];
  let i = 0;
  // Ground or sea journeys (including older trips whose bus legs were stored
  // as flights) get the Transport card, never the flight card.
  const ground = groundJourney(extras);
  if (extras?.flights && !ground) {
    i++;
    cards.push(`
      <div class="td-day-card td-day-card--section" data-section="flights" style="--i: ${i}; --total: ${totalCards}; ${cardAnimStyle(i - 1, animate)}">
        <div class="td-day-card-header">
          <div class="td-day-num td-day-num--section td-day-num--flights">${SECTION_ICONS.flights}</div>
          <div class="td-day-info">
            <h3 class="td-day-card-title">Flights</h3>
          </div>
          <span class="td-day-chevron">›</span>
        </div>
        <div class="td-day-card-body">
          ${renderFlightContent(extras, trip)}
        </div>
      </div>
    `);
  } else if (ground) {
    i++;
    const modeIcon = journeyIcon(journeyMode(ground), 28);
    cards.push(`
      <div class="td-day-card td-day-card--section" data-section="transport" style="--i: ${i}; --total: ${totalCards}; ${cardAnimStyle(i - 1, animate)}">
        <div class="td-day-card-header">
          <div class="td-day-num td-day-num--section td-day-num--transport">${modeIcon}</div>
          <div class="td-day-info">
            <h3 class="td-day-card-title">Transport</h3>
          </div>
          <span class="td-day-chevron">›</span>
        </div>
        <div class="td-day-card-body">
          ${transportJourneyHtml(ground, _canBook ? Object.fromEntries(['outbound', 'inbound'].map(way => {
            const done = isBookedLeg(extras?.transport?.[way]);
            return [way, bookingActionHtml({ kind: 'ground', way, booked: done, look: 'td-flight-book', icon: (done ? EDIT_ICON : BOOK_ICON), words: done ? 'Edit booking' : 'I booked this' })];
          })) : {})}
        </div>
      </div>
    `);
  }
  if (hasEntryCard(trip)) {
    i++;
    cards.push(`
      <div class="td-day-card td-day-card--section" data-section="entry" style="--i: ${i}; --total: ${totalCards}; ${cardAnimStyle(i - 1, animate)}">
        <div class="td-day-card-header">
          <div class="td-day-num td-day-num--section td-day-num--entry">${ENTRY_ICON}</div>
          <div class="td-day-info">
            <h3 class="td-day-card-title">Entry requirements</h3>
          </div>
          <span class="td-day-chevron">›</span>
        </div>
        <div class="td-day-card-body">
          <div data-entry-slot></div>
        </div>
      </div>
    `);
  }
  if (Array.isArray(extras?.accommodation) && extras.accommodation.length > 0) {
    i++;
    cards.push(`
      <div class="td-day-card td-day-card--section" data-section="accommodation" style="--i: ${i}; --total: ${totalCards}; ${cardAnimStyle(i - 1, animate)}">
        <div class="td-day-card-header">
          <div class="td-day-num td-day-num--section td-day-num--accommodation">${SECTION_ICONS.accommodation}</div>
          <div class="td-day-info">
            <h3 class="td-day-card-title">${inView ? 'Where to stay' : 'Where to Stay'}</h3>
          </div>
          <span class="td-day-chevron">›</span>
        </div>
        <div class="td-day-card-body">
          ${renderAccommodationContent(extras, trip)}
        </div>
      </div>
    `);
  }
  return cards.join('');
}

function renderSidebar(trip, days, sym, totalCost, tripCode = tripCurrencyCode(trip)) {
  const extras = trip.extras;
  const sectionItems = [];

  const ground = groundJourney(extras);
  if (extras?.flights && !ground) {
    sectionItems.push(`<div class="td-sidebar-item td-sidebar-item--section" data-sidebar-section="flights">
      <span class="td-sidebar-item-icon td-sidebar-item-icon--flights">${mdIcon(MD.flightTakeoff, 16)}</span>
      <span class="td-sidebar-item-label">Flights</span>
    </div>`);
  } else if (ground) {
    sectionItems.push(`<div class="td-sidebar-item td-sidebar-item--section" data-sidebar-section="transport">
      <span class="td-sidebar-item-icon">${journeyIcon(journeyMode(ground), 16)}</span>
      <span class="td-sidebar-item-label">Transport</span>
    </div>`);
  }

  if (hasEntryCard(trip)) {
    sectionItems.push(`<div class="td-sidebar-item td-sidebar-item--section" data-sidebar-section="entry">
      <span class="td-sidebar-item-icon td-sidebar-item-icon--entry">${ENTRY_ICON}</span>
      <span class="td-sidebar-item-label">Entry requirements</span>
    </div>`);
  }
  if (Array.isArray(extras?.accommodation) && extras.accommodation.length > 0) {
    sectionItems.push(`<div class="td-sidebar-item td-sidebar-item--section" data-sidebar-section="accommodation">
      <span class="td-sidebar-item-icon td-sidebar-item-icon--accommodation">${mdIcon(MD.hotel, 16)}</span>
      <span class="td-sidebar-item-label">Where to Stay</span>
    </div>`);
  }

  const dayItems = days.map((d, i) => {
    const acts = d.activities || [];
    const dayCost = sumCosts(acts, tripCode).total;
    return `<div class="td-sidebar-item td-sidebar-item--day" data-sidebar-day="${i}">
      <span class="td-sidebar-item-num">${esc(d.day_number)}</span>
      <div class="td-sidebar-item-info">
        <div class="td-sidebar-item-title">${esc(d.title || `Day ${d.day_number}`)}</div>
        <div class="td-sidebar-item-meta">${acts.length} activities</div>
      </div>
      <span class="td-sidebar-item-cost">${formatCost(dayCost, sym)}</span>
    </div>`;
  }).join('');

  return `
    <aside class="td-sidebar">
      <div class="td-sidebar-inner">
        <nav class="td-sidebar-nav">
          <div class="td-sidebar-label">Itinerary</div>
          ${sectionItems.join('')}
          ${dayItems}
        </nav>
        ${totalCost > 0 ? `
          <div class="td-sidebar-total">
            <span class="td-sidebar-total-label">Trip Total</span>
            <span class="td-sidebar-total-amount">${formatCost(totalCost, sym)}</span>
          </div>
        ` : ''}
      </div>
    </aside>
  `;
}

// SVG donut showing spent (activity total) against the planned budget
// (budget_daily x travelers x days). Degrades to just the total when no budget.
// Per-day burn-rate mini bar chart, bars colored by the 7-day sequence.
function renderBurnChart(dayRows, sym) {
  const max = Math.max(1, ...dayRows.map(r => r.cost));
  const avg = dayRows.length ? dayRows.reduce((s, r) => s + r.cost, 0) / dayRows.length : 0;
  const dayVars = ['--day-1', '--day-2', '--day-3', '--day-4', '--day-5', '--day-6', '--day-7'];
  return `
    <div class="td-burn">
      <div class="td-burn-head">
        <span class="td-burn-title">Daily burn rate</span>
        <span class="td-burn-avg">${formatCost(Math.round(avg), sym)}/day avg</span>
      </div>
      <div class="td-burn-bars">
        ${dayRows.map((r, i) => {
          const h = Math.round((r.cost / max) * 100);
          const color = `var(${dayVars[i % 7]})`;
          return `<div class="td-burn-bar-wrap" title="Day ${r.dayNumber}: ${formatCost(r.cost, sym)}">
            <div class="td-burn-bar" style="height:${Math.max(h, 3)}%; background:${color}"></div>
            <span class="td-burn-bar-label">${r.dayNumber}</span>
          </div>`;
        }).join('')}
      </div>
    </div>`;
}

function renderSpendingTab(trip, days, sym, totalCost, dayCount, totalActivities, excludedCosts = 0, cost = null) {
  const fig = cost ? spendingFigures(cost) : null; // a landing: home currency first, "about", per person (js/lib/money.js)
  const ws = trip.wizard_state;
  const wsDest = ws?.multiCity ? ws?.destinations?.[0] : ws?.destination;
  const destCode = tripCurrencyCode(trip);
  const home = getHomeCurrency();
  const homeCode = home?.code || '';
  const homeSym = home?.symbol || '';
  const symHtml = esc(sym);
  const homeSymHtml = esc(homeSym);
  const showConversion = homeCode && homeCode !== destCode && canConvert(destCode) && canConvert(homeCode);
  const homeTotal = showConversion ? convert(totalCost, destCode, homeCode) : 0;
  const destName = wsDest?.name || trip.title || '';

  // Build a readable exchange-rate line. When the destination currency is much
  // weaker (e.g. IDR vs SGD) a "1 IDR = 0.000 SGD" rate is useless, so we flip it
  // to "1 SGD = 11,600 IDR". We always show the direction whose multiplier is >= 1.
  let exchangeLine = '';
  let refAmounts = [50, 100, 200, 500];
  let homePerDest = 0;
  if (showConversion) {
    // convert() rounds to an integer, so compute the rate from a large base to
    // keep the true (unrounded) ratio for both display and magnitude logic.
    homePerDest = convert(1_000_000, destCode, homeCode) / 1_000_000; // 1 dest unit in home
    const destPerHome = convert(1_000_000, homeCode, destCode) / 1_000_000; // 1 home unit in dest
    const fmtRate = (n) => n >= 1000 ? formatNumber(Math.round(n)) : (n >= 1 ? n.toFixed(2) : n.toFixed(4));
    if (homePerDest >= 1) {
      exchangeLine = `1 ${destCode} = ${homeSym}${fmtRate(homePerDest)} ${homeCode}`;
    } else {
      exchangeLine = `1 ${homeCode} = ${sym}${fmtRate(destPerHome)} ${destCode}`;
    }
    // exchangeLine is plain text; it is escaped where it is rendered.
    // Scale the reference amounts to the destination currency's magnitude so the
    // converted figures are not all rounded to zero.
    if (homePerDest > 0 && homePerDest < 0.02) refAmounts = [10000, 50000, 100000, 500000];
    else if (homePerDest < 0.2) refAmounts = [1000, 5000, 10000, 50000];
    else if (homePerDest < 2) refAmounts = [100, 500, 1000, 2000];
    else refAmounts = [10, 20, 50, 100];
  }

  const dayRows = days.map(d => {
    const acts = d.activities || [];
    const dayCost = sumCosts(acts, destCode).total;
    return { dayNumber: d.day_number, title: d.title, actCount: acts.length, cost: dayCost };
  });

  const categories = {};
  for (const d of days) {
    for (const a of d.activities || []) {
      const cat = a.category || 'other';
      if (!categories[cat]) categories[cat] = 0;
      categories[cat] += costInTripCurrency(a, destCode) || 0;
    }
  }
  const sortedCats = Object.entries(categories).sort((a, b) => b[1] - a[1]);

  // Planned budget target for the ring: daily budget x travelers x days.
  const travelers = trip.travelers || trip.wizard_state?.travelers || 1;
  const plannedBudget = (trip.budget_daily || 0) * travelers * (dayCount || days.length || 0);
  const ringHomeLine = showConversion ? `≈ ${homeSymHtml}${formatNumber(homeTotal)} ${esc(homeCode)}` : '';
  const excludedNote = excludedCosts > 0
    ? `<p class="td-spending-note">${excludedCosts} ${excludedCosts === 1 ? 'cost is' : 'costs are'} in another currency we can't convert, so ${excludedCosts === 1 ? "it isn't" : "they aren't"} included in these totals.</p>`
    : '';

  return `
    ${totalCost > 0 ? `
      <div class="td-budget-hero">
        ${budgetRingHtml(fig?.ring ?? { spent: totalCost, budget: plannedBudget, spentHtml: formatCost(totalCost, sym), budgetHtml: formatCost(plannedBudget, sym), homeHtml: ringHomeLine })}
        ${dayRows.length > 0 ? renderBurnChart(dayRows, sym) : ''}
      </div>
    ` : ''}
    ${totalCost > 0 ? `
      <div class="td-total">
        <div class="td-total-label">${fig ? 'Estimated trip total' : 'Estimated Trip Total'}</div>
        <div class="td-total-amount">${fig ? esc(fig.lead) : formatCost(totalCost, sym)}</div>
        <div class="td-total-sub">${fig ? `${esc(fig.basis)}. ` : ''}${dayCount} days, ${totalActivities} activities</div>
        ${excludedNote}
        ${showConversion ? `
          <div class="td-total-home">${fig ? esc(fig.other) : `≈ ${homeSymHtml}${formatNumber(homeTotal)} ${esc(homeCode)}`}</div>
          <div class="td-exchange">
            <div class="td-exchange-label">${mdIcon(MD.info, 14)} Exchange Rate</div>
            <div class="td-exchange-hero">
              <span class="td-exchange-value">${esc(exchangeLine)}</span>
            </div>
            <div class="td-exchange-grid">
              ${refAmounts.map(a => {
                // Use the unrounded rate so small amounts in a weak currency do
                // not all collapse to zero (convert() rounds to an integer).
                const converted = a * homePerDest;
                const shown = converted >= 100 ? formatNumber(Math.round(converted))
                  : converted >= 1 ? converted.toFixed(2)
                  : converted.toFixed(3);
                return `
                <div class="td-exchange-tile">
                  <span class="td-exchange-tile-from">${symHtml}${formatNumber(a)}</span>
                  <span class="td-exchange-tile-to">${homeSymHtml}${shown}</span>
                </div>
              `; }).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    ` : ''}
    ${dayRows.length > 0 ? `
      <div class="td-spending-breakdown">
        <h3 class="td-spending-title">${mdIcon(MD.calendarToday, 18)} Day-by-Day Spending</h3>
        <div class="td-spending-table">
          ${dayRows.map(r => `
            <div class="td-spending-row">
              <span class="td-spending-day">Day ${esc(r.dayNumber)}</span>
              <span class="td-spending-day-title">${esc(r.title || 'Day ' + r.dayNumber)}</span>
              <span class="td-spending-acts">${r.actCount} activities</span>
              <span class="td-spending-cost">${formatCost(r.cost, sym)}</span>
            </div>
          `).join('')}
        </div>
      </div>
    ` : ''}
    ${sortedCats.length > 0 ? `
      <div class="td-spending-categories">
        <h3 class="td-spending-title">${mdIcon(MD.restaurant, 18)} By Category</h3>
        <div class="td-spending-cat-grid">
          ${sortedCats.map(([cat, amount]) => {
            const pct = totalCost > 0 ? Math.round(amount / totalCost * 100) : 0;
            return `
              <div class="td-spending-cat">
                <div class="td-spending-cat-top">
                  <span class="td-spending-cat-icon">${catIcon(cat)}</span>
                  <span class="td-spending-cat-name">${esc(titleCase(cat))}</span>
                  <span class="td-spending-cat-pct">${pct}%</span>
                </div>
                <div class="td-spending-cat-bar">
                  <div class="td-spending-cat-fill" style="width: ${pct}%"></div>
                </div>
                <span class="td-spending-cat-amount">${formatCost(amount, sym)}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    ` : ''}
    <div class="td-savings-section">
      <h3 class="td-spending-title">${mdIcon(MD.ticket, 18)} Potential Savings</h3>
      <div class="td-savings-tips">
        ${(trip.extras?.savingsTips?.length > 0
          ? trip.extras.savingsTips.map(tip => `
            <div class="td-savings-tip">
              <span class="td-savings-tip-icon">${esc(tip.icon || '💡')}</span>
              <div class="td-savings-tip-content">
                <div class="td-savings-tip-title">${esc(tip.title)}</div>
                <div class="td-savings-tip-desc">${esc(tip.description)}</div>
                ${tip.estimatedSaving ? `<div class="td-savings-tip-save">Save ~${esc(tip.estimatedSaving)}</div>` : ''}
              </div>
            </div>
          `).join('')
          : `
            <div class="td-savings-tip">
              <span class="td-savings-tip-icon">🎫</span>
              <div class="td-savings-tip-content">
                <div class="td-savings-tip-title">Tourist City Pass</div>
                <div class="td-savings-tip-desc">Check if ${esc(destName)} offers a tourist pass covering public transport and major attractions at a bundled discount.</div>
              </div>
            </div>
            <div class="td-savings-tip">
              <span class="td-savings-tip-icon">🚇</span>
              <div class="td-savings-tip-content">
                <div class="td-savings-tip-title">Multi-Day Transport Pass</div>
                <div class="td-savings-tip-desc">A ${dayCount}-day transit pass is often cheaper than buying individual tickets daily.</div>
              </div>
            </div>
            <div class="td-savings-tip">
              <span class="td-savings-tip-icon">🏛️</span>
              <div class="td-savings-tip-content">
                <div class="td-savings-tip-title">Free Admission Days</div>
                <div class="td-savings-tip-desc">Many museums and galleries offer free or reduced entry on certain days or hours.</div>
              </div>
            </div>
            <div class="td-savings-tip">
              <span class="td-savings-tip-icon">🍽️</span>
              <div class="td-savings-tip-content">
                <div class="td-savings-tip-title">Lunch Set Menus</div>
                <div class="td-savings-tip-desc">Restaurants often serve the same quality at lower lunch prices. Enjoy your main meal midday.</div>
              </div>
            </div>
          `
        )}
      </div>
    </div>
    ${souvenirsHtml(trip, sym)}
  `;
}

function updateSidebarActive(container, dayIndex) {
  if (markActiveDay(container, dayIndex)) return; // a landing marks its own day rows and never scrolls
  const sidebar = container.querySelector('.td-sidebar');
  if (!sidebar) return;
  sidebar.querySelectorAll('.td-sidebar-item--active').forEach(el => el.classList.remove('td-sidebar-item--active'));
  const item = sidebar.querySelector(`[data-sidebar-day="${dayIndex}"]`);
  if (item) {
    item.classList.add('td-sidebar-item--active');
    item.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() });
  }
}

function bindSidebar(container) {
  const sidebar = container.querySelector('.td-sidebar');
  if (!sidebar) return;

  sidebar.querySelectorAll('[data-sidebar-day]').forEach(item => {
    item.addEventListener('click', () => jumpToDay(container, item.dataset.sidebarDay));
  });

  sidebar.querySelectorAll('[data-sidebar-section]').forEach(item => {
    item.addEventListener('click', () => {
      const sectionName = item.dataset.sidebarSection;
      const section = container.querySelector(`[data-section="${sectionName}"]`);
      if (!section) return;

      holdScrollSpy();
      openDayCard(section.closest('.td-day-grid'), section);

      setTimeout(() => {
        scrollCardToTop(section);
      }, 100);
    });
  });
}

// Moved to lib so small modules (the generation popup) need not pull in the
// trip page; re-exported here for existing importers.
export { bindModalA11y } from '../lib/modal-a11y.js';

// Friendly copy for share/collaborator failures (never the raw backend text).
function shareErrorText(action) {
  return `Couldn't ${action}. Check your connection and try again.`;
}

async function copyText(text, input) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch { /* fall through to the selection-based copy */ }
  try {
    input.focus();
    input.select();
    return document.execCommand?.('copy') === true;
  } catch {
    return false;
  }
}

/**
 * Share dialog. Nothing is published until the user taps "Create share link",
 * and an active link can be withdrawn with "Stop sharing".
 */
async function showShareModal(trip, opener = document.activeElement) {
  const existing = document.querySelector('.td-share-overlay');
  existing?._dispose?.();
  existing?.remove();

  const ws = trip.wizard_state;
  const dest = ws?.multiCity ? ws?.destinations?.[0] : ws?.destination;
  const tripLabel = dest?.name || trip.title || 'My Trip';

  const overlay = document.createElement('div');
  overlay.className = 'td-share-overlay';
  overlay.innerHTML = `
    <div class="td-share-modal" role="dialog" aria-modal="true" aria-labelledby="td-share-title">
      <div class="td-share-header">
        <h3 class="td-share-title" id="td-share-title">Share Itinerary</h3>
        <button type="button" class="td-share-close" aria-label="Close">&times;</button>
      </div>
      <div class="td-share-body">
        <div class="td-share-link-section" aria-live="polite">
          <p class="td-share-status">Checking sharing...</p>
        </div>

        <div class="td-share-divider"><span>co-editing</span></div>
        <label class="td-share-label" for="td-collab-email">Invite a collaborator (they sign in with this email and can edit this trip with you)</label>
        <div class="td-share-link-row">
          <input type="email" class="td-collab-email" id="td-collab-email" placeholder="family@example.com" autocomplete="email">
          <button type="button" class="td-collab-add">Add</button>
        </div>
        <div class="td-collab-list" aria-live="polite"></div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('td-share-overlay--open'));

  let release = () => {};
  let unregisterLeave = () => {};
  overlay._dispose = () => { release(); release = () => {}; unregisterLeave(); };
  const close = () => {
    overlay._dispose();
    overlay.classList.remove('td-share-overlay--open');
    setTimeout(() => overlay.remove(), 200);
  };
  release = bindModalA11y(overlay.querySelector('.td-share-modal'), { onClose: close, returnFocus: opener });
  // Leaving the trip (Back) closes the dialog instead of leaving it over the next page.
  unregisterLeave = onRouteLeave(close);
  overlay.querySelector('.td-share-close').addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

  const section = overlay.querySelector('.td-share-link-section');
  let share = null;
  let repo;
  try {
    repo = await import('../data/share-repository.js');
  } catch (err) {
    logger.error('share', 'Share module failed to load', { error: err?.message });
    section.innerHTML = `<p class="td-share-status td-share-status--error">${esc(shareErrorText('load sharing'))}</p>`;
  }

  const renderPrivate = () => {
    section.innerHTML = `
      <p class="td-share-status">This trip is private. A share link lets anyone who has it view the itinerary for ${repo.SHARE_LINK_DAYS} days (booking references aren't shown).</p>
      <button type="button" class="btn btn--primary btn--pill td-share-create">Create share link</button>`;
  };

  // The old link stopped working on its date: say so and offer a new one, which has a new address.
  const renderExpired = (status) => {
    section.innerHTML = `
      <p class="td-share-status">${esc(status.text)} It no longer opens the trip. A new link works for ${repo.SHARE_LINK_DAYS} days.</p>
      <button type="button" class="btn btn--primary btn--pill td-share-create" data-label="Create a new link">Create a new link</button>`;
  };

  const renderShared = () => {
    const status = repo.shareLinkStatus(share);
    if (status.expired) { renderExpired(status); return; }
    const shareUrl = `${location.origin}${location.pathname}#/shared/${encodeURIComponent(share.share_token)}`;
    section.innerHTML = `
      <label class="td-share-label" for="td-share-url">Share link</label>
      <div class="td-share-link-row">
        <input type="text" class="td-share-url" id="td-share-url" value="${esc(shareUrl)}" readonly>
        <button type="button" class="td-share-copy">Copy</button>
      </div>
      ${status.text ? `<p class="td-share-status td-share-expiry">${esc(status.text)}</p>` : ''}
      <p class="td-share-hint" role="status"></p>
      <button type="button" class="td-share-stop">Stop sharing</button>
      <div class="td-share-divider"><span>or send via email</span></div>
      <label class="td-share-label" for="td-share-email">Recipient email</label>
      <input type="email" class="td-share-email" id="td-share-email" placeholder="friend@example.com" autocomplete="email">
      <button type="button" class="td-share-send btn btn--primary btn--pill">Send Invite</button>`;
    section.dataset.url = shareUrl;
  };

  const renderLoadError = () => {
    section.innerHTML = `
      <p class="td-share-status td-share-status--error">${esc(shareErrorText('check sharing'))}</p>
      <button type="button" class="btn btn--ghost btn--pill td-share-retry">Try again</button>`;
  };

  const loadShare = async () => {
    section.innerHTML = '<p class="td-share-status">Checking sharing...</p>';
    const { data, error } = await repo.getShareForTrip(trip.id);
    if (!overlay.isConnected) return;
    if (error) { logger.warn('share', 'Share lookup failed', { tripId: trip.id, error }); renderLoadError(); return; }
    share = data || null;
    if (share) renderShared(); else renderPrivate();
  };

  section.addEventListener('click', async (e) => {
    const btn = e.target.closest('button');
    if (!btn || !repo) return;

    if (btn.classList.contains('td-share-retry')) { loadShare(); return; }

    if (btn.classList.contains('td-share-create')) {
      btn.disabled = true;
      btn.textContent = 'Creating link';
      const { data, error } = await repo.createShareLink(trip.id);
      if (!overlay.isConnected) return;
      if (error || !data?.share_token) {
        logger.error('share', 'Share creation failed from trip detail', { error });
        showToast(shareErrorText('create a share link'), 'error');
        btn.disabled = false;
        btn.textContent = btn.dataset.label || 'Create share link';
        return;
      }
      share = data;
      renderShared();
      section.querySelector('.td-share-copy')?.focus();
      return;
    }

    if (btn.classList.contains('td-share-copy')) {
      const input = section.querySelector('.td-share-url');
      const hint = section.querySelector('.td-share-hint');
      const ok = await copyText(section.dataset.url || input.value, input);
      if (ok) {
        btn.textContent = 'Copied';
        if (hint) hint.textContent = '';
        setTimeout(() => { if (btn.isConnected) btn.textContent = 'Copy'; }, 2000);
      } else {
        input.focus();
        input.select();
        if (hint) hint.textContent = 'Copying is blocked here. The link is selected: press and hold it to copy.';
      }
      return;
    }

    if (btn.classList.contains('td-share-stop')) {
      if (!confirm('Stop sharing? The current link will stop working for everyone who has it.')) return;
      btn.disabled = true;
      btn.textContent = 'Stopping...';
      const { error } = await repo.deleteShareLink(share.id);
      if (!overlay.isConnected) return;
      if (error) {
        logger.error('share', 'Stop sharing failed', { tripId: trip.id, error });
        showToast(shareErrorText('stop sharing'), 'error');
        btn.disabled = false;
        btn.textContent = 'Stop sharing';
        return;
      }
      showToast('Sharing stopped. The old link no longer works.', 'success');
      // Re-check: older duplicate links for this trip would still be live.
      await loadShare();
      return;
    }

    if (btn.classList.contains('td-share-send')) {
      const emailEl = section.querySelector('.td-share-email');
      const email = emailEl.value.trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { emailEl.focus(); return; }
      const shareUrl = section.dataset.url;
      const subject = encodeURIComponent(`Check out my ${tripLabel} itinerary`);
      const body = encodeURIComponent(`Hey! I planned a trip to ${tripLabel} and wanted to share the itinerary with you:\n\n${shareUrl}\n\nPowered by Trippy`);
      window.open(`mailto:${encodeURIComponent(email)}?subject=${subject}&body=${body}`, '_self');
      close();
    }
  });

  if (repo) loadShare();

  // Collaborators (co-editing)
  let collabRepo;
  try {
    collabRepo = await import('../data/collab-repository.js');
  } catch (err) {
    logger.error('share', 'Collaborator module failed to load', { error: err?.message });
    return;
  }
  const { listCollaborators, inviteCollaborator, removeCollaborator } = collabRepo;
  const listEl = overlay.querySelector('.td-collab-list');
  const refreshCollabs = async () => {
    const { data: collabs, error } = await listCollaborators(trip.id);
    if (!overlay.isConnected) return;
    if (error) {
      logger.warn('share', 'Collaborator list failed', { tripId: trip.id, error });
      listEl.innerHTML = `<div class="td-collab-empty">${esc(shareErrorText('load collaborators'))}</div>`;
      return;
    }
    listEl.innerHTML = collabs.length
      ? collabs.map(c => `
          <div class="td-collab-row">
            <span class="td-collab-mail">${esc(c.invited_email)}</span>
            <span class="td-collab-role">${esc(c.role)}${c.user_id ? '' : ', not joined yet'}</span>
            <button type="button" class="td-collab-remove" data-collab-id="${esc(c.id)}" data-collab-email="${esc(c.invited_email)}" aria-label="Remove ${esc(c.invited_email)}">×</button>
          </div>`).join('')
      : '<div class="td-collab-empty">No collaborators yet.</div>';
  };
  refreshCollabs();
  overlay.querySelector('.td-collab-add').addEventListener('click', async (e) => {
    const addBtn = e.currentTarget;
    const emailEl = overlay.querySelector('.td-collab-email');
    const email = emailEl.value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { emailEl.focus(); return; }
    addBtn.disabled = true;
    const { error } = await inviteCollaborator(trip.id, email);
    addBtn.disabled = false;
    if (error) {
      logger.warn('share', 'Collaborator invite failed', { tripId: trip.id, error });
      showToast(/duplicate/i.test(error) ? 'Already invited' : shareErrorText('send the invite'), 'error');
      return;
    }
    emailEl.value = '';
    showToast(`${email} can now edit this trip`);
    refreshCollabs();
  });
  listEl.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-collab-id]');
    if (!btn) return;
    if (!confirm(`Remove ${btn.dataset.collabEmail || 'this collaborator'}? They will lose access to this trip.`)) return;
    btn.disabled = true;
    const { error } = await removeCollaborator(btn.dataset.collabId);
    if (error) {
      logger.warn('share', 'Collaborator removal failed', { tripId: trip.id, error });
      showToast(shareErrorText('remove the collaborator'), 'error');
      btn.disabled = false;
      return;
    }
    refreshCollabs();
  });
}

// Generating / failed / empty trips get an explanation instead of a blank plan.
// Only the owner can restart planning (the status update is owner-only).
function renderStatusCard(trip) {
  return statusCardHtml(trip, { canRetry: Boolean(trip.user_id) && trip.user_id === getUser()?.id });
}

// Watch a generating trip: refresh when the new itinerary lands, switch to the
// failed card if it doesn't. Retry restarts generation from the failed card.
function bindTripStatus(view) {
  const { trip, wrap } = view;
  const slot = wrap.querySelector('.td-status-slot');
  const watch = () => {
    import('../services/generation-manager.js').then(({ onGenerationUpdate, resumeStaleGenerations }) => {
      if (_view !== view) return;
      resumeStaleGenerations([trip]).catch(err => logger.warn('generation', 'Resume watch failed', { tripId: trip.id, error: err?.message }));
      const off = onGenerationUpdate((id, status) => {
        if (id !== trip.id || !status || _view !== view) return;
        if (status.status === 'done') refreshTripInPlace();
        else if (status.status === 'failed') {
          trip.status = 'failed';
          if (slot) slot.innerHTML = renderStatusCard(trip);
          landingChanged(view, 'failed');
        }
      });
      view.cleanups.push(off);
    }).catch(err => logger.warn('generation', 'Generation watch unavailable', { tripId: trip.id, error: err?.message }));
  };
  if (trip.status === 'generating') watch();

  slot?.addEventListener('click', async (e) => {
    if (e.target.closest('[data-action="regenerate-empty"]')) {
      const { showEditModal } = await import('./trip-edit.js');
      showEditModal(trip);
      return;
    }
    const retry = e.target.closest('[data-action="retry-generation"]');
    if (!retry) return;
    retry.disabled = true;
    retry.textContent = 'Starting...';
    try {
      const { updateTripStatus } = await import('../data/trip-repository.js');
      const { startGeneration } = await import('../services/generation-manager.js');
      // Returns { error } rather than throwing; never show a status that wasn't saved.
      const { error } = await updateTripStatus(trip.id, 'generating');
      if (_view !== view) return;
      if (error) throw new Error(error);
      trip.status = 'generating';
      if (slot) slot.innerHTML = renderStatusCard(trip);
      landingChanged(view, 'status');
      watch();
      startGeneration(trip.id, trip.wizard_state);
    } catch (err) {
      logger.error('generation', 'Retry from trip page failed', { tripId: trip.id, error: err?.message });
      showToast("Couldn't restart planning. Try again.", 'error');
      retry.disabled = false;
      retry.textContent = 'Try again';
    }
  }, { signal: view.controller.signal });
}

// ===== Actions =====
// Named functions that read the live view, behind one delegated listener on .td-wrap (see
// renderDayPicker). An action therefore works from every control that names it: the classic icon
// buttons, a landing's bar, and the items of its More menu, whose <dialog> stays inside the wrap.

function openShare(view, el) {
  showShareModal(view.trip, menuTriggerFor(view.wrap, el));
}

function openReader(view) {
  navigate(`/trip/${view.tripId}/read`);
}

// The plan as JSON for another AI or app: shared as a file where the device can (a phone's share
// sheet reaches the AI apps), else downloaded.
async function exportJson(view) {
  try {
    const { tripExportJson, exportFileName } = await import('../lib/trip-export.js');
    const json = JSON.stringify(tripExportJson(view.trip), null, 2);
    const file = new File([json], exportFileName(view.trip), { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: view.trip.title }); return; } catch (err) { if (err?.name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(file);
    const a = Object.assign(document.createElement('a'), { href: url, download: file.name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    showToast('JSON exported');
  } catch (err) {
    showToast('JSON export failed', 'error'); logger.error('data', 'JSON export failed', { error: err.message, stack: err.stack });
  }
}

function exportPdf(view) {
  return pdfProgress(view, async (onProgress) => {
    try {
      const { exportTripPdf } = await import('../lib/pdf-export.js');
      await exportTripPdf(view.trip, { onProgress });
      showToast('PDF exported');
    } catch (err) {
      showToast('PDF export failed', 'error'); logger.error('data', 'PDF export failed', { error: err.message, stack: err.stack });
    }
  });
}

async function leaveEditMode(view) {
  const { wrap } = view;
  const { exitEditMode } = await import('./activity-editor.js');
  exitEditMode(wrap);
  if (wrap._editClickHandler) { wrap.removeEventListener('click', wrap._editClickHandler); wrap._editClickHandler = null; }
  if (wrap._editSavedHandler) { wrap.removeEventListener('activity-saved', wrap._editSavedHandler); wrap._editSavedHandler = null; }
  wrap.querySelector('.td-edit-bar')?.remove();
  wrap.querySelectorAll('[data-action="edit"]').forEach(b => b.setAttribute('aria-pressed', 'false'));
}

async function toggleEdit(view) {
  const { wrap, trip } = view;
  if (wrap.classList.contains('td-edit-mode')) { await leaveEditMode(view); return; }

  const { enterEditMode, makeActivityEditable } = await import('./activity-editor.js');
  if (wrap.querySelector('.td-edit-bar')) return; // a second tap while the editor was loading

  const editBar = document.createElement('div');
  editBar.className = 'td-edit-bar';
  editBar.innerHTML = `
      <span>Editing itinerary</span>
      <div class="td-edit-bar-actions">
        <button type="button" class="btn btn--ghost btn--sm" style="color:#fff;border-color:rgba(255,255,255,0.3)" data-action="done-edit">Done</button>
      </div>
    `;
  const firstDay = wrap.querySelector('.td-day-grid, .td-day-card');
  if (firstDay) firstDay.parentNode.insertBefore(editBar, firstDay);
  else wrap.appendChild(editBar);

  editBar.querySelector('[data-action="done-edit"]').addEventListener('click', () => leaveEditMode(view));

  const wsDest = trip.wizard_state?.multiCity
    ? trip.wizard_state?.destinations?.[0]
    : trip.wizard_state?.destination;
  const tripLocation = wsDest?.lat && wsDest?.lng ? { lat: wsDest.lat, lng: wsDest.lng } : null;

  enterEditMode(wrap, trip);
  wrap.querySelectorAll('[data-action="edit"]').forEach(b => b.setAttribute('aria-pressed', 'true'));
  // With a landing the bar sits a screen or two below the control that started it.
  if (view.landing) editBar.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });

  wrap._editClickHandler = async (e) => {
    if (!wrap.classList.contains('td-edit-mode')) return;

    const delBtnEl = e.target.closest('.ae-delete-btn');
    if (delBtnEl) {
      const card = delBtnEl.closest('.td-activity-card');
      const actId = card?.dataset.activityId;
      if (!actId) return;
      const isBooked = Boolean(findActivity(trip, actId)?.activity?.booking?.booked);
      if (!confirm(isBooked ? 'This stop is booked. Delete it anyway? Your booking itself is not cancelled.' : 'Delete this activity?')) return;
      await deleteActivityInPlace(wrap, trip, actId, card);
      return;
    }

    const editBtnEl = e.target.closest('.ae-edit-btn');
    const card = editBtnEl ? editBtnEl.closest('.td-activity-card') : null;
    if (!card) return;

    const actId = card.dataset.activityId;
    if (!actId) return;

    const matchedActivity = findActivity(trip, actId)?.activity;
    if (!matchedActivity) return;

    makeActivityEditable(card, matchedActivity, tripLocation);
  };
  wrap.addEventListener('click', wrap._editClickHandler);

  wrap._editSavedHandler = async (e) => {
    const { activity: savedActivity, venueChanged } = e.detail;
    const found = findActivity(trip, savedActivity.id);
    if (!found) return;
    // Show the saved card straight away; directions follow if the venue moved.
    rebuildActivityCard(wrap, trip, savedActivity, found.idx === 0);
    if (isPendingPhoto(savedActivity)) restartPhotoResolution(trip);
    refreshTotals(wrap, trip);
    if (venueChanged) await refreshDirectionsAround(wrap, trip, savedActivity);
  };
  wrap.addEventListener('activity-saved', wrap._editSavedHandler);
}

async function openRegenerate(view) {
  const { showEditModal } = await import('./trip-edit.js');
  showEditModal(view.trip);
}

async function deleteThisTrip(view) {
  const sure = await confirmDialog({ title: 'Delete this trip?', body: 'This cannot be undone.', confirmLabel: 'Delete trip', danger: true });
  if (!sure) return;
  const { error } = await deleteTrip(view.tripId);
  if (error) {
    showToast('Failed to delete trip', 'error'); logger.error('data', 'Trip delete failed from detail', { error });
    return;
  }
  navigate('/');
}

const ACTIONS = {
  back: () => navigate('/'), share: openShare, 'read-view': openReader, pdf: exportPdf, json: exportJson,
  edit: toggleEdit, regenerate: openRegenerate, delete: deleteThisTrip,
};

// A landing draws only the actions its model offers; the classic buttons are always there.
const actionOffered = (view, key) => key === 'back' || !view.landing || view.landing.model.actions.some(a => a.key === key);

/**
 * Render a loaded trip into #app.
 * @param {HTMLElement} app
 * @param {object} loaded the trip as fetched
 * @param {{ query?: URLSearchParams, reload?: boolean, stale?: boolean, cachedAt?: string, viewMod?: object|null,
 *   restore?: object, resume?: object|null, chat?: object, carry?: object|null }} [opts]
 *   viewMod: the view whose landing is drawn around the cards; without one the page is classic
 *   restore: view state from captureViewState (silent refresh, no entry animation)
 *   resume: the view state and the place of the page this render rebuilds (reload), or null
 *   chat: an existing chat drawer controller to carry over
 *   carry: what holdLanding() took from the page this render replaces (the map, the hero photo, the role)
 */
function renderDayPicker(app, loaded, opts = {}) {
  const { query = null, reload = false, stale = false, cachedAt = null, restore = null, resume = null, chat = null, carry = null } = opts;
  const viewMod = isSquareMode() ? null : opts.viewMod || null;
  teardownView();
  ensureLeaveHandler();
  // Older trips stored ground transport under extras.flights; show it as transport.
  const extras = normaliseTransportExtras(loaded.extras, loaded.wizard_state?.transport?.mode);
  const trip = extras === loaded.extras ? loaded : { ...loaded, extras };
  const view = {
    tripId: trip.id, trip, wrap: null, chat: null, refreshTimer: null,
    cleanups: [], controller: new AbortController(), viewMod, landing: null, entry: carry?.entry ?? null,
  };
  _view = view;
  const { signal } = view.controller;
  const animate = !restore;

  _photoCredits = trip.extras?.photoCredits || {};
  _areaPhotos = trip.extras?.areaPhotos || {};
  _photoTripId = trip.id || '';
  _bookedFlights = new Map(['outbound', 'inbound']
    .map(way => [way, trip.extras?.flights?.[way]])
    .filter(([, leg]) => isBookedLeg(leg) && flightKey(leg.flightNumber))
    .map(([way, leg]) => [flightKey(leg.flightNumber), { way, ref: String(leg.bookingRef || '').trim().slice(0, 40) }]));
  _photoOwner = Boolean(trip.user_id && trip.user_id === getUser()?.id);
  _canBook = _photoOwner || _editorTrips.has(trip.id) || (carry ? carry.role : cachedListRole(trip.id)) === 'editor';
  _parkGuides = trip.extras?.parkGuides || {};
  const { days, dayCount, sym, tripCode, shortTitle, totalCost, totalActivities, excludedCosts, flag, hero, dateRange } = tripHeader(trip);
  const heroFlag = flagImg(flag, 32);
  const countdownHtml = tripCountdownHtml(trip);
  view.heroParts = {
    title: shortTitle, flagHtml: heroFlag, countdownHtml,
    datesHtml: dateRange ? `<div class="td-hero-dates">${mdIcon(MD.calendarToday, 13)} ${esc(dateRange)}</div>` : '',
  };

  // The landing of the view, or null: then everything below is the classic page, byte for byte.
  const userId = getUser()?.id || null;
  const statusHtml = renderStatusCard(trip);
  const prefs = getPrefs();
  const landing = buildLanding(view, trip, {
    prefs, theme: effectiveTheme(), reducedMotion: prefersReducedMotion(), animate, baseUrl: import.meta.env.BASE_URL,
    notes: notesHtml({ stale, cachedAt, statusHtml }), userId, role: carry ? carry.role : cachedListRole(trip.id),
    profile: getProfileSummary(), ticks: readTicks(trip.id), countryName: nationalityName,
    now: new Date(), stale, cachedAt, onError: (err) => viewFellBack(viewMod.id, err),
  });
  setTripViewFlag(landing ? viewMod.id : null);
  if (landing) view.cleanups.push(() => setTripViewFlag(null));

  const offset = countSectionCards(trip.extras, trip);
  const total = days.length + offset;
  const townCells = collectTownCells(trip.extras);
  const dayCardsHtml = days.map((d, i) => {
    const acts = d.activities || [];
    const dayCost = sumCosts(acts, tripCode).total;
    const dateStr = d.date ? formatDate(d.date) : '';
    const weather = weatherText(d.weather);
    // View mode only: the day colour, and the inert block of this day's row (one .tv-day-extras
    // element, hidden by trip-detail.css until the view's reset shows it).
    const row = view.landing?.model.days[i];
    const extrasHtml = view.landing?.dayExtras[i] || '';
    return `
              <div class="td-day-card" data-day-index="${i}" data-day-date="${esc(d.date || '')}" style="--i: ${i + offset + 1}; --total: ${total}; ${cardAnimStyle(i + offset, animate)}${row ? `; --day-color: var(--day-${Math.min(7, Math.max(1, Math.trunc(row.colorIndex) || 1))})` : ''}">
                <div class="td-day-card-header">
                  ${calendarIcon(esc(d.day_number))}
                  <div class="td-day-info">
                    <h3 class="td-day-card-title">${esc(d.title || `Day ${d.day_number}`)}</h3>
                    ${dateStr ? `<span class="td-day-date">${esc(dateStr)}${weather ? ` <span class="td-day-weather">${esc(weather)}</span>` : ''}</span>` : ''}
                  </div>${extrasHtml}
                  <span class="td-day-chevron">›</span>
                </div>
                <div class="td-day-card-body">
                  <div class="td-timeline">
                    ${(() => {
                      let prevLocality = null;
                      return acts.map((a, ai) => {
                        const locality = localityForActivity(a, townCells);
                        let waypoint = '';
                        if (locality && locality !== prevLocality) {
                          waypoint = `<div class="td-locality-waypoint">${mdIcon(MD.place, 12)}<span>${esc(locality)}</span><i></i></div>`;
                          prevLocality = locality;
                        }
                        return waypoint + renderActivity(a, sym, ai === 0, tripCode);
                      }).join('');
                    })()}
                  </div>
                  <div class="td-day-footer">
                    <span class="td-day-footer-meta">${acts.length} activities</span>
                    <span class="td-day-footer-cost">${formatCost(dayCost, sym)}</span>
                  </div>
                </div>
              </div>
            `;
  }).join('');
  const planPanel = assemblePlanPanel({
    landing, sectionCardsHtml: buildSectionCards(trip.extras, total, trip, animate, Boolean(landing)), dayCardsHtml,
    tz: trip.timezone || trip.wizard_state?.destination?.timezone || '',
    sidebarHtml: landing ? '' : renderSidebar(trip, days, sym, totalCost, tripCode),
    backButtonHtml: `<button class="td-back-inline" data-action="back">${ICONS.arrowBack} Back to Trips</button>`,
    deleteButtonHtml: trip.user_id && trip.user_id === userId ? `<button class="td-delete td-delete--inline" data-action="delete" data-trip-id="${esc(trip.id)}">${ICONS.delete} Delete Trip</button>` : '',
  });
  const sidePanels = assembleSidePanels({
    landing, spendingHtml: renderSpendingTab(trip, days, sym, totalCost, dayCount, totalActivities, excludedCosts, view.landing?.model.cost),
    quickChecklistHtml: landing ? view.landing.prepHtml : renderTripQuickChecklist(trip.extras, trip.id), bookingChecklistHtml: landing
      ? reservationsHtml(trip.extras?.bookingChecklist, { stored: readTicks(trip.id).checklist, startDate: trip.start_date })
      : renderBookingChecklist(trip.extras, trip.id, trip.start_date),
    trainsHtml: landing ? trainsHtml(trainLegs(trip, { today: zonedToday(new Date(), '') }), { canBook: _canBook, currency: { code: tripCode, symbol: sym } }) : '',
    luggageHtml: landing ? luggageHtml(trip.extras?.luggage) : '',
  });
  const wrapOpen = `<div class="td-wrap${animate ? ' td-fade-in' : ''}${prefs.showVenuePhotos === false ? ' td-photos-off' : ''}" data-trip-id="${esc(trip.id)}"`;

  app.innerHTML = landing ? `
    ${wrapOpen} data-view="${esc(viewMod.id)}" data-active-tab="plan">
      ${assembleLandingWrap({ landing, planPanelHtml: planPanel, sidePanelsHtml: sidePanels, footHtml: view.landing.footHtml })}
    </div>` : `
    ${wrapOpen}>
      <div class="td-topbar">
        <button class="td-back" data-action="back">${ICONS.arrowBack} Trips</button>
        <nav class="td-tabs" role="tablist">
          <button class="td-tab td-tab--active" data-tab="plan" role="tab" aria-selected="true">${mdIcon(MD.calendarToday, 15)} Plan</button>
          <button class="td-tab" data-tab="spending" role="tab" aria-selected="false">${mdIcon(MD.ticket, 15)} Spending</button>
          <button class="td-tab" data-tab="prep" role="tab" aria-selected="false">${mdIcon(MD.checklist, 15)} Prep</button>
          <button class="td-tab" data-tab="towns" role="tab" aria-selected="false">${mdIcon(MD.travelExplore, 15)} Discover</button>
        </nav>
        <div class="td-topbar-actions">
          <button class="td-action-btn" data-action="read-view" title="Reader view" aria-label="Reader view">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z"/></svg>
          </button>
          <button class="td-action-btn" data-action="share" title="Share itinerary" aria-label="Share itinerary">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92 1.61 0 2.92-1.31 2.92-2.92s-1.31-2.92-2.92-2.92z"/></svg>
          </button>
          <button class="td-action-btn" data-action="pdf" title="Export PDF" aria-label="Export as PDF">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20 2H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-8.5 7.5c0 .83-.67 1.5-1.5 1.5H9v2H7.5V7H10c.83 0 1.5.67 1.5 1.5v1zm5 2c0 .83-.67 1.5-1.5 1.5h-2.5V7H15c.83 0 1.5.67 1.5 1.5v3zm4-3H19v1h1.5V11H19v2h-1.5V7h3v1.5zM9 9.5h1v-1H9v1zM4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6zm10 5.5h1v-3h-1v3z"/></svg>
          </button>
          <button class="td-action-btn" data-action="json" title="Export JSON" aria-label="Export as JSON">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5a2 2 0 0 0 2 2h1M16 3h1a2 2 0 0 1 2 2v5a2 2 0 0 0 2 2 2 2 0 0 0-2 2v5a2 2 0 0 1-2 2h-1"/></svg>
          </button>
          <button class="td-action-btn" data-action="edit" title="Edit activities" aria-label="Edit activities">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>
          </button>
          ${trip.wizard_state?.imported ? '' : `<button class="td-action-btn" data-action="regenerate" title="Regenerate itinerary" aria-label="Regenerate itinerary">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.65 6.35C16.2 4.9 14.21 4 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z"/></svg>
          </button>`}
        </div>
      </div>

      ${hero ? heroHtml(hero, view.heroParts) : countdownHtml}

      ${!hero ? `<header class="td-header"><span class="td-emoji">${heroFlag || (trip.emoji ? esc(trip.emoji) : mdIcon(MD.place, 28))}</span><h1 class="td-title">${esc(shortTitle)}</h1></header>` : ''}

      <div class="td-stickybar" id="td-stickybar" aria-hidden="true">
        ${heroFlag ? `<span class="td-stickybar-flag">${heroFlag}</span>` : ''}
        <span class="td-stickybar-title">${esc(shortTitle)}</span>
        ${dateRange ? `<span class="td-stickybar-dates">${esc(dateRange)}</span>` : ''}
      </div>

      ${notesHtml({ stale, statusHtml })}

      ${planPanel}

      ${sidePanels}
    </div>
    ${renderTripFooter(trip)}
  `;

  const wrap = app.querySelector('.td-wrap');
  view.wrap = wrap;
  // An imported plan, for its owner: the one way into the comparison with a Trippy plan.
  if (trip.wizard_state?.imported === true && trip.user_id && trip.user_id === userId && !comparisonOf(trip.wizard_state)) {
    wrap.querySelector('[data-panel="plan"]')?.insertAdjacentHTML('afterbegin', compareEntryHtml(trip));
  }
  bindAirlineLogos(wrap, signal);
  const unpublishFooter = publishFooterHeight(app);
  if (unpublishFooter) view.cleanups.push(unpublishFooter);
  // Bookings that change days offer a re-plan of those days (spec 003, US2).
  // Only owners and editors can save a booking, and replace_days checks again.
  view.cleanups.push(mountReplanOffers({
    root: wrap, signal, canEdit: true,
    getTrip: () => (_view === view ? view.trip : null),
    refresh: () => refreshTripInPlace({ force: true }),
    restartPhotos: restartPhotoResolution,
  }));
  renderReplanReminders(wrap, trip);

  // One listener for every action, day jump and section jump, wherever its control is drawn.
  wrap.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action], [data-day-jump], [data-section-jump]');
    if (!el) return;
    if (el.dataset.dayJump !== undefined) { jumpToDay(app, el.dataset.dayJump, el); focusLandingDay(view, el.dataset.dayJump); }
    else if (el.dataset.sectionJump !== undefined) jumpToSection(app, el.dataset.sectionJump, el);
    else if (Object.hasOwn(ACTIONS, el.dataset.action) && actionOffered(view, el.dataset.action)) ACTIONS[el.dataset.action](view, el);
  }, { signal });
  if (landing) wrap.querySelectorAll('[data-section]').forEach((card) => { card.id = `td-section-${card.dataset.section}`; });

  _townsLoaded = false; // new trip render = fresh towns panel
  bindTabs(app, trip, signal);
  bindDayCards(app, animate);
  bindChecklist(app, trip.id);
  bindQuickChecklist(app, trip.id);
  mountEntryCards(app, view);
  bindTripStatus(view);

  // Booking link telemetry (links open in a new tab; no navigation race).
  // Bound to this render's root and aborted with it, so clicks count once.
  wrap.addEventListener('click', (e) => {
    const link = e.target.closest('[data-booking-click]');
    if (link) trackBookingClick(link.dataset.bookingClick, trip.id, link.dataset.bookingKind);
  }, { signal });
  bindCollapsibleSections(app);
  bindSidebar(app);

  // Bookings (spec 003): every [data-book] button opens the booking sheet; a save redraws the page.
  import('./booking-sheet.js').then(({ bindBookingActions }) => {
    if (_view !== view) return;
    bindBookingActions(wrap, {
      getTrip: () => (_view === view ? view.trip : null),
      canEdit: () => _canBook,
      onSaved: () => { if (_view === view) refreshTripInPlace({ force: true }); },
      signal,
    });
    // An editor whose role was not cached yet: draw the buttons once the role is known.
    if (_canBook || !userId || trip.user_id === userId) return;
    import('../data/collab-repository.js').then(m => m.fetchMyRole(trip.id)).then(({ data }) => {
      if (data !== 'editor' || _view !== view) return;
      _editorTrips.add(trip.id);
      refreshTripInPlace({ force: true });
    }).catch(() => { /* viewer by default */ });
  }).catch(err => logger.warn('ui', 'Booking sheet unavailable', { tripId: trip.id, error: err?.message }));

  // Trippy Concierge (the chat panel): carried over from the previous render
  // on a refresh, so an open conversation survives; otherwise mounted fresh.
  if (chat) {
    chat.attach(wrap);
    chat.setTrip(trip);
    view.chat = chat;
  } else {
    // Chat adds and venue changes leave imported cards without a photo.
    view.chat = mountItineraryChat(wrap, trip, async () => {
      await refreshTripInPlace({ force: true });
      if (_view?.trip) restartPhotoResolution(_view.trip);
    });
  }

  // Collaboration + photo worker: realtime activity changes. Our own writes are
  // ignored, photo fills are patched in place, collaborator edits refresh
  // silently (see handleActivityChange).
  import('../data/collab-repository.js').then(({ claimInvitations, onRemoteActivityChanges, isLocalWrite, fetchMyRole }) => {
    if (_view !== view) return;
    if (!restore) claimInvitations().catch(err => logger.warn('data', 'Claim invitations failed', { error: err?.message }));
    // The role on someone else's plan, asked once per opening; on an error the cached role (or viewer) stands.
    if (landing && !carry?.roleKnown && trip.user_id !== userId) fetchMyRole(trip.id).then(({ data, error }) => { if (!error && _view === view) setLandingRole(view, data); });
    const dayIds = (trip.itinerary_days || []).map(d => d.id).filter(Boolean);
    const unsub = onRemoteActivityChanges(dayIds, (payload) => handleActivityChange(view, payload, isLocalWrite));
    view.cleanups.push(unsub);
  }).catch(err => logger.warn('data', 'Realtime unavailable', { tripId: trip.id, error: err?.message }));

  // Prep ticks live with the trip (spec 003): mirror the trip's ticks on this
  // device, then save every tick a writer announces. Owner and editors write;
  // anyone else only mirrors. The mirror's own recount carries source 'sync'.
  import('../data/prep-repository.js').then(async ({ syncTicksOnOpen, pushTick }) => {
    if (_view !== view) return;
    let canEdit = trip.user_id === userId;
    if (!canEdit && userId) canEdit = (await import('../data/collab-repository.js').then(m => m.fetchMyRole(trip.id)).catch(() => ({}))).data === 'editor';
    await syncTicksOnOpen(trip, { canEdit });
    if (_view !== view) return;
    wrap.dispatchEvent(new CustomEvent(TICKS_EVENT, { bubbles: true, detail: { tripId: trip.id, source: 'sync' } }));
    if (!canEdit) return;
    document.addEventListener(TICKS_EVENT, (e) => {
      const d = e.detail || {};
      if (d.source === 'sync' || d.tripId !== trip.id) return;
      pushTick(trip.id, d).catch(err => logger.warn('data', 'Prep tick not saved to the trip', { tripId: trip.id, error: err?.message }));
    }, { signal: view.controller.signal });
  }).catch(err => logger.warn('data', 'Prep sync unavailable', { tripId: trip.id, error: err?.message }));

  bindAlternatives(wrap, trip, async (activity) => {
    // Rebuild the whole activity wrapper (card + its getting-there block) from
    // the updated in-memory model, then route to and from the new venue.
    const found = findActivity(trip, activity.id);
    if (!found) return;
    rebuildActivityCard(wrap, trip, activity, found.idx === 0);
    if (isPendingPhoto(activity)) restartPhotoResolution(trip);
    refreshTotals(wrap, trip);
    await refreshDirectionsAround(wrap, trip, activity);
  }, { signal });

  // Photos: resume an interrupted import resolution first, so its placeholders
  // shimmer instead of firing live lookups, then show the status line.
  if (!restore) resumePhotoResolution(trip);
  trackObserver(loadActivityPhotos(app, trip));
  bindPhotoStatus(view);
  const spyCleanup = setupDayScrollSpy(app);
  if (spyCleanup) view.cleanups.push(spyCleanup);

  observeHeroStrip(app.querySelector('#td-hero'));
  bindCoverUpdates(view);
  if (!restore) maybeRequestCover(trip, { stale });
  bindParkMapImages(app);
  if (!restore) maybeLoadParkGuides(view, app, { stale });

  // Square mode: render the no-scroll, one-stop-per-card itinerary into its
  // host. Built lazily so the scroll view stays the default on normal screens.
  if (isSquareMode()) {
    const host = app.querySelector('#td-square-itinerary');
    const squareItinCleanup = renderSquareItinerary(host, trip, days, sym, {
      formatCost, catIcon, formatDuration,
      costLabel: (a) => activityCostLabel(a, sym, tripCode),
    });
    view.cleanups.push(squareItinCleanup);

    // Spending panel: page through its sections instead of scrolling, once this render has finished.
    // card-deck.js is a static import: named by a dynamic import only, wrapChildrenIntoDeck was left
    // out of the build by the bundler, so a built app never paged this panel or the Discover tab.
    Promise.resolve().then(() => {
      if (_view !== view) return;
      const spendingGrid = app.querySelector('[data-panel="spending"] .td-spending-grid');
      if (spendingGrid && !spendingGrid.querySelector('.card-deck')) {
        const deck = wrapChildrenIntoDeck(spendingGrid, { deckClass: 'td-spending-deck', label: 'Spending' });
        if (deck) view.cleanups.push(() => deck.destroy());
      }
    }).catch(err => logger.warn('ui', 'Spending deck unavailable', { error: err?.message }));
  }

  if (landing) {
    try { mountLanding(view, carry); } catch (err) { logger.warn('ui', 'Trip landing mount failed', { view: viewMod.id, error: err?.message }); }
    // The summary came late: the landing takes it, then the Spending tab prints the cost of the same model.
    if (!view.landing.facts.profile) profileSummaryReady().then((profile) => { if (_view === view && profile) { setLandingProfile(view, profile); refreshTotals(view.wrap, view.trip); } });
  }

  // An untouched page (at the top, no day open, the Plan tab) takes the new layout's own first render below.
  _openedTripId = trip.id;
  const kept = restore || (resume && (resume.place || resume.openDays.length || resume.tab !== 'plan') ? resume : null);
  if (kept) {
    restoreViewState(app, trip, kept);
    return;
  }

  // First render: open=<section> comes first, else the today jump, else the sections the view opens.
  const grid = app.querySelector('.td-day-grid');
  const open = reload ? '' : openSectionFrom(query);
  let dayCard = null;
  if (open) {
    jumpToSection(app, open);
  } else if (trip.start_date && shouldJumpToToday(query, prefs, tripPhase(trip, new Date()), { reload })) {
    const tripTz = trip.timezone || trip.wizard_state?.destination?.timezone;
    const now = nowInTz(tripTz || undefined);
    const start = new Date(trip.start_date + 'T00:00:00');
    const todayDayNum = Math.floor((now - start) / 86400000) + 1;
    const todayIndex = landing ? view.landing.model.days.find(row => row.isToday)?.index ?? -1 : todayDayNum - 1;
    dayCard = app.querySelector(`.td-day-card[data-day-index="${todayIndex}"]`);
    if (dayCard) {
      openDayCard(grid, dayCard);
      setTimeout(() => {
        if (!dayCard.isConnected) return;
        scrollCardToTop(dayCard);
        injectNowKnob(dayCard);
      }, 500);
    }
  }
  if (!open && !dayCard && landing?.openSections.length && window.innerWidth >= (landing.openSectionsMinWidth || 0)) {
    for (const name of landing.openSections) {
      if (SECTION_TARGETS.includes(name)) openDayCard(grid, grid?.querySelector(`.td-day-card--section[data-section="${name}"]`));
    }
  }
}

// Re-render one activity (and the "Getting there" block that leads to it) from
// the in-memory model, in place.
function rebuildActivityCard(wrap, trip, act, isFirst) {
  const card = cardForActivity(wrap, act.id);
  const activityWrapper = card?.closest('.td-activity');
  if (!activityWrapper) return null;
  const { sym, tripCode } = tripHeader(trip);

  const temp = document.createElement('div');
  temp.innerHTML = renderActivity(act, sym, isFirst, tripCode).trim();
  const newGettingThere = temp.querySelector('.td-getting-there');
  const newActivityDiv = temp.querySelector('.td-activity');

  const prevSibling = activityWrapper.previousElementSibling;
  if (prevSibling?.classList.contains('td-getting-there')) {
    if (newGettingThere) prevSibling.replaceWith(newGettingThere);
    else prevSibling.remove();
  } else if (newGettingThere) {
    activityWrapper.before(newGettingThere);
  }
  if (!newActivityDiv) return null;

  activityWrapper.replaceWith(newActivityDiv);
  trackObserver(loadActivityPhotos(newActivityDiv, trip));
  if (wrap.classList.contains('td-edit-mode')) {
    const newCard = newActivityDiv.querySelector('.td-activity-card');
    import('./activity-editor.js').then(m => m.addEditButtons(newCard));
  }
  return newActivityDiv;
}

// Route to and from an activity whose venue changed (editor save, Alternatives
// swap): it gets new directions from the stop before it, and the stop after it
// gets new directions from it. Each write is marked as our own.
async function refreshDirectionsAround(wrap, trip, act, { before = true, after = true } = {}) {
  const found = findActivity(trip, act.id);
  if (!found) return;
  const { acts, idx } = found;
  const prev = before && idx > 0 ? acts[idx - 1] : null;
  const next = after && idx < acts.length - 1 ? acts[idx + 1] : null;
  if (!prev && !next) return;

  const [{ fetchDirections }, { updateActivityById }, { withLocalWrite }] = await Promise.all([
    import('./activity-editor.js'), import('../data/trip-repository.js'), import('../data/collab-repository.js'),
  ]);
  const loc = (a) => ({ lat: a.latitude, lng: a.longitude, name: a.venue_name });
  const routeTo = async (target, from, to) => {
    const dirs = await fetchDirections(from, to);
    if (!dirs?.options?.length) return false;
    Object.assign(target, {
      getting_there: dirs.gettingThere,
      transport_mode: dirs.transportMode,
      transport_duration: dirs.transportDuration,
      transport_cost: dirs.transportCost,
      transport_options: dirs.options,
    });
    const { error } = await withLocalWrite([target.id], () => updateActivityById(target.id, {
      gettingThere: dirs.gettingThere, transportMode: dirs.transportMode,
      transportDuration: dirs.transportDuration, transportCost: dirs.transportCost,
      transportOptions: dirs.options,
    }));
    if (error) logger.warn('data', 'Saving directions failed', { activityId: target.id, error });
    return true;
  };

  if (prev && (prev.latitude || prev.venue_name) && await routeTo(act, loc(prev), loc(act)) && wrap.isConnected) {
    rebuildActivityCard(wrap, trip, act, false);
  }
  if (next && (next.latitude || next.venue_name) && await routeTo(next, loc(act), loc(next)) && wrap.isConnected) {
    rebuildActivityCard(wrap, trip, next, false);
  }
}

// Edit-mode delete: remove the row, then fix the stop after it (it is either
// the day's first stop now, or needs directions from the stop before) and the
// totals.
async function deleteActivityInPlace(wrap, trip, actId, card) {
  const [{ deleteActivityById }, { withLocalWrite }] = await Promise.all([
    import('../data/trip-repository.js'), import('../data/collab-repository.js'),
  ]);
  const { error } = await withLocalWrite([actId], () => deleteActivityById(actId));
  if (error) { showToast('Could not delete activity', 'error'); return; }

  const found = findActivity(trip, actId);
  const prev = found && found.idx > 0 ? found.acts[found.idx - 1] : null;
  const next = found && found.idx < found.acts.length - 1 ? found.acts[found.idx + 1] : null;
  if (found) found.acts.splice(found.idx, 1);

  // renderActivity emits the getting-there block BEFORE its activity wrapper
  // (it describes travel TO this stop), so remove the PREVIOUS sibling.
  const wrapper = card.closest('.td-activity');
  const prevGetting = wrapper?.previousElementSibling;
  if (prevGetting?.classList.contains('td-getting-there')) prevGetting.remove();
  wrapper?.remove();
  refreshTotals(wrap, trip);
  showToast('Activity deleted');

  if (!next) return;
  if (!prev) {
    rebuildActivityCard(wrap, trip, next, true);
    return;
  }
  // The next stop's directions described travel from the deleted one.
  await refreshDirectionsAround(wrap, trip, prev, { before: false });
}

// Recompute every cost and count shown for the trip from the in-memory model
// after an edit, delete or swap: day footers, sidebar, and the Spending tab.
function refreshTotals(wrap, trip) {
  if (!wrap?.isConnected) return;
  const view = _view?.wrap === wrap ? _view : null;
  landingChanged(view, 'totals'); // first, so the Spending tab below prints the cost of the same model
  const { days, sym, tripCode, totalCost, totalActivities, excludedCosts, dayCount } = tripHeader(trip);
  days.forEach((d, i) => {
    const acts = d.activities || [];
    const cost = formatCost(sumCosts(acts, tripCode).total, sym);
    const card = wrap.querySelector(`.td-day-card[data-day-index="${i}"]`);
    const meta = card?.querySelector('.td-day-footer-meta');
    const costEl = card?.querySelector('.td-day-footer-cost');
    if (meta) meta.textContent = `${acts.length} activities`;
    if (costEl) costEl.innerHTML = cost;
    const item = wrap.querySelector(`[data-sidebar-day="${i}"]`);
    const itemMeta = item?.querySelector('.td-sidebar-item-meta');
    const itemCost = item?.querySelector('.td-sidebar-item-cost');
    if (itemMeta) itemMeta.textContent = `${acts.length} activities`;
    if (itemCost) itemCost.innerHTML = cost;
  });
  const total = wrap.querySelector('.td-sidebar-total-amount');
  if (total) total.innerHTML = formatCost(totalCost, sym);
  // The square-mode spending deck owns its markup; it picks up totals on the next render.
  const spending = wrap.querySelector('[data-panel="spending"] .td-spending-grid');
  if (spending && !spending.querySelector('.card-deck')) {
    spending.innerHTML = renderSpendingTab(trip, days, sym, totalCost, dayCount, totalActivities, excludedCosts, view?.landing?.model.cost);
  }
}

// Placeholder colour family by category.
function placeholderTint(category) {
  const c = String(category || '').toLowerCase();
  if (/food|restaurant|cafe|coffee|bar|dining|dessert|breakfast|lunch|dinner|snack|market|nightlife/.test(c)) return 'eat';
  if (/museum|culture|art|history|temple|shrine|architecture|gallery|heritage/.test(c)) return 'culture';
  if (/nature|park|garden|beach|hike|outdoor|onsen|spa|wellness|terrain|lake|mountain/.test(c)) return 'nature';
  if (/shop|mall|store|souvenir|record/.test(c)) return 'shop';
  return 'other';
}

// The labelled area photo of a venue with no photo of its own, as data
// attributes on the photo block; '' when there is none or it is unsafe.
function areaPhotoAttrs(area) {
  const url = safeUrl(area?.url || '');
  const label = String(area?.label || '').trim();
  if (!url || !label) return '';
  const link = safeUrl(area?.credit?.link || '');
  return ` data-area-url="${esc(url)}" data-area-label="${esc(label)}"${link ? ` data-area-link="${esc(link)}"` : ''}`;
}

// No trustworthy photo (or an old street-level view, which users found ugly).
// With an area photo: that photo under a colour wash, labelled "Near X" so it
// never passes for the venue. Without: a designed card in the category colour.
function showPhotoPlaceholder(el) {
  el.querySelectorAll('.td-activity-photo-img, .td-activity-photo-badge, .td-activity-photo-credit').forEach(n => n.remove());
  el.classList.remove('td-activity-photo--loaded', 'td-activity-photo--failed', 'td-activity-photo--pending');
  el.classList.add('td-activity-photo--none');
  if (el.querySelector('.td-photo-ph')) return;
  const tint = placeholderTint(el.dataset.category);
  const areaUrl = safeUrl(el.dataset.areaUrl || '');
  const label = el.dataset.areaLabel || '';
  if (!areaUrl || !label) {
    el.insertAdjacentHTML('beforeend', `<div class="td-photo-ph td-photo-ph--${tint}" aria-hidden="true"><span class="td-photo-ph-icon">${catIcon(el.dataset.category || '')}</span></div>`);
    return;
  }
  el.classList.add('td-activity-photo--area');
  const link = safeUrl(el.dataset.areaLink || '');
  el.insertAdjacentHTML('beforeend', `<div class="td-photo-ph td-photo-ph--area td-photo-ph--${tint}">`
    + `<img class="td-photo-area-img" src="${esc(areaUrl)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
    + `<span class="td-photo-area-label">${catIcon(el.dataset.category || '')}<span>${esc(label)}</span></span>`
    + (link ? `<a class="td-activity-photo-credit" href="${esc(link)}" target="_blank" rel="noopener noreferrer">Wikipedia</a>` : '')
    + '</div>');
  // A dead area photo leaves the designed card, never a broken image.
  el.querySelector('.td-photo-area-img')?.addEventListener('error', () => {
    el.querySelector('.td-photo-ph')?.remove();
    el.classList.remove('td-activity-photo--area');
    delete el.dataset.areaUrl;
    showPhotoPlaceholder(el);
  }, { once: true });
}

function attachActivityImg(el, url, venue, source, credit = '') {
  if (source === 'street') { showPhotoPlaceholder(el); return; }
  // Re-attaching (a realtime patch, then the final credit refresh) must not
  // stack a second image, badge or credit on the card.
  el.querySelectorAll('.td-activity-photo-img, .td-activity-photo-badge, .td-activity-photo-credit').forEach(n => n.remove());
  el.classList.remove('td-activity-photo--loaded', 'td-activity-photo--failed', 'td-activity-photo--none');
  const img = document.createElement('img');
  img.src = url;
  img.alt = venue;
  if (credit) img.title = credit;
  img.className = 'td-activity-photo-img';
  img.loading = 'lazy';
  img.onload = () => el.classList.add('td-activity-photo--loaded');
  img.onerror = () => {
    showPhotoPlaceholder(el);
    const activityId = el.closest('.td-activity-card')?.dataset.activityId || '';
    if (_photoOwner) reportBrokenPhoto(_photoTripId, activityId, url, source);
  };
  el.querySelector('.td-photo-ph')?.remove();
  el.appendChild(img);
  // Creative Commons photos need visible attribution; web and Google Maps
  // photos link back to the page they came from.
  if (credit) {
    const link = safeUrl(el.dataset.photoLink || '');
    const c = document.createElement(link ? 'a' : 'span');
    c.className = 'td-activity-photo-credit';
    c.textContent = credit;
    if (link) { c.href = link; c.target = '_blank'; c.rel = 'noopener noreferrer'; }
    el.appendChild(c);
  }
}

// Put a stored photo state (url / source / credit) onto an existing card's
// photo element, in place.
function applyActivityPhoto(el, activity, credit) {
  const url = activity.photo_url || '';
  const source = activity.photo_source || '';
  const sameImage = url && el.dataset.photo === url && el.querySelector('.td-activity-photo-img');
  const sameCredit = (el.dataset.photoCredit || '') === (credit || '');
  if (url) el.dataset.photo = url; else delete el.dataset.photo;
  if (source) el.dataset.photoSource = source; else delete el.dataset.photoSource;
  const link = safeUrl(_photoCredits[activity.id]?.link || '');
  if (link) el.dataset.photoLink = link; else delete el.dataset.photoLink;
  if (credit) el.dataset.photoCredit = credit; else delete el.dataset.photoCredit;
  el.classList.remove('td-activity-photo--pending');
  if (url) {
    // Re-attaching restarts the fade-in, so an unchanged photo is left alone.
    if (sameImage && sameCredit) return;
    attachActivityImg(el, url, el.dataset.venue || activity.venue_name || '', source, credit);
  } else if (source === 'none') {
    showPhotoPlaceholder(el);
  }
}

// Coordinates filled in later (geocoding) also feed the card's Map link.
function patchActivityCoords(card, activity) {
  const lat = Number(activity.latitude);
  const lng = Number(activity.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return;
  const photoEl = card.querySelector('.td-activity-photo');
  if (photoEl) { photoEl.dataset.lat = String(lat); photoEl.dataset.lng = String(lng); }
  const venueEl = card.querySelector('.td-activity-venue');
  if (!venueEl) return;
  const href = `https://maps.google.com/?q=${lat},${lng}`;
  const link = venueEl.querySelector('.td-maps-link');
  if (link) { link.href = href; return; }
  venueEl.insertAdjacentHTML('beforeend', ` <a href="${href}" target="_blank" rel="noopener" class="td-maps-link">Map ${ICONS.openInNew}</a>`);
}

function cardForActivity(root, id) {
  return [...root.querySelectorAll('.td-activity-card[data-activity-id]')].find(c => c.dataset.activityId === id) || null;
}

// Realtime photo/coordinate update for one activity: model + card, no reload.
function patchActivityPhoto(view, activity, row) {
  for (const key of PHOTO_FIELDS) if (key in row) activity[key] = row[key];
  if ('latitude' in row || 'longitude' in row || 'photo_url' in row) landingChanged(view, 'photos', { settle: true });
  const card = cardForActivity(view.wrap, activity.id);
  if (!card) return;
  if ('latitude' in row || 'longitude' in row) patchActivityCoords(card, activity);
  const photoEl = card.querySelector('.td-activity-photo');
  if (photoEl && ('photo_url' in row || 'photo_source' in row)) {
    applyActivityPhoto(photoEl, activity, creditText(_photoCredits[activity.id]));
  }
}

// One read at the end of a resolution: every stored photo plus the credits
// (written after the photos), patched onto the cards in place.
function applyPhotoSnapshot(view, { credits, activities }) {
  _photoCredits = { ..._photoCredits, ...credits };
  view.trip.extras = { ...(view.trip.extras || {}), photoCredits: _photoCredits };
  for (const row of activities) {
    const found = findActivity(view.trip, row.id);
    if (!found) continue;
    for (const key of PHOTO_FIELDS) if (key in row) found.activity[key] = row[key];
    const card = cardForActivity(view.wrap, row.id);
    if (!card) continue;
    patchActivityCoords(card, found.activity);
    const photoEl = card.querySelector('.td-activity-photo');
    if (photoEl) applyActivityPhoto(photoEl, found.activity, creditText(_photoCredits[row.id]));
  }
  landingChanged(view, 'photos');
}

// Resolution is over: a slot still waiting has no photo coming, so it gets
// the designed placeholder instead of staying an empty box.
function collapsePendingPhotos(root) {
  root.querySelectorAll('.td-activity-photo--pending').forEach(showPhotoPlaceholder);
}

function photoProgressText({ done = 0, total = 0 } = {}) {
  return total > 0
    ? `Finding photos for your places (${Math.min(done, total)} of ${total})`
    : 'Finding photos for your places';
}

// Status line for background photo resolution, fed by 'trippy:photos' events.
function bindPhotoStatus(view) {
  const el = view.wrap.querySelector('.td-photo-status');
  if (!el) return;
  let hideTimer = null;
  const show = (text) => { el.textContent = text; el.hidden = false; };
  const onPhotos = async (e) => {
    const d = e.detail || {};
    if (d.tripId !== view.tripId || _view !== view) return;
    if (!d.finished) {
      clearTimeout(hideTimer);
      show(photoProgressText(d));
      // Resolution started after this render: collapsed pending placeholders
      // open up and shimmer while it runs.
      view.wrap.querySelectorAll('.td-activity-photo--none:not([data-photo]):not([data-photo-source])').forEach(ph => {
        ph.classList.replace('td-activity-photo--none', 'td-activity-photo--pending');
        ph.querySelector('.td-photo-ph')?.remove();
      });
      return;
    }
    const { data } = await fetchTripPhotos(view.tripId);
    if (_view !== view) return;
    if (data) applyPhotoSnapshot(view, data);
    // The run's last pass may have picked the cover. If it ended without a
    // verdict (a failed batch, the call limit), ask for the cover on its own.
    if (data?.cover) applyCover(view, { coverImage: data.coverImage, cover: data.cover });
    else if (data && d.ok) maybeRequestCover(view.trip);
    // Even when the final read fails, nothing is left shimmering (unless a new
    // run started meanwhile).
    if (!isResolvingPhotos(view.tripId)) collapsePendingPhotos(view.wrap);
    const n = Number(d.added) || 0;
    clearTimeout(hideTimer);
    // A view landing shows its own placeholders: "nothing found" is the classic page's notice only.
    if (view.landing && d.ok && n === 0) { el.hidden = true; return; }
    show(!d.ok ? "We couldn't add photos right now. We'll try again next time you open this trip."
      : n > 0 ? `Photos added for ${n} place${n === 1 ? '' : 's'}`
      : "We couldn't find photos for these places.");
    hideTimer = setTimeout(() => { el.hidden = true; }, 4000);
  };
  window.addEventListener('trippy:photos', onPhotos);
  view.cleanups.push(() => { window.removeEventListener('trippy:photos', onPhotos); clearTimeout(hideTimer); });
  if (isResolvingPhotos(view.tripId)) show(photoProgressText(getPhotoProgress(view.tripId) || {}));
}

// ===== Header photo (cover) =====

// "12 days" pill for the hero (or under the top bar when there is no photo).
function tripCountdownHtml(trip) {
  if (!trip.start_date) return '';
  const start = new Date(trip.start_date + 'T00:00:00');
  const diff = Math.ceil((start - new Date()) / 86400000);
  if (diff < 0) return '';
  const label = diff === 0 ? 'Today!' : diff === 1 ? '1 day' : `${diff} days`;
  const ground = groundJourney(trip.extras);
  const icon = ground ? journeyIcon(journeyMode(ground), 14) : mdIcon(MD.flightTakeoff, 14);
  return `<div class="td-countdown">${icon} ${label}</div>`;
}

// Collapse the tall hero into a slim sticky strip once it scrolls away, so
// the itinerary owns the viewport (feedback: header ate too much space).
function observeHeroStrip(heroEl) {
  const stickyBar = heroEl?.closest('.td-wrap')?.querySelector('#td-stickybar');
  if (!heroEl || !stickyBar) return;
  const heroObserver = new IntersectionObserver(([e]) => {
    stickyBar.classList.toggle('td-stickybar--visible', !e.isIntersecting);
  }, { threshold: 0 });
  heroObserver.observe(heroEl);
  trackObserver(heroObserver);
}

// A new v2 cover for the open trip: swap the header photo in place.
async function applyCover(view, { coverImage, cover }) {
  if (_view !== view || !cover || Number(cover.v) < 2 || cover.none || typeof coverImage !== 'string' || !coverImage) return;
  const trip = view.trip;
  if (trip.cover_image === coverImage && trip.extras?.cover?.pickedAt === cover.pickedAt) return;
  trip.cover_image = coverImage;
  trip.extras = { ...(trip.extras || {}), cover };
  const hero = heroCover(trip);
  if (!hero?.v2) return;
  if (view.landing) { swapLandingCover(view).catch(err => logger.warn('ui', 'Cover swap failed', { tripId: view.tripId, error: err?.message })); return; }
  try {
    const inserted = await swapHeroCover(view.wrap, hero, view.heroParts);
    if (inserted && _view === view) observeHeroStrip(inserted);
  } catch (err) {
    logger.warn('ui', 'Cover swap failed', { tripId: view.tripId, error: err?.message });
  }
}

// Covers picked while this trip is open arrive as 'trippy:cover' events.
function bindCoverUpdates(view) {
  const onCover = (e) => {
    const d = e.detail || {};
    if (d.tripId === view.tripId && d.ok) applyCover(view, { coverImage: d.coverImage, cover: d.cover });
  };
  window.addEventListener('trippy:cover', onCover);
  view.cleanups.push(() => window.removeEventListener('trippy:cover', onCover));
}

// The owner opens a trip whose cover is empty or the old automatic pick: ask
// the server once (per trip per session) for a sharp one. Never for someone
// else's trip, an offline copy, or while the photo run is going (its last
// pass picks the cover, and its final read updates the header).
function maybeRequestCover(trip, { stale = false } = {}) {
  if (stale || !trip?.id || trip.status === 'generating') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  if (!trip.user_id || trip.user_id !== getUser()?.id) return;
  if (!coverNeedsPick(trip) || isResolvingPhotos(trip.id)) return;
  requestTripCover(trip.id).then((result) => {
    if (result && !result.ok) logger.warn('data', 'Cover request failed', { tripId: trip.id, error: result.error });
  });
}

// Theme park stops get a park guide (map, route, crowds, Express) from the
// server, once per park. The owner's first open of such a trip asks for the
// missing ones (once per trip per session) and fills the slots in place.
const _parkGuidesTried = new Set();

function maybeLoadParkGuides(view, app, { stale = false } = {}) {
  const trip = view.trip;
  if (stale || !trip?.id || trip.status === 'generating' || _parkGuidesTried.has(trip.id)) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  if (!trip.user_id || trip.user_id !== getUser()?.id || !needsParkGuides(trip)) return;
  _parkGuidesTried.add(trip.id);
  fetchParkGuides(trip.id).then((guides) => {
    if (!guides) { logger.warn('data', 'Park guides failed', { tripId: trip.id }); return; }
    if (_view !== view) return;
    _parkGuides = guides;
    view.trip = { ...view.trip, extras: { ...(view.trip.extras || {}), parkGuides: guides } };
    for (const slot of app.querySelectorAll('.td-park--pending[data-park-key]')) {
      const g = guides[slot.dataset.parkKey];
      if (g) slot.outerHTML = parkBlockHtml(slot.dataset.parkKey, g);
    }
    bindParkMapImages(app);
  }).catch((err) => logger.warn('data', 'Park guides failed', { tripId: trip.id, error: err?.message }));
}

// Imported trips get real photos from the server worker, driven by the client.
// If that run stopped (tab closed, app killed), pick it up when the owner opens
// the trip again. A run that finished is not repeated in this session; one that
// failed (server busy, offline) is tried again the next time the trip opens.
const _photoResumeTried = new Set();

function resumePhotoResolution(trip) {
  if (isResolvingPhotos(trip.id) || _photoResumeTried.has(trip.id)) return;
  if (!trip.user_id || trip.user_id !== getUser()?.id) return; // only the owner may run the worker
  const pending = (trip.itinerary_days || []).some(d => (d.activities || []).some(isPendingPhoto));
  if (!pending) return;
  _photoResumeTried.add(trip.id);
  resolveTripPhotos(trip.id, { title: trip.title || '' })
    .then((result) => {
      if (result?.ok) return;
      _photoResumeTried.delete(trip.id);
      logger.warn('data', 'Photo resume failed', { tripId: trip.id, error: result?.error });
    })
    .catch((err) => {
      _photoResumeTried.delete(trip.id);
      logger.warn('data', 'Photo resume failed', { tripId: trip.id, error: err?.message });
    });
}

// Cards never look photos up live, so after a venue change (editor,
// Alternatives) or a chat edit the worker runs again for the new pending
// activities (resumePhotoResolution checks the owner and the pending rows).
function restartPhotoResolution(trip) {
  if (!trip) return;
  _photoResumeTried.delete(trip.id);
  resumePhotoResolution(trip);
}

// Venue photos come only from the server worker (resolve-trip-photos), never a
// live lookup in the app: the old live path fell back to generic stock photos
// matched on the venue's name, which showed the wrong place (Hong Kong trip,
// 2026-11-17). Pending slots shimmer while the worker runs; with no run (a
// viewer who is not the owner) they show the placeholder.
function loadActivityPhotos(container, trip) {
  const photoEls = container.querySelectorAll('.td-activity-photo[data-venue]');
  if (!photoEls.length || photoEls[0].closest('.td-photos-off')) return null; // venue photos are turned off
  const resolving = Boolean(trip && isResolvingPhotos(trip.id));
  for (const el of photoEls) {
    if (el.dataset.photo) attachActivityImg(el, el.dataset.photo, el.dataset.venue, el.dataset.photoSource, el.dataset.photoCredit);
    else if (el.dataset.photoSource === 'none' || !resolving) showPhotoPlaceholder(el);
    else el.classList.add('td-activity-photo--pending');
  }
  return null;
}

function parseTimeToMinutes(timeStr) {
  if (!timeStr) return -1;
  const m = timeStr.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!m) return -1;
  let h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (m[3]) {
    const isPM = m[3].toUpperCase() === 'PM';
    if (isPM && h !== 12) h += 12;
    if (!isPM && h === 12) h = 0;
  }
  return h * 60 + min;
}

function injectNowKnob(card) {
  card.querySelectorAll('.td-now-knob').forEach(el => el.remove());

  const dayDate = card.dataset.dayDate;
  if (!dayDate) return;
  const tz = card.closest('.td-day-grid')?.dataset.tz || '';
  const today = nowInTz(tz || undefined);
  const cardDate = new Date(dayDate + 'T00:00:00');
  if (today.toDateString() !== cardDate.toDateString()) return;

  const nowMins = today.getHours() * 60 + today.getMinutes();
  const dots = [...card.querySelectorAll('.td-activity-dot[data-time]')];
  if (dots.length < 1) return;

  const times = dots.map(d => parseTimeToMinutes(d.dataset.time));

  if (nowMins <= times[0]) return;
  if (nowMins >= times[times.length - 1]) return;

  let beforeIdx = 0;
  for (let i = 0; i < times.length - 1; i++) {
    if (nowMins >= times[i] && nowMins < times[i + 1]) { beforeIdx = i; break; }
  }

  const beforeDot = dots[beforeIdx];
  const afterDot = dots[beforeIdx + 1];
  const range = times[beforeIdx + 1] - times[beforeIdx];
  const progress = range > 0 ? (nowMins - times[beforeIdx]) / range : 0;

  const beforeRect = beforeDot.getBoundingClientRect();
  const afterRect = afterDot.getBoundingClientRect();
  const timeline = card.querySelector('.td-timeline');
  const timelineRect = timeline.getBoundingClientRect();

  const beforeY = beforeRect.top + 18 - timelineRect.top;
  const afterY = afterRect.top + 18 - timelineRect.top;
  const knobY = beforeY + (afterY - beforeY) * progress;

  const knob = document.createElement('div');
  knob.className = 'td-now-knob';
  knob.style.top = `${knobY}px`;

  const label = document.createElement('span');
  label.className = 'td-now-label';
  label.textContent = formatClock(`${today.getHours()}:${String(today.getMinutes()).padStart(2, '0')}`);
  knob.appendChild(label);

  timeline.style.position = 'relative';
  timeline.appendChild(knob);
}

let dayCardManualSwitch = false;


// How close (px) the end of an open day must come to the bottom of the screen
// before the next day opens by itself.
const AUTO_OPEN_MARGIN = 48;

/**
 * Scrolling down to the end of an open day opens the next day, with the usual
 * open animation. The day just read stays open, so nothing above moves. A day
 * the traveller closed by hand is never reopened automatically. Exported for
 * tests.
 */
export function nextDayToAutoOpen(dayCards, viewportHeight) {
  const open = dayCards.filter(c => c.classList.contains('td-day-card--open'));
  const last = open[open.length - 1];
  if (!last) return null;
  const rect = last.getBoundingClientRect();
  if (rect.bottom > viewportHeight - AUTO_OPEN_MARGIN || rect.bottom < 0) return null;
  const next = dayCards[dayCards.indexOf(last) + 1];
  if (!next || next.classList.contains('td-day-card--open') || next.dataset.userClosed) return null;
  return next;
}

function setupDayScrollSpy(container) {
  const grid = container.querySelector('.td-day-grid');
  if (!grid) return null;

  let rafId = null;
  let lastY = window.scrollY;

  function tick() {
    rafId = null;
    const goingDown = window.scrollY > lastY;
    lastY = window.scrollY;
    if (dayCardManualSwitch || !grid.classList.contains('td-day-grid--has-open')) return;

    const dayCards = [...grid.querySelectorAll('.td-day-card:not(.td-day-card--section)')];
    let activeIdx = null;
    // The line a day has passed to be the one being read: 100 px, or under what a landing keeps pinned
    // (its day cards carry that height as their scroll margin), so the day just jumped to stays marked.
    const line = Math.max(100, (parseFloat(getComputedStyle(dayCards[0] ?? grid).scrollMarginTop) || 0) + 48);
    for (const card of dayCards) {
      const rect = card.getBoundingClientRect();
      if (rect.top <= line) activeIdx = card.dataset.dayIndex;
    }
    if (activeIdx !== null) updateSidebarActive(container, activeIdx);

    if (!goingDown || getPrefs().autoOpenNextDay === false) return;
    const next = nextDayToAutoOpen(dayCards, window.innerHeight);
    if (!next) return;
    openDayCard(grid, next);
    const h = next.querySelector('.td-day-card-header');
    h?.classList.add('td-day-card-header--entering');
    h?.addEventListener('animationend', () => h.classList.remove('td-day-card-header--entering'), { once: true });
    injectNowKnob(next);
  }

  function onScroll() {
    if (!rafId) rafId = requestAnimationFrame(tick);
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  return () => {
    window.removeEventListener('scroll', onScroll);
    if (rafId) cancelAnimationFrame(rafId);
  };
}

// Keep aria-expanded on every day-card header in sync with its card's actual
// open state. Called from every path that opens or closes cards (the header
// itself, the quick-checklist row, the sidebar, the today-jump, town chips).
function syncDayHeaderExpanded(grid) {
  if (!grid) return;
  grid.querySelectorAll('.td-day-card').forEach(card => {
    card.querySelector('.td-day-card-header')?.setAttribute('aria-expanded', String(card.classList.contains('td-day-card--open')));
  });
  syncSectionJumps(grid.closest('.td-wrap'));
}

// Un-stack the wallet and open just this card (plus any already open), so a
// tap never lays out the whole itinerary at once.
function openDayCard(grid, card) {
  if (!grid || !card) return;
  grid.classList.add('td-day-grid--has-open');
  card.classList.add('td-day-card--open');
  syncDayHeaderExpanded(grid);
}

function bindDayCards(container, animate = true) {
  const grid = container.querySelector('.td-day-grid');
  if (!grid) return;

  if (animate) {
    grid.querySelectorAll('.td-day-card').forEach(card => {
      card.addEventListener('animationend', () => {
        card.style.animation = 'none';
      }, { once: true });
    });
  }

  grid.querySelectorAll('.td-day-card-header').forEach(header => {
    // Make the header a real keyboard-operable control.
    header.setAttribute('role', 'button');
    header.setAttribute('tabindex', '0');
    header.setAttribute('aria-expanded', 'false');

    const toggle = () => {
      holdScrollSpy();
      const card = header.closest('.td-day-card');

      if (card.classList.contains('td-day-card--open')) {
        // A landing may hide a closed section card: focus goes back to the control that opened it.
        const opener = sectionOpeners.get(card);
        sectionOpeners.delete(card);
        if (opener) (opener.isConnected ? opener : container.querySelector(`[data-section-jump="${card.dataset.section}"]`))?.focus();
        // Close this day; restack the wallet once nothing is open. Closed by
        // hand, so scrolling past the day before never reopens it.
        card.classList.remove('td-day-card--open');
        card.dataset.userClosed = '1';
        if (!grid.querySelector('.td-day-card--open')) grid.classList.remove('td-day-grid--has-open');
        syncDayHeaderExpanded(grid);
        return;
      }

      const wasStacked = !grid.classList.contains('td-day-grid--has-open');
      delete card.dataset.userClosed;
      openDayCard(grid, card);
      const dayIdx = card.dataset.dayIndex;
      if (dayIdx != null) updateSidebarActive(container, dayIdx);
      setTimeout(() => {
        if (!card.isConnected) return;
        scrollCardToTop(card);
        injectNowKnob(card);
      }, wasStacked ? 380 : 60);
    };

    header.addEventListener('click', toggle);
    header.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
    });
  });
}

function activateTab(container, trip, target) {
  if (!showTab(container, target)) return;
  // Towns geocode lazily on first open (network cost), then cache.
  if (target === 'towns' && trip) loadTownsTab(container, trip);
}

function bindTabs(container, trip, signal) {
  // Square mode keeps its tab row as it was: no roving tabindex and no arrow keys (gate G2).
  if (!isSquareMode()) bindTabKeys(container, { signal });
  container.querySelectorAll('.td-tab').forEach(tab => {
    tab.addEventListener('click', () => activateTab(container, trip, tab.dataset.tab));
  });
}

// ===== Towns tab =====
// Every district/town/village the trip touches, as flip cards grouped by city.
// Front: locality name + venue taster over a place photo. Back: the days it's
// visited — tapping a day chip jumps to that day on the Plan tab.

let _townsLoaded = false;

// Compress consecutive visit days into range chips so a town visited daily
// shows "Day 5–9" instead of five chips crowding the card back. Each range
// jumps to its first day.
function dayRanges(days) {
  const ranges = [];
  for (const d of days) {
    const last = ranges[ranges.length - 1];
    if (last && d.dayNumber === last.end + 1) {
      last.end = d.dayNumber;
    } else {
      ranges.push({ start: d.dayNumber, end: d.dayNumber, dayIndex: d.dayIndex });
    }
  }
  return ranges.map(r => ({
    dayIndex: r.dayIndex,
    label: r.start === r.end ? `Day ${r.start}`
      : r.end === r.start + 1 ? `Day ${r.start}, ${r.end}`
      : `Days ${r.start} to ${r.end}`,
  }));
}

// Apply a resolved photo URL to a town card's photo layer.
function applyTownPhoto(card, url) {
  if (!url || !card.isConnected) return;
  const photo = card.querySelector('.td-town-photo');
  if (!photo) return;
  const img = new Image();
  img.onload = () => {
    photo.style.backgroundImage = `url('${url.replace(/'/g, "%27")}')`;
    photo.classList.add('td-town-photo--loaded');
  };
  img.src = url;
}

// Show each town card's photo. Trips with stored Storage URLs (data-town-stored)
// use them directly; legacy trips lazily resolve via the places-photo function.
function loadTownPhotos(host) {
  const cards = host.querySelectorAll('.td-town-card[data-town-photo]');
  if (!cards.length || host.closest('.td-photos-off')) return;
  const legacy = [];
  for (const card of cards) {
    if (card.dataset.townStored) applyTownPhoto(card, card.dataset.townStored);
    else legacy.push(card);
  }
  if (!legacy.length) return;
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      const card = entry.target;
      fetchPlacePhotoByQuery(card.dataset.townPhoto, null, 400, { kind: 'area' }).then(url => {
        applyTownPhoto(card, url);
      });
    }
  }, { rootMargin: '150px' });
  legacy.forEach(c => observer.observe(c));
}

// Map a raw activity category to a friendly "vibe" word for town tags.
const VIBE_BY_CATEGORY = {
  food: 'Food', restaurant: 'Food', cafe: 'Cafes', coffee: 'Cafes', bar: 'Nightlife',
  nightlife: 'Nightlife', culture: 'Culture', museum: 'Culture', gallery: 'Art',
  art: 'Art', shopping: 'Shopping', market: 'Markets', nature: 'Nature', park: 'Nature',
  beach: 'Beaches', sights: 'Sights', landmark: 'Sights', temple: 'Temples',
  spa: 'Wellness', wellness: 'Wellness',
};

// Categories that read as "eat & drink" vs "see & do" for the Discover rails.
const EAT_CATEGORIES = new Set(['food', 'restaurant', 'cafe', 'coffee', 'bar', 'nightlife', 'market', 'dining', 'dessert', 'street food']);

// Build a one-line "atmosphere" blurb for a town from its top vibes. Warm,
// second-person, derived (no backend); falls back gracefully with no vibes.
function townBlurb(name, vibes) {
  if (!vibes.length) return `A stop on your route worth a wander.`;
  const lead = vibes.slice(0, 2).map(v => v.toLowerCase()).join(' and ');
  return `Known for its ${lead}. A neighbourhood to slow down and explore.`;
}

// Derive per-town Discover detail: vibe tags, a blurb, and Eat & Drink / See & Do
// venue lists, all by matching activities to the town's geocoded cells. Pure
// render-time computation, no backend data needed.
function computeTownDetail(trip) {
  const townCells = collectTownCells(trip.extras);
  const acc = new Map(); // town -> { vibes:Map, eat:[], see:[], eatSeen:Set, seeSeen:Set }
  for (const d of trip.itinerary_days || []) {
    for (const a of d.activities || []) {
      const town = localityForActivity(a, townCells);
      if (!town) continue;
      if (!acc.has(town)) acc.set(town, { vibes: new Map(), eat: [], see: [], seen: new Set() });
      const t = acc.get(town);
      const cat = (a.category || '').toLowerCase();
      const vibe = VIBE_BY_CATEGORY[cat];
      if (vibe) t.vibes.set(vibe, (t.vibes.get(vibe) || 0) + 1);
      const label = a.venue_name || a.title;
      if (label && !t.seen.has(label)) {
        t.seen.add(label);
        const lat = Number(a.latitude), lng = Number(a.longitude);
        const mapsUrl = !isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0 ? `https://maps.google.com/?q=${lat},${lng}` : '';
        const entry = { label, category: cat, mapsUrl };
        if (EAT_CATEGORIES.has(cat)) { if (t.eat.length < 4) t.eat.push(entry); }
        else { if (t.see.length < 4) t.see.push(entry); }
      }
    }
  }
  const out = new Map();
  for (const [town, t] of acc) {
    const vibes = [...t.vibes.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(e => e[0]);
    out.set(town, { vibes, blurb: townBlurb(town, vibes), eat: t.eat, see: t.see });
  }
  return out;
}

async function loadTownsTab(container, trip) {
  if (_townsLoaded) return;
  _townsLoaded = true;
  const host = container.querySelector('#td-towns');
  if (!host) return;
  const townDetail = computeTownDetail(trip);

  // Fast path: towns were pre-computed at generation time (extras.towns).
  // Server records dayNumber only — resolve dayIndex against the loaded days.
  let groups = [];
  const precomputed = trip.extras?.towns;
  if (Array.isArray(precomputed) && precomputed.length > 0) {
    const indexByDayNumber = new Map(
      (trip.itinerary_days || []).map((d, i) => [d.day_number, i]));
    groups = precomputed.map(g => ({
      ...g,
      towns: (g.towns || []).map(t => ({
        ...t,
        days: (t.days || [])
          .filter(d => indexByDayNumber.has(d.dayNumber))
          .map(d => ({ dayNumber: d.dayNumber, dayIndex: indexByDayNumber.get(d.dayNumber) })),
      })).filter(t => t.days.length > 0),
    })).filter(g => g.towns.length > 0);
  }

  if (!groups.length) {
    // Legacy trip (or precompute failed): geocode on-device with a skeleton.
    host.innerHTML = `
      <p class="td-towns-intro">Mapping the neighbourhoods on your route…</p>
      <div class="td-towns-grid">
        ${Array.from({ length: 6 }, () => '<div class="td-town-card td-town-card--skeleton"><div class="shimmer" style="height:100%"></div></div>').join('')}
      </div>`;
    try {
      const { buildTownGroups } = await import('../services/town-mapper.js');
      groups = await buildTownGroups(trip, (done, total) => {
        const intro = host.querySelector('.td-towns-intro');
        if (intro) intro.textContent = `Mapping the neighbourhoods on your route… ${done}/${total}`;
      });
    } catch (e) {
      logger.warn('data', 'Towns build failed', { tripId: trip.id, error: e?.message });
    }
  }

  if (!groups.length) {
    host.innerHTML = `
      <div class="td-towns-empty">
        <div class="td-towns-empty-icon">${mdIcon(MD.place, 28)}</div>
        <p>We couldn't map this trip's neighbourhoods. Activities may be missing location data.</p>
      </div>`;
    return;
  }

  const showCityHeadings = groups.length > 1;
  let cardIdx = 0;
  const venueRail = (title, items) => items.length ? `
    <div class="td-town-rail">
      <span class="td-town-rail-title">${title}</span>
      <div class="td-town-rail-items">
        ${items.map(v => v.mapsUrl
          ? `<a class="td-town-venue-chip" href="${v.mapsUrl}" target="_blank" rel="noopener">${esc(v.label)}</a>`
          : `<span class="td-town-venue-chip">${esc(v.label)}</span>`).join('')}
      </div>
    </div>` : '';

  host.innerHTML = `
    <p class="td-towns-intro">${groups.reduce((n, g) => n + g.towns.length, 0)} neighbourhoods &amp; towns to discover on this trip. Tap a card to explore.</p>
    ${groups.map(g => `
      ${showCityHeadings ? `<h4 class="td-towns-city">${flagImg((trip.wizard_state?.destinations || []).find(d => d.name === g.city)?.flag, 18)} ${esc(g.city)}</h4>` : ''}
      <div class="td-towns-grid">
        ${g.towns.map(t => {
          const detail = townDetail.get(t.name) || { vibes: [], blurb: '', eat: [], see: [] };
          return `
          <div class="td-town-card" role="button" tabindex="0" aria-expanded="false"
               aria-label="${esc(t.name)}, explore this neighbourhood" style="--ti: ${cardIdx++}"
               data-town-photo="${esc(`${t.name} ${g.city || ''}`.trim())}" ${t.photo ? `data-town-stored="${esc(t.photo)}"` : ''}>
            <div class="td-town-flip">
              <div class="td-town-face td-town-front">
                <div class="td-town-photo"></div>
                <div class="td-town-front-content">
                  ${g.city ? `<span class="td-town-breadcrumb">${esc(g.city)}</span>` : ''}
                  <span class="td-town-name">${esc(t.name)}</span>
                  ${detail.vibes.length ? `<span class="td-town-vibes">${detail.vibes.map(v => `<span class="td-town-vibe">${esc(v)}</span>`).join('')}</span>` : ''}
                  ${detail.blurb ? `<span class="td-town-blurb">${esc(detail.blurb)}</span>` : ''}
                  <span class="td-town-count">${Number(t.activityCount) || 0} ${Number(t.activityCount) === 1 ? 'stop' : 'stops'}, tap to explore</span>
                </div>
              </div>
              <div class="td-town-face td-town-back">
                <span class="td-town-back-name">${esc(t.name)}</span>
                ${venueRail('Eat &amp; Drink', detail.eat)}
                ${venueRail('See &amp; Do', detail.see)}
                <span class="td-town-back-label">You're here on</span>
                <div class="td-town-days">
                  ${dayRanges(t.days).map(r => `
                    <button type="button" class="td-town-day" data-town-day-index="${Number(r.dayIndex) || 0}">${esc(r.label)}</button>
                  `).join('')}
                </div>
              </div>
            </div>
          </div>
        `; }).join('')}
      </div>
    `).join('')}`;

  loadTownPhotos(host);

  // Flip on tap/Enter/Space — one card open at a time keeps the grid tidy.
  const flip = (card, open) => {
    card.classList.toggle('td-town-card--flipped', open);
    card.setAttribute('aria-expanded', String(open));
  };
  host.querySelectorAll('.td-town-card').forEach(card => {
    const activate = (e) => {
      if (e.target.closest('.td-town-day')) return; // day chips handle themselves
      const willOpen = !card.classList.contains('td-town-card--flipped');
      host.querySelectorAll('.td-town-card--flipped').forEach(c => flip(c, false));
      flip(card, willOpen);
    };
    card.addEventListener('click', activate);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(e); }
    });
  });

  // Day chip: switch to Plan, open that day card, scroll to it
  // (same mechanics as the prep-checklist jump).
  host.querySelectorAll('[data-town-day-index]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const dayIndex = btn.dataset.townDayIndex;
      holdScrollSpy();
      container.querySelector('[data-tab="plan"]')?.click();
      // Double rAF: the plan panel flips from display:none on the click above;
      // scrolling must wait for the layout that follows it.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const card = container.querySelector(`.td-day-card[data-day-index="${dayIndex}"]`);
        if (!card) return;
        openDayCard(card.closest('.td-day-grid'), card);
        scrollCardToTop(card);
      }));
    });
  });

  // Square mode: page through town cards one at a time instead of scrolling.
  if (isSquareMode()) {
    wrapChildrenIntoDeck(host, { slideSelector: '.td-town-card', deckClass: 'td-towns-deck', label: 'Neighbourhoods' });
  }
}
