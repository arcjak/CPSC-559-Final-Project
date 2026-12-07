import React, { useEffect, useRef, useState } from 'react';
import VaultCard from './components/VaultCard';
import ScenarioPanel from './components/ScenarioPanel';
import ActivityLog from './components/ActivityLog';
import { connectLab, readVaults, transact } from './services/vaults';
import { runReentrancy } from '../shared/scenarios/reentrancy.mjs';
import { runPauseAuthorization } from '../shared/scenarios/pause-authorization.mjs';

export default function App() {
  const [lab, setLab] = useState(null);
  const [vaults, setVaults] = useState([]);
  const [account, setAccount] = useState(1);
  const [amount, setAmount] = useState('1');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [entries, setEntries] = useState([]);
  const [results, setResults] = useState(null);
  const [scenario, setScenario] = useState('');
  const providerRef = useRef(null);
  const id = useRef(0);
  const log = message => setEntries(current => [{ id: id.current++, time: new Date().toLocaleTimeString(), message }, ...current].slice(0, 60));

  useEffect(() => () => providerRef.current?.destroy(), []);
  useEffect(() => {
    if (!lab) return;
    let cancelled = false;
    readVaults(lab, account).then(rows => { if (!cancelled) setVaults(rows); })
      .catch(e => { if (!cancelled) setError(e.shortMessage || e.message); });
    return () => { cancelled = true; };
  }, [lab, account]);

  async function perform(action) {
    setBusy(true); setError('');
    try { await action(); }
    catch (e) { const message = e.reason || e.shortMessage || e.message; setError(message); log(`Error: ${message}`); }
    finally { setBusy(false); }
  }
  const connect = () => perform(async () => {
    providerRef.current?.destroy();
    setLab(null); setVaults([]);
    const next = await connectLab();
    providerRef.current = next.provider;
    setLab(next);
    log('Connected to local Ganache · chain 1337 · simulated ETH only');
  });
  const action = (name, type, value) => perform(async () => {
    await transact(lab, name, account, type, value, log);
    setVaults(await readVaults(lab, account));
  });
  const run = type => perform(async () => {
    setResults(null); setScenario(type);
    const scenarioRunner = type === 'reentrancy' ? runReentrancy : runPauseAuthorization;
    setResults(await scenarioRunner(lab.provider, lab.artifacts, log));
    log('Comparison complete: all scenario assertions passed.');
  });

  return <main>
    <nav><a className="brand" href="#">◈ <span>DeFi Security Lab</span></a><span className="course">CPSC 559 / FALL 2026</span><span className="local-pill"><span className="dot" />LOCAL SANDBOX</span></nav>
    <header className="hero"><div><span className="eyebrow">TEAM 3 · SMART CONTRACT SECURITY</span><h1>Reproduce the exploit.<br /><em>Understand the defense.</em></h1><p>Two ETH vaults. The same security scenarios. See how a small change in contract design protects every deposit.</p></div><div className="hero-mark" aria-hidden="true">{`{ }`}<span>CHECK → UPDATE → TRANSFER</span></div></header>
    <div className="notice"><span>SIMULATED ETH ONLY</span> Intentionally vulnerable contracts for an isolated classroom lab. Unsuitable for production.</div>
    <section className="workspace"><div className="section-heading"><div><span className="eyebrow">INTERACTIVE VAULTS</span><h2>Explore the baseline and the patch</h2></div><button className="secondary" disabled={busy} onClick={connect}>{lab ? 'Reconnect' : 'Connect local chain'}</button></div>
      <div className="controls"><label>Acting account<select value={account} disabled={busy} onChange={e => setAccount(Number(e.target.value))}>{[0, 1, 2, 3].map(index => <option key={index} value={index}>{['Owner', 'Depositor', 'Fixture operator', 'Outsider'][index]} · account {index}</option>)}</select></label>
        <label>Deposit amount (ETH)<input inputMode="decimal" value={amount} disabled={busy} onChange={e => setAmount(e.target.value)} /></label>
        <p>{lab ? `Connected · chain 1337 · ${lab.accounts[account].address.slice(0, 10)}…` : 'Start Ganache and migrate, then connect.'}</p>
        <button className="text-button" disabled={busy || !lab} onClick={() => perform(async () => setVaults(await readVaults(lab, account)))}>Refresh balances ↻</button></div>
      {error && <div role="alert" className="error">{error}</div>}
      {busy && <p role="status" className="working">Processing local transactions…</p>}
      {vaults.length ? <div className="vault-grid">{vaults.map(vault => <VaultCard key={vault.name} vault={vault} amount={amount} busy={busy} onAction={action} />)}</div> : <div className="empty">Connect to explore deposits, withdrawals, and pause controls.<code>npm run chain &nbsp; → &nbsp; npm run migrate</code></div>}
    </section>
    <ScenarioPanel busy={busy} connected={!!lab} onRun={run} results={results} scenario={scenario} />
    <ActivityLog entries={entries} />
    <footer><span>Daniel Lee & Gabriel Villaruel · Team 3</span><span>California State University, Fullerton · CPSC 559</span></footer>
  </main>;
}
