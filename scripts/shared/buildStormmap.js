// Download official / AI stormmaps from GitHub (via the API, no git clone) and patch them with Try Mode 2.0.
//
// Usage: npm run build:stormmap [-- options]   (run with --help for the options)
// Optional: set GITHUB_TOKEN to avoid the unauthenticated GitHub API rate limit (60 req/hour).

import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import appRoot from "app-root-path";
import {
  autocompleteMultiselect,
  text,
  isCancel,
} from "@clack/prompts";
import {
  TRYMODE_SOURCE_DIR,
  listSourceFiles,
  getPatchPlan,
  patchStormmap,
} from "./patchStormmap.js";
import { logger } from "../utils/index.js";

const LOGGER = logger("buildStormmap");

const S2MA_REPO = "jamiephan/HeroesOfTheStorm_S2MA";
const AI_REPO = "jamiephan/HeroesOfTheStorm_AIMaps";
const INSTALLER_URL = "https://github.com/jamiephan/HeroesOfTheStorm_TryMode2.0Installer";
const DEFAULT_COMPOSITION = "default";
const STORMMAP_EXT = ".stormmap";

// ---------- GitHub helpers ----------

const githubHeaders = () => ({
  Accept: "application/vnd.github+json",
  "User-Agent": "HeroesOfTheStorm_TryMode2.0-build-stormmap",
  "X-GitHub-Api-Version": "2022-11-28",
  ...(process.env.GITHUB_TOKEN
    ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }
    : {}),
});

const githubApi = async (endpoint) => {
  const res = await fetch(`https://api.github.com${endpoint}`, {
    headers: githubHeaders(),
  });
  if (!res.ok) {
    const body = await res.text();
    const hint =
      res.status === 403 || res.status === 429
        ? " (rate limited? set GITHUB_TOKEN to authenticate)"
        : "";
    throw new Error(`GitHub API ${endpoint} failed: ${res.status}${hint}\n${body}`);
  }
  return res.json();
};

/**
 * Resolve the latest commit of the default branch and return every blob path in the repo.
 * Uses 2 API calls per repo regardless of how many maps/compositions exist.
 */
const fetchRepoTree = async (repo) => {
  const commit = await githubApi(`/repos/${repo}/commits/HEAD`);
  const tree = await githubApi(
    `/repos/${repo}/git/trees/${commit.commit.tree.sha}?recursive=1`,
  );
  if (tree.truncated) {
    throw new Error(`GitHub tree listing for ${repo} was truncated`);
  }
  return {
    repo,
    sha: commit.sha,
    blobs: new Map(
      tree.tree.filter((e) => e.type === "blob").map((e) => [e.path, e]),
    ),
  };
};

const rawUrl = (repo, sha, filePath) =>
  `https://raw.githubusercontent.com/${repo}/${sha}/${filePath
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;

const downloadFile = async (url, dest) => {
  const res = await fetch(url, {
    headers: process.env.GITHUB_TOKEN
      ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }
      : {},
  });
  if (!res.ok) throw new Error(`Download failed (${res.status}): ${url}`);
  await fs.promises.writeFile(dest, Buffer.from(await res.arrayBuffer()));
};

// ---------- Helpers ----------

class CancelledError extends Error {}

// clack returns a symbol on Ctrl+C / Esc instead of throwing
const ask = async (prompt) => {
  const result = await prompt;
  if (isCancel(result)) throw new CancelledError();
  return result;
};

// Case-insensitive match on label and hint; every space-separated term must match
const searchFilter = (search, option) => {
  const haystack = `${option.label ?? option.value} ${option.hint ?? ""}`.toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => haystack.includes(term));
};

// Searchable multi-select with an "All" entry at the top (autocomplete prompts have no select-all key)
const ALL = "__ALL__";
const multiSelectWithAll = async ({ allLabel, options, initialValues, ...rest }) => {
  const picked = await ask(
    autocompleteMultiselect({
      ...rest,
      options: [{ value: ALL, label: allLabel }, ...options],
      initialValues,
      maxItems: 15,
      filter: searchFilter,
      required: true,
    }),
  );
  return picked.includes(ALL) ? options.map((o) => o.value) : picked;
};

const cleanPathInput = (value) =>
  path.resolve((value ?? "").trim().replace(/^["']|["']$/g, "") || process.cwd());

const timestamp = (d = new Date()) => {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
};

const formatSize = (bytes) => `${(bytes / 1024 / 1024).toFixed(2)} MB`;

// "1v2" -> [1, 2]; sorts default, spectator, then XvY numerically
const compositionSortKey = (c) => {
  if (c === DEFAULT_COMPOSITION) return [-2, 0];
  if (c === "spectator") return [-1, 0];
  const m = /^(\d+)v(\d+)$/i.exec(c);
  return m ? [Number(m[1]), Number(m[2])] : [Infinity, 0];
};

const describeComposition = (c) => {
  if (c === DEFAULT_COMPOSITION) return "Original map from HeroesOfTheStorm_S2MA";
  if (c === "spectator") return "5 AI vs 5 AI, you spectate";
  const m = /^(\d+)v(\d+)$/i.exec(c);
  if (!m) return "";
  const allies = Number(m[1]) - 1;
  return `You + ${allies} allied AI vs ${m[2]} enemy AI`;
};

// ---------- CLI arguments ----------

const USAGE = `Usage: npm run build:stormmap -- [options]

