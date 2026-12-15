import React, { useState, useRef, useEffect, useMemo } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Navigation,
  Compass,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Layers,
  Crosshair,
  Clock,
  MapPin,
  X,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { NatureEvent, LocationType, Borough } from '../types/natureEvents';
import { TRANSIT_HUBS } from '../data/transitHubs';
import { getTransitForEvent, getEventTimeBreakdown, isVirtualEvent } from '../utils/transitUtils';

interface InteractiveMapProps {
  events: NatureEvent[];
  transitHubId: string;
  onSelectEvent: (event: NatureEvent) => void;
  selectedBorough?: Borough | 'All';
  onSelectBorough?: (b: Borough | 'All') => void;
  showBoroughChips?: boolean;
  onBoundsEventsChange?: (visibleEvents: NatureEvent[]) => void;
  areaListTitle?: string;
}

type TileStyleId = 'topo' | 'streets';

const TILE_LAYERS: Record<
  TileStyleId,
  { label: string; url: string; attribution: string; maxZoom: number }
> = {
  topo: {
    label: 'Parks & Topo',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ, TomTom, Intermap, USGS, NYC',
    maxZoom: 19,
  },
  streets: {
    label: 'Street Detail',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Source: Esri, HERE, Garmin, USGS, Intermap, NPS',
    maxZoom: 19,
  },
};

const LOCATION_COLORS: Record<LocationType, { bg: string; border: string; text: string }> = {
  'Public Park': { bg: '#15803d', border: '#14532d', text: '#dcfce7' },
  'Community Garden': { bg: '#d97706', border: '#b45309', text: '#fef3c7' },
  'Botanical Garden': { bg: '#0d9488', border: '#0f766e', text: '#ccfbf1' },
  'Urban Farm': { bg: '#65a30d', border: '#4d7c0f', text: '#ecfccb' },
  'Rooftop Farm': { bg: '#16a34a', border: '#15803d', text: '#dcfce7' },
  'Hydroponic or Aquaponic Farm': { bg: '#0284c7', border: '#0369a1', text: '#e0f2fe' },
  'Wildlife Sanctuary & Nature Center': { bg: '#4338ca', border: '#3730a3', text: '#e0e7ff' },
};

const BOROUGH_PRESETS: Record<
  Borough | 'All',
  { center: [number, number]; zoom: number; label: string }
> = {
  All: { center: [40.7128, -73.96], zoom: 11, label: 'All NYC' },
  Manhattan: { center: [40.7731, -73.9712], zoom: 12, label: 'Manhattan' },
  Brooklyn: { center: [40.6501, -73.9496], zoom: 12, label: 'Brooklyn' },
  Bronx: { center: [40.8448, -73.8648], zoom: 12, label: 'Bronx' },
  Queens: { center: [40.7282, -73.7949], zoom: 12, label: 'Queens' },
  'Staten Island': { center: [40.5795, -74.1502], zoom: 12, label: 'Staten Island' },
};

