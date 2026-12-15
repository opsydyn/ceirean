import { expect, test } from 'bun:test';

import { anchorsIn, check, isChecked, referencesIn, slugFor, type Tree } from './scan.ts';

/**
 * The rules the gate's link check applies.
 *
 * These hold the rules rather than examples of them: what counts as a
 * reference, where it resolves to, and what a heading answers to. The check
 * exists to fail, so most of what is asserted here is that it does — a link
 * checker that cannot be made to report is decoration.
 */

/** A repository that holds exactly these files, and these directories. */
function treeOf(
  files: Readonly<Record<string, string>>,
  directories: ReadonlyArray<string> = [],
): Tree {
  function exists(path: string): boolean {
    return Object.hasOwn(files, path) || directories.includes(path);
  }
  function readText(path: string): string | undefined {
    return files[path];
  }
  return { exists, readText };
}

/** A repository no check may touch: reaching it at all fails the test. */
const UNREACHABLE: Tree = {
  exists: (path) => {
    throw new Error(`the filesystem was consulted for ${path}`);
  },
  readText: () => undefined,
};

function findingsOf(
  files: Readonly<Record<string, string>>,
  directories: ReadonlyArray<string> = [],
) {
  const report = check(Object.keys(files), treeOf(files, directories));
  return report.findings.map((finding) => ({
    at: `${finding.reference.file}:${finding.reference.line}`,
    target: finding.reference.target,
    reason: finding.reason,
  }));
}

function targetsIn(text: string): ReadonlyArray<string> {
  return referencesIn('docs/README.md', text).map((reference) => reference.target);
}

// --- what counts as a reference --------------------------------------------

function aFencedBlockHoldsNoLinks() {
  // A path in a fence is an illustration. Checking it would make every example
  // of a command a link the gate has to keep working.
  const text = ['[real](a.md)', '```sh', '[shown](nowhere.md)', '```', '[also real](b.md)'].join(
    '\n',
  );
  expect(targetsIn(text)).toEqual(['a.md', 'b.md']);
}

test('a link inside a fenced block is not a link', aFencedBlockHoldsNoLinks);

function aCodeSpanHoldsNoLinks() {
  expect(targetsIn('text `[shown](nowhere.md)` and [real](a.md)')).toEqual(['a.md']);
}

test('a link inside a code span is not a link', aCodeSpanHoldsNoLinks);

function aPictureElementIsRead() {
  // The repository shows every rendered view through `<picture>`, so a
  // markdown-only scanner would check none of its images. The tag is matched
  // over the whole document, so one split across lines is still found and
  // still reports the line it starts on.
  const text = [
    '<picture>',
    '  <source media="(prefers-color-scheme: dark)" srcset="views/index-dark.png">',
    '  <img',
    '    alt="Ceirean in context"',
    '    src="views/index-light.png">',
    '</picture>',
  ].join('\n');
  const references = referencesIn('docs/architecture/README.md', text);
  expect(references.map((reference) => [reference.line, reference.target])).toEqual([
    [2, 'views/index-dark.png'],
    [3, 'views/index-light.png'],
  ]);
  expect(references.every((reference) => reference.kind === 'image')).toBe(true);
}

test("a picture element's sources are references", aPictureElementIsRead);

// --- where a target resolves to ---------------------------------------------

function aResolvingLinkIsNotAFinding() {
  expect(
    findingsOf({ 'docs/README.md': '[roadmap](roadmap.md)', 'docs/roadmap.md': '# Roadmap' }),
  ).toEqual([]);
}

test('a link that resolves is not a finding', aResolvingLinkIsNotAFinding);

function aMissingTargetIsReportedWhereItIsWritten() {
  const text = ['# Index', '', 'See [the plan](../plans/gone.md).'].join('\n');
  expect(findingsOf({ 'docs/README.md': text })).toEqual([
    { at: 'docs/README.md:3', target: '../plans/gone.md', reason: 'missing' },
  ]);
}

test('a missing target is reported where it is written', aMissingTargetIsReportedWhereItIsWritten);

