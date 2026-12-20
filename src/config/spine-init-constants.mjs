// Compat shim (SP-955 / #438): init logic moved to `src/init/*` as focused,
// typed modules. This file is re-exports only — every previous export name
// resolves identically, so existing importers need no changes.
export * from "../init/args.mjs";
export * from "../init/templates.mjs";
export * from "../init/gitignore.mjs";
export * from "../init/scaffold.mjs";
export * from "../init/output.mjs";
