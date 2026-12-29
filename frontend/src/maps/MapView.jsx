import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { COLORS } from './colors.js';

maplibregl.setWorkerUrl(workerUrl);

const STYLE = {
  version: 8,
  sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
    tileSize: 256, attribution: '© OpenStreetMap contributors' } },
  layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
};

const collection = (items) => ({ type: 'FeatureCollection', features: items.map((p) => ({
  type: 'Feature', properties: p, geometry: { type: 'Point', coordinates: [p.longitude, p.latitude] } })) });

export default function MapView({ features, vehicles, onSelect }) {
  const el = useRef(null);
  const map = useRef(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const m = new maplibregl.Map({ container: el.current, style: STYLE, center: [77.5946, 12.9716], zoom: 12.5 });
    map.current = m;
    m.addControl(new maplibregl.NavigationControl());
    m.on('style.load', () => {
      m.addSource('vehicles', { type: 'geojson', data: collection([]) });
      m.addSource('features', { type: 'geojson', data: collection([]) });
      m.addLayer({ id: 'vehicles', type: 'circle', source: 'vehicles',
        paint: { 'circle-radius': 4, 'circle-color': '#111827', 'circle-opacity': 0.6 } });
      m.addLayer({ id: 'features', type: 'circle', source: 'features', paint: {
        'circle-radius': 9, 'circle-stroke-width': 2, 'circle-stroke-color': '#fff',
        'circle-color': ['match', ['get', 'type'], ...Object.entries(COLORS).flat(), '#666'] } });
      m.on('click', 'features', (e) => onSelect(e.features[0].properties.feature_id));
      setReady(true);
    });
    return () => m.remove();
  }, [onSelect]);

  useEffect(() => { if (ready) map.current.getSource('features').setData(collection(features)); }, [ready, features]);
  useEffect(() => { if (ready) map.current.getSource('vehicles').setData(collection(vehicles)); }, [ready, vehicles]);

  return <div className="map" ref={el} />;
}
