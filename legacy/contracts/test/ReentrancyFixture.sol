// SPDX-License-Identifier: MIT
pragma solidity ^0.8.21;
import "../VulnerableVault.sol";
import "../SecureVault.sol";
interface IVault {
    function deposit() external payable;
    function withdraw() external;
}

/// @notice Bounded local fixture, tied to this project's exact vault bytecode.
contract ReentrancyFixture {
    IVault public immutable vault;
    address public immutable operator;
    uint256 public callbacks;
    uint256 public blocked;
    bool public started;

    constructor(address target) {
        require(block.chainid == 1337, "Local lab only");
        require(target.codehash == keccak256(type(VulnerableVault).runtimeCode)
            || target.codehash == keccak256(type(SecureVault).runtimeCode), "Lab vault only");
        vault = IVault(target);
        operator = msg.sender;
    }

    function run() external payable {
        require(msg.sender == operator && !started, "One fixture run");
        require(msg.value == 1 ether, "Use 1 simulated ETH");
        started = true;
        vault.deposit{value: msg.value}();
        vault.withdraw();
    }

    receive() external payable {
        require(msg.sender == address(vault), "Vault only");
        callbacks++;
        if (callbacks < 6 && address(vault).balance >= 1 ether) {
            try vault.withdraw() {} catch { blocked++; }
        }
    }
}
