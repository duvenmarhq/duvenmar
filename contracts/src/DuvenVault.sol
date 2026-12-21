// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable2Step, Ownable} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";

/// @title DuvenVault
/// @notice Prepaid USDG balances for the Duvenmar agent, with hourly on-chain settlement.
///
/// Every hour that had usage, the keeper commits a Merkle root of that hour's
/// per-step cost records (chained through `prevRoot`) and charges each account
/// the hour's total. Charges go straight to an immutable treasury.
///
/// Trust model (also published on /proof):
/// - The keeper is trusted to charge correctly, but only within hard caps:
///   at most `capPerAccount` per account per hour and `capPerHour` across all
///   accounts per hour. Hours are monotonic, must be closed, and must be at most
///   `MAX_SETTLE_LAG` hours old. If the keeper key leaks at time T and a user calls
///   `requestWithdraw` R hours later, at most `MAX_SETTLE_LAG + ceil(R + 3)` hour slots
///   can be charged against that user's requested amount (6 slots for an immediate
///   reaction): at most 6 * `capPerAccount` per account and 6 * `capPerHour` in total,
///   always paid to the immutable treasury. Non-withdrawable credit is not protected
///   by the withdrawal path and can be charged at the cap rate until the keeper is rotated.
/// - Users can always exit without the server: `requestWithdraw`, wait
///   `WITHDRAW_DELAY`, then `withdraw`. Once the delay has passed, the requested
///   amount can no longer be charged.
/// - The owner can only rotate the keeper and set the credit source once.
///   The owner cannot move, freeze or redirect user funds. No proxy, no upgrade.
/// - USDG is issued by a third party that can freeze addresses; this contract
///   cannot prevent that.
contract DuvenVault is Ownable2Step, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public constant WITHDRAW_DELAY = 3 hours;
    uint256 public constant SLOT_LENGTH = 1 hours;
    /// @notice A slot can be settled at most this many hours after it closes.
    uint64 public constant MAX_SETTLE_LAG = 3;

    IERC20 public immutable usdg;
    address public immutable treasury;
    /// @notice Max charge per account per hour slot (USDG, 6 decimals).
    uint256 public immutable capPerAccount;
    /// @notice Max total charge across all accounts per hour slot (USDG, 6 decimals).
    uint256 public immutable capPerHour;

    address public keeper;
    /// @notice Contract allowed to add non-withdrawable credit (StakeCredit at T0). Settable once.
    address public creditSource;

    /// @notice Withdrawable USDG balance.
    mapping(address => uint256) public balanceOf;
    /// @notice Non-withdrawable credit balance (spent before USDG).
    mapping(address => uint256) public creditOf;

    struct WithdrawRequest {
        uint128 amount;
        uint64 readyAt;
    }

    mapping(address => WithdrawRequest) public withdrawRequestOf;

    /// @notice Sum of all balances and credits (backing invariant: usdg.balanceOf(this) >= totalLiabilities).
    uint256 public totalLiabilities;
    /// @notice Cumulative amount settled to treasury (read by the Splitter for usage-based caps).
    uint256 public totalSettled;
    /// @notice Settled USDG not yet sent to the treasury (sent by anyone via `sweep`).
    uint256 public treasuryAccrued;

    uint64 public lastSlot;
    bytes32 public lastRoot;

    struct SlotInfo {
        bytes32 root;
        bytes32 prevRoot;
        uint64 count;
        uint128 total;
    }

    mapping(uint64 => SlotInfo) public slots;
    mapping(uint64 => mapping(address => uint256)) public chargedInSlot;
    /// @notice Batches already applied (keccak256(slot, accounts, amounts)); a resent batch reverts.
    mapping(bytes32 => bool) public batchApplied;

    event KeeperSet(address indexed keeper);
    event CreditSourceSet(address indexed source);
    event Deposited(address indexed payer, address indexed account, uint256 amount);
    event Credited(address indexed account, uint256 amount);
    event WithdrawRequested(address indexed account, uint256 amount, uint256 readyAt);
    event WithdrawCancelled(address indexed account);
    event Withdrawn(address indexed account, uint256 amount);
    event SlotCommitted(uint64 indexed slot, bytes32 root, bytes32 prevRoot, uint64 count);
    event Charged(uint64 indexed slot, address indexed account, uint256 fromCredit, uint256 fromBalance, uint256 shortfall);
    event SlotTotal(uint64 indexed slot, uint256 total);
    event Swept(uint256 amount);

    error NotKeeper();
    error NotCreditSource();
    error ZeroAddress();
    error ZeroAmount();
    error CreditSourceAlreadySet();
    error InsufficientBalance();
    error NoRequest();
    error NotReady();
    error SlotNotClosed();
    error SlotInPast();
    error PrevRootMismatch();
    error RootMismatch();
    error EmptyRoot();
    error LengthMismatch();
    error SlotTooOld();
    error DuplicateBatch();
    error WithdrawMatured();
    error RenounceDisabled();

    modifier onlyKeeper() {
        if (msg.sender != keeper) revert NotKeeper();
        _;
    }

    constructor(IERC20 usdg_, address treasury_, address keeper_, address owner_, uint256 capPerAccount_, uint256 capPerHour_)
        Ownable(owner_)
    {
        if (address(usdg_) == address(0) || treasury_ == address(0) || keeper_ == address(0)) revert ZeroAddress();
        if (capPerAccount_ == 0 || capPerHour_ < capPerAccount_) revert ZeroAmount();
        SafeCast.toUint128(capPerHour_);
        usdg = usdg_;
        treasury = treasury_;
        keeper = keeper_;
        capPerAccount = capPerAccount_;
        capPerHour = capPerHour_;
        emit KeeperSet(keeper_);
    }

    // ---------------------------------------------------------------- admin

    function setKeeper(address keeper_) external onlyOwner {
        if (keeper_ == address(0)) revert ZeroAddress();
        keeper = keeper_;
        emit KeeperSet(keeper_);
    }

    /// @notice Disabled: without an owner the keeper could never be rotated.
    function renounceOwnership() public view override onlyOwner {
        revert RenounceDisabled();
    }

    function setCreditSource(address source) external onlyOwner {
        if (source == address(0)) revert ZeroAddress();
        if (creditSource != address(0)) revert CreditSourceAlreadySet();
        creditSource = source;
        emit CreditSourceSet(source);
    }

    // ---------------------------------------------------------------- money in

    function deposit(uint256 amount) external {
        depositFor(msg.sender, amount);
    }

    /// @notice Deposit USDG to any account's withdrawable balance (also used to refund unused holds).
    function depositFor(address account, uint256 amount) public nonReentrant {
        if (account == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();
        balanceOf[account] += amount;
        totalLiabilities += amount;
        usdg.safeTransferFrom(msg.sender, address(this), amount);
        emit Deposited(msg.sender, account, amount);
    }

    /// @notice Add non-withdrawable credit, backed 1:1 by USDG pulled from the credit source.
    function creditFor(address account, uint256 amount) external nonReentrant {
        if (msg.sender != creditSource) revert NotCreditSource();
        if (account == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();
        creditOf[account] += amount;
        totalLiabilities += amount;
        usdg.safeTransferFrom(msg.sender, address(this), amount);
        emit Credited(account, amount);
    }

    // ---------------------------------------------------------------- money out

    /// @notice Start (or replace) a pending withdrawal. The timer restarts on every call.
    ///         A matured request cannot be replaced (that would drop its protection):
    ///         call `withdraw` or `cancelWithdraw` first.
    function requestWithdraw(uint256 amount) external {
        if (amount == 0) revert ZeroAmount();
        WithdrawRequest memory cur = withdrawRequestOf[msg.sender];
        if (cur.amount != 0 && block.timestamp >= cur.readyAt) revert WithdrawMatured();
        if (amount > balanceOf[msg.sender]) revert InsufficientBalance();
        uint256 readyAt = block.timestamp + WITHDRAW_DELAY;
        withdrawRequestOf[msg.sender] = WithdrawRequest(SafeCast.toUint128(amount), uint64(readyAt));
        emit WithdrawRequested(msg.sender, amount, readyAt);
    }

    function cancelWithdraw() external {
        if (withdrawRequestOf[msg.sender].amount == 0) revert NoRequest();
        delete withdrawRequestOf[msg.sender];
        emit WithdrawCancelled(msg.sender);
    }

    /// @notice Complete a matured withdrawal. Works without the keeper or the server.
    function withdraw() external nonReentrant {
        WithdrawRequest memory r = withdrawRequestOf[msg.sender];
        if (r.amount == 0) revert NoRequest();
        if (block.timestamp < r.readyAt) revert NotReady();
        uint256 bal = balanceOf[msg.sender];
        uint256 amount = r.amount < bal ? r.amount : bal;
        delete withdrawRequestOf[msg.sender];
        balanceOf[msg.sender] = bal - amount;
        totalLiabilities -= amount;
        if (amount > 0) usdg.safeTransfer(msg.sender, amount);
        emit Withdrawn(msg.sender, amount);
    }

    /// @notice USDG balance the keeper may still charge (excludes a matured withdrawal request).
    function chargeableBalanceOf(address account) public view returns (uint256) {
        uint256 bal = balanceOf[account];
        WithdrawRequest memory r = withdrawRequestOf[account];
        if (r.amount != 0 && block.timestamp >= r.readyAt) {
            return r.amount >= bal ? 0 : bal - r.amount;
        }
        return bal;
    }

    /// @notice What the server may still let an account spend: credit plus USDG not
    ///         covered by any withdrawal request (matured or not).
    function spendableOf(address account) external view returns (uint256) {
        uint256 bal = balanceOf[account];
        uint256 req = withdrawRequestOf[account].amount;
        return creditOf[account] + (req >= bal ? 0 : bal - req);
    }

    /// @notice Send accrued settlements to the treasury. Anyone can call.
    function sweep() external nonReentrant {
        uint256 amount = treasuryAccrued;
        if (amount == 0) revert ZeroAmount();
        treasuryAccrued = 0;
        usdg.safeTransfer(treasury, amount);
        emit Swept(amount);
    }

    // ---------------------------------------------------------------- settlement

    function currentSlot() public view returns (uint64) {
        return uint64(block.timestamp / SLOT_LENGTH);
    }

    /// @notice Commit an hour's records root and charge accounts. May be split over several
    ///         calls for the same slot; each call must repeat the same root and prevRoot.
    ///         Charges are clamped to the caps and to what is chargeable; the remainder is
    ///         emitted as `shortfall`. Caps count what was actually taken.
    /// @param slot Hour index (timestamp / 3600). Closed, at most MAX_SETTLE_LAG old, >= last slot.
    /// @param root Merkle root of the slot's cost records.
    /// @param prevRoot Root of the last settled slot (empty hours are skipped).
    /// @param count Number of records in the slot (set on the first call).
    function settle(
        uint64 slot,
        bytes32 root,
        bytes32 prevRoot,
        uint64 count,
        address[] calldata accounts,
        uint256[] calldata amounts
    ) external onlyKeeper nonReentrant {
        uint64 cur = currentSlot();
        if (slot >= cur) revert SlotNotClosed();
        if (slot + MAX_SETTLE_LAG < cur) revert SlotTooOld();
        if (root == bytes32(0)) revert EmptyRoot();
        if (accounts.length != amounts.length) revert LengthMismatch();
        bytes32 batchId = keccak256(abi.encode(slot, accounts, amounts));
        if (batchApplied[batchId]) revert DuplicateBatch();
        batchApplied[batchId] = true;

        SlotInfo storage info = slots[slot];
        if (lastRoot == bytes32(0) || slot > lastSlot) {
            if (prevRoot != lastRoot) revert PrevRootMismatch();
            info.root = root;
            info.prevRoot = prevRoot;
            info.count = count;
            lastSlot = slot;
            lastRoot = root;
            emit SlotCommitted(slot, root, prevRoot, count);
        } else if (slot == lastSlot) {
            if (root != info.root) revert RootMismatch();
            if (prevRoot != info.prevRoot) revert PrevRootMismatch();
        } else {
            revert SlotInPast();
        }

        uint256 slotTotal = info.total;
        uint256 settled;
        for (uint256 i; i < accounts.length; ++i) {
            address a = accounts[i];
            uint256 want = amounts[i];
            if (want == 0) continue;

            uint256 already = chargedInSlot[slot][a];
            uint256 room = capPerAccount - already;
            uint256 hourRoom = capPerHour - slotTotal;
            if (hourRoom < room) room = hourRoom;
            uint256 allowed = want < room ? want : room;

            uint256 credit = creditOf[a];
            uint256 fromCredit = allowed < credit ? allowed : credit;
            uint256 rest = allowed - fromCredit;
            uint256 chargeable = chargeableBalanceOf(a);
            uint256 fromBalance = rest < chargeable ? rest : chargeable;

            if (fromCredit > 0) creditOf[a] = credit - fromCredit;
            if (fromBalance > 0) balanceOf[a] -= fromBalance;

            uint256 taken = fromCredit + fromBalance;
            chargedInSlot[slot][a] = already + taken;
            slotTotal += taken;
            settled += taken;
            emit Charged(slot, a, fromCredit, fromBalance, want - taken);
        }

        info.total = SafeCast.toUint128(slotTotal);
        totalLiabilities -= settled;
        totalSettled += settled;
        treasuryAccrued += settled;
        emit SlotTotal(slot, slotTotal);
    }
}
