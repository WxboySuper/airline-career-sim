import countryBorders from "../assets/natural-earth/ne_50m_admin_0_boundary_lines_land.geojson?url";
import stateBorders from "../assets/natural-earth/ne_50m_admin_1_states_provinces_lines.geojson?url";
import lakes from "../assets/natural-earth/ne_50m_lakes.geojson?url";
import land from "../assets/natural-earth/ne_50m_land.geojson?url";
import rivers from "../assets/natural-earth/ne_50m_rivers_lake_centerlines.geojson?url";

import type { NaturalEarthAssetUrls } from "./mapData";

/** Bundled local URLs for the offline Natural Earth base map layers. */
export const naturalEarthAssetUrls: NaturalEarthAssetUrls = {
  land,
  lakes,
  rivers,
  countryBorders,
  stateBorders
};
