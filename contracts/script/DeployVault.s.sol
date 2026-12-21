// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {DuvenVault} from "../src/DuvenVault.sol";

/// Deploy DuvenVault on Robinhood Chain (4663). The USER runs this; never run it with a team key in CI.
/// Required env: TREASURY, KEEPER, OWNER (multisig if available).
/// Optional env: USDG (defaults to mainnet USDG).
/// Caps approved by the user on 21 Dec 2026: 20 USDG per account per hour, 100 USDG per hour total.
contract DeployVault is Script {
    address constant USDG_MAINNET = 0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168;
    uint256 constant CAP_PER_ACCOUNT = 20e6;
    uint256 constant CAP_PER_HOUR = 100e6;

    function run() external returns (DuvenVault vault) {
        address usdg = vm.envOr("USDG", USDG_MAINNET);
        address treasury = vm.envAddress("TREASURY");
        address keeper = vm.envAddress("KEEPER");
        address owner = vm.envAddress("OWNER");
        require(treasury != keeper && owner != keeper, "keeper must be a separate key");

        vm.startBroadcast();
        vault = new DuvenVault(IERC20(usdg), treasury, keeper, owner, CAP_PER_ACCOUNT, CAP_PER_HOUR);
        vm.stopBroadcast();

        console2.log("DuvenVault", address(vault));
        console2.log("usdg", usdg);
        console2.log("capPerAccount", vault.capPerAccount());
        console2.log("capPerHour", vault.capPerHour());
    }
}
