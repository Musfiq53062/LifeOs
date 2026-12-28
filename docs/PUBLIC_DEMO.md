# LifeOS public product tour

The portfolio-facing page is a static read-only feature tour and accessible, interactive fictional research lifecycle. Visitors can explore six stages of Research Mission Control without authentication or a connection to workspace records. All example content is authored synthetic copy; there are no actual research results, publications, citations, user identities, document files, project repositories, personal details, or private financial information. The example shows a hypothetical research question, protocol, screening, provenance, experiment, evidence gate and manuscript outline, without fabricating measured outcomes. Selecting a stage changes only the visible panel, not persistent state.

## Architecture and safety

1. The static visitor view loads only self-hosted source assets and the synthetic demonstration module.
2. The verified administrator accesses the existing private workspace through the explicit sign-in control. No visitor registration or record edit controls are available in the public tour.
3. The authenticated application uses the existing Supabase access controls and administrator-only data paths. The demo has no access to those private records or credentials.

Links and sections use in-page navigation. Selecting a stage invokes no network request, analytics, database write, or browser persistence. The demo has no dependencies on account state, the private store or provider APIs. An access-denied account still receives the same public view with a visible status notice.

The research lifecycle is keyboard operable using Arrow, Home and End keys, native buttons, a labeled tab list, a labeled panel and visible focus. Layouts adapt at mobile breakpoints, and the public tour CSS uses visitor/demo-only selectors.

## Release verification

- Run node --test tests/visitor.mjs tests/public-demo.mjs
- Run python tests/browser.py (existing browser regression verifies public visitor no private backend calls, sign-in behavior, denial feedback, and mobile layouts including 320 px).
- Confirm the preview has no personal content or external requests, all six synthetic stages work, and the public visitor remains read-only.
- The public tour does not validate real research claims or replace authenticated access testing.

An optional public offline overview is explicitly enabled or removed using visitor controls. The browser stores a purpose-specific public fallback only; private workspace access requires internet. Installation availability depends on browser/service-worker support. The initial public visit does not register or activate the offline worker.
