// SPDX-License-Identifier: ISC
pragma solidity 0.8.21;

import "../interfaces/IVault.sol";

/// @title Educational baseline ETH vault — unsuitable for production.
/// @dev Intentionally vulnerable to reentrancy: accounting follows the external call.
///      No reentrancy guard, emergency pause, administrator, or withdrawal limit.
contract BaselineVault is IVault {
    mapping(address => uint256) private _balances;

    function deposit() external payable override {
        require(msg.value > 0, "Zero deposit");
        _balances[msg.sender] += msg.value;
        emit Deposited(msg.sender, msg.value);
    }

    function withdraw(uint256 amount) external override {
        require(amount > 0, "Zero withdrawal");
        uint256 balance = _balances[msg.sender];
        require(amount <= balance, "Insufficient balance");

        // Deliberate flaw: callbacks see the old credit. Assigning the cached
        // remainder afterward can overwrite callback changes to the same account.
        (bool sent,) = payable(msg.sender).call{value: amount}("");
        require(sent, "Transfer failed");
        _balances[msg.sender] = balance - amount;
        emit Withdrawn(msg.sender, amount);
    }

    function balanceOf(address account) external view override returns (uint256) {
        return _balances[account];
    }

    function totalBalance() external view override returns (uint256) {
        return address(this).balance;
    }
}
