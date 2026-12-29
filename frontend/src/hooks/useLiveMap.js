import { useEffect, useState } from 'react';
import { request, Unauthorized } from '../services/api.js';

export const BBOX = [77.45, 12.85, 77.75, 13.1];

export function useLiveMap(token, onExpired) {
  const [features, setFeatures] = useState({});
  const [events, setEvents] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [stats, setStats] = useState(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    let socket, retry, poll, stopped = false;
    const fail = (e) => { if (e instanceof Unauthorized) onExpired(); };

    function apply(current, change) {
      const f = change.feature;
      if ((current[f.feature_id]?.version ?? -1) >= f.version) return current; // stale or duplicate
      return { ...current, [f.feature_id]: f };
    }

    function connect() {
      const buffer = [];
      let synced = false;
      socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
      socket.onopen = () => socket.send(JSON.stringify({ type: 'subscribe', token, bbox: BBOX }));
      socket.onmessage = async ({ data }) => {
        const msg = JSON.parse(data);
        if (msg.type === 'subscribed') {
          // Snapshot after subscribing, so nothing falls in the gap.
          try {
            const snap = await request(`/api/map/features?bbox=${BBOX.join(',')}`, token);
            let next = Object.fromEntries(snap.features.map((f) => [f.feature_id, f]));
            for (const c of buffer) next = apply(next, c);
            synced = true;
            setFeatures(next);
            setLive(true);
          } catch (e) { fail(e); socket.close(); }
        } else if (msg.type === 'map_change') {
          setEvents((list) => [msg, ...list].slice(0, 30));
          if (synced) setFeatures((cur) => apply(cur, msg));
          else buffer.push(msg);
        }
      };
      socket.onclose = (e) => {
        setLive(false);
        if (e.code === 4401) return onExpired();
        if (!stopped) retry = setTimeout(connect, 2000);
      };
    }

    async function refresh() {
      try {
        const [s, v] = await Promise.all([request('/api/stats', token), request('/api/vehicles/positions', token)]);
        setStats(s);
        setVehicles(v.vehicles);
      } catch (e) { fail(e); }
    }

    connect();
    refresh();
    poll = setInterval(refresh, 3000);
    return () => { stopped = true; clearTimeout(retry); clearInterval(poll); socket.close(); };
  }, [token, onExpired]);

  const active = Object.values(features).filter((f) => f.status === 'active');
  return { features: active, events, vehicles, stats, live };
}
