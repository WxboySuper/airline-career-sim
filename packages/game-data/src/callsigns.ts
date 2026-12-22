/** Words for made-up radio call signs: birds, weather, land, sky and river country. */
const CALL_SIGN_WORDS = `
Kestrel Osprey Harrier Merlin Kingfisher Sandpiper Killdeer Meadowlark Bobolink Grosbeak Junco
Nuthatch Waxwing Oriole Tanager Vireo Warbler Curlew Godwit Avocet Plover Tern Grebe Goshawk
Nighthawk Sparrowhawk Redtail Goldfinch Bluebird Chickadee Flicker Phoebe Pipit Dunlin Teal
Pintail Canvasback Goldeneye Merganser Bittern Egret Sandhill Whooper Trumpeter Snowgoose

Tailwind Crosswind Updraft Thermal Squall Zephyr Chinook Derecho Stratus Nimbus Cumulus
Anvil Sleet Hoarfrost Rime Thunderhead Lightning Rainshaft Sundog Solstice Equinox
Daybreak Sundown Twilight Moonrise Halo Mistral Gale Flurry Drizzle

Prairie Tallgrass Bluestem Switchgrass Coneflower Sunflower Clover Sorghum Haymaker Harvest
Furrow Windrow Silo Grainbelt Homestead Threshold Orchard Cedar Hickory Sycamore Cottonwood
Ironwood Buckeye Sumac Juniper Tamarack Hawthorn Basswood Chokecherry Elderberry

Limestone Sandstone Flint Quartz Granite Basalt Driftless Bluff Hollow Ridgeline Coulee Butte
Mesquite Dogwood Palisade Moraine Esker Loess Outcrop Saddle

Oxbow Riverbend Confluence Sandbar Levee Ferry Landing Millrace Spillway Backwater Headwater
Shoal Narrows Portage Voyageur Keelboat Paddlewheel

Lantern Signal Semaphore Courier Dispatch Postrider Wayfarer Outrider Pathfinder Surveyor
Trailhead Milepost Junction Crossroads Waypost Roundhouse Caboose Telegraph Compass Sextant
Meridian Longitude Vantage Outpost Lookout Watchtower Weathervane Windmill Lighthouse

Polaris Vega Altair Rigel Lyra Orion Perseid Leonid Comet Zenith Parallax
`
  .trim()
  .split(/\s+/);

/** Two-word call signs, for a bit of variety. */
const CALL_SIGN_PAIRS = [
  "Corn Belt",
  "Red Barn",
  "County Line",
  "Gravel Road",
  "Water Tower",
  "North Fork",
  "South Fork",
  "Blue Heron",
  "Night Mail",
  "First Light",
  "Long Haul",
  "High Plains",
  "Big Sky",
  "Iron Bridge",
  "Short Field",
  "Farm Hand",
  "Grass Strip",
  "Prairie Dog",
  "Snow Fence",
  "Quiet River"
];

/** Pool of fictional radio call signs offered when founding an airline. */
export const CALL_SIGN_POOL: readonly string[] = [
  ...new Set([...CALL_SIGN_WORDS, ...CALL_SIGN_PAIRS])
];

/** Endings that turn a call sign into an airline name. */
export const AIRLINE_NAME_SUFFIXES = [
  "Air",
  "Airways",
  "Airlines",
  "Air Lines",
  "Aviation",
  "Air Service",
  "Air Express",
  "Air Link"
] as const;

/** An airline name and the radio call sign that goes with it. */
export interface AirlineNameSuggestion {
  airlineName: string;
  callsign: string;
}

const pickFrom = (options: readonly string[], random: () => number): string => {
  const picked = options[Math.floor(random() * options.length)];
  if (!picked) throw new Error("There are no names to pick from.");
  return picked;
};

/**
 * Suggests a matching airline name and call sign.
 *
 * @param current - Call sign already entered, which is never suggested again.
 * @param random - Source of randomness in [0, 1).
 * @returns An airline name built on its call sign.
 */
export function pickAirlineName(
  current = "",
  random: () => number = Math.random
): AirlineNameSuggestion {
  const taken = current.trim().toLowerCase();
  const callsign = pickFrom(
    CALL_SIGN_POOL.filter((word) => word.toLowerCase() !== taken),
    random
  );
  return { callsign, airlineName: `${callsign} ${pickFrom(AIRLINE_NAME_SUFFIXES, random)}` };
}