function aTraversalResolvesAgainstTheFileThatWroteIt() {
  const files = {
    'docs/superpowers/plans/one.md': '[the roadmap](../../roadmap.md)',
    'docs/roadmap.md': '# Roadmap',
  };
  expect(findingsOf(files)).toEqual([]);
}

test(
  'a traversal resolves against the file that wrote it',
  aTraversalResolvesAgainstTheFileThatWroteIt,
);

function aDirectoryIsAValidTarget() {
  // The documentation index links to directories, not only to files.
  expect(findingsOf({ 'docs/README.md': '[decisions](decisions/)' }, ['docs/decisions'])).toEqual(
    [],
  );
}

test('a directory is a valid target', aDirectoryIsAValidTarget);

function anAbsolutePathIsRefusedEvenWhenItExists() {
  // GitHub resolves `/docs/roadmap.md` against the site root, so this link is
  // broken where it is read even though the checkout holds the file.
  const files = { 'README.md': '[roadmap](/docs/roadmap.md)', 'docs/roadmap.md': '# Roadmap' };
  expect(findingsOf(files)).toEqual([
    { at: 'README.md:1', target: '/docs/roadmap.md', reason: 'absolute' },
  ]);
}

test('an absolute path is refused even when it exists', anAbsolutePathIsRefusedEvenWhenItExists);

function anEmptyTargetIsRefused() {
  expect(findingsOf({ 'README.md': '[nothing]()' })).toEqual([
    { at: 'README.md:1', target: '', reason: 'empty' },
  ]);
}

test('an empty target is refused', anEmptyTargetIsRefused);

// --- the network, which this check never reaches ----------------------------

function anExternalUrlIsCountedAndNeverResolved() {
  const report = check(['README.md'], {
    ...UNREACHABLE,
    readText: () => '[docs](https://flueframework.com/docs/) and [mail](mailto:nobody@example.com)',
  });
  expect(report.external).toBe(2);
  expect(report.findings).toEqual([]);
}

test('an external URL is counted and never resolved', anExternalUrlIsCountedAndNeverResolved);

// --- anchors ----------------------------------------------------------------

function aHeadingBecomesTheAnchorGitHubGenerates() {
  expect(slugFor('Parked: Owned Executor Runtime (2026-11-18)')).toBe(
    'parked-owned-executor-runtime-2026-11-18',
  );
  expect(slugFor('What `run_check` does, and what it does not')).toBe(
    'what-run_check-does-and-what-it-does-not',
  );
  expect(slugFor('**The** [budget](x.md)')).toBe('the-budget');
}

test('a heading becomes the anchor GitHub generates', aHeadingBecomesTheAnchorGitHubGenerates);

function repeatedHeadingsAreNumberedFromTheSecond() {
  const text = ['## Limits', '## Limits', '## Limits'].join('\n');
  expect([...anchorsIn(text)]).toEqual(['limits', 'limits-1', 'limits-2']);
}

test('repeated headings are numbered from the second', repeatedHeadingsAreNumberedFromTheSecond);

function aHeadingInsideAFenceIsNotAnAnchor() {
  expect([...anchorsIn(['# Real', '```md', '# Shown', '```'].join('\n'))]).toEqual(['real']);
}

test('a heading inside a fence is not an anchor', aHeadingInsideAFenceIsNotAnAnchor);

function aFragmentNamingNoHeadingIsReported() {
  const files = {
    'docs/README.md': '[the parking record](roadmap.md#parked-executor-runtime)',
    'docs/roadmap.md': '## Parked: Owned Executor Runtime (2026-11-18)',
  };
  expect(findingsOf(files)).toEqual([
    { at: 'docs/README.md:1', target: 'roadmap.md#parked-executor-runtime', reason: 'anchor' },
  ]);
}

test('a fragment naming no heading is reported', aFragmentNamingNoHeadingIsReported);

function aFragmentNamingAHeadingResolves() {
  const files = {
    'docs/README.md': '[the parking record](roadmap.md#parked-owned-executor-runtime-2026-11-18)',
    'docs/roadmap.md': '## Parked: Owned Executor Runtime (2026-11-18)',
  };
  expect(findingsOf(files)).toEqual([]);
}

test('a fragment naming a heading resolves', aFragmentNamingAHeadingResolves);

