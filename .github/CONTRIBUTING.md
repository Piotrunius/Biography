# Contributing to Biography

Biography is the source repository for [piotrunius.dev](https://piotrunius.dev/), maintained solo by [@Piotrunius](https://github.com/Piotrunius) ([contact@piotrunius.dev](mailto:contact@piotrunius.dev)). Bug fixes, accessibility improvements, and clean performance optimizations are welcome.

## Guidelines

- **Strict English, zero emojis:** Code, comments, documentation, and commit messages use plain English without decorative emojis or filler.
- **Keep dependencies minimal:** The frontend is vanilla HTML, CSS, and ES6+ JavaScript without a build step. Avoid introducing bundlers or frameworks unless discussed in an issue first.
- **Respect privacy and secrets:** Never commit API keys, tokens, personal emails, or plaintext credentials.
- **Follow Conventional Commits:** Prefix commit messages with `feat:`, `fix:`, `docs:`, `chore:`, or `refactor:`.

## Pull Request Checklist

1. Test local changes over an HTTP server (`python3 -m http.server 8000`) and verify there are no console errors.
2. Confirm no secrets or personal metadata appear in diffs.
3. Keep changes scoped to a single fix or improvement and explain the motivation clearly in the PR description.
