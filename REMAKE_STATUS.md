# LANTERN remake preview

- Remove 30-minute application limit; existing byte and rate limits remain.
- Add owner-selected 19+ restriction and server-side block for restricted media, feed and comment actions.
- Hold new uploads pending real content review; unrestricted approval disabled until trusted screening is integrated. No AI classification or age verification is connected yet.
- Existing approved videos are unchanged by default; review of legacy videos is still necessary.
- Preserve existing Roblox OAuth and artwork. Independent login not yet implemented.
- Do not merge/deploy until SQLite and uploaded files have verified persistent storage and backup. Render Free local storage can disappear after redeployment.
- Review and run integration tests before production.
