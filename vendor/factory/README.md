# Vendored Astro Factory Substrate

Twelve source files and seven test files taken from
[`withastro/factory`](https://github.com/withastro/factory), **MIT licensed,
Copyright (c) 2026 Astro**. The upstream `LICENSE` sits beside this file,
verbatim, and the copyright notice stays with the files it covers. This is
upstream's code, not ours: a per-entity workflow queue that keeps at most one
active and one pending run and reconciles itself on an alarm, the GitHub client
and issue handling, the triage state machine and label policy, and the sandbox
wrapper. Six of the test files are copies; the seventh is a rewrite.

[`PROVENANCE.md`](PROVENANCE.md) is the record and the thing to read before
touching anything here. It carries the upstream commit, the per-file SHA-256 of
the *pristine* upstream file so provenance stays checkable, the two patches that
make up the entire delta, which test file is a rewrite rather than a copy, and
the conditions under which this directory should simply be deleted.

Two rules make this vendoring rather than a fork:

- **Never hand-edit a vendored file.** Change the patch in
  [`patches/vendor-factory/`](../../patches/vendor-factory/), reapply it to a
  fresh pristine copy, commit the result.
- **Never run `oxfmt` or `oxlint --fix` over this directory.** Factory uses tabs
  and this repository does not; a reformat would destroy every hunk in the
  series. `vendor/**` is excluded in `.oxfmtrc.json` and `oxlint.config.ts` for
  that reason.

`README.md`, `PROVENANCE.md`, `moon.yml`, `package.json` and `tsconfig.json` are
ours and may be edited normally. Everything under `src/` and `tests/` is not.
This file and [`PROVENANCE.md`](PROVENANCE.md) are therefore the two documents
under `vendor/` that the [markdown link check](../../tools/links/check.ts)
reads; any other markdown here would be upstream's, and a broken link in it
could be repaired only by breaking the first rule above.

## Tests

```sh
moon run vendor-factory:test
moon run vendor-factory:typecheck
```

Upstream's own tests, ported to `bun:test` by patch `0002` so they run inside
this repository's existing gate instead of adding a second test runner. They
cover upstream's behaviour, not ours. `PROVENANCE.md` records what passed, when
and on which Bun, and
[the upstream suite record](../../docs/evidence/factory-substrate/upstream-suite-20261121.md)
separately establishes that the tree these files came from was sound at that
commit — which is not the same as re-verifying this subset.

## What this is not

Not a dependency and not a product surface. Nothing here is on a release channel,
and only two things in this repository reach into it: `src/github/bots.ts`, for
the bot-author check in
[`@ceirean/github-adapter`](../../packages/github-adapter/README.md), and
`src/coordination/queue-coordinator.ts`, for
[the binding probe](../../probes/factory-binding/README.md). Its presence is not
an endorsement of Factory as Ceirean's execution substrate beyond what
[the assessment](../../docs/assessments/astro-factory-foundation-20261121.md)
concluded: viable as substrate, adopted by vendoring, not by forking.

`Dockerfile.upstream` is reference only. It is not our image — it installs pnpm
globally and carries a Rust toolchain shim for Astro's own repositories. No image
is built from this directory.
