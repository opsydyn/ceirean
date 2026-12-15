/**
 * The markdown link check in the gate.
 *
 * Structure decays silently. A moved file breaks a link nobody notices until a
 * reader needs it, and three of this repository's documents — the README, the
 * documentation index and the architecture index — are worth having only
 * because their links resolve. Task 5 of
 * `docs/superpowers/plans/2026-11-23-documentation-structure.md` is this check.
 *
 * What it checks, over tracked markdown only:
 *
 * - every relative link resolves to a file or a directory in the repository;
 * - every image source resolves, including the `<img src>` and `<source
 *   srcset>` of a `<picture>` element, which a markdown-only scanner never
 *   sees and which this repository uses for every rendered view;
 * - every `#fragment` on a markdown target names a heading in that document.
 *
 * What it deliberately does not check:
 *
 * - **anything over the network.** An external URL is counted and never
 *   fetched, so the gate stays offline, holds no credential and cannot be
 *   failed by a vendor's downtime. A dead external link is not caught here.
 * - **a fragment on a non-markdown target.** There is nothing offline to
 *   compare it against, so it is left alone rather than guessed at.
 * - **vendored upstream markdown.** A markdown file under `vendor/` is
 *   upstream's unless it is one of the documents this repository writes at a
 *   vendor project's root — its `README.md` and its `PROVENANCE.md` — and those
 *   two are checked like any other. A broken link in a file we do not own could
 *   be repaired only by hand-editing vendored source, which
 *   `vendor/factory/PROVENANCE.md` forbids, so the gate would be red with no
 *   legitimate fix. This is not the reason oxfmt and oxlint skip the directory;
 *   theirs is that a reformat would destroy the patch series.
 *
 * It refuses when it finds no references at all, for the reason the test matrix
 * refuses an empty target list: a check that passes by finding nothing to do is
 * worse than no check, because it reads as green.
 *
 * `scan.ts` holds every rule as a pure function. This module is the boundary:
 * `git`, the filesystem, what is printed and the exit code.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { check, type Finding, isChecked, type Report, type Tree } from './scan.ts';

const EXPLANATION: Readonly<Record<Finding['reason'], string>> = {
  missing: 'names nothing in the repository',
  empty: 'has no target',
  absolute:
    'starts at `/`, which GitHub resolves against the site root rather than this repository',
  anchor: 'names no heading in that document',
};

function run(root: string, command: ReadonlyArray<string>): string {
  return execFileSync('git', ['-C', root, ...command], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
}

function repositoryRoot(): string {
  return execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
}

/**
 * Tracked markdown this repository owns, read from `git` rather than walked, so
 * the check covers exactly what the repository carries: an untracked scratch
 * file cannot fail a local run and then pass in CI, and an ignored one is not
 * read at all. `isChecked` holds which of it is ours.
 */
function trackedMarkdown(root: string): ReadonlyArray<string> {
  const listed = run(root, ['ls-files', '-z', '--', '*.md']);
  const paths = listed.split('\0').filter((path) => path.length > 0);
  // Deduplicated because `ls-files` prints a path once per stage while a merge
  // is unresolved, and reading one document twice would double its findings.
  return [...new Set(paths)].filter(isChecked).sort();
}

function treeAt(root: string): Tree {
  function exists(path: string): boolean {
    return existsSync(join(root, path));
  }
  function readText(path: string): string | undefined {
    const absolute = join(root, path);
    if (!existsSync(absolute) || !statSync(absolute).isFile()) {
      return undefined;
    }
    return readFileSync(absolute, 'utf8');
  }
  return { exists, readText };
}

function describe(finding: Finding): string {
  const { reference, reason } = finding;
  const where = `${reference.file}:${reference.line}`;
  return `  ${where}  ${reference.kind} ${reference.target} — ${EXPLANATION[reason]}`;
}

function plural(count: number, noun: string): string {
  return count === 1 ? `${count} ${noun}` : `${count} ${noun}s`;
}

function summarise(report: Report): string {
  return [
    plural(report.files, 'tracked markdown file'),
    `${plural(report.references, 'reference')}: ${report.external} external (never fetched)`,
    `${report.resolved} resolved`,
  ].join(', ');
}

function main(): number {
  const root = repositoryRoot();
  const files = trackedMarkdown(root);
  if (files.length === 0) {
    console.error('BLOCKED: no tracked markdown found; the check would pass by reading nothing.');
    return 1;
  }

  const report = check(files, treeAt(root));
  console.log(summarise(report));
  if (report.references === 0) {
    console.error('BLOCKED: no references found; the check would pass by resolving nothing.');
    return 1;
  }
  if (report.findings.length > 0) {
    console.error(`BLOCKED: ${plural(report.findings.length, 'reference')} did not resolve.`);
    for (const finding of report.findings) {
      console.error(describe(finding));
    }
    return 1;
  }

  console.log('Every relative link, image source and markdown anchor resolves.');
  return 0;
}

process.exit(main());
