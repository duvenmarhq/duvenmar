// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {DuvenVault} from "../src/DuvenVault.sol";

contract MockUSDG is ERC20 {
    constructor() ERC20("USDG", "USDG") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

contract VaultBase is Test {
    MockUSDG usdg;
    DuvenVault vault;
    address treasury = makeAddr("treasury");
    address keeper = makeAddr("keeper");
    address owner = makeAddr("owner");
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");
    address source = makeAddr("creditSource");

    uint256 constant CAP_ACCOUNT = 50e6; // $50 / account / hour
    uint256 constant CAP_HOUR = 500e6; // $500 / hour total

    function setUp() public virtual {
        vm.warp(1_800_000_000);
        usdg = new MockUSDG();
        vault = new DuvenVault(IERC20(address(usdg)), treasury, keeper, owner, CAP_ACCOUNT, CAP_HOUR);
        _fund(alice, 1_000e6);
        _fund(bob, 1_000e6);
    }

    function _fund(address who, uint256 amount) internal {
        usdg.mint(who, amount);
        vm.prank(who);
        usdg.approve(address(vault), type(uint256).max);
    }

    function _deposit(address who, uint256 amount) internal {
        vm.prank(who);
        vault.deposit(amount);
    }

    function _one(address a, uint256 amt) internal pure returns (address[] memory as_, uint256[] memory am) {
        as_ = new address[](1);
        am = new uint256[](1);
        as_[0] = a;
        am[0] = amt;
    }

    function _settle(uint64 slot, bytes32 root, bytes32 prev, address a, uint256 amt) internal {
        (address[] memory as_, uint256[] memory am) = _one(a, amt);
        vm.prank(keeper);
        vault.settle(slot, root, prev, 1, as_, am);
    }

    function _sweep() internal {
        if (vault.treasuryAccrued() > 0) vault.sweep();
    }

    function _prevSlot() internal view returns (uint64) {
        return vault.currentSlot() - 1;
    }
}

contract DuvenVaultUnit is VaultBase {
    function test_deposit_and_liabilities() public {
        _deposit(alice, 100e6);
        assertEq(vault.balanceOf(alice), 100e6);
        assertEq(vault.totalLiabilities(), 100e6);
        assertEq(usdg.balanceOf(address(vault)), 100e6);
    }

    function test_depositFor_other_account() public {
        vm.prank(bob);
        vault.depositFor(alice, 7e6);
        assertEq(vault.balanceOf(alice), 7e6);
        assertEq(vault.balanceOf(bob), 0);
    }

    function test_settle_charges_to_treasury_and_records_root() public {
        _deposit(alice, 100e6);
        uint64 s = _prevSlot();
        _settle(s, keccak256("r1"), bytes32(0), alice, 3e6);
        assertEq(vault.treasuryAccrued(), 3e6);
        _sweep();
        assertEq(vault.balanceOf(alice), 97e6);
        assertEq(usdg.balanceOf(treasury), 3e6);
        assertEq(vault.totalSettled(), 3e6);
        assertEq(vault.lastRoot(), keccak256("r1"));
        assertEq(vault.lastSlot(), s);
        (bytes32 root, bytes32 prev, uint64 count, uint128 total) = vault.slots(s);
        assertEq(root, keccak256("r1"));
        assertEq(prev, bytes32(0));
        assertEq(count, 1);
        assertEq(total, 3e6);
    }

    function test_settle_only_keeper() public {
        (address[] memory as_, uint256[] memory am) = _one(alice, 1);
        uint64 s = _prevSlot();
        vm.expectRevert(DuvenVault.NotKeeper.selector);
        vault.settle(s, keccak256("r"), bytes32(0), 1, as_, am);
    }

    function test_settle_rejects_open_slot() public {
        _deposit(alice, 10e6);
        uint64 s = vault.currentSlot();
        (address[] memory as_, uint256[] memory am) = _one(alice, 1e6);
        vm.prank(keeper);
        vm.expectRevert(DuvenVault.SlotNotClosed.selector);
        vault.settle(s, keccak256("r"), bytes32(0), 1, as_, am);
    }

    function test_settle_chain_and_skip_empty_hours() public {
        _deposit(alice, 100e6);
        uint64 s1 = _prevSlot();
        _settle(s1, keccak256("r1"), bytes32(0), alice, 1e6);
        vm.warp(block.timestamp + 5 hours); // 4 empty hours skipped
        uint64 s2 = _prevSlot();
        _settle(s2, keccak256("r2"), keccak256("r1"), alice, 1e6);
        assertEq(vault.lastSlot(), s2);
        (, bytes32 prev,,) = vault.slots(s2);
        assertEq(prev, keccak256("r1"));
    }

    function test_settle_wrong_prevRoot_reverts() public {
        _deposit(alice, 100e6);
        _settle(_prevSlot(), keccak256("r1"), bytes32(0), alice, 1e6);
        vm.warp(block.timestamp + 1 hours);
        uint64 s2 = _prevSlot();
        (address[] memory as_, uint256[] memory am) = _one(alice, 1e6);
        vm.prank(keeper);
        vm.expectRevert(DuvenVault.PrevRootMismatch.selector);
        vault.settle(s2, keccak256("r2"), keccak256("bad"), 1, as_, am);
    }

    function test_settle_past_slot_reverts() public {
        _deposit(alice, 100e6);
        vm.warp(block.timestamp + 3 hours);
        uint64 s = _prevSlot();
        _settle(s, keccak256("r1"), bytes32(0), alice, 1e6);
        (address[] memory as_, uint256[] memory am) = _one(alice, 1e6);
        vm.prank(keeper);
        vm.expectRevert(DuvenVault.SlotInPast.selector);
        vault.settle(s - 1, keccak256("r0"), keccak256("r1"), 1, as_, am);
    }

    function test_split_batch_same_slot_needs_same_root() public {
        _deposit(alice, 100e6);
        _deposit(bob, 100e6);
        uint64 s = _prevSlot();
        _settle(s, keccak256("r1"), bytes32(0), alice, 2e6);
        _settle(s, keccak256("r1"), bytes32(0), bob, 3e6);
        (,,, uint128 total) = vault.slots(s);
        assertEq(total, 5e6);

        (address[] memory as_, uint256[] memory am) = _one(bob, 1e6);
        vm.prank(keeper);
        vm.expectRevert(DuvenVault.RootMismatch.selector);
        vault.settle(s, keccak256("other"), bytes32(0), 1, as_, am);
    }

    function test_cap_per_account_across_split_calls() public {
        _deposit(alice, 200e6);
        uint64 s = _prevSlot();
        _settle(s, keccak256("r1"), bytes32(0), alice, 40e6);
        _settle(s, keccak256("r1"), bytes32(0), alice, 11e6);
        assertEq(vault.chargedInSlot(s, alice), CAP_ACCOUNT);
        assertEq(vault.balanceOf(alice), 200e6 - CAP_ACCOUNT);
    }

    function test_cap_per_hour_across_accounts() public {
        uint64 s = _prevSlot();
        address[] memory as_ = new address[](11);
        uint256[] memory am = new uint256[](11);
        for (uint256 i; i < 11; ++i) {
            address u = address(uint160(0x1000 + i));
            _fund(u, 50e6);
            _deposit(u, 50e6);
            as_[i] = u;
            am[i] = 50e6;
        }
        vm.prank(keeper);
        vault.settle(s, keccak256("r"), bytes32(0), 11, as_, am);
        (,,, uint128 total) = vault.slots(s);
        assertEq(total, CAP_HOUR);
        assertEq(vault.balanceOf(as_[10]), 50e6); // last account clamped to zero
    }

    function test_credit_spent_before_balance() public {
        vm.prank(owner);
        vault.setCreditSource(source);
        _fund(source, 10e6);
        vm.prank(source);
        vault.creditFor(alice, 2e6);
        _deposit(alice, 10e6);
        _settle(_prevSlot(), keccak256("r"), bytes32(0), alice, 5e6);
        _sweep();
        assertEq(vault.creditOf(alice), 0);
        assertEq(vault.balanceOf(alice), 7e6);
        assertEq(usdg.balanceOf(treasury), 5e6);
    }

    function test_credit_source_set_once_and_only_owner() public {
        vm.expectRevert();
        vault.setCreditSource(source);
        vm.startPrank(owner);
        vault.setCreditSource(source);
        vm.expectRevert(DuvenVault.CreditSourceAlreadySet.selector);
        vault.setCreditSource(bob);
        vm.stopPrank();
    }

    function test_creditFor_only_source() public {
        vm.expectRevert(DuvenVault.NotCreditSource.selector);
        vault.creditFor(alice, 1);
    }

    function test_withdraw_flow_without_keeper() public {
        _deposit(alice, 100e6);
        vm.prank(alice);
        vault.requestWithdraw(60e6);
        vm.prank(alice);
        vm.expectRevert(DuvenVault.NotReady.selector);
        vault.withdraw();
        vm.warp(block.timestamp + 3 hours);
        vm.prank(alice);
        vault.withdraw();
        assertEq(usdg.balanceOf(alice), 960e6);
        assertEq(vault.balanceOf(alice), 40e6);
        assertEq(vault.totalLiabilities(), 40e6);
    }

    function test_matured_request_is_protected_from_settle() public {
        _deposit(alice, 100e6);
        vm.prank(alice);
        vault.requestWithdraw(80e6);
        vm.warp(block.timestamp + 3 hours);
        assertEq(vault.chargeableBalanceOf(alice), 20e6);
        _settle(_prevSlot(), keccak256("r"), bytes32(0), alice, 50e6);
        // Only 20 chargeable; 30 shortfall.
        assertEq(vault.balanceOf(alice), 80e6);
        vm.prank(alice);
        vault.withdraw();
        assertEq(usdg.balanceOf(alice), 900e6 + 80e6);
    }

    function test_settle_during_delay_reduces_withdrawal() public {
        _deposit(alice, 100e6);
        vm.prank(alice);
        vault.requestWithdraw(100e6);
        vm.warp(block.timestamp + 1 hours);
        _settle(_prevSlot(), keccak256("r"), bytes32(0), alice, 30e6);
        vm.warp(block.timestamp + 2 hours);
        vm.prank(alice);
        vault.withdraw();
        assertEq(usdg.balanceOf(alice), 900e6 + 70e6);
        assertEq(vault.balanceOf(alice), 0);
    }

    function test_request_more_than_balance_reverts() public {
        _deposit(alice, 10e6);
        vm.prank(alice);
        vm.expectRevert(DuvenVault.InsufficientBalance.selector);
        vault.requestWithdraw(11e6);
    }

    function test_cancel_withdraw() public {
        _deposit(alice, 10e6);
        vm.startPrank(alice);
        vault.requestWithdraw(5e6);
        vault.cancelWithdraw();
        vm.expectRevert(DuvenVault.NoRequest.selector);
        vault.withdraw();
        vm.stopPrank();
    }

    function test_owner_cannot_touch_funds_only_keeper() public {
        vm.prank(owner);
        vault.setKeeper(bob);
        assertEq(vault.keeper(), bob);
        vm.prank(alice);
        vm.expectRevert();
        vault.setKeeper(alice);
    }

    function test_constructor_guards() public {
        vm.expectRevert(DuvenVault.ZeroAddress.selector);
        new DuvenVault(IERC20(address(usdg)), address(0), keeper, owner, 1, 1);
        vm.expectRevert(DuvenVault.ZeroAmount.selector);
        new DuvenVault(IERC20(address(usdg)), treasury, keeper, owner, 10, 5);
    }

    // ------------------------------------------------- review B1 regressions

    /// H-1: old slots cannot be back-filled; slot 0 is unreachable.
    function test_H1_old_slots_rejected() public {
        _deposit(alice, 1_000e6);
        (address[] memory as_, uint256[] memory am) = _one(alice, 50e6);
        uint64 lag = vault.MAX_SETTLE_LAG();
        uint64 cur = vault.currentSlot();
        vm.startPrank(keeper);
        vm.expectRevert(DuvenVault.SlotTooOld.selector);
        vault.settle(0, keccak256("r"), bytes32(0), 1, as_, am);
        vm.expectRevert(DuvenVault.SlotTooOld.selector);
        vault.settle(cur - 1 - lag, keccak256("r"), bytes32(0), 1, as_, am);
        vault.settle(cur - lag, keccak256("r"), bytes32(0), 1, as_, am);
        vm.stopPrank();
    }

    /// H-1: worst case after a long idle gap is bounded by (MAX_SETTLE_LAG) slots in one block.
    function test_H1_idle_gap_burst_is_bounded() public {
        _deposit(alice, 1_000e6);
        vm.warp(block.timestamp + 24 hours);
        uint64 cur = vault.currentSlot();
        bytes32 prev;
        uint256 n;
        for (uint64 s = cur - 30; s < cur; ++s) {
            (address[] memory as_, uint256[] memory am) = _one(alice, CAP_ACCOUNT);
            bytes32 r = keccak256(abi.encode(s));
            vm.prank(keeper);
            try vault.settle(s, r, prev, 1, as_, am) {
                prev = r;
                ++n;
            } catch {}
        }
        assertEq(n, vault.MAX_SETTLE_LAG());
        assertEq(vault.balanceOf(alice), 1_000e6 - CAP_ACCOUNT * vault.MAX_SETTLE_LAG());
    }

    /// M-1: a treasury that cannot receive never blocks settlement.
    function test_M1_settle_does_not_transfer() public {
        _deposit(alice, 10e6);
        _settle(_prevSlot(), keccak256("r"), bytes32(0), alice, 4e6);
        assertEq(usdg.balanceOf(treasury), 0);
        assertEq(vault.treasuryAccrued(), 4e6);
        vault.sweep();
        assertEq(usdg.balanceOf(treasury), 4e6);
        assertEq(vault.treasuryAccrued(), 0);
        vm.expectRevert(DuvenVault.ZeroAmount.selector);
        vault.sweep();
    }

    /// M-2: spendableOf excludes any pending request, matured or not.
    function test_M2_spendable_excludes_requests() public {
        _deposit(alice, 100e6);
        vm.prank(alice);
        vault.requestWithdraw(70e6);
        assertEq(vault.spendableOf(alice), 30e6);
        assertEq(vault.chargeableBalanceOf(alice), 100e6);
        vm.warp(block.timestamp + 3 hours);
        assertEq(vault.spendableOf(alice), 30e6);
        assertEq(vault.chargeableBalanceOf(alice), 30e6);
    }

    /// L-1: shortfall does not consume cap room.
    function test_L1_cap_counts_taken_only() public {
        _deposit(alice, 10e6);
        uint64 s = _prevSlot();
        _settle(s, keccak256("r"), bytes32(0), alice, 40e6); // only 10 available
        assertEq(vault.chargedInSlot(s, alice), 10e6);
        _deposit(alice, 100e6);
        _settle(s, keccak256("r"), bytes32(0), alice, 41e6);
        assertEq(vault.chargedInSlot(s, alice), CAP_ACCOUNT);
    }

    /// L-3: continuation batches must repeat prevRoot.
    function test_L3_continuation_checks_prevRoot() public {
        _deposit(alice, 10e6);
        uint64 s = _prevSlot();
        _settle(s, keccak256("r"), bytes32(0), alice, 1e6);
        (address[] memory as_, uint256[] memory am) = _one(alice, 2e6);
        vm.prank(keeper);
        vm.expectRevert(DuvenVault.PrevRootMismatch.selector);
        vault.settle(s, keccak256("r"), keccak256("x"), 1, as_, am);
    }

    /// B2 N-3: a resent batch reverts instead of charging twice.
    function test_N3_duplicate_batch_reverts() public {
        _deposit(alice, 100e6);
        uint64 s = _prevSlot();
        _settle(s, keccak256("r"), bytes32(0), alice, 5e6);
        (address[] memory as_, uint256[] memory am) = _one(alice, 5e6);
        vm.prank(keeper);
        vm.expectRevert(DuvenVault.DuplicateBatch.selector);
        vault.settle(s, keccak256("r"), bytes32(0), 1, as_, am);
        assertEq(vault.balanceOf(alice), 95e6);
    }

    /// B2 N-4: a matured request cannot be replaced (keeps its protection).
    function test_N4_matured_request_not_replaceable() public {
        _deposit(alice, 100e6);
        vm.prank(alice);
        vault.requestWithdraw(50e6);
        vm.prank(alice);
        vault.requestWithdraw(60e6); // still pending: replace allowed
        vm.warp(block.timestamp + 3 hours);
        vm.prank(alice);
        vm.expectRevert(DuvenVault.WithdrawMatured.selector);
        vault.requestWithdraw(10e6);
        assertEq(vault.chargeableBalanceOf(alice), 40e6);
        vm.prank(alice);
        vault.cancelWithdraw();
        vm.prank(alice);
        vault.requestWithdraw(10e6);
    }

    /// B2 max-loss: immediate reaction bounds a leaked keeper to 6 slots for that user.
    function test_maxloss_immediate_reaction_six_slots() public {
        _deposit(alice, 1_000e6);
        uint256 t = vm.getBlockTimestamp();
        vm.warp((t / 1 hours + 1) * 1 hours + 1); // just after the next boundary
        vm.prank(alice);
        vault.requestWithdraw(1_000e6); // reacts at once
        bytes32 prev;
        uint256 n;
        for (uint256 h; h < 8; ++h) {
            uint64 cur = vault.currentSlot();
            for (uint64 s = cur - 3; s < cur; ++s) {
                if (vault.lastRoot() != bytes32(0) && s <= vault.lastSlot()) continue;
                (address[] memory as_, uint256[] memory am) = _one(alice, CAP_ACCOUNT);
                bytes32 r = keccak256(abi.encode(s, h));
                vm.prank(keeper);
                vault.settle(s, r, prev, 1, as_, am);
                prev = r;
                ++n;
            }
            vm.warp(vm.getBlockTimestamp() + 1 hours);
        }
        vm.prank(alice);
        vault.withdraw();
        // Lost at most 6 caps; the rest came back.
        assertGe(usdg.balanceOf(alice), 1_000e6 - 6 * CAP_ACCOUNT);
    }

    /// I-1: oversized amounts cannot truncate.
    function test_I1_no_truncation() public {
        vm.expectRevert();
        new DuvenVault(IERC20(address(usdg)), treasury, keeper, owner, 1, uint256(type(uint128).max) + 1);
    }

    /// I-5: renounceOwnership is disabled.
    function test_I5_renounce_disabled() public {
        vm.prank(owner);
        vm.expectRevert(DuvenVault.RenounceDisabled.selector);
        vault.renounceOwnership();
    }

    // ---------------------------------------------------------------- fuzz

    function testFuzz_settle_never_exceeds_caps_or_backing(uint96 dep, uint96 charge, uint8 hours_) public {
        dep = uint96(bound(dep, 1, 1_000e6));
        charge = uint96(bound(charge, 1, CAP_ACCOUNT));
        _deposit(alice, dep);
        vm.warp(block.timestamp + uint256(bound(hours_, 0, 48)) * 1 hours);
        _settle(_prevSlot(), keccak256(abi.encode(dep, charge)), bytes32(0), alice, charge);
        _sweep();
        uint256 taken = charge < dep ? charge : dep;
        assertEq(usdg.balanceOf(treasury), taken);
        assertEq(vault.balanceOf(alice), dep - taken);
        assertGe(usdg.balanceOf(address(vault)), vault.totalLiabilities());
    }

    function testFuzz_withdraw_gets_min_of_request_and_balance(uint96 dep, uint96 req, uint96 charge) public {
        dep = uint96(bound(dep, 1, 1_000e6));
        req = uint96(bound(req, 1, dep));
        charge = uint96(bound(charge, 0, CAP_ACCOUNT));
        _deposit(alice, dep);
        vm.prank(alice);
        vault.requestWithdraw(req);
        if (charge > 0) _settle(_prevSlot(), keccak256("r"), bytes32(0), alice, charge);
        uint256 afterCharge = vault.balanceOf(alice);
        vm.warp(block.timestamp + 3 hours);
        uint256 before = usdg.balanceOf(alice);
        vm.prank(alice);
        vault.withdraw();
        uint256 expected = req < afterCharge ? req : afterCharge;
        assertEq(usdg.balanceOf(alice) - before, expected);
    }
}

/// Handler for invariant testing: random users, deposits, withdrawals, keeper settles over time.
contract VaultHandler is Test {
    address public creditSrc = address(0xC0FFEE);
    mapping(uint64 => uint256) public ghostSlotTaken;
    mapping(uint64 => mapping(address => uint256)) public ghostAcctTaken;
    uint256 public ghostMaxSlot;
    uint256 public ghostMaxAcct;
    bool public maturedViolated;
    DuvenVault vault;
    MockUSDG usdg;
    address keeper;
    address[] public users;
    bytes32 public lastRoot;
    uint256 public nonce;
    mapping(uint64 => uint256) public slotSum;
    uint256 public maxSlotSum;

    constructor(DuvenVault v, MockUSDG u, address k) {
        vault = v;
        usdg = u;
        keeper = k;
        for (uint256 i; i < 5; ++i) {
            address a = address(uint160(0xA000 + i));
            users.push(a);
            u.mint(a, 10_000e6);
            vm.prank(a);
            u.approve(address(v), type(uint256).max);
        }
        u.mint(creditSrc, 1_000_000e6);
        vm.prank(creditSrc);
        u.approve(address(v), type(uint256).max);
    }

    function credit(uint256 who, uint256 amt) external {
        if (vault.creditSource() != creditSrc) return;
        address a = users[who % users.length];
        amt = bound(amt, 1, 100e6);
        vm.prank(creditSrc);
        vault.creditFor(a, amt);
    }

    function cancel(uint256 who) external {
        address a = users[who % users.length];
        (uint128 amount,) = vault.withdrawRequestOf(a);
        if (amount == 0) return;
        vm.prank(a);
        vault.cancelWithdraw();
    }

    /// Multi-account batch with independent accounting of what was taken.
    function settleMany(uint256 seed, uint256 n) external {
        uint64 cur = vault.currentSlot();
        uint64 slot = cur - 1;
        bool fresh = vault.lastRoot() == bytes32(0) || slot > vault.lastSlot();
        if (!fresh && slot != vault.lastSlot()) return;
        n = bound(n, 1, 8);
        address[] memory as_ = new address[](n);
        uint256[] memory am = new uint256[](n);
        uint256[] memory before = new uint256[](users.length);
        uint256[] memory protected_ = new uint256[](users.length);
        uint256[] memory beforeBal = new uint256[](users.length);
        for (uint256 j; j < users.length; ++j) {
            address u = users[j];
            before[j] = vault.balanceOf(u) + vault.creditOf(u);
            beforeBal[j] = vault.balanceOf(u);
            (uint128 ra, uint64 rt) = vault.withdrawRequestOf(u);
            if (ra != 0 && block.timestamp >= rt) protected_[j] = ra;
        }
        for (uint256 i; i < n; ++i) {
            as_[i] = users[uint256(keccak256(abi.encode(seed, i))) % users.length];
            am[i] = bound(uint256(keccak256(abi.encode(seed, i, 1))), 1, 3 * vault.capPerAccount());
        }
        bytes32 root;
        bytes32 prev;
        if (fresh) {
            root = keccak256(abi.encode(++nonce));
            prev = vault.lastRoot();
        } else {
            (root, prev,,) = vault.slots(slot);
        }
        vm.prank(keeper);
        try vault.settle(slot, root, prev, uint64(n), as_, am) {} catch { return; }
        for (uint256 j; j < users.length; ++j) {
            address u = users[j];
            uint256 afterBal = vault.balanceOf(u) + vault.creditOf(u);
            uint256 taken = before[j] - afterBal;
            ghostAcctTaken[slot][u] += taken;
            ghostSlotTaken[slot] += taken;
            if (ghostAcctTaken[slot][u] > ghostMaxAcct) ghostMaxAcct = ghostAcctTaken[slot][u];
            if (protected_[j] > 0 && beforeBal[j] >= protected_[j] && vault.balanceOf(u) < protected_[j]) {
                maturedViolated = true;
            }
        }
        if (ghostSlotTaken[slot] > ghostMaxSlot) ghostMaxSlot = ghostSlotTaken[slot];
    }

    function deposit(uint256 who, uint256 amt) external {
        address a = users[who % users.length];
        amt = bound(amt, 1, 500e6);
        if (usdg.balanceOf(a) < amt) return;
        vm.prank(a);
        vault.deposit(amt);
    }

    function request(uint256 who, uint256 amt) external {
        address a = users[who % users.length];
        (uint128 ra, uint64 rt) = vault.withdrawRequestOf(a);
        if (ra != 0 && block.timestamp >= rt) return;
        uint256 bal = vault.balanceOf(a);
        if (bal == 0) return;
        amt = bound(amt, 1, bal);
        vm.prank(a);
        vault.requestWithdraw(amt);
    }

    function withdraw(uint256 who) external {
        address a = users[who % users.length];
        (uint128 amount, uint64 readyAt) = vault.withdrawRequestOf(a);
        if (amount == 0 || block.timestamp < readyAt) return;
        vm.prank(a);
        vault.withdraw();
    }

    function warp(uint256 secs) external {
        vm.warp(block.timestamp + bound(secs, 1, 6 hours));
    }

    function sweep() external {
        if (vault.treasuryAccrued() > 0) vault.sweep();
    }

    /// Keeper tries any slot, including far-past ones: must never exceed the burst bound.
    function settleAny(uint256 back, uint256 who) external {
        uint64 cur = vault.currentSlot();
        uint64 slot = cur - 1 - uint64(bound(back, 0, 400));
        address a = users[who % users.length];
        address[] memory as_ = new address[](1);
        uint256[] memory am = new uint256[](1);
        as_[0] = a;
        am[0] = vault.capPerAccount();
        bytes32 root = keccak256(abi.encode(++nonce));
        vm.prank(keeper);
        try vault.settle(slot, root, vault.lastRoot(), 1, as_, am) {
            (,,, uint128 total) = vault.slots(slot);
            slotSum[slot] = total;
            if (total > maxSlotSum) maxSlotSum = total;
            if (slot + vault.MAX_SETTLE_LAG() < cur) tooOld = true;
        } catch {}
    }

    bool public tooOld;

    function settle(uint256 who, uint256 amt) external {
        uint64 cur = vault.currentSlot();
        uint64 slot = cur - 1;
        bool fresh = vault.lastRoot() == bytes32(0) || slot > vault.lastSlot();
        if (!fresh && slot != vault.lastSlot()) return;
        address a = users[who % users.length];
        amt = bound(amt, 1, 2 * vault.capPerAccount());
        address[] memory as_ = new address[](1);
        uint256[] memory am = new uint256[](1);
        as_[0] = a;
        am[0] = amt;
        bytes32 root = fresh ? keccak256(abi.encode(++nonce)) : vault.lastRoot();
        bytes32 prev = fresh ? vault.lastRoot() : bytes32(0);
        if (!fresh) {
            (, prev,,) = vault.slots(slot);
        }
        vm.prank(keeper);
        vault.settle(slot, root, prev, 1, as_, am);
        (,,, uint128 total) = vault.slots(slot);
        slotSum[slot] = total;
        if (total > maxSlotSum) maxSlotSum = total;
    }

    function usersLength() external view returns (uint256) {
        return users.length;
    }
}

contract DuvenVaultInvariant is Test {
    MockUSDG usdg;
    DuvenVault vault;
    VaultHandler handler;
    address treasury = makeAddr("treasury");
    address keeper = makeAddr("keeper");

    function setUp() public {
        vm.warp(1_800_000_000);
        usdg = new MockUSDG();
        vault = new DuvenVault(IERC20(address(usdg)), treasury, keeper, address(this), 50e6, 120e6);
        handler = new VaultHandler(vault, usdg, keeper);
        vault.setCreditSource(handler.creditSrc());
        targetContract(address(handler));
    }

    /// Vault always holds at least what it owes.
    function invariant_backing() public view {
        assertEq(usdg.balanceOf(address(vault)), vault.totalLiabilities() + vault.treasuryAccrued());
    }

    /// Independent ghost accounting: caps hold for what was actually taken.
    function invariant_ghost_caps() public view {
        assertLe(handler.ghostMaxAcct(), vault.capPerAccount());
        assertLe(handler.ghostMaxSlot(), vault.capPerHour());
    }

    /// A matured withdrawal request is never charged.
    function invariant_matured_protected() public view {
        assertFalse(handler.maturedViolated());
    }

    /// No slot older than MAX_SETTLE_LAG is ever accepted.
    function invariant_no_old_slot() public view {
        assertFalse(handler.tooOld());
    }

    /// Liabilities equal the sum of balances and credits.
    function invariant_liabilities_sum() public view {
        uint256 sum;
        for (uint256 i; i < handler.usersLength(); ++i) {
            address a = handler.users(i);
            sum += vault.balanceOf(a) + vault.creditOf(a);
        }
        assertEq(sum, vault.totalLiabilities());
    }

    /// Treasury only ever receives settled amounts.
    function invariant_treasury_equals_settled() public view {
        assertEq(usdg.balanceOf(treasury) + vault.treasuryAccrued(), vault.totalSettled());
    }

    /// No hour slot ever exceeds the per-hour cap.
    function invariant_hourly_cap() public view {
        assertLe(handler.maxSlotSum(), vault.capPerHour());
    }

    /// Conservation: vault + treasury + users' wallets == total minted.
    function invariant_conservation() public view {
        uint256 total = usdg.balanceOf(address(vault)) + usdg.balanceOf(treasury) + usdg.balanceOf(handler.creditSrc());
        for (uint256 i; i < handler.usersLength(); ++i) {
            total += usdg.balanceOf(handler.users(i));
        }
        assertEq(total, usdg.totalSupply());
    }
}