const NYC_BOUNDS: L.LatLngBoundsExpression = [
  [40.44, -74.32],
  [40.97, -73.64],
];

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const InteractiveMap: React.FC<InteractiveMapProps> = ({
  events,
  transitHubId,
  onSelectEvent,
  selectedBorough = 'All',
  onSelectBorough,
  showBoroughChips = true,
  onBoundsEventsChange,
  areaListTitle = 'Events in Map Area',
}) => {
  const [activePinEvent, setActivePinEvent] = useState<NatureEvent | null>(null);
  const [mapBounds, setMapBounds] = useState<L.LatLngBounds | null>(null);
  const [tileStyle, setTileStyle] = useState<TileStyleId>('topo');
  const [isLegendOpen, setIsLegendOpen] = useState<boolean>(true);
  const [currentZoom, setCurrentZoom] = useState<number>(
    showBoroughChips ? BOROUGH_PRESETS[selectedBorough]?.zoom ?? 11 : 11
  );

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const hubLayerRef = useRef<L.LayerGroup | null>(null);
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const listItemRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const currentHub = useMemo(
    () => TRANSIT_HUBS.find((h) => h.id === transitHubId) || TRANSIT_HUBS[0],
    [transitHubId]
  );

  // Clear active pin only if it is no longer present in the current events dataset.
  // Never force-select a default event when activePinEvent is null so unselecting works cleanly.
  useEffect(() => {
    setActivePinEvent((prev) => {
      if (!prev) return null;
      return events.find((e) => e.id === prev.id) || null;
    });
  }, [events]);

  // Smoothly scroll the right-side event list to the selected pin's row without jumping the outer window
  useEffect(() => {
    if (!activePinEvent) return;
    const container = listContainerRef.current;
    const itemEl = listItemRefs.current[activePinEvent.id];
    if (!container || !itemEl) return;

    const containerRect = container.getBoundingClientRect();
    const itemRect = itemEl.getBoundingClientRect();
    const offsetTop = itemRect.top - containerRect.top + container.scrollTop;
    const targetTop = Math.max(
      0,
      offsetTop - container.clientHeight / 2 + itemEl.clientHeight / 2
    );
    container.scrollTo({ top: targetTop, behavior: 'smooth' });
  }, [activePinEvent]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const initialPreset = showBoroughChips
      ? BOROUGH_PRESETS[selectedBorough] || BOROUGH_PRESETS.All
      : BOROUGH_PRESETS.All;

    const map = L.map(mapContainerRef.current, {
      center: initialPreset.center,
      zoom: initialPreset.zoom,
      minZoom: 10,
      maxZoom: 18,
      maxBounds: NYC_BOUNDS,
      maxBoundsViscosity: 0.85,
      zoomControl: false,
      attributionControl: true,
    });

    const initialTiles = TILE_LAYERS[tileStyle];
    const layer = L.tileLayer(initialTiles.url, {
      attribution: initialTiles.attribution,
      maxZoom: initialTiles.maxZoom,
    }).addTo(map);

    const hubLayer = L.layerGroup().addTo(map);
    const markersLayer = L.layerGroup().addTo(map);

    const syncBounds = () => {
      const bounds = map.getBounds();
      if (bounds) {
        setMapBounds(bounds);
      }
    };

    map.whenReady(syncBounds);
    syncBounds();

    map.on('moveend', syncBounds);
    map.on('zoomend', () => {
      setCurrentZoom(map.getZoom());
      syncBounds();
    });

    map.on('click', () => {
      setActivePinEvent(null);
    });

    mapInstanceRef.current = map;
    tileLayerRef.current = layer;
    hubLayerRef.current = hubLayer;
    markersLayerRef.current = markersLayer;

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
      syncBounds();
    });
    resizeObserver.observe(mapContainerRef.current);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapInstanceRef.current = null;
      tileLayerRef.current = null;
      hubLayerRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  // Switch tile layer cleanly when tileStyle changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const config = TILE_LAYERS[tileStyle];
    const newLayer = L.tileLayer(config.url, {
      attribution: config.attribution,
      maxZoom: config.maxZoom,
    }).addTo(map);
    newLayer.bringToBack();
    tileLayerRef.current = newLayer;
  }, [tileStyle]);

  // Smoothly focus borough when selectedBorough changes (only when borough chips are active)
  useEffect(() => {
    if (!showBoroughChips) return;
    const map = mapInstanceRef.current;
    if (!map) return;
    const preset = BOROUGH_PRESETS[selectedBorough];
    if (preset) {
      map.flyTo(preset.center, preset.zoom, { duration: 0.65 });
    }
  }, [selectedBorough, showBoroughChips]);

  // Compute events currently inside the visible map bounding box
  const eventsInBounds = useMemo(() => {
    if (!mapBounds) return events;
    return events.filter((evt) => {
      const { lat, lng } = evt.coordinates;
      if (typeof lat !== 'number' || typeof lng !== 'number' || isNaN(lat) || isNaN(lng)) {
        return false;
      }
      return mapBounds.contains([lat, lng]);
    });
  }, [events, mapBounds]);

  const legendEntries = useMemo(() => {
    const counts = new Map<LocationType, number>();
    for (const evt of events) {
      if (isVirtualEvent(evt)) continue;
      counts.set(evt.locationType, (counts.get(evt.locationType) || 0) + 1);
    }
    const allTypes = Object.keys(LOCATION_COLORS) as LocationType[];
    const activeTypes = allTypes.filter((type) => (counts.get(type) || 0) > 0);
    const typesToShow = activeTypes.length > 0 ? activeTypes : allTypes;
    return typesToShow.map((type) => ({
      type,
      colors: LOCATION_COLORS[type],
      count: counts.get(type) || 0,
    }));
  }, [events]);

  const onBoundsEventsChangeRef = useRef(onBoundsEventsChange);
  onBoundsEventsChangeRef.current = onBoundsEventsChange;

  useEffect(() => {
    onBoundsEventsChangeRef.current?.(eventsInBounds);
  }, [eventsInBounds]);

  // Render transit hub origin marker
  useEffect(() => {
    const hubLayer = hubLayerRef.current;
    if (!hubLayer || !currentHub) return;

    hubLayer.clearLayers();

    const hubIcon = L.divIcon({
      className: 'wildnyc-hub-marker',
      html: `<div style="width:18px;height:18px;border-radius:9999px;background:#1C1917;border:2.5px solid #FFFFFF;box-shadow:0 2px 6px rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;"><div style="width:6px;height:6px;border-radius:9999px;background:#34D399;"></div></div>`,
      iconSize: [18, 18],
      iconAnchor: [9, 9],
    });

    const hubMarker = L.marker([currentHub.coordinates.lat, currentHub.coordinates.lng], {
      icon: hubIcon,
      zIndexOffset: 500,
    });

    hubMarker.on('click', (e: L.LeafletMouseEvent) => {
      L.DomEvent.stopPropagation(e);
    });

    hubMarker.bindTooltip(
      `<div style="line-height:1.3;">
        <div style="font-size:10px;text-transform:uppercase;letter-spacing:0.04em;color:#6EE7B7;">Transit Start</div>
        <div>${escapeHtml(currentHub.name)}</div>
      </div>`,
      {
        direction: 'top',
        offset: [0, -10],
        className: 'wildnyc-map-tooltip',
      }
    );

    hubLayer.addLayer(hubMarker);
  }, [currentHub]);

  // Render event pins
  useEffect(() => {
    const markersLayer = markersLayerRef.current;
    if (!markersLayer) return;

    markersLayer.clearLayers();

    // Sort so active pin renders last (on top)
    const orderedEvents = [...events].sort((a, b) => {
      if (a.id === activePinEvent?.id) return 1;
      if (b.id === activePinEvent?.id) return -1;
      return 0;
    });

    orderedEvents.forEach((evt) => {
      if (isVirtualEvent(evt)) {
        return;
      }
      const { lat, lng } = evt.coordinates;
      if (typeof lat !== 'number' || typeof lng !== 'number' || isNaN(lat) || isNaN(lng)) {
        return;
      }

      const isSelected = activePinEvent?.id === evt.id;
      const style = LOCATION_COLORS[evt.locationType] || {
        bg: '#10b981',
        border: '#047857',
        text: '#ecfdf5',
      };

      const tr = getTransitForEvent(evt, transitHubId);

      // Subtle outer selection halo for active pin
      if (isSelected) {
        const halo = L.circleMarker([lat, lng], {
          radius: 15,
          color: style.bg,
          weight: 2,
          opacity: 0.45,
          fillColor: style.bg,
          fillOpacity: 0.2,
          interactive: false,
        });
        markersLayer.addLayer(halo);
      }

      const marker = L.circleMarker([lat, lng], {
        radius: isSelected ? 9.5 : 7,
        color: isSelected ? '#1C1917' : '#FFFFFF',
        weight: isSelected ? 2.5 : 2,
        opacity: 1,
        fillColor: style.bg,
        fillOpacity: 0.95,
      });

      const label = evt.venueName || evt.title;
      const displayLabel = label.length > 36 ? label.slice(0, 35) + '…' : label;

      marker.bindTooltip(
        `<div style="line-height:1.35;">
          <div>${escapeHtml(displayLabel)}</div>
          <div style="font-size:10px;color:#A7F3D0;font-weight:500;">${tr.durationMinutes} min transit · ${escapeHtml(evt.locationType)}</div>
        </div>`,
        {
          direction: 'top',
          offset: [0, -8],
          className: 'wildnyc-map-tooltip',
        }
      );

      marker.on('mouseover', () => {
        if (!isSelected) {
          marker.setRadius(9);
        }
        marker.bringToFront();
      });

      marker.on('mouseout', () => {
        if (!isSelected) {
          marker.setRadius(7);
        }
      });

      marker.on('click', (e: L.LeafletMouseEvent) => {
        L.DomEvent.stopPropagation(e);
        setActivePinEvent(evt);
      });

      markersLayer.addLayer(marker);
      if (isSelected) {
        marker.bringToFront();
      }
    });
  }, [events, activePinEvent, transitHubId]);

  const handleZoomIn = () => {
    mapInstanceRef.current?.zoomIn();
  };

  const handleZoomOut = () => {
    mapInstanceRef.current?.zoomOut();
  };

  const handleResetView = () => {
    if (showBoroughChips && selectedBorough !== 'All') {
      onSelectBorough?.('All');
    }
    const preset = BOROUGH_PRESETS.All;
    mapInstanceRef.current?.flyTo(preset.center, preset.zoom, { duration: 0.65 });
  };

  const handleFitResults = () => {
    const map = mapInstanceRef.current;
    if (!map || events.length === 0) return;
    const validPoints = events
      .filter((e) => !isVirtualEvent(e) && !isNaN(e.coordinates.lat) && !isNaN(e.coordinates.lng))
      .map((e) => [e.coordinates.lat, e.coordinates.lng] as [number, number]);
    if (validPoints.length === 1) {
      map.flyTo(validPoints[0], 14, { duration: 0.6 });
    } else if (validPoints.length > 1) {
      map.flyToBounds(validPoints, { padding: [48, 48], maxZoom: 15, duration: 0.65 });
    }
  };

  const handleBoroughChipClick = (b: Borough | 'All') => {
    onSelectBorough?.(b);
    const preset = BOROUGH_PRESETS[b];
    if (preset && mapInstanceRef.current) {
      mapInstanceRef.current.flyTo(preset.center, preset.zoom, { duration: 0.65 });
    }
  };

  const handleFocusActiveEvent = (evt: NatureEvent) => {
    setActivePinEvent(evt);
    mapInstanceRef.current?.flyTo([evt.coordinates.lat, evt.coordinates.lng], 15, {
      duration: 0.55,
    });
  };

  return (
    <div className="bg-white border border-stone-200 rounded-xl overflow-hidden shadow-xs flex flex-col sm:flex-row sm:h-[600px]">
      {/* Left Side: Interactive Leaflet Map Canvas (isolated stacking context so modals stay above map panes) */}
      <div className="flex-1 min-w-0 relative isolate z-0 min-h-[380px] sm:min-h-0 sm:h-full bg-[#E6EEF4]">
        <div
          ref={mapContainerRef}
          className="w-full h-full min-h-[380px] sm:min-h-full"
          aria-label="Interactive NYC Nature Events Street Map"
        />

        {/* Top Left Overlay: Title & Quick Borough Focus Chips */}
        <div className="absolute top-3 left-3 z-[450] flex flex-col gap-2 max-w-[calc(100%-5.5rem)] pointer-events-none">
          <div className="bg-white/95 backdrop-blur-md border border-stone-200 rounded-lg px-3 py-2 shadow-sm text-xs space-y-0.5 pointer-events-auto max-w-xs">
            <div className="flex items-center gap-1.5 font-bold text-stone-900">
              <Compass className="w-4 h-4 text-emerald-800 shrink-0" />
              <span>NYC Green Spaces & Sanctuaries</span>
            </div>
            <p className="text-[11px] text-stone-500 leading-tight tabular-nums">
              {eventsInBounds.length} of {events.length} in map area · Start: {currentHub.name}
            </p>
          </div>

          {showBoroughChips && (
            <div className="flex items-center gap-1 flex-wrap bg-white/95 backdrop-blur-md p-1 border border-stone-200/90 rounded-md shadow-xs pointer-events-auto w-fit">
              {(['All', 'Manhattan', 'Brooklyn', 'Bronx', 'Queens', 'Staten Island'] as const).map(
                (b) => {
                  const isSelected = selectedBorough === b;
                  return (
                    <button
                      key={b}
                      type="button"
                      onClick={() => handleBoroughChipClick(b)}
                      className={`px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#1B3C2C] text-white font-semibold'
                          : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
                      }`}
                    >
                      {b === 'All' ? 'All NYC' : b}
                    </button>
                  );
                }
              )}
            </div>
          )}

          {/* Map Legend directly beneath the top-left info box */}
          <div className="bg-white/95 backdrop-blur-md border border-stone-200 rounded-lg shadow-sm text-[11px] max-w-[240px] w-fit pointer-events-auto">
            <button
              type="button"
              onClick={() => setIsLegendOpen((prev) => !prev)}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 font-semibold text-stone-800 hover:bg-stone-50 rounded-lg transition-colors cursor-pointer"
              aria-expanded={isLegendOpen}
            >
              <span className="flex items-center gap-1.5">
                <span className="flex items-center -space-x-1">
                  {legendEntries.slice(0, 3).map((entry) => (
                    <span
                      key={entry.type}
                      className="w-2.5 h-2.5 rounded-full border border-white"
                      style={{ backgroundColor: entry.colors.bg }}
                    />
                  ))}
                </span>
                <span>Map Legend</span>
              </span>
              {isLegendOpen ? (
                <ChevronUp className="w-3.5 h-3.5 text-stone-500 shrink-0" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-stone-500 shrink-0" />
              )}
            </button>

            {isLegendOpen && (
              <div className="px-2.5 pb-2.5 pt-1 border-t border-stone-100 flex flex-col gap-1">
                <div className="flex items-center gap-1.5 pb-1 border-b border-stone-100">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0 bg-stone-900 ring-2 ring-emerald-400/70" />
                  <span className="text-stone-700 font-medium truncate">
                    Transit Start ({currentHub.name})
                  </span>
                </div>
                {legendEntries.map(({ type, colors, count }) => (
                  <div key={type} className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-white shadow-2xs"
                        style={{ backgroundColor: colors.bg }}
                      />
                      <span className="text-stone-700 truncate">{type}</span>
                    </div>
                    {events.length > 0 && (
                      <span className="text-[10px] font-mono text-stone-400 tabular-nums shrink-0">
                        {count}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Top Right Overlay: Zoom Toolbar */}
        <div className="absolute top-3 right-3 z-[450] flex flex-col items-end gap-2">
          <div className="flex flex-col items-center bg-white/95 backdrop-blur-md border border-stone-200 rounded-lg shadow-sm overflow-hidden text-stone-700">
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={currentZoom >= 18}
              className="p-2 hover:bg-stone-100 active:bg-stone-200 disabled:opacity-35 transition-colors cursor-pointer"
              title="Zoom In"
              aria-label="Zoom In"
            >
              <ZoomIn className="w-4 h-4 text-stone-800" />
            </button>

            <div
              className="px-2 py-0.5 text-[10px] font-mono font-semibold text-stone-600 border-y border-stone-200 bg-stone-50/90 select-none tabular-nums w-full text-center"
              title="Current Map Zoom Level"
            >
              Z{currentZoom}
            </div>

            <button
              type="button"
              onClick={handleZoomOut}
              disabled={currentZoom <= 10}
              className="p-2 hover:bg-stone-100 active:bg-stone-200 disabled:opacity-35 transition-colors cursor-pointer"
              title="Zoom Out"
              aria-label="Zoom Out"
            >
              <ZoomOut className="w-4 h-4 text-stone-800" />
            </button>

            {events.length > 0 && (
              <button
                type="button"
                onClick={handleFitResults}
                className="p-2 border-t border-stone-200 hover:bg-stone-100 text-stone-700 transition-colors cursor-pointer w-full flex items-center justify-center"
                title="Fit map to all filtered events"
                aria-label="Fit map to all filtered events"
              >
                <Crosshair className="w-3.5 h-3.5 text-emerald-800" />
              </button>
            )}

            <button
              type="button"
              onClick={handleResetView}
              className="p-1.5 border-t border-stone-200 hover:bg-stone-100 text-[10px] font-semibold text-emerald-900 flex items-center gap-1 transition-colors cursor-pointer w-full justify-center"
              title="Reset view to all five boroughs"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Bottom Right Overlay: Map Layer Switcher (shifted above Leaflet attribution) */}
        <div className="absolute bottom-9 right-3 z-[450] bg-white/95 backdrop-blur-md border border-stone-200 rounded-md p-1 shadow-xs flex items-center gap-1">
          <Layers className="w-3.5 h-3.5 text-stone-500 ml-1 shrink-0" />
          {(Object.keys(TILE_LAYERS) as TileStyleId[]).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setTileStyle(id)}
              className={`px-2 py-0.5 rounded text-[10px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                tileStyle === id
                  ? 'bg-stone-900 text-white'
                  : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
              }`}
            >
              {TILE_LAYERS[id].label}
            </button>
          ))}
        </div>

        {/* Pop-out Floating Quick Info Box on Map when a pin is selected */}
        {activePinEvent && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute bottom-3 left-3 right-3 sm:right-auto sm:w-80 z-[460] bg-white/98 backdrop-blur-md border border-stone-200 rounded-xl p-3.5 shadow-lg space-y-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="text-[11px] text-stone-500 flex items-center gap-1.5 flex-wrap">
                <span className="font-semibold text-emerald-900">{activePinEvent.borough}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{activePinEvent.locationType}</span>
              </div>
              <button
                type="button"
                onClick={() => setActivePinEvent(null)}
                className="p-1 -m-1 text-stone-400 hover:text-stone-800 rounded transition-colors cursor-pointer shrink-0"
                title="Unselect pin"
                aria-label="Unselect pin"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <h4 className="text-sm font-serif font-bold text-stone-900 leading-snug">
                {activePinEvent.title}
              </h4>
              <p className="text-[11px] text-stone-600 mt-0.5 truncate">
                {activePinEvent.venueName}
              </p>
            </div>

            {(() => {
              const tb = getEventTimeBreakdown(activePinEvent, transitHubId);
              return (
                <div className="flex items-center justify-between text-[11px] text-stone-600 bg-stone-50 border border-stone-200/80 rounded-md px-2.5 py-1.5 tabular-nums">
                  <span className="inline-flex items-center gap-1 truncate">
                    <Clock className="w-3 h-3 text-stone-400 shrink-0" />
                    <span className="truncate">
                      {activePinEvent.nextDate} · {activePinEvent.timeString || 'Hours not listed'}
                    </span>
                  </span>
                  <span className="font-mono font-semibold text-emerald-900 shrink-0 ml-2">
                    <Navigation className="w-3 h-3 inline mr-0.5" />
                    {tb.isVirtual ? 'Online (no transit)' : tb.formattedOneWay}
                  </span>
                </div>
              );
            })()}

            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => handleFocusActiveEvent(activePinEvent)}
                className="px-2.5 py-1.5 text-xs font-medium text-stone-700 bg-white hover:bg-stone-100 border border-stone-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Center Pin
              </button>
              <button
                type="button"
                onClick={() => onSelectEvent(activePinEvent)}
                className="flex-1 py-1.5 px-3 text-xs font-semibold text-white bg-[#1B3C2C] hover:bg-[#12281D] rounded-md transition-colors text-center shadow-xs whitespace-nowrap cursor-pointer"
              >
                Open Event Details
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Right Side: Live Map-Bounds Events List */}
      <div className="w-full sm:w-[300px] md:w-[350px] lg:w-[400px] shrink-0 border-t sm:border-t-0 sm:border-l border-stone-200 p-4 sm:p-5 flex flex-col bg-stone-50 sm:h-full overflow-hidden">
        <div className="flex items-start justify-between gap-2 border-b border-stone-200 pb-3 shrink-0">
          <div>
            <h3 className="text-base font-serif font-bold text-stone-900">
              {areaListTitle}
            </h3>
            <p className="text-[11px] text-stone-500 mt-0.5">
              Pan or zoom the map · Click an event to view full details
            </p>
          </div>
          <span className="font-mono text-xs font-bold text-emerald-900 tabular-nums whitespace-nowrap shrink-0 pt-0.5">
            {eventsInBounds.length} / {events.length}
          </span>
        </div>

        {eventsInBounds.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-lg p-8 text-center space-y-3 my-auto">
            <MapPin className="w-7 h-7 text-stone-300 mx-auto" />
            <div className="space-y-1">
              <p className="text-sm font-serif font-semibold text-stone-800">
                {events.length === 0
                  ? 'No events match your active filters'
                  : 'No events in this map area'}
              </p>
              <p className="text-xs text-stone-500">
                {events.length === 0
                  ? 'Try adjusting or resetting your filter criteria above.'
                  : 'Zoom out or pan the map to view nearby gardens and park events.'}
              </p>
            </div>
            {events.length > 0 && (
              <button
                type="button"
                onClick={handleResetView}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-[#1B3C2C] hover:bg-[#12281D] rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                Reset to All NYC
              </button>
            )}
          </div>
        ) : (
          <div
            ref={listContainerRef}
            className="mt-3 bg-white border border-stone-200 rounded-lg divide-y divide-stone-200 flex-1 min-h-0 max-h-[420px] sm:max-h-none overflow-y-auto"
          >
            {eventsInBounds.map((evt) => {
              const style = LOCATION_COLORS[evt.locationType] || {
                bg: '#10b981',
                border: '#047857',
                text: '#ecfdf5',
              };
              const tr = getTransitForEvent(evt, transitHubId);
              const isPinActive = activePinEvent?.id === evt.id;

              return (
                <div
                  key={evt.id}
                  ref={(el) => {
                    listItemRefs.current[evt.id] = el;
                  }}
                  onClick={() => {
                    setActivePinEvent(evt);
                    onSelectEvent(evt);
                  }}
                  className={`p-3.5 transition-colors cursor-pointer space-y-1.5 ${
                    isPinActive
                      ? 'bg-emerald-50/80 ring-1 ring-inset ring-emerald-700/35 hover:bg-emerald-50'
                      : 'hover:bg-stone-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-stone-500">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: style.bg }}
                      />
                      {isVirtualEvent(evt) ? (
                        <span className="font-semibold text-emerald-900 truncate">
                          Virtual / Online
                        </span>
                      ) : (
                        <>
                          <span className="font-semibold text-emerald-900 shrink-0">
                            {evt.borough}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{evt.locationType}</span>
                        </>
                      )}
                    </div>
                    <span className="font-mono font-semibold text-stone-700 tabular-nums whitespace-nowrap shrink-0">
                      {isVirtualEvent(evt) ? 'Online (no transit)' : `${tr.durationMinutes}m transit`}
                    </span>
                  </div>

                  <h4 className="text-sm font-serif font-semibold text-stone-900 leading-snug">
                    {evt.title}
                  </h4>

                  <div className="flex items-center justify-between gap-2 text-[11px] text-stone-500">
                    <span className="truncate">{evt.venueName}</span>
                    <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 tabular-nums">
                      <Clock className="w-3 h-3 text-stone-400" />
                      {evt.nextDate}
                    </span>
                  </div>

                  <div className="pt-0.5 flex items-center justify-between text-[11px]">
                    <span className="text-stone-400 truncate pr-2">
                      {evt.timeString || 'Hours not listed'}
                    </span>
                    <span className="font-semibold text-emerald-900 whitespace-nowrap shrink-0">
                      View info →
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
