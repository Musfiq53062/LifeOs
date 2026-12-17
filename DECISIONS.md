# Architecture decisions

- Native ES modules keep this first release runnable without a build chain. Browser modules share one shell. Static serving loses the typed boundaries of the proposed TypeScript stack.
- Supabase Auth and PostgREST provide the backend. Owner-scoped JSONB rows and optimistic revision checks simplify local and remote persistence. Cross-record relationships are currently validated by the UI. Move financial constraints, project associations and file versions into normalized tables before relying on them at scale.
- Integer minor units keep currency calculations exact. Different currencies are reported separately. Calendar times are wall times in the selected workspace zone.
- Local IndexedDB and cloud storage stay separate to avoid unexpected uploads. On-device inference avoids sending private data to external model providers. Browser support varies.
