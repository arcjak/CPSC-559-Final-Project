// SPDX-License-Identifier: ISC
pragma solidity 0.8.21;

import "../interfaces/IVault.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/Pausable.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";

/// @title Educational defended ETH vault — not audited or production-ready.
/// @dev Owner controls availability and the per-transaction limit, not user credit.
///      Pausing blocks deposits AND withdrawals. A low limit increases user gas costs.
contract SecureVault is IVault, Ownable, Pausable, ReentrancyGuard {
    mapping(address => uint256) private _balances;
    uint256 public withdrawalLimit;

    event WithdrawalLimitUpdated(uint256 previousLimit, uint256 newLimit);

    /// @param initialWithdrawalLimit Positive per-transaction cap, denominated in wei.
    constructor(uint256 initialWithdrawalLimit) {
        require(initialWithdrawalLimit > 0, "Zero withdrawal limit");
        withdrawalLimit = initialWithdrawalLimit;
        emit WithdrawalLimitUpdated(0, initialWithdrawalLimit);
    }

    // Guard both entry points so withdrawal callbacks cannot mutate deposit credit.
    function deposit() external payable override whenNotPaused nonReentrant {
        require(msg.value > 0, "Zero deposit");
        _balances[msg.sender] += msg.value;
        emit Deposited(msg.sender, msg.value);
    }

    function withdraw(uint256 amount) external override whenNotPaused nonReentrant {
        require(amount > 0, "Zero withdrawal");
        uint256 balance = _balances[msg.sender];
        require(amount <= balance, "Insufficient balance");
        require(amount <= withdrawalLimit, "Withdrawal limit exceeded");

        // Checks-effects-interactions: debit before handing control to the recipient.
        // A failed transfer reverts this debit along with the entire transaction.
        _balances[msg.sender] = balance - amount;
        (bool sent,) = payable(msg.sender).call{value: amount}("");
        require(sent, "Transfer failed");
        emit Withdrawn(msg.sender, amount);
    }

    function balanceOf(address account) external view override returns (uint256) {
        return _balances[account];
    }

    function totalBalance() external view override returns (uint256) {
        return address(this).balance;
    }

    /// @notice Emergency stop; requires trusting the owner to restore availability.
    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    /// @notice Cap each withdrawal, not aggregate withdrawals over a time period.
    /// @dev Owner may change it while paused; users can split withdrawals below it.
    function setWithdrawalLimit(uint256 newLimit) external onlyOwner {
        require(newLimit > 0, "Zero withdrawal limit");
        uint256 previousLimit = withdrawalLimit;
        withdrawalLimit = newLimit;
        emit WithdrawalLimitUpdated(previousLimit, newLimit);
    }
}
