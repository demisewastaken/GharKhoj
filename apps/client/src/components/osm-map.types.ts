import type { CampusId, RoomListing } from '@/lib/listings';

export interface OsmMapProps {
  listings: RoomListing[];
  selectedCampus?: CampusId;
  onSelectListing?: (listing: RoomListing) => void;
  centerLng?: number;
  centerLat?: number;
  zoom?: number;
}

/**
 * OpenFreeMap vector tile style for crisp, high-DPI street names, chowks, and landmarks.
 */
export const VECTOR_MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

/**
 * Raster fallback used only if the vector style fails to load.
 */
export const OSM_RASTER_FALLBACK_STYLE = {
  version: 8 as const,
  sources: {
    osm: {
      type: 'raster' as const,
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors',
    },
  },
  layers: [
    {
      id: 'osm-tiles',
      type: 'raster' as const,
      source: 'osm',
      minzoom: 0,
      maxzoom: 19,
    },
  ],
};
