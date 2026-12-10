import type { CampusId, RoomListing } from '@/lib/listings';

export interface MapFocusCoords {
  latitude: number;
  longitude: number;
  zoom?: number;
}

export interface OsmMapProps {
  listings: RoomListing[];
  selectedCampus?: CampusId;
  focusedListingId?: string;
  focusCoords?: MapFocusCoords;
  onSelectListing?: (listing: RoomListing) => void;
  onFocusListing?: (listing: RoomListing) => void;
  centerLng?: number;
  centerLat?: number;
  zoom?: number;
  height?: number;
}

/**
 * Standard OpenStreetMap raster tiles (no Web Worker required in Metro bundles).
 */
export const OPENFREEMAP_VECTOR_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

export const CARTO_RETINA_MAP_STYLE = {
  version: 8 as const,
  sources: {
    carto: {
      type: 'raster' as const,
      tiles: [
        'https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png',
        'https://b.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png',
        'https://c.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png',
      ],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors © CARTO',
    },
  },
  layers: [
    {
      id: 'carto-retina-tiles',
      type: 'raster' as const,
      source: 'carto',
      minzoom: 0,
      maxzoom: 20,
    },
  ],
};

export const OSM_MAP_STYLE = {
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
