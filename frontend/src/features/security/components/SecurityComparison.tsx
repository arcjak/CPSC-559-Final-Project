const controls = [
  [
    "Callback accounting",
    "Credit updated after interaction",
    "Checks-effects-interactions",
  ],
  [
    "Nested execution",
    "No callback guard",
    "ReentrancyGuard on deposits & withdrawals",
  ],
  [
    "Input & credit checks",
    "Positive amounts and caller credit",
    "Positive amounts and caller credit",
  ],
  [
    "Administrative authority",
    "No administrator",
    "Current owner only; no privileged withdrawal",
  ],
  ["Emergency stop", "Unavailable", "Owner pause & unpause"],
  [
    "Withdrawal policy",
    "Caller credit only",
    "Caller credit + per-transaction cap",
  ],
];
export function SecurityComparison() {
  return (
    <section className="panel" aria-labelledby="comparison-heading">
      <div className="section-heading">
        <div>
          <span className="eyebrow">Source-code design review</span>
          <h2 id="comparison-heading">One interface. Different defenses.</h2>
          <p>
            Implemented controls below; recorded regression evidence follows
            separately.
          </p>
        </div>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Security responsibility</th>
              <th>Baseline vault</th>
              <th>Secure vault</th>
            </tr>
          </thead>
          <tbody>
            {controls.map(([control, baseline, secure]) => (
              <tr key={control}>
                <th scope="row">{control}</th>
                <td>{baseline}</td>
                <td>{secure}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="risk-note">
        Baseline is intentionally unsafe. SecureVault is an educational example,
        not an audit or production guarantee. Administrative controls add trust
        and availability tradeoffs.
      </p>
    </section>
  );
}
