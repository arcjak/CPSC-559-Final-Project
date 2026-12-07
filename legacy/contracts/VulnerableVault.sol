// SPDX-License-Identifier: MIT
pragma solidity ^0.8.21;

/// @notice INTENTIONALLY INSECURE classroom baseline. Never use with real funds.
contract VulnerableVault {
    mapping(address => uint256) public balances;
    bool public paused;
    event Deposited(address indexed account, uint256 amount);
    event Withdrawn(address indexed account, uint256 amount);
    event PauseChanged(address indexed account, bool paused);

    function deposit() external payable {
        require(!paused, "Paused");
        require(msg.value > 0, "Zero deposit");
        balances[msg.sender] += msg.value;
        emit Deposited(msg.sender, msg.value);
    }

    function withdraw() external {
        require(!paused, "Paused");
        uint256 amount = balances[msg.sender];
        require(amount > 0, "No balance");
        // BUG: recipient can call withdraw again before its credit is cleared.
        (bool sent,) = payable(msg.sender).call{value: amount}("");
        require(sent, "Transfer failed");
        balances[msg.sender] = 0;
        emit Withdrawn(msg.sender, amount);
    }

    function setPaused(bool value) external {
        // BUG: anyone can freeze every depositor's funds.
        paused = value;
        emit PauseChanged(msg.sender, value);
    }
}
