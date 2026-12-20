# Security Policy

## Supported Versions

The latest `main` branch and published Soroban smart contract releases are actively maintained and supported with security fixes.

## Reporting a Vulnerability

If you discover a security vulnerability in the LumenPrompt Soroban smart contract (`stellar/contracts/prompt-marketplace`) or the Next.js web application:

1. **Do not** open a public GitHub issue with exploit details.
2. Report the issue privately via GitHub Security Advisories on this repository, or contact the maintainers directly.
3. Include a clear description of the vulnerability, reproduction steps, and potential impact.

We aim to acknowledge security reports within 48 hours and provide a remediation timeline once verified.

## Smart Contract Safety Notes

- All state-changing Soroban entry points (`initialize`, `set_fee`, `create_prompt`, `list_prompt`, `unlist_prompt`, `buy_prompt`) enforce explicit `require_auth()` checks.
- Platform fee basis points are capped at `1000` (10%) on-chain.
- Settlement uses SEP-41 `token::Client::transfer` with atomic fee/seller splitting.
