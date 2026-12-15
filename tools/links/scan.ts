/**
 * The rules the markdown link checker applies, as pure functions over text.
 *
 * This module imports nothing. Every decision it makes — what counts as a
 * reference, where a relative target resolves to, what anchor a heading
 * creates — is a function from strings to data, so `scan.test.ts` can hold the
 * rules rather than examples of them. The filesystem, `git` and the exit code
 * live in `check.ts`, which is the one boundary.
 */

/** A link or image target exactly as one markdown file writes it. */
export type Reference = Readonly<{
  file: string;
  line: number;
  /** As written, fragment included and nothing resolved. */
  target: string;
  kind: 'link' | 'image';
}>;

/** Why a reference did not resolve. */
export type Reason =
  /** The target names nothing in the repository. */
  | 'missing'
  /** The target is empty. */
  | 'empty'
  /**
   * The target starts at `/`. GitHub resolves that against the site root, not
   * the repository root, so such a link is broken where it is read even though
   * a naive check against the checkout would pass.
   */
  | 'absolute'
  /** The file resolves but carries no heading with that `#fragment`. */
  | 'anchor';

export type Finding = Readonly<{ reference: Reference; reason: Reason }>;

/** What a target turned out to be once resolved against the file holding it. */
export type Resolution =
  | Readonly<{ kind: 'external' }>
  | Readonly<{ kind: 'rejected'; reason: Reason }>
  | Readonly<{ kind: 'internal'; path: string; fragment: string }>;

export type Tree = Readonly<{
  /** True when the path names a file or a directory in the repository. */
  exists: (path: string) => boolean;
  /** The text at the path, or undefined where there is none to read. */
  readText: (path: string) => string | undefined;
}>;

export type Report = Readonly<{
  files: number;
  references: number;
  /** Counted and never fetched: this check does not reach the network. */
  external: number;
  resolved: number;
  findings: ReadonlyArray<Finding>;
}>;

const FENCE = /^\s{0,3}(?:`{3,}|~{3,})/;
const CODE_SPAN = /`[^`\n]*`/g;
/** `[text](target)`, with an optional `!` for an image and an optional title. */
const INLINE = /(!)?\[[^\]\n]*\]\(\s*<?([^)<>\s]*)>?(?:\s+"[^"]*")?\s*\)/g;
/** The two HTML forms a `<picture>` element uses; no markdown scanner sees them. */
const IMG_SRC = /<img\b[^>]*?\bsrc\s*=\s*"([^"]*)"/gi;
const SOURCE_SRCSET = /<source\b[^>]*?\bsrcset\s*=\s*"([^"]*)"/gi;
/** A heading, as GitHub's anchor generator reads one. Only ATX headings. */
const HEADING = /^ {0,3}(#{1,6})[ \t]+(.+?)[ \t]*#*[ \t]*$/;
const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/**
 * The document with everything a reader does not see blanked out, character
 * for character, so an offset still names the line it came from.
 *
 * Blanking rather than deleting is what lets the HTML forms be matched over the
 * whole document instead of line by line: an attribute split across two lines
 * is still found, and still reports the line it starts on.
 */
export function visibleText(text: string): string {
  const lines = text.split('\n');
  const kept: string[] = [];
  let fenced = false;
  for (const line of lines) {
    if (FENCE.test(line)) {
      fenced = !fenced;
      kept.push(' '.repeat(line.length));
      continue;
    }
    kept.push(fenced ? ' '.repeat(line.length) : blankCodeSpans(line));
  }
  return kept.join('\n');
}

function blankCodeSpans(line: string): string {
  return line.replace(CODE_SPAN, (span) => ' '.repeat(span.length));
}

function lineStarts(text: string): ReadonlyArray<number> {
  const starts: number[] = [0];
  for (let at = 0; at < text.length; at += 1) {
    if (text[at] === '\n') {
      starts.push(at + 1);
    }
  }
  return starts;
}

function lineFor(starts: ReadonlyArray<number>, offset: number): number {
  let low = 0;
  let high = starts.length - 1;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    const start = starts[mid] ?? 0;
    if (start <= offset) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  return low + 1;
}

/** Every candidate in a `srcset`, which is a comma-separated list with descriptors. */
function srcsetTargets(value: string): ReadonlyArray<string> {
  const candidates = value.split(',');
  const targets: string[] = [];
  for (const candidate of candidates) {
    const url = candidate.trim().split(/\s+/)[0] ?? '';
    if (url.length > 0) {
      targets.push(url);
    }
  }
  return targets;
}

/** Every link and image one markdown file refers to, in the order it writes them. */
export function referencesIn(file: string, text: string): ReadonlyArray<Reference> {
  const visible = visibleText(text);
  const starts = lineStarts(visible);
  const found: Reference[] = [];

  for (const match of visible.matchAll(INLINE)) {
    found.push({
      file,
      line: lineFor(starts, match.index),
      target: match[2] ?? '',
      kind: match[1] === '!' ? 'image' : 'link',
    });
  }
  for (const match of visible.matchAll(IMG_SRC)) {
    found.push({ file, line: lineFor(starts, match.index), target: match[1] ?? '', kind: 'image' });
  }
  for (const match of visible.matchAll(SOURCE_SRCSET)) {
    const line = lineFor(starts, match.index);
    for (const target of srcsetTargets(match[1] ?? '')) {
      found.push({ file, line, target, kind: 'image' });
    }
  }

  return found.sort(byPosition);
}

function byPosition(left: Reference, right: Reference): number {
  return left.line - right.line;
}

function normalize(path: string): string {
  const parts = path.split('/');
  const kept: string[] = [];
  for (const part of parts) {
    if (part === '.' || part === '') {
      continue;
    }
    if (part === '..' && kept.length > 0 && kept[kept.length - 1] !== '..') {
      kept.pop();
      continue;
    }
    kept.push(part);
  }
  return kept.join('/');
}

function directoryOf(file: string): string {
  const cut = file.lastIndexOf('/');
  return cut === -1 ? '' : file.slice(0, cut);
}

/**
 * Where a target points, read from the file that writes it.
 *
 * A scheme — `https:`, `mailto:` — and a protocol-relative `//host` are
 * external and are not resolved. Everything else is a path in this repository,
 * with its `#fragment` separated out; a bare fragment names the file itself.
 */
export function resolveTarget(file: string, target: string): Resolution {
  const written = target.trim();
  if (written.length === 0) {
    return { kind: 'rejected', reason: 'empty' };
  }
  if (SCHEME.test(written) || written.startsWith('//')) {
    return { kind: 'external' };
  }
  if (written.startsWith('/')) {
    return { kind: 'rejected', reason: 'absolute' };
  }
  const cut = written.indexOf('#');
  const path = cut === -1 ? written : written.slice(0, cut);
  const fragment = cut === -1 ? '' : written.slice(cut + 1);
  if (path.length === 0) {
    return { kind: 'internal', path: file, fragment };
  }
  const directory = directoryOf(file);
  const joined = directory.length === 0 ? path : `${directory}/${path}`;
  return { kind: 'internal', path: normalize(joined), fragment };
}

/**
 * The anchor GitHub generates for a heading: its text lowercased, with
 * formatting unwrapped, punctuation other than `-` and `_` removed, and runs of
 * whitespace replaced by `-`.
 */
export function slugFor(heading: string): string {
  const unwrapped = heading
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*|\*([^*]+)\*/g, '$1$2')
    .replace(/<[^>]*>/g, '');
  const stripped = unwrapped
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '');
  return stripped.replace(/\s+/g, '-');
}

