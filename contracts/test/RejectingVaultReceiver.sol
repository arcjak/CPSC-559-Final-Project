// SPDX-License-Identifier: ISC
pragma solidity 0.8.21;

import "../interfaces/IVault.sol";

/// @notice Test recipient for verifying accounting when ETH delivery fails.
contract RejectingVaultReceiver {
    function depositInto(IVault vault) external payable {
        vault.deposit{value: msg.value}();
    }

    function withdrawFrom(IVault vault, uint256 amount) external {
        vault.withdraw(amount);
    }

    receive() external payable {
        revert("Delivery rejected");
    }
}
