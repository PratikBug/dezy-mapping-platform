import { COLORS } from '../maps/colors.js';

const label = (t) => t.replace('_', ' ');

export default function Sidebar({ stats, live, features, events, history }) {
  return (
    <aside>
      <h1>Dezy Mapping</h1>
      <p className={live ? 'ok' : 'bad'}>{live ? '● Live' : '● Reconnecting'}</p>
      <dl>
        <dt>Vehicles online</dt><dd>{stats?.vehicles_online ?? '–'}</dd>
        <dt>Observations</dt><dd>{stats?.observations ?? '–'}</dd>
        <dt>Awaiting processing</dt><dd>{stats?.pending ?? '–'}</dd>
        <dt>Trusted features in view</dt><dd>{features.length}</dd>
      </dl>
      <ul className="legend">
        {Object.entries(COLORS).map(([t, c]) => <li key={t}><i style={{ background: c }} />{label(t)}</li>)}
      </ul>
      {history && (<>
        <h2>Selected feature history</h2>
        <ol>{history.map((h) => (
          <li key={h.change_id}>v{h.new_version} {h.change_type}, {new Date(h.changed_at).toLocaleTimeString()}</li>
        ))}</ol>
      </>)}
      <h2>Live changes</h2>
      <ol>
        {events.length === 0 && <li>Nothing yet. Start the simulator.</li>}
        {events.map((e) => (
          <li key={e.change_id}>
            <b>{label(e.feature.type)}</b> {e.change_type}, {Math.round(e.feature.confidence * 100)}%
          </li>
        ))}
      </ol>
    </aside>
  );
}
