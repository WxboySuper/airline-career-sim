/** Words for made-up radio call signs: birds, weather, land, sky and river country. */
const CALL_SIGN_WORDS = `
Kestrel Osprey Harrier Merlin Kingfisher Sandpiper Killdeer Meadowlark Bobolink Grosbeak Junco
Nuthatch Waxwing Oriole Tanager Vireo Warbler Curlew Godwit Avocet Plover Tern Grebe Goshawk
Nighthawk Sparrowhawk Redtail Goldfinch Bluebird Chickadee Flicker Phoebe Pipit Dunlin Teal
Pintail Canvasback Goldeneye Merganser Bittern Egret Sandhill Whooper Trumpeter Snowgoose

Tailwind Crosswind Updraft Thermal Squall Zephyr Chinook Derecho Cirrus Stratus Nimbus Cumulus
Anvil Sleet Hoarfrost Rime Thunderhead Lightning Rainshaft Sundog Aurora Solstice Equinox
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

Polaris Vega Altair Rigel Lyra Orion Perseid Leonid Comet Nova Zenith Parallax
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

/**
 * Picks a call sign from the pool.
 *
 * @param current - Call sign already entered, which is never returned again.
 * @param random - Source of randomness in [0, 1).
 * @returns A call sign different from the current one.
 */
export function pickCallSign(current = "", random: () => number = Math.random): string {
  const taken = current.trim().toLowerCase();
  const options = CALL_SIGN_POOL.filter((callSign) => callSign.toLowerCase() !== taken);
  const picked = options[Math.floor(random() * options.length)];
  if (!picked) throw new Error("The call sign pool is empty.");
  return picked;
}
