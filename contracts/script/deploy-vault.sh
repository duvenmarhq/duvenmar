#!/usr/bin/env bash
# Deploy DuvenVault on Robinhood Chain mainnet (4663). Run this yourself, in your own terminal.
# Private keys stay in encrypted Foundry keystores (~/.foundry/keystores); this script never prints them.
#
#   KEEPER=0x... bash contracts/script/deploy-vault.sh      (KEEPER: the server keeper address)
#
# Steps: make the owner (deployer) wallet if missing, pick the treasury, simulate, then broadcast after you type "deploy".
set -euo pipefail
cd "$(dirname "$0")/.."

RPC=https://robinhood-rpc.publicnode.com
KEEPER=${KEEPER:?set KEEPER to the keeper address made on the server}
KS=~/.foundry/keystores

wallet() { # name -> address (creates an encrypted keystore with a password you choose if it is missing)
  local name=$1
  if [ ! -f "$KS/$name" ]; then
    echo "Creating wallet '$name'. Choose a password and keep it safe: without it the wallet cannot be used." >&2
    mkdir -p "$KS"
    cast wallet new "$KS" "$name" --password >/dev/null
  fi
  cast wallet address --account "$name"
}

echo "== Owner wallet (deploys the Vault and owns it)"
OWNER=$(wallet duvenmar-owner)
echo "OWNER    $OWNER"

echo
echo "== Treasury (receives the fees). Paste a wallet address you already control, or type: new"
read -r -p "TREASURY: " T
if [ "$T" = "new" ]; then T=$(wallet duvenmar-treasury); fi
cast to-check-sum-address "$T" >/dev/null 2>&1 || { echo "Not an address: $T"; exit 1; }
TREASURY=$(cast to-check-sum-address "$T")
echo "TREASURY $TREASURY"
echo "KEEPER   $KEEPER"

if [ "$OWNER" = "$TREASURY" ] || [ "$OWNER" = "$KEEPER" ] || [ "$TREASURY" = "$KEEPER" ]; then
  echo "The three addresses must all be different."; exit 1
fi

BAL=$(cast balance "$OWNER" --rpc-url "$RPC" --ether)
echo
echo "Owner ETH on 4663: $BAL (the deploy needs about 0.0001 ETH)"
if awk "BEGIN{exit !($BAL < 0.0002)}"; then
  echo "Send at least 0.0005 ETH on Robinhood Chain to $OWNER, then run this again."; exit 1
fi

echo
echo "== Simulation (nothing is sent)"
export TREASURY KEEPER OWNER
forge script script/DeployVault.s.sol --rpc-url "$RPC" --sender "$OWNER" | grep -E "DuvenVault|usdg|cap|gas|ETH"

echo
read -r -p "Type deploy to send it for real: " GO
[ "$GO" = "deploy" ] || { echo "Stopped. Nothing was sent."; exit 0; }

forge script script/DeployVault.s.sol --rpc-url "$RPC" --account duvenmar-owner --sender "$OWNER" --broadcast | tee /tmp/duvenmar-deploy.log | grep -E "DuvenVault|Hash|ONCHAIN|Error"

VAULT=$(grep -oE "DuvenVault 0x[0-9a-fA-F]{40}" /tmp/duvenmar-deploy.log | awk '{print $2}' | tail -1)
echo
echo "== Check"
echo "vault         $VAULT"
echo "owner()       $(cast call "$VAULT" 'owner()(address)' --rpc-url "$RPC")"
echo "treasury()    $(cast call "$VAULT" 'treasury()(address)' --rpc-url "$RPC")"
echo "keeper()      $(cast call "$VAULT" 'keeper()(address)' --rpc-url "$RPC")"
echo "capPerAccount $(cast call "$VAULT" 'capPerAccount()(uint256)' --rpc-url "$RPC")"
echo "capPerHour    $(cast call "$VAULT" 'capPerHour()(uint256)' --rpc-url "$RPC")"
echo
echo "Done. Tell Claude the vault address: $VAULT"
