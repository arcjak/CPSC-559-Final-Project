// SPDX-License-Identifier: ISC
pragma solidity 0.8.21;

/// @notice Common ETH accounting API for the local educational vault comparison.
interface IVault {
    event Deposited(address indexed account, uint256 amount);
    event Withdrawn(address indexed account, uint256 amount);

    /// @notice Credit msg.value to the caller; zero deposits are rejected.
    function deposit() external payable;

    /// @notice Send a positive amount of the caller's credit back to the caller.
    function withdraw(uint256 amount) external;

    function balanceOf(address account) external view returns (uint256);

    /// @notice Actual ETH held, which can include forced, uncredited ETH.
    function totalBalance() external view returns (uint256);
}
