import { randomUUID } from "node:crypto";
import {
  closeSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { validateCatalog } from "./catalog.ts";

export const PRODUCER_CATALOG_RELATIVE_PATH = "data/analysis/catalog.json";
export const TARGET_CATALOG_RELATIVE_PATH = "data/catalog.json";

function assertNoSymlinkAncestors(rootPath: string, targetPath: string) {
  const resolvedRoot = resolve(rootPath);
  const resolvedTarget = resolve(targetPath);
  try {
    const rootInfo = lstatSync(resolvedRoot);
    if (rootInfo.isSymbolicLink() || !rootInfo.isDirectory()) {
      throw new Error(`Expected regular directory: ${resolvedRoot}`);
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code !== "ENOENT") throw error;
  }

  const rel = relative(resolvedRoot, resolvedTarget);
  if (rel === ".." || rel.startsWith("../") || rel.startsWith("..\\")) {
    throw new Error(`Path escapes root directory: ${resolvedTarget}`);
  }
  const segments = rel ? rel.split(/[\\/]/).filter(Boolean) : [];
  let current = resolvedRoot;
  for (let i = 0; i < segments.length; i += 1) {
    current = join(current, segments[i]);
    try {
      const info = lstatSync(current);
      if (info.isSymbolicLink()) {
        throw new Error(`Refusing symlink along path: ${current}`);
      }
      if (i < segments.length - 1 && !info.isDirectory()) {
        throw new Error(`Expected directory along path: ${current}`);
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code !== "ENOENT") throw error;
    }
  }
}

function resolveProducerCatalog(sourcePath: string): string {
  const resolvedSource = resolve(sourcePath);
  const info = lstatSync(resolvedSource);
  if (info.isSymbolicLink()) {
    throw new Error(`Refusing symlink source path: ${resolvedSource}`);
  }
  if (info.isFile()) {
    return resolvedSource;
  }
  if (!info.isDirectory()) {
    throw new Error(`Expected a regular file or directory at ${resolvedSource}`);
  }
  const candidate = join(resolvedSource, PRODUCER_CATALOG_RELATIVE_PATH);
  assertNoSymlinkAncestors(resolvedSource, candidate);
  const candidateInfo = lstatSync(candidate);
  if (candidateInfo.isSymbolicLink() || !candidateInfo.isFile()) {
    throw new Error(`Expected a regular file at ${candidate}`);
  }
  return candidate;
}

function writeRegularFileAtomic(targetPath: string, contents: Buffer) {
  mkdirSync(dirname(targetPath), { recursive: true });
  try {
    const existing = lstatSync(targetPath);
    if (existing.isSymbolicLink() || !existing.isFile()) {
      throw new Error(`Refusing to overwrite non-regular target file: ${targetPath}`);
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code !== "ENOENT") throw error;
  }

  const tempPath = `${targetPath}.${process.pid}.${randomUUID()}.tmp`;
  const fd = openSync(tempPath, "wx", 0o644);
  try {
    writeFileSync(fd, contents);
    fsyncSync(fd);
  } catch (error) {
    closeSync(fd);
    try {
      unlinkSync(tempPath);
    } catch {}
    throw error;
  }
  closeSync(fd);
  return tempPath;
}

export function importCatalog({
  source,
  targetRoot = process.cwd(),
}: {
  source: string;
  targetRoot?: string;
}): { sourceFile: string; targetFile: string; songCount: number; analyzedSongCount: number } {
  if (!source) {
    throw new Error("Missing --source <producer-checkout-dir-or-catalog-file>.");
  }
  const sourceFile = resolveProducerCatalog(source);
  const bytes = readFileSync(sourceFile);
  let parsed: unknown;
  try {
    parsed = JSON.parse(bytes.toString("utf8"));
  } catch {
    throw new Error(`Could not parse catalog JSON from ${sourceFile}.`);
  }
  validateCatalog(parsed);

  const resolvedTargetRoot = resolve(targetRoot);
  const targetFile = join(resolvedTargetRoot, TARGET_CATALOG_RELATIVE_PATH);
  assertNoSymlinkAncestors(resolvedTargetRoot, targetFile);
  const tempPath = writeRegularFileAtomic(targetFile, bytes);
  try {
    renameSync(tempPath, targetFile);
  } catch (error) {
    try {
      unlinkSync(tempPath);
    } catch {}
    throw error;
  }

  const metrics = (parsed as { metrics: { catalogSongCount: number; analyzedSongCount: number } }).metrics;
  return {
    sourceFile,
    targetFile,
    songCount: metrics.catalogSongCount,
    analyzedSongCount: metrics.analyzedSongCount,
  };
}

function parseCli(argv: string[]) {
  let source = "";
  let targetRoot = process.cwd();
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--source") {
      source = argv[i + 1] ?? "";
      i += 1;
    } else if (arg === "--target") {
      targetRoot = argv[i + 1] ?? process.cwd();
      i += 1;
    } else if (!arg.startsWith("-") && !source) {
      source = arg;
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        "Usage: node scripts/import-catalog.ts --source <producer-dir-or-catalog.json> [--target <explorer-dir>]",
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return { source, targetRoot };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const result = importCatalog(parseCli(process.argv.slice(2)));
    console.log(
      `Imported ${result.targetFile} (${result.songCount} songs, ${result.analyzedSongCount} analyzed).`,
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
