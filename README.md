# Biography

Biography powers [piotrunius.dev](https://piotrunius.dev/), a static portfolio website paired with Cloudflare Workers that aggregate live presence and status panels from Spotify, GitHub, Steam, Discord, and Roblox.

The frontend renders synchronized skeleton states until external status checks settle, includes a local audio player with a canvas visualizer, and supports a KV-backed Privacy Mode switch through an authenticated admin endpoint.

## Features

- Renders live presence cards for Spotify, GitHub, Steam, Discord (via Lanyard), and Roblox with coordinated skeleton loading and offline fallbacks.
- Includes a local audio player with playback controls and visualizer.
- Supports PWA installation and offline asset caching through a Service Worker (`sw.js`).
- Provides a global KV-backed `PRIVACY_MODE` kill switch managed via `api/admin.js` using SHA-256 password verification.
- Loads featured repository metadata dynamically from `projects.json` combined with GitHub API data.

## Architecture and stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| Frontend | HTML5, CSS3, ES6+ JavaScript | Static portfolio UI, audio player, and Service Worker caching |
| Icons | Font Awesome 6.5.1 | Social and platform iconography |
| API proxy | Cloudflare Workers (`api/*.js`) | Upstream API aggregation, token refresh, and CORS enforcement |
| State storage | Cloudflare KV (`STATE`) | Token caching and global `PRIVACY_MODE` flag |
| Hosting | GitHub Pages + Cloudflare | Custom domain hosting at `piotrunius.dev` |

## Repository layout

```text
.
├── index.html          # Main portfolio page
├── 404.html            # Custom 404 fallback page
├── styles.css          # Theme variables, glassmorphism styles, and layout
├── app.js              # Status fetching, audio player, and project cards
├── sw.js               # Service Worker for offline caching
├── manifest.json       # Web app manifest
├── projects.json       # Featured repository order and category mapping
├── robots.txt          # Search engine crawl rules
├── sitemap.xml         # XML sitemap
├── CNAME               # GitHub Pages custom domain (piotrunius.dev)
├── assets/             # Static images, icons, and audio files
├── api/                # Cloudflare Workers and wrangler.*.toml configs
└── .github/            # CI deployment workflow and project documentation
```

## Local development

Open `index.html` directly or serve the repository root over HTTP:

```bash
python3 -m http.server 8000
```

Visit `http://localhost:8000` in your browser. Status panels require the Cloudflare Worker endpoints configured in `app.js`.

## Cloudflare Workers

Each integration lives in `api/` with its corresponding `wrangler.*.toml` configuration.

| Worker | Data exposed | Required secrets / variables |
| :--- | :--- | :--- |
| `api/spotify.js` | Currently playing track | `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_REFRESH_TOKEN` |
| `api/github.js` | Profile stats and repositories | `GITHUB_TOKEN`, `GITHUB_USERNAME` |
| `api/steam.js` | Player status and current game | `STEAM_API_KEY`, `STEAM_ID` |
| `api/discord.js` | Presence status and activities | `DISCORD_ID` |
| `api/roblox.js` | Presence status | `ROBLOX_USER_ID` |
| `api/admin.js` | `PRIVACY_MODE` toggle endpoint | `ADMIN_PASSWORD` |

> [!IMPORTANT]
> `ADMIN_PASSWORD` in `api/admin.js` must be stored as a hex **SHA-256 hash** of the password rather than plaintext (`echo -n "your-password" | sha256sum`).

<details>
<summary>Worker deployment and Privacy Mode KV schema</summary>

1. Create the KV namespace:

```bash
wrangler kv namespace create "STATE"
```

2. Deploy each worker using its `api/wrangler.*.toml` file and configure secrets in the Cloudflare dashboard or with `wrangler secret put`.
3. Update the worker base URLs in `app.js` if deploying under your own domain.

All workers check the `STATE` KV namespace for `PRIVACY_MODE` (`"true"` or `"false"`). When enabled, endpoints return:

```json
{
  "privacyMode": true,
  "message": "Privacy Mode Active"
}
```

</details>

## Customization

- **Theme and colors:** Edit CSS custom properties under `:root` in [`styles.css`](styles.css) (`--primary`, `--bg`, `--text`, `--border`, `--card-bg`, `--glass-bg`).
- **Profile details:** Update bio copy, links, and metadata in [`index.html`](index.html).
- **Featured projects:** Edit [`projects.json`](projects.json) (`repo` must match the GitHub repository name; `type` is one of `archive`, `current`, `active`, or `collab`):

```json
{
  "projects": [
    { "repo": "NexVid", "type": "archive", "order": 1 },
    { "repo": "Biography", "type": "current", "order": 2 },
    { "repo": "SystemUpdater", "type": "active", "order": 3 },
    { "repo": "Broadcast-generator", "type": "collab", "order": 4 }
  ]
}
```

## Contact

- Website: [piotrunius.dev](https://piotrunius.dev/)
- GitHub: [@Piotrunius](https://github.com/Piotrunius)
- Email: [contact@piotrunius.dev](mailto:contact@piotrunius.dev)

See [CONTRIBUTING.md](.github/CONTRIBUTING.md) before opening a pull request, [SECURITY.md](.github/SECURITY.md) for reporting vulnerabilities, and [ACCESSIBILITY.md](.github/ACCESSIBILITY.md) for accessibility details.

## License

Biography is maintained by [@Piotrunius](https://github.com/Piotrunius) and released under the [MIT License](LICENSE).
