# LumenPrompt — AI Prompt Marketplace on Stellar

**Decentralized AI prompt marketplace built on Stellar Soroban with instant SEP-41 settlement and transparent creator-to-protocol revenue splits.**

LumenPrompt lets AI prompt engineers register, price, list, and sell high-performing prompts on-chain using native XLM or any SEP-41 Stellar asset. Every purchase executes atomically inside a Soroban smart contract — routing 99% of proceeds to the seller, 1% to the protocol treasury, and transferring verified on-chain ownership to the buyer in ~5 seconds.

![LumenPrompt Dashboard](image/landing-page.png)

---

## What It Does / Key Features

- **On-Chain Prompt Registry & Ownership:** Creators mint prompt records (`id`, `creator`, `owner`, `metadata_uri`, `title`, `category`, `sales_count`) directly on Soroban with sequential IDs and `PromptCreatedEvent` emissions.
- **Atomic SEP-41 Marketplace Settlement:** `buy_prompt` splits payment via `soroban_sdk::token::Client::transfer` (configurable basis points, default `100` BPS = 1% fee, hard-capped at `1000` BPS = 10%) and transfers ownership in a single atomic transaction.
- **Freighter Wallet + Zero-Friction Demo Mode:** Connects to Freighter (`@stellar/freighter-api`) for live Testnet/Mainnet signing, with an automatic Demo Mode fallback (`src/lib/stellar/freighter.ts`) so contributors and reviewers can test the full UX locally without a funded wallet.
- **Multi-Surface Next.js App:** Includes `/browse` (discover & buy prompts), `/sell` (mint & list prompts), `/profile` (wallet balance & Stellar Expert links), `/chat` (interactive AI prompt testing workspace), and `/governance` (community proposals).
- **Paginated On-Chain Reads:** `list_prompts(start, limit)` supports bounded pagination (up to 50 prompts per call) via Soroban RPC simulation (`src/lib/stellar/marketplace.ts`).

---

## Why Stellar & Soroban

1. **~5-Second Finality:** Prompt listings, purchases, and ownership transfers confirm within a single ledger close — essential for interactive creator marketplaces.
2. **Sub-Cent Transaction Costs:** Micro-priced AI prompts (e.g., 5–25 XLM) remain viable without gas spikes eating into creator payouts.
3. **Native SEP-41 Asset Support:** Supports native **XLM** (via the Stellar Asset Contract) and issued stablecoins such as **USDC** through one unified token interface.
4. **Type-Safe `no_std` Rust Contracts:** Soroban's explicit `require_auth()` model and deterministic WASM execution make ownership transfers and fee splits straightforward to audit and unit-test.

---

## Architecture

```mermaid
flowchart LR
  User["Creator / Buyer\n(Next.js App Router)"]
  Wallet["Freighter Wallet\n(or Demo Mode Fallback)"]
  SDK["@stellar/stellar-sdk\n+ Soroban RPC"]
  Contract["Soroban Contract\nPromptMarketplaceContract"]
  SAC["SEP-41 Token Client\n(XLM SAC / USDC)"]
  Seller["Seller (99% Payout)"]
  Treasury["Fee Collector (1% Fee)"]
  Explorer["Stellar Expert\n(Testnet / Mainnet)"]

  User --> Wallet
  Wallet --> SDK
  SDK -- "create / list / unlist / buy" --> Contract
  Contract --> SAC
  SAC --> Seller
  SAC --> Treasury
  Contract -. "Events & Tx Hashes" .-> Explorer
```

### Module Reference

| Path | Role |
| --- | --- |
| `stellar/contracts/prompt-marketplace/src/lib.rs` | `PromptMarketplaceContract` Soroban smart contract (mint, list, unlist, buy, fee config, pagination) |
| `stellar/contracts/prompt-marketplace/src/test.rs` | Soroban unit tests covering auth, error cases, and SEP-41 fee splits |
| `src/lib/stellar/config.ts` | Testnet/Mainnet RPC URLs, native XLM SAC IDs, stroops conversion (`xlmToStroops` / `stroopsToXlm`), explorer URL helpers |
| `src/lib/stellar/freighter.ts` | Freighter wallet detection, access request, transaction signing, Horizon XLM balance fetch, Demo Mode address |
| `src/lib/stellar/marketplace.ts` | Soroban RPC transaction builder, simulation/polling, and contract call wrappers (`createPromptOnChain`, `listPromptOnChain`, `buyPromptOnChain`, `fetchPromptsOnChain`) |
| `src/components/StellarProvider.tsx` | React context managing wallet connection state, active network, Demo Mode, and XLM balance |
| `src/components/CustomConnectButton.tsx` | Wallet connect button, network indicator, balance display, and Stellar Expert shortcuts |
| `src/app/browse/`, `sell/`, `profile/`, `chat/`, `governance/` | Next.js App Router pages for marketplace discovery, listing, account profile, AI chat, and governance |

---

## Soroban Smart Contract Reference

