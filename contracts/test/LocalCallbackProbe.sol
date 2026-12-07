// SPDX-License-Identifier: ISC
pragma solidity 0.8.21;

import "../vault/BaselineVault.sol";
import "../vault/SecureVault.sol";

/// @notice Bounded regression fixture for this lab's exact bytecode on chain 1337.
/// @dev Not a general target runner: one execution, 1 ETH, at most six callbacks.
contract LocalCallbackProbe {
    IVault public immutable vault;
    address public immutable operator;
    bool public immutable attemptDeposit;
    bool public started;
    uint256 public callbacks;
    uint256 public blocked;
    uint256 public creditDuringCallback;
    uint256 public fundsDuringCallback;

    constructor(address target, bool nestedDeposit) {
        require(block.chainid == 1337, "Local lab only");
        require(target.codehash == keccak256(type(BaselineVault).runtimeCode)
            || target.codehash == keccak256(type(SecureVault).runtimeCode), "Exact lab vault only");
        vault = IVault(target);
        operator = msg.sender;
        attemptDeposit = nestedDeposit;
    }

    function run() external payable {
        require(msg.sender == operator && !started, "One operator run only");
        require(msg.value == 1 ether, "Use 1 simulated ETH");
        started = true;
        vault.deposit{value: msg.value}();
        vault.withdraw(1 ether);
    }

    receive() external payable {
        require(msg.sender == address(vault), "Vault callback only");
        callbacks++;
        if (callbacks == 1) {
            creditDuringCallback = vault.balanceOf(address(this));
            fundsDuringCallback = vault.totalBalance();
        }
        if (attemptDeposit) {
            try vault.deposit{value: 1 wei}() {} catch { blocked++; }
        } else if (callbacks < 6 && vault.totalBalance() >= 1 ether) {
            try vault.withdraw(1 ether) {} catch { blocked++; }
        }
    }
}
