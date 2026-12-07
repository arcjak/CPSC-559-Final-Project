export function MitigationExplanation() {
  return (
    <div className="experiment-explanation">
      <div>
        <h3>Baseline Vault</h3>
        <p>
          ETH is sent before account credit is reduced. A callback sees stale
          credit and can withdraw again during this temporary accounting
          inconsistency. This ordering permits loss of depositor backing.
        </p>
        <code>contracts/vault/BaselineVault.sol</code>
      </div>
      <div>
        <h3>Secure Vault</h3>
        <p>
          Checks-effects-interactions updates credit before sending ETH.
          OpenZeppelin ReentrancyGuard blocks nested execution of both protected
          entry points: deposit and withdraw. Recovery observations and
          verification status are shown above when available.
        </p>
        <code>contracts/vault/SecureVault.sol</code>
      </div>
      <p className="experiment-scope">
        Emergency pause and withdrawal limits add operational defenses. The
        primary reentrancy fix is consistent accounting before external
        interactions together with the guard. Pause blocks deposits and
        withdrawals until the owner resumes them. The withdrawal limit caps each
        transaction; it does not stop repeated withdrawals or correct stale
        accounting.
      </p>
    </div>
  );
}
