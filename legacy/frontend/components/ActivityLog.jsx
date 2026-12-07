export default function ActivityLog({ entries }) {
  return <section className="activity"><div className="section-heading"><h2>Experiment log</h2><span className="muted">Latest 60 events · transaction hashes included</span></div>
    <ol aria-live="polite" aria-label="Transaction activity">{entries.length ? entries.map(entry => <li key={entry.id}><time>{entry.time}</time><span>{entry.message}</span></li>) : <li className="muted">Connect to the local chain to begin.</li>}</ol>
  </section>;
}
