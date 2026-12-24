# Security

## Report a problem

Please do not open a public issue. Use **Report a vulnerability** in the Security tab of the repository: only the
maintainers can read it.

Tell us what an attacker can do and how to reproduce it. We aim to answer within a week. Only the
latest version of `main` gets fixes.

For anything about people rather than code, see the [code of conduct](CODE_OF_CONDUCT.md).

## What is protected, and how

The game has no accounts, no database and no cookies. Progress stays in the player's browser.

- **Files** that a player imports, such as stages and progress, are validated by a schema with limits.
- **The page** carries a content security policy that allows only our own files (`vite.config.ts`). The client never
  writes raw HTML; the linter refuses it.
- **Dependencies** are few, locked, audited in CI and updated by Dependabot.

There is no server to attack: the game is a folder of plain files. If you host it, serve it over HTTPS, and
send `Content-Security-Policy: frame-ancestors 'none'` if you can, since a page cannot say that itself.
