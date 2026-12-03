# Security Policy

Biography is a static portfolio hosted on GitHub Pages at `piotrunius.dev` backed by Cloudflare Workers (`api/`) that access third-party APIs and a KV-backed admin endpoint.

## Supported Versions

Security fixes land directly on `main` and deploy automatically through GitHub Pages or Wrangler.

| Version | Supported |
| :--- | :--- |
| Latest (`main`) | Yes |
| Older commits | No |

## Reporting a Vulnerability

> [!CAUTION]
> Please do **not** open a public GitHub issue, pull request, or discussion for security vulnerabilities.

Report issues privately through [GitHub Security Advisories](https://github.com/Piotrunius/Biography/security/advisories/new) or directly by email at [security@piotrunius.dev](mailto:security@piotrunius.dev), including:

- Affected file, endpoint, or worker under `api/`.
- Reproduction steps or a minimal proof of concept.
- Expected security impact.

The canonical security contact metadata for `piotrunius.dev` is published at `https://piotrunius.dev/.well-known/security.txt`.

## Scope

### In scope

- **Admin authentication:** Bypassing SHA-256 verification or Privacy Mode state enforcement in [`api/admin.js`](https://github.com/Piotrunius/Biography/blob/main/api/admin.js).
- **CORS and origin enforcement:** Bypassing `ALLOWED_ORIGIN` checks across [`api/`](https://github.com/Piotrunius/Biography/tree/main/api).
- **Secret and token hygiene:** Unintended leakage of OAuth tokens, API keys, or internal credentials in worker responses or client-side bundles.
- **Client-side injection:** XSS or unsafe DOM insertion in [`app.js`](https://github.com/Piotrunius/Biography/blob/main/app.js) or [`sw.js`](https://github.com/Piotrunius/Biography/blob/main/sw.js).

### Out of scope

- Rate limits, outages, or upstream API changes in Spotify, GitHub, Steam, Discord/Lanyard, or Roblox.
- Automated scanner noise lacking an exploitable impact.
