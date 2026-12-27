# KGX Cinematic Architecture V2

Two staging previews use the existing public SSR, assets, slide controls and lead handler. The A and B links select a layout for the browser session. A new session defaults to A. Filter links retain the choice. A applies the cinematic dark theme to every public page, including projects and guides. B changes only the homepage and keeps the original secondary pages. Explicit theme links also work on secondary pages.

- [A · Immersive](https://stagingv2.khonggianxanh79.io.vn/?theme=a)
- [B · Editorial](https://stagingv2.khonggianxanh79.io.vn/?theme=b)

The Worker forwards an allowlist of public requests through the STAGING service binding. It has no database, storage, scheduled handlers or admin routes. Public traffic uses the staging rate limiter. A real form submission creates a staging lead. Use a mock response for UI tests.

From the repository root, use Node 24 and the locked dependencies.

```sh
node --test packages/web-cinematic/test/*.mjs
npm run verify
npm run check:bundle
node_modules/.bin/wrangler deploy --dry-run -c wrangler.cinematic.toml
```

For a separately authorized V2 release use only wrangler.cinematic.toml. Check the binding targets kgx-web-staging and the custom domain is stagingv2 before deploying. Confirm the homepage has the expected data-cinematic attribute, noindex, matching links and image sources, a working long menu and usable controls on both variants. Roll back only the V2 Worker to a previously verified version.
