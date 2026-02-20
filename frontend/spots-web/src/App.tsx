import 'mapbox-gl/dist/mapbox-gl.css';
import mapboxgl from 'mapbox-gl';
import { useEffect, useMemo, useRef, useState } from 'react';

type Spot = {
  id: string;
  name: string;
  category: string;
  description?: string | null;
  lng: number;
  lat: number;
};

const API_BASE = import.meta.env.VITE_API_BASE as string;
mapboxgl.accessToken = import.meta.env.VITE_MAPBOX_TOKEN as string;

//console.log("MAPBOX TOKEN?", import.meta.env.VITE_MAPBOX_TOKEN);

function toGeoJson(spots: Spot[]) {
  return {
    type: 'FeatureCollection' as const,
    features: spots.map(s => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [s.lng, s.lat] as [number, number] },
      properties: {
        id: s.id,
        name: s.name,
        category: s.category,
        description: s.description ?? ''
      }
    }))
  };
}

export default function App() {
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const mapDivRef = useRef<HTMLDivElement | null>(null);

  const [spots, setSpots] = useState<Spot[]>([]);
  const [selected, setSelected] = useState<Spot | null>(null);

  // For “add spot”: user clicks map to choose coordinates
  const [draftLngLat, setDraftLngLat] = useState<{ lng: number; lat: number } | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('study');
  const [description, setDescription] = useState('');

  const geojson = useMemo(() => toGeoJson(spots), [spots]);

  async function fetchSpotsForViewport() {
    const map = mapRef.current;
    if (!map) return;

    const b = map.getBounds();
    const bbox = `${b?.getWest()},${b?.getSouth()},${b?.getEast()},${b?.getNorth()}`;

    const res = await fetch(`${API_BASE}/api/spots?bbox=${encodeURIComponent(bbox)}`);
    if (!res.ok) return;

    const data = (await res.json()) as Spot[];
    setSpots(data);
  }

  useEffect(() => {
    if (!mapDivRef.current) return;

    const map = new mapboxgl.Map({
      container: mapDivRef.current,
      style: 'mapbox://styles/mapbox/streets-v12',
      center: [174.7633, -36.8485], // Auckland-ish default
      zoom: 11
    });

    map.addControl(new mapboxgl.NavigationControl(), 'top-right');

    map.on('load', () => {
      map.resize();
      setTimeout(() => map.resize(), 100);
      map.addSource('spots', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
        cluster: true,
        clusterMaxZoom: 14,
        clusterRadius: 50
      });

      map.addLayer({
        id: 'clusters',
        type: 'circle',
        source: 'spots',
        filter: ['has', 'point_count'],
        paint: {
          'circle-radius': ['step', ['get', 'point_count'], 16, 20, 22, 50, 28]
        }
      });

      map.addLayer({
        id: 'cluster-count',
        type: 'symbol',
        source: 'spots',
        filter: ['has', 'point_count'],
        layout: {
          'text-field': ['get', 'point_count_abbreviated'],
          'text-size': 12
        }
      });

      map.addLayer({
        id: 'unclustered-point',
        type: 'circle',
        source: 'spots',
        filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-radius': 7
        }
      });

      // Click a point to select it
      map.on('click', 'unclustered-point', (e) => {
        const f = e.features?.[0];
        if (!f) return;

        const coords = (f.geometry as any).coordinates as [number, number];
        const props = f.properties as any;

        setSelected({
          id: props.id,
          name: props.name,
          category: props.category,
          description: props.description,
          lng: coords[0],
          lat: coords[1]
        });
      });

      map.on('error', (e) => {
        console.error('Mapbox error:', e.error);
      });

      // Click map to pick a draft location for adding a new spot
      map.on('click', (e) => {
        setDraftLngLat({ lng: e.lngLat.lng, lat: e.lngLat.lat });
      });

      // Load data first time
      fetchSpotsForViewport().catch(() => { });
    });

    // Debounced reload on moveend
    let t: number | undefined;
    map.on('moveend', () => {
      window.clearTimeout(t);
      t = window.setTimeout(() => fetchSpotsForViewport().catch(() => { }), 250);
    });

    mapRef.current = map;
    return () => map.remove();
  }, []);

  // Update source when spots change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const src = map.getSource('spots') as mapboxgl.GeoJSONSource | undefined;
    if (!src) return;
    src.setData(geojson as any);
  }, [geojson]);

  async function createSpot() {
    if (!draftLngLat) return alert('Click the map to choose a location first.');
    if (!name.trim()) return alert('Name is required.');

    const res = await fetch(`${API_BASE}/api/spots`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        category,
        description,
        lng: draftLngLat.lng,
        lat: draftLngLat.lat
      })
    });

    if (!res.ok) {
      const msg = await res.text();
      alert(msg);
      return;
    }

    setName('');
    setDescription('');
    setDraftLngLat(null);
    await fetchSpotsForViewport();
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gridTemplateRows: '1fr', height: '100vh' }}>
      <div
        ref={mapDivRef}
        style={{ width: "100%", height: "100%", minWidth: 0, minHeight: 0 }}
      />

      <div style={{ padding: 12, overflow: 'auto', borderLeft: '1px solid #ddd' }}>
        <h2>Spots MVP</h2>

        <h3>Add a spot</h3>
        <p style={{ marginTop: 0 }}>
          Click on the map to pick a location
          {draftLngLat ? ` (${draftLngLat.lat.toFixed(5)}, ${draftLngLat.lng.toFixed(5)})` : ''}.
        </p>

        <div style={{ display: 'grid', gap: 8 }}>
          <input value={name} onChange={e => setName(e.target.value)} placeholder="Name" />
          <select value={category} onChange={e => setCategory(e.target.value)}>
            <option value="study">Study</option>
            <option value="sports">Sports</option>
            <option value="food">Food</option>
            <option value="other">Other</option>
          </select>
          <textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Description" />
          <button onClick={createSpot}>Create</button>
        </div>

        <hr />

        <h3>Selected</h3>
        {selected ? (
          <div>
            <div><b>{selected.name}</b></div>
            <div>{selected.category}</div>
            <div style={{ opacity: 0.8 }}>{selected.description}</div>
            <div style={{ opacity: 0.8 }}>
              {selected.lat.toFixed(5)}, {selected.lng.toFixed(5)}
            </div>
          </div>
        ) : (
          <div style={{ opacity: 0.7 }}>Click a point to see details.</div>
        )}

        <hr />

        <h3>Loaded in view: {spots.length}</h3>
        <ul>
          {spots.slice(0, 30).map(s => (
            <li key={s.id}>{s.name} ({s.category})</li>
          ))}
        </ul>
      </div>
    </div>
  );
}