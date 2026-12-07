// SPDX-License-Identifier: MIT
pragma solidity ^0.8.21;
import "./ReentrancyFixture.sol";
/// @notice Tests that failed ETH delivery restores the depositor's credit.
contract RejectingReceiver {
    function depositInto(address vault) external payable { IVault(vault).deposit{value: msg.value}(); }
    function withdrawFrom(address vault) external { IVault(vault).withdraw(); }
    receive() external payable { revert("Delivery rejected"); }
}
