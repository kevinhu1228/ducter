# Release runbook

Owner: {owner}. Version 1, {date}.

1. The release candidate is the newest `release/*` pull request in {repository}.
2. Every required check on it is green.
3. The changelog has an entry for this version.
4. The version number in the package matches the pull request's title.
5. No open issue labelled `release-blocker`.
6. **Publish** (tag and release): {owner} only, by hand. An agent stops before this step.
