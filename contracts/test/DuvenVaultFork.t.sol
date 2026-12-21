// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {DuvenVault} from "../src/DuvenVault.sol";

/// Full flow against the real USDG on Robinhood Chain mainnet (4663).
/// Run: forge test --match-contract DuvenVaultFork --fork-url robinhood_fork
contract DuvenVaultFork is Test {
    address constant USDG = 0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168;
    DuvenVault vault;
    address treasury = makeAddr("treasury");
    address keeper = makeAddr("keeper");
    address alice = makeAddr("alice");

    function setUp() public {
        if (block.chainid != 4663) return;
        vault = new DuvenVault(IERC20(USDG), treasury, keeper, makeAddr("owner"), 20e6, 100e6);
        deal(USDG, alice, 100e6);
        vm.prank(alice);
        IERC20(USDG).approve(address(vault), type(uint256).max);
    }

    function test_fork_real_usdg_flow() public {
        if (block.chainid != 4663) return;
        assertEq(IERC20Metadata(USDG).decimals(), 6);
        vm.prank(alice);
        vault.deposit(50e6);
        assertEq(IERC20(USDG).balanceOf(address(vault)), 50e6);

        address[] memory as_ = new address[](1);
        uint256[] memory am = new uint256[](1);
        as_[0] = alice;
        am[0] = 25e6; // above cap: clamps to 20
        uint64 s = vault.currentSlot() - 1;
        vm.prank(keeper);
        vault.settle(s, keccak256("fork"), bytes32(0), 1, as_, am);
        assertEq(vault.balanceOf(alice), 30e6);

        vault.sweep();
        assertEq(IERC20(USDG).balanceOf(treasury), 20e6);

        vm.prank(alice);
        vault.requestWithdraw(30e6);
        vm.warp(vm.getBlockTimestamp() + 3 hours);
        vm.prank(alice);
        vault.withdraw();
        assertEq(IERC20(USDG).balanceOf(alice), 80e6);
        assertEq(IERC20(USDG).balanceOf(address(vault)), 0);
    }
}
