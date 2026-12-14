# Factory Binding Probe

A type-level answer to one question: can Alchemy bind a plain Cloudflare class
that we did not write? Our own Durable Objects use Alchemy's Effect combinator,
`Cloudflare.DurableObject<Self>()(...)`, which is also the only form its
published documentation shows. The
[vendored Factory substrate](../../vendor/factory/README.md) declares plain
`DurableObject` subclasses, and `@cloudflare/sandbox` exports a `Sandbox` class
we cannot rewrite at all. If only the combinator form could be bound, the whole
vendoring approach was dead.

Four bindings are therefore declared and typechecked against the installed
`alchemy@2.0.0-beta.83` as patched here, rather than against its documentation: a
plain `DurableObject` subclass of the vendored queue coordinator, a plain
`WorkflowEntrypoint` subclass, `@cloudflare/sandbox`'s own `Sandbox` hosting a
container from a pinned published image, and `Cloudflare.InferEnv` resolving all
three into the `env` of an ordinary `async fetch` handler.

## It has no tests, deliberately

This project declares a `typecheck` task and nothing else, so it is the one
project absent from the gate's test matrix:

```sh
moon run factory-binding:typecheck
```

There is nothing here to assert at runtime. `tsc --noEmit` passing _is_ the
result — the claim is that these four declarations typecheck, and a test that
executed them would need a deployed Worker, a built container and a Cloudflare
account, each of which is a separate approval gate that is not open. A test
asserting something weaker would read as coverage without adding any.

`MigrationWorkflow` is a placeholder with one step, present only so the stack has
a real class to bind by name. It performs no migration work.

## It is not deployed and cannot be

The stack body refuses unless `CEIREAN_PREPARE_FACTORY_BINDING` is exactly
`approved`, which is a guard on a preparation step, not an authorisation: no
Alchemy command is run by any task in this repository. Nothing here has been
deployed, no image has been built, no Cloudflare account has been contacted and
no credential has been used. The container image is the published
`docker.io/cloudflare/sandbox` at the exact version pinned in `package.json`,
taken rather than built, so that this probe stays free of an image build.

A binding that typechecks is not a binding that works. Whether these classes
actually run under workerd, whether the container starts, and whether the
workflow makes progress are all unestablished.

## Records

[Factory Binding Probe](../../docs/evidence/factory-substrate/binding-probe-20261121.md)
records what each of the four claims is expressed as and what was not run.
[Astro Factory As Foundation](../../docs/assessments/astro-factory-foundation-20261121.md)
is the assessment that asked for it, and
[the vendoring design](../../docs/superpowers/specs/2026-11-21-factory-substrate-vendoring-design.md)
is the slice it satisfies.