Any option left out is asked interactively.

Options:
  -m, --maps <list>          Comma separated map names, or "all"
                             e.g. -m Battlefield of Eternity,Garden of Terror
  -c, --compositions <list>  Comma separated compositions, or "all"
                             e.g. -c default,spectator,1v1
  -o, --output <folder>      Existing folder to save the patched stormmaps to
  -h, --help                 Show this help`;

const ARG_ALIASES = {
  m: "maps",
  maps: "maps",
  c: "compositions",
  compositions: "compositions",
  o: "output",
  output: "output",
  h: "help",
  help: "help",
};
const BOOLEAN_ARGS = new Set(["help"]);

class ArgError extends Error {}

/**
 * Parse argv. Every word after a flag up to the next flag belongs to that flag, so values with
 * spaces work with or without quotes: `-m Battlefield of Eternity,Garden of Terror`.
 */
const parseArgs = (argv) => {
  const values = {};
  let current = null;
  for (const token of argv) {
    const flag = /^--?([a-z]+)(?:=(.*))?$/i.exec(token);
    if (flag) {
      const key = ARG_ALIASES[flag[1].toLowerCase()];
      if (!key) throw new ArgError(`Unknown option: ${token}`);
      if (key in values) throw new ArgError(`Option --${key} given more than once`);
      values[key] = flag[2] !== undefined ? [flag[2]] : [];
      current = BOOLEAN_ARGS.has(key) ? null : key;
    } else if (current) {
      values[current].push(token);
    } else {
      throw new ArgError(`Unexpected argument: ${token}`);
    }
  }

  const result = {};
  for (const [key, words] of Object.entries(values)) {
    if (BOOLEAN_ARGS.has(key)) {
      result[key] = true;
      continue;
    }
    const value = words.join(" ").trim();
    if (!value) throw new ArgError(`Option --${key} needs a value`);
    result[key] = value;
  }
  return result;
};

// Match comma separated user input against the available names (case-insensitive, "all" = everything).
// Returns { values, all } where `all` is true when the user asked for everything.
const resolveList = (raw, available, what) => {
  const entries = raw
    .split(",")
    .map((e) => e.trim())
    .map((e) => (e.toLowerCase().endsWith(STORMMAP_EXT) ? e.slice(0, -STORMMAP_EXT.length) : e))
    .filter(Boolean);
  if (entries.length === 0) throw new ArgError(`No ${what} given`);
  if (entries.some((e) => e.toLowerCase() === "all")) return { values: [...available], all: true };

  const byLower = new Map(available.map((a) => [a.toLowerCase(), a]));
  const unknown = entries.filter((e) => !byLower.has(e.toLowerCase()));
  if (unknown.length) {
    throw new ArgError(
      `Unknown ${what}: ${unknown.map((u) => `"${u}"`).join(", ")}\nAvailable ${what}: ${available.join(", ")}`,
    );
  }
  return { values: [...new Set(entries.map((e) => byLower.get(e.toLowerCase())))], all: false };
};

const folderError = (p) => {
  if (!fs.existsSync(p)) return `Folder does not exist: ${p}`;
  if (!fs.statSync(p).isDirectory()) return `Not a folder: ${p}`;
  return undefined;
};

// ---------- Main ----------

const run = async () => {
  const args = parseArgs(
    process.argv.slice(2).filter((t) => !/^--(script|mode)=/.test(t)),
  );
  if (args.help) {
    console.log(USAGE);
    return;
  }

  // Validate --output before spending time on GitHub
  const argOutputDir = args.output !== undefined ? cleanPathInput(args.output) : undefined;
  if (argOutputDir) {
    const err = folderError(argOutputDir);
    if (err) throw new ArgError(err);
  }

  const sourceDir = path.join(appRoot.path, TRYMODE_SOURCE_DIR);
  const plan = getPatchPlan(await listSourceFiles(sourceDir));

  LOGGER.info("Fetching map lists from GitHub...");
  const [s2ma, ai] = await Promise.all([
    fetchRepoTree(S2MA_REPO),
    fetchRepoTree(AI_REPO),
  ]);

  // 1-3. Stormmap names from S2MA/maps
  const mapNames = [...s2ma.blobs.keys()]
    .filter((p) => p.startsWith("maps/") && p.split("/").length === 2)
    .filter((p) => p.toLowerCase().endsWith(STORMMAP_EXT))
    .map((p) => path.posix.basename(p, STORMMAP_EXT))
    .toSorted((a, b) => a.localeCompare(b));

  if (mapNames.length === 0) throw new Error(`No stormmaps found in ${S2MA_REPO}/maps`);

  // 4-5. Compositions from AIMaps/maps/<composition>/
  const compositions = [
    ...new Set(
      [...ai.blobs.keys()]
        .filter((p) => p.startsWith("maps/") && p.split("/").length === 3)
        .map((p) => p.split("/")[1]),
    ),
  ];
  const allCompositions = [DEFAULT_COMPOSITION, ...compositions].toSorted((a, b) => {
    const [a1, a2] = compositionSortKey(a);
    const [b1, b2] = compositionSortKey(b);
    return a1 - b1 || a2 - b2 || a.localeCompare(b);
  });

  // Validate CLI lists before asking anything
  const argMaps = args.maps ? resolveList(args.maps, mapNames, "maps") : undefined;
  const argCompositions = args.compositions
    ? resolveList(args.compositions, allCompositions, "compositions")
    : undefined;

  // 3. Maps
  const selectedMaps =
    argMaps?.values ??
    (await multiSelectWithAll({
        message: "Select the stormmaps to patch:",
        allLabel: `★ All maps (${mapNames.length})`,
        options: mapNames.map((name) => ({ value: name, label: name })),
        placeholder: "e.g. cursed",
      }));

  // 6. Compositions
  const selectedCompositions =
    argCompositions?.values ??
    (await multiSelectWithAll({
        message: "Select the team compositions, XvY = you + allied AI vs enemy AI:",
        allLabel: `★ All compositions (${allCompositions.length})`,
        options: allCompositions.map((c) => ({
          value: c,
          label: c,
          hint: describeComposition(c),
        })),
        initialValues: [DEFAULT_COMPOSITION],
        placeholder: "e.g. 5v",
      }));

  if (args.maps || args.compositions) {
    LOGGER.info(`Maps         : ${selectedMaps.join(", ")}`);
    LOGGER.info(`Compositions : ${selectedCompositions.join(", ")}`);
  }

  // 7. Resolve the source file for each map/composition pair
  const jobs = [];
  const skipped = [];
  for (const composition of selectedCompositions) {
    for (const mapName of selectedMaps) {
      const isDefault = composition === DEFAULT_COMPOSITION;
      const source = isDefault ? s2ma : ai;
      const repoPath = isDefault
        ? `maps/${mapName}${STORMMAP_EXT}`
        : `maps/${composition}/${mapName}${STORMMAP_EXT}`;

      if (!source.blobs.has(repoPath)) {
        skipped.push({ mapName, composition, reason: `not found in ${source.repo}/${repoPath}` });
        continue;
      }
      jobs.push({ mapName, composition, source, repoPath, size: source.blobs.get(repoPath).size });
    }
  }

  const listMissing = () =>
    skipped.map((s) => `  - ${s.mapName} [${s.composition}]: ${s.reason}`).join("\n");

  // Every map and composition was named explicitly on the command line: each pair must exist.
  // With "all" (or interactive picks) the missing pairs are skipped instead.
  if (argMaps && argCompositions && !argMaps.all && !argCompositions.all && skipped.length) {
    throw new ArgError(
      `${skipped.length} map/composition combination(s) do not exist:\n${listMissing()}`,
    );
  }

  if (jobs.length === 0) {
    throw new Error(
      `Nothing to build: none of the selected maps exist for the selected compositions:\n${listMissing()}`,
    );
  }

  // 8. Output directory
  const outputDir =
    argOutputDir ??
    cleanPathInput(
      await ask(
        text({
          message: `Where do you want to save the patched stormmaps? (empty = ${process.cwd()})`,
          placeholder: process.cwd(),
          validate: (value) => folderError(cleanPathInput(value)),
        }),
      ),
    );

  const totalSize = jobs.reduce((n, j) => n + j.size, 0);
  LOGGER.info(
    `${jobs.length} stormmap(s) to build (~${formatSize(totalSize)} download)${skipped.length ? `, ${skipped.length} skipped (not available)` : ""}.`,
  );

  // 9. Download & patch
  const ts = timestamp();
  const tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "trymode20-build-stormmap-"));
  const results = [];

  try {
    for (const [i, job] of jobs.entries()) {
      const label = `${job.mapName} [${job.composition}]`;
      const outputName = `${job.mapName}-patch-${job.composition}-${ts}${STORMMAP_EXT}`;
      const outputPath = path.join(outputDir, outputName);
      const workPath = path.join(tempDir, `${i}${STORMMAP_EXT}`);
      const prefix = `[${i + 1}/${jobs.length}]`;

      try {
        LOGGER.info(`${prefix} Downloading ${label} (${formatSize(job.size)})...`);
        await downloadFile(rawUrl(job.source.repo, job.source.sha, job.repoPath), workPath);

        LOGGER.info(`${prefix} Patching ${label}...`);
        await patchStormmap({
          mapPath: workPath,
          sourceDir,
          plan,
          tempDir,
          log: (msg) => LOGGER.info(`${prefix}   >> ${msg}`),
        });

        await fs.promises.copyFile(workPath, outputPath);
        results.push({ ...job, ok: true, outputPath });
      } catch (err) {
        LOGGER.error(`${prefix} Failed ${label}: ${err.message}`);
        results.push({ ...job, ok: false, error: err.message });
      } finally {
        await fs.promises.rm(workPath, { force: true });
      }
    }
  } finally {
    await fs.promises.rm(tempDir, { recursive: true, force: true });
  }

  // 10. Summary
  const ok = results.filter((r) => r.ok);
  const failed = results.filter((r) => !r.ok);

  LOGGER.info("================ Summary ================");
  LOGGER.info(`Output folder : ${outputDir}`);
  LOGGER.info(`S2MA commit   : ${s2ma.sha.slice(0, 7)}  (${S2MA_REPO})`);
  LOGGER.info(`AIMaps commit : ${ai.sha.slice(0, 7)}  (${AI_REPO})`);
  LOGGER.info(`Built         : ${ok.length}`);
  for (const r of ok) LOGGER.info(`  - ${path.basename(r.outputPath)}`);
  if (failed.length) {
    LOGGER.error(`Failed        : ${failed.length}`);
    for (const r of failed) LOGGER.error(`  - ${r.mapName} [${r.composition}]: ${r.error}`);
  }
  if (skipped.length) {
    LOGGER.warn(`Skipped       : ${skipped.length}`);
    for (const s of skipped) LOGGER.warn(`  - ${s.mapName} [${s.composition}]: ${s.reason}`);
  }
  LOGGER.info("=========================================");
  LOGGER.info(
    `Tip: you can install custom stormmaps with a UI using the Try Mode 2.0 Installer: ${INSTALLER_URL}`,
  );

  if (failed.length) process.exitCode = 1;
};

const buildStormmap = async () => {
  try {
    await run();
  } catch (err) {
    if (err instanceof CancelledError) {
      LOGGER.warn("Cancelled.");
    } else {
      LOGGER.error(err.message);
      process.exitCode = 1;
    }
  }
};

export default buildStormmap;
