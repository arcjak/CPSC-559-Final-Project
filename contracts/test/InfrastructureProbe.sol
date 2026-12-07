// SPDX-License-Identifier: ISC
pragma solidity 0.8.21;

/// @notice Infrastructure smoke test only; does not hold or transfer funds.
contract InfrastructureProbe {
    event Ping(address indexed sender);

    function chainId() external view returns (uint256) {
        return block.chainid;
    }

    function ping() external {
        emit Ping(msg.sender);
    }
}
