# Block Zero Ops — RandomX CPU mining scripts, XMRig pool miner, node runbooks

[![Release](https://img.shields.io/github/v/release/Rexemre/blockzero-ops?label=miner)](https://github.com/Rexemre/blockzero-ops/releases/latest)
[![Pool](https://img.shields.io/badge/pool-pool.bloz.org-blue)](https://pool.bloz.org)
[![Discord](https://img.shields.io/badge/chat-Discord-5865F2)](https://discord.gg/FbJzrwAU2W)

Official scripts, miner builds and runbooks for **Block Zero (BLOZ)**, the CPU-mineable RandomX proof-of-work chain. Install an XMRig pool miner in one line, solo-mine against your own node, or run a seed node.

**[Website](https://bloz.org)** · **[Pool](https://pool.bloz.org)** · **[Explorer](https://explorer.bloz.org)** · **[Docs](https://github.com/Rexemre/blockzero-docs)** · **[Discord](https://discord.gg/FbJzrwAU2W)**

---

## Quick start

The easiest way is the [Block Zero wallet](https://github.com/Rexemre/blockzero-core/releases/latest): install it, open **Mining**, press **Start mining**.

Prefer the command line? Use the XMRig one-liner. Replace the address with your own `bz1…` address (from the wallet's *Receive* tab):

```bash
# Linux (sudo reserves huge pages = higher hashrate) / macOS
curl -fsSL https://pool.bloz.org/install.sh | sudo ADDRESS=bz1qYOURADDRESS bash
```

```powershell
# Windows: PowerShell as Administrator
$env:ADDRESS='bz1qYOURADDRESS'; irm https://pool.bloz.org/install.ps1 | iex
```

Pool details: `pool.bloz.org:3334`, algorithm `rx/blockzero`, username = your address (optionally `bz1….rig1`), PPLNS, 0 % pool fee. Options (`THREADS`, `WORKER`) are in [how-to-mine.md](https://github.com/Rexemre/blockzero-docs/blob/main/how-to-mine.md). Antivirus tools flag every CPU miner; read the installer before you run it.

> Do not mine in WSL2: RandomX is roughly 10× slower. Use native Windows, Linux or macOS.

## Scripts (`scripts/mainnet/`)

| Script | Purpose |
|--------|---------|
| [`install-xmrig.sh`](scripts/mainnet/install-xmrig.sh) / [`.ps1`](scripts/mainnet/install-xmrig.ps1) | XMRig one-liner (served as `pool.bloz.org/install.*`) |
| [`install-windows.ps1`](scripts/mainnet/install-windows.ps1) | Download node and wallet binaries (Windows) |
| [`install-macos.sh`](scripts/mainnet/install-macos.sh) | Download `Block Zero.app` and tools (Apple Silicon) |
| [`mine-mainnet.ps1`](scripts/mainnet/mine-mainnet.ps1) | Wallet plus pool or solo mining (Windows, native miner) |
| [`mine-pool.sh`](scripts/mainnet/mine-pool.sh) | Native pool miner (Linux/macOS) |
| [`mine-solo.sh`](scripts/mainnet/mine-solo.sh) | Solo mining (Linux/macOS) |

More methods: [quickstart-mining.md](https://github.com/Rexemre/blockzero-docs/blob/main/quickstart-mining.md).

## Miner builds

- [`xmrig-bz/`](xmrig-bz/): XMRig patch and build for the `rx/blockzero` algorithm. Prebuilt binaries are in the [releases](https://github.com/Rexemre/blockzero-ops/releases) (`xmrig-v…-bz*`); the wallet's built-in miner downloads from there and verifies SHA-256.
- [`pool/`](pool/): native and Python pool miners (`pool-miner-v…` releases).
- [`hive/`](hive/): HiveOS custom miner package.

## Runbooks

- [Pool mining quickstart](runbooks/pool-mining-quickstart.md)
- [Mainnet mining pool (ops)](runbooks/mainnet-mining-pool.md)
- [Mainnet seed node](runbooks/mainnet-seed-node.md)
- [Mainnet explorer](runbooks/mainnet-explorer.md)
- [Testnet seed node](runbooks/testnet-seed-node.md)

Public seed: `217.160.46.61:8210`.

## Repositories

| Repo | Purpose |
|------|---------|
| [blockzero-core](https://github.com/Rexemre/blockzero-core) | Node and wallet |
| [blockzero-docs](https://github.com/Rexemre/blockzero-docs) | Documentation |
| **blockzero-ops** (here) | Scripts, miner builds, runbooks |
| [blockzero-wallet](https://github.com/Rexemre/blockzero-wallet) | Wallet quick reference |
| [blockzero-bridge](https://github.com/Rexemre/blockzero-bridge) | wBLOZ bridge (BSC) |

*Documentation only, not financial advice. Mining uses electricity; check your own costs.*
