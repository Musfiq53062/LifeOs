# LifeOS maintenance

Preserve main history and the initial README identity. Inspect PROJECT_STATE.md and BUGS.md first. Coordinate changes through the ctx interface in public/app.js. Domain modules own forms and calculations. Keep database access in store.js and shared controls in ui.js. Supabase is the sole persistent workspace database; never commit schemas, SQL dumps, database migrations, credentials, or real user records.

Escape interpolated values, keep model access opt-in, test ownership with separate identities and never publish privileged keys or user data. Add regression tests for arithmetic and date changes. Run Node tests, inspect the diff, review both themes and check deployed workflows. Document any unverified behavior.
