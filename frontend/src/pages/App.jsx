import { useCallback, useState } from 'react';
import Login from '../components/Login.jsx';
import Sidebar from '../components/Sidebar.jsx';
import MapView from '../maps/MapView.jsx';
import { useLiveMap } from '../hooks/useLiveMap.js';
import { request } from '../services/api.js';

function Dashboard({ token, onExpired }) {
  const data = useLiveMap(token, onExpired);
  const [history, setHistory] = useState(null);
  const select = useCallback((id) => {
    request(`/api/map/features/${id}/history`, token).then((r) => setHistory(r.history)).catch(() => {});
  }, [token]);
  return (
    <main>
      <Sidebar {...data} history={history} />
      <MapView features={data.features} vehicles={data.vehicles} onSelect={select} />
    </main>
  );
}

export default function App() {
  const [token, setToken] = useState(null);
  const expire = useCallback(() => setToken(null), []);
  return token ? <Dashboard token={token} onExpired={expire} /> : <Login onLogin={setToken} />;
}