/**
 * Every anchor a markdown document offers, repeats numbered as GitHub numbers
 * them: a second `## Limits` answers to `limits-1`.
 */
export function anchorsIn(text: string): ReadonlySet<string> {
  const anchors = new Set<string>();
  const seen = new Map<string, number>();
  for (const line of visibleText(text).split('\n')) {
    const heading = HEADING.exec(line);
    if (heading === null) {
      continue;
    }
    const slug = slugFor(heading[2] ?? '');
    const before = seen.get(slug) ?? 0;
    seen.set(slug, before + 1);
    anchors.add(before === 0 ? slug : `${slug}-${before}`);
  }
  return anchors;
}

function fragmentFinding(
  reference: Reference,
  path: string,
  fragment: string,
  tree: Tree,
  anchors: Map<string, ReadonlySet<string>>,
): Finding | undefined {
  // A fragment is only checkable against a markdown document. On anything else
  // there is no offline reading of it, so it is left alone rather than guessed.
  if (fragment.length === 0 || !path.endsWith('.md')) {
    return undefined;
  }
  const known = anchors.get(path) ?? anchorsIn(tree.readText(path) ?? '');
  anchors.set(path, known);
  return known.has(fragment) ? undefined : { reference, reason: 'anchor' };
}

function findingFor(
  reference: Reference,
  resolution: Exclude<Resolution, { kind: 'external' }>,
  tree: Tree,
  anchors: Map<string, ReadonlySet<string>>,
): Finding | undefined {
  if (resolution.kind === 'rejected') {
    return { reference, reason: resolution.reason };
  }
  if (!tree.exists(resolution.path)) {
    return { reference, reason: 'missing' };
  }
  return fragmentFinding(reference, resolution.path, resolution.fragment, tree, anchors);
}

/**
 * The documents this repository writes at the root of a vendor directory,
 * beside the source it vendored: its own README, and the provenance record
 * that states where that source came from.
 */
const VENDOR_DOCUMENTS: ReadonlySet<string> = new Set(['README.md', 'PROVENANCE.md']);

/**
 * Whether a tracked markdown file is this repository's to check.
 *
 * Everything outside `vendor/` is. Inside it, only the documents this
 * repository wrote are: a link in a file we do not own could be repaired only
 * by hand-editing vendored source, which `vendor/factory/PROVENANCE.md`
 * forbids outright, so a finding there would be a red gate with no legitimate
 * fix. The rule is by position rather than by provenance, which the checker
 * cannot read: a vendored subtree keeps its upstream paths, so our two
 * documents sit at the vendor project root and upstream's markdown does not.
 */
export function isChecked(path: string): boolean {
  if (!path.startsWith('vendor/')) {
    return true;
  }
  const segments = path.split('/');
  const document = segments.length === 3 ? segments[2] : undefined;
  return document !== undefined && VENDOR_DOCUMENTS.has(document);
}

/**
 * Check every reference in the given markdown files against the repository.
 *
 * It is total: a file that cannot be read contributes no references rather than
 * failing the run, and the caller decides what an empty report means.
 */
export function check(files: ReadonlyArray<string>, tree: Tree): Report {
  const anchors = new Map<string, ReadonlySet<string>>();
  const findings: Finding[] = [];
  let references = 0;
  let external = 0;

  for (const file of files) {
    for (const reference of referencesIn(file, tree.readText(file) ?? '')) {
      references += 1;
      const resolution = resolveTarget(reference.file, reference.target);
      if (resolution.kind === 'external') {
        external += 1;
        continue;
      }
      const finding = findingFor(reference, resolution, tree, anchors);
      if (finding !== undefined) {
        findings.push(finding);
      }
    }
  }

  return {
    files: files.length,
    references,
    external,
    resolved: references - external - findings.length,
    findings,
  };
}
