# Contributing to LumenPrompt (Stellar)

Thank you for your interest in contributing to **LumenPrompt**, an open-source AI prompt marketplace built on **Stellar Soroban** for the **Drips Stellar Wave** program.

---

## Drips Stellar Wave Workflow

1. **Browse open issues** labeled `stellar-wave` (or review the curated backlog in [docs/WAVE_ISSUES.md](docs/WAVE_ISSUES.md)). Issues are categorized by complexity tier:
   - `trivial` (**100 pts**, also labeled `good first issue`)
   - `medium` (**150 pts**)
   - `high` (**200 pts**)
2. **Apply to an issue** through the Drips Wave portal or by commenting on the GitHub issue with your proposed approach and estimated timeline.
3. **Wait for assignment** before starting implementation to avoid duplicate effort.
4. **Submit one focused PR per issue** linking the issue in the PR description with `Closes #<issue-number>`.
5. **Address review feedback promptly** — once CI and maintainer checks pass, the PR is merged and points are credited automatically.

---

## Local Development Setup

Prerequisites:
- **Node.js 18+** and **npm**
- **Rust** toolchain with `wasm32v1-none` target (`rustup target add wasm32v1-none`)
- **Stellar CLI** (`stellar --version`)

```bash
cp .env.example .env.local
npm install
```

---

## Branch & PR Conventions

1. Branch from `main` using a descriptive name:
   - `feat/short-description`
   - `fix/short-description`
   - `contracts/short-description`
   - `docs/short-description`
2. Keep each PR focused on a single issue.
3. Use clear commit messages (Conventional Commits such as `feat:`, `fix:`, `test:`, `docs:` are recommended).
4. Include `Closes #<issue-number>` in your PR description along with a concise summary and verification output.

---

## Required Local Validation

Run all relevant checks locally before opening or updating a pull request:

```bash
# 1. Soroban smart contract unit tests & WASM build
npm run contracts:test       # cargo test --manifest-path stellar/Cargo.toml
npm run contracts:build      # cd stellar && stellar contract build

# 2. Frontend typecheck, lint, and production build
npm run typecheck            # tsc --noEmit
npm run lint                 # next lint
npm run build                # next build
```

---

## Coding Standards

- Keep Soroban contract code `no_std`, deterministic, and covered by unit tests in `stellar/contracts/prompt-marketplace/src/test.rs`.
- Use TypeScript for all new frontend modules and keep Stellar RPC, config, and Freighter helpers under `src/lib/stellar/`.
- Never commit secrets, `.env.local`, or private Stellar secret keys (`S…`).

---

## Pull Request Checklist

- [ ] Linked to an assigned issue with `Closes #<issue-number>`
- [ ] `npm run contracts:test` and `npm run contracts:build` pass (when touching `stellar/`)
- [ ] `npm run typecheck`, `npm run lint`, and `npm run build` pass cleanly
- [ ] Unit tests added or updated for new functionality
- [ ] Documentation updated if public interfaces or env vars changed
- [ ] No secrets or `.env` files committed

---

## Security & Community

- **Security:** Report vulnerabilities privately — see [SECURITY.md](SECURITY.md).
- **Code of Conduct:** Participation is governed by [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
- **License:** Contributions are licensed under the [MIT License](LICENSE).
