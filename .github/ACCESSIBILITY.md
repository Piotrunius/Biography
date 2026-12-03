# Accessibility Statement

[piotrunius.dev](https://piotrunius.dev/) is built to remain usable across desktop and mobile browsers, keyboard navigation, and assistive technologies.

## Implemented Measures

- Uses semantic HTML structure in [`index.html`](https://github.com/Piotrunius/Biography/blob/main/index.html) and [`404.html`](https://github.com/Piotrunius/Biography/blob/main/404.html).
- Coordinates asynchronous status fetches before revealing content from skeleton states to reduce Cumulative Layout Shift (CLS).
- Provides clear offline fallback states when external presence APIs are unreachable or Privacy Mode is active.

## Known Limitations

- Background audio visualization and glassmorphism blur effects rely on modern browser CSS and Canvas support.
- The portfolio uses a dark theme only.

## Reporting Accessibility Barriers

If you encounter an accessibility barrier on `piotrunius.dev`, please open a [GitHub issue](https://github.com/Piotrunius/Biography/issues/new) or email [contact@piotrunius.dev](mailto:contact@piotrunius.dev) with your browser/assistive technology setup and what failed.