Workspace: [`stellar/Cargo.toml`](stellar/Cargo.toml) · Contract: [`PromptMarketplaceContract`](stellar/contracts/prompt-marketplace/src/lib.rs) (`soroban-sdk` 23, `wasm32v1-none`).

| Function | Auth | Returns / Behavior |
| --- | --- | --- |
| `initialize(env, admin, fee_collector, fee_bps)` | `admin` (once) | Sets admin, fee collector, and `fee_bps` (max `1000` = 10%). Rejects repeat calls with `AlreadyInitialized`. |
| `set_fee(env, admin, fee_collector, fee_bps)` | `admin` | Updates `fee_collector` and `fee_bps` (bounded by `MAX_FEE_BPS = 1_000`). |
| `get_config(env)` | Public | Returns `MarketplaceConfig { admin, fee_collector, fee_bps, prompt_count }`. |
| `create_prompt(env, creator, metadata_uri, title, category)` | `creator` | Validates non-empty fields, increments `prompt_count`, stores `PromptRecord`, emits `PromptCreatedEvent`, returns `u64` prompt ID. |
| `list_prompt(env, creator, prompt_id, price_stroops, asset)` | `creator` (owner) | Lists an owned prompt at `price_stroops > 0` in SEP-41 `asset`; emits `PromptListedEvent`. |
| `unlist_prompt(env, owner, prompt_id)` | `owner` | Sets `listed = false` on an owned prompt; emits `PromptUnlistedEvent`. |
| `buy_prompt(env, buyer, prompt_id)` | `buyer` | Atomically transfers `price - fee` to seller and `fee` to `fee_collector` via SEP-41 `token::Client`, transfers `owner` to `buyer`, increments `sales_count`, and emits `PromptSoldEvent`. |
| `get_prompt(env, prompt_id)` | Public | Returns `PromptRecord` or `MarketplaceError::PromptNotFound`. |
| `list_prompts(env, start, limit)` | Public | Paginates prompts starting at `start` (`0` treated as `1`), capped at `50` per call. |

### Contract Build & Test Commands

```bash
npm run contracts:test     # cargo test --manifest-path stellar/Cargo.toml
npm run contracts:build    # cd stellar && stellar contract build
```

Compiled WASM output: `stellar/target/wasm32v1-none/release/prompt_marketplace.wasm`

### Deploying to Stellar Testnet

```bash
cd stellar && stellar contract build

stellar contract deploy \
  --wasm target/wasm32v1-none/release/prompt_marketplace.wasm \
  --source <YOUR_STELLAR_IDENTITY> \
  --network testnet

stellar contract invoke \
  --id <CONTRACT_ID> \
  --source <YOUR_STELLAR_IDENTITY> \
  --network testnet \
  -- initialize \
  --admin <ADMIN_G_ADDRESS> \
  --fee_collector <FEE_COLLECTOR_G_ADDRESS> \
  --fee_bps 100
```

Set `NEXT_PUBLIC_PROMPT_MARKETPLACE_CONTRACT_ID=<CONTRACT_ID>` in `.env.local` to connect the frontend to your live Testnet deployment.

---

## Quickstart & Verification

### Prerequisites

- **Node.js 18+** & **npm**
- **Rust** with `wasm32v1-none` target (`rustup target add wasm32v1-none`)
- **Stellar CLI** (`stellar`) for Soroban WASM builds and deployment
- **Freighter Wallet** browser extension (optional — Demo Mode works out of the box)

### Install & Run Locally

```bash
cp .env.example .env.local
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Full Verification Suite (Before Opening a PR)

```bash
npm run contracts:test     # Soroban Rust unit tests
npm run contracts:build    # Compile prompt_marketplace.wasm
npm run typecheck          # tsc --noEmit
npm run lint               # next lint
npm run build              # Next.js production build
```

---

## Drips Stellar Wave Roadmap

This repository participates in **Drips Stellar Wave**. Open contributor tasks span Soroban smart contract hardening, Freighter/RPC integration, marketplace UX, and secondary-sale economics.


| Complexity Tier | Points | Open Focus Areas |
| --- | --- | --- |
| **Trivial** (`good first issue`) | **100 pts** | Unit tests for `src/lib/stellar/config.ts`, `Account` offline simulation in `fetchPromptsOnChain`, Testnet Friendbot faucet button in `CustomConnectButton` |
| **Medium** | **150 pts** | Wire `unlistPromptOnChain` end-to-end, Soroban TTL extension in `PromptMarketplaceContract`, admin transfer (`transfer_admin`) + pause guard, USDC SEP-41 asset selector in `/sell` |
| **High** | **200 pts** | On-chain creator royalties on secondary prompt resales, prompt metadata update & versioning (`update_prompt`), on-chain Soroban event indexer + activity feed on `/profile` |

---

## Contributing & License

- Read [CONTRIBUTING.md](CONTRIBUTING.md) for Drips Stellar Wave workflow, branch/PR conventions, and local validation commands.
- Review [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) and [SECURITY.md](SECURITY.md).
- Licensed under the [MIT License](LICENSE).