function aBareFragmentIsCheckedAgainstItsOwnFile() {
  const broken = { 'docs/roadmap.md': ['# Roadmap', '[parked](#parked)'].join('\n') };
  expect(findingsOf(broken)).toEqual([
    { at: 'docs/roadmap.md:2', target: '#parked', reason: 'anchor' },
  ]);
  const whole = { 'docs/roadmap.md': ['# Roadmap', '## Parked', '[parked](#parked)'].join('\n') };
  expect(findingsOf(whole)).toEqual([]);
}

test('a bare fragment is checked against its own file', aBareFragmentIsCheckedAgainstItsOwnFile);

function aFragmentOnANonMarkdownTargetIsLeftAlone() {
  // There is nothing offline to compare it against, so it is not guessed at.
  const files = { 'docs/README.md': '[the model](architecture/ceirean.c4#element)' };
  expect(findingsOf(files, [])).toEqual([
    { at: 'docs/README.md:1', target: 'architecture/ceirean.c4#element', reason: 'missing' },
  ]);
  const present = check(
    ['docs/README.md'],
    treeOf({ 'docs/README.md': '[the model](architecture/ceirean.c4#element)' }, [
      'docs/architecture/ceirean.c4',
    ]),
  );
  expect(present.findings).toEqual([]);
}

test('a fragment on a non-markdown target is left alone', aFragmentOnANonMarkdownTargetIsLeftAlone);

// --- the report itself -------------------------------------------------------

function everyReferenceIsAccountedFor() {
  const files = {
    'README.md': ['[a](a.md)', '[b](https://example.com)', '[c](gone.md)'].join('\n'),
    'a.md': '# A',
  };
  const report = check(Object.keys(files), treeOf(files));
  expect(report).toMatchObject({ files: 2, references: 3, external: 1, resolved: 1 });
  expect(report.findings.length).toBe(1);
  expect(report.external + report.resolved + report.findings.length).toBe(report.references);
}

test('every reference is accounted for', everyReferenceIsAccountedFor);

function aRepositoryWithNoReferencesReportsNone() {
  // The caller refuses on this rather than reporting a clean run: a check that
  // passes by finding nothing to do reads as green.
  expect(check(['README.md'], treeOf({ 'README.md': '# Nothing to link' })).references).toBe(0);
}

test('a repository with no references reports none', aRepositoryWithNoReferencesReportsNone);

function ordinaryMarkdownIsChecked() {
  expect(isChecked('README.md')).toBe(true);
  expect(isChecked('docs/assessments/qualification-gate.md')).toBe(true);
  expect(isChecked('packages/domain/README.md')).toBe(true);
}

test('markdown outside a vendor directory is checked', ordinaryMarkdownIsChecked);

function ourVendorDocumentsAreChecked() {
  // These two are ours: we wrote them beside the vendored source, so a broken
  // link in either is ours to fix and the gate should say so.
  expect(isChecked('vendor/factory/README.md')).toBe(true);
  expect(isChecked('vendor/factory/PROVENANCE.md')).toBe(true);
}

test("a vendor directory's own README and provenance are checked", ourVendorDocumentsAreChecked);

function vendoredMarkdownIsNotChecked() {
  // Anything else under `vendor/` keeps its upstream path, so it is upstream's.
  // A finding there could be repaired only by hand-editing vendored source.
  expect(isChecked('vendor/factory/docs/getting-started.md')).toBe(false);
  expect(isChecked('vendor/factory/src/README.md')).toBe(false);
  expect(isChecked('vendor/factory/CHANGELOG.md')).toBe(false);
  expect(isChecked('vendor/README.md')).toBe(false);
}

test('vendored upstream markdown is not checked', vendoredMarkdownIsNotChecked);

function onlyTheVendorDirectoryIsExcluded() {
  // The rule is a path prefix, not a word: a document *about* vendoring is an
  // ordinary document.
  expect(isChecked('docs/assessments/vendoring-factory.md')).toBe(true);
  expect(isChecked('packages/vendor-notes/CHANGELOG.md')).toBe(true);
}

test('a path that merely mentions vendoring is checked', onlyTheVendorDirectoryIsExcluded);
