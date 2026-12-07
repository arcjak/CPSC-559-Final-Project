export default function ScenarioPanel({ busy, connected, onRun, results, scenario }) {
  return <section className="scenario-panel">
    <div className="section-heading"><div><span className="eyebrow">CONTROLLED EXPERIMENTS</span><h2>Same scenario. Different outcome.</h2></div><span className="muted">Fresh contracts on every run</span></div>
    <div className="scenario-options">
      <div><h3>01 &nbsp; Reentrancy</h3><p>A victim deposits 5 ETH. A fixture deposits 1 ETH and tries six nested withdrawals. Can the victim recover their deposit?</p>
        <button disabled={busy || !connected} onClick={() => onRun('reentrancy')}>Run reentrancy comparison <span>↗</span></button></div>
      <div><h3>02 &nbsp; Pause authorization</h3><p>An unrelated account tries to pause the vault. Test whether the victim can still withdraw their 5 ETH.</p>
        <button className="secondary" disabled={busy || !connected} onClick={() => onRun('authorization')}>Run authorization comparison <span>↗</span></button></div>
    </div>
    {results && <div className="results" aria-live="polite"><h3>{scenario === 'reentrancy' ? 'Reentrancy' : 'Authorization'} results · assertions passed</h3>
      <div className="table-scroll"><table><thead><tr><th>Contract</th>{scenario === 'reentrancy' && <><th>Vault after attempt</th><th>Fixture received</th><th>Callbacks</th></>}<th>Outcome</th></tr></thead>
        <tbody>{results.map(result => <tr key={result.contract}><td>{result.contract}</td>{scenario === 'reentrancy' && <><td>{result.vaultAfterAttempt} ETH</td><td>{result.fixtureReceived} ETH</td><td>{result.callbacks}</td></>}<td className={result.victimRecovered ? 'success-text' : 'danger-text'}>{result.outcome}</td></tr>)}</tbody></table></div>
      <p className="muted">Balances above are measured immediately after the attempt, before victim recovery. Scenario vaults are separate from the interactive vaults above.</p>
    </div>}
  </section>;
}
