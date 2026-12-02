# Security policy

Please report vulnerabilities privately through
[GitHub Security Advisories](../../security/advisories/new) rather than in public issues.

Design principles followed in this project:

- All external input (query parameters, API responses) is validated with Zod at the boundary.
- No secrets in the repository; configuration comes from environment variables.
- CI runs with read-only permissions; dependencies are updated by Dependabot and scanned by CodeQL.
- Install scripts of dependencies are blocked unless explicitly allow-listed (pnpm `onlyBuiltDependencies`).
