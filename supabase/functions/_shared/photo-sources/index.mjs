// The map and web photo sources, in the order they are tried (spec 002, D3):
// Google Places first (a monthly free allowance), Serper next (one-off free
// credits), then web image search with the vision check. Each adapter answers
// { status: 'found', photo, coords? } | { status: 'nothing' } | { status: 'unavailable', reason }.
import * as places from "./google-places.mjs";
import * as serper from "./serper-maps.mjs";
import * as tavily from "./tavily.mjs";
import * as brave from "./brave.mjs";

export const SOURCES = [places, serper, tavily, brave];
