# Architecture decisions

- Native ES modules keep this first release runnable without a build chain. Browser modules share one shell. Static serving loses the typed boundaries of the proposed TypeScript stack.
- Supabase Auth and PostgREST provide the backend. Migration 003 uses a shared identity and revision row with typed domain tables. See [database map](docs/database.md).
- Integer minor units keep currency calculations exact. Different currencies are reported separately. Calendar times are wall times in the selected workspace zone.
- Supabase is the sole persistent workspace database. Legacy browser records are not read or uploaded. On-device inference avoids sending private data to external model providers. Browser support varies.
