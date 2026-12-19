import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { Archive } from "@jamiephan/stormlib";
import {
  TRYMODE_SOURCE_DIR,
  listSourceFiles,
  getPatchPlan,
  patchStormmap,
} from "../shared/patchStormmap.js";


const S2MA_REPO_URL = "https://github.com/jamiephan/HeroesOfTheStorm_S2MA.git";
const AI_REPO_URL = "https://github.com/jamiephan/HeroesOfTheStorm_AIMaps.git";

const tempDir = path.join(os.tmpdir(), "trymode20-ci");
const outputDir = process.env.OUTPUT_DIR
  ? path.resolve(process.env.OUTPUT_DIR)
  : path.join(tempDir, "output");
const mapRepoDir = path.join(tempDir, "map_repo");
const aiRepoDir = path.join(tempDir, "ai_repo");

// ensure the temp directory exists
await fs.promises.mkdir(tempDir, { recursive: true });
await fs.promises.mkdir(outputDir, { recursive: true });

// Build the trymode20.stormmap
const archive = new Archive();
archive.create(path.join(outputDir, "trymode20.stormmap"), {
  maxFileCount: 8000,
});

const sourceDir = TRYMODE_SOURCE_DIR;
const files = await listSourceFiles(sourceDir);

for (const relativePath of files) {
  archive.addFile(path.join(sourceDir, relativePath), relativePath);
}

// Finalize the archive
archive.compact();
archive.close();

// console.log(files);

// --- Step 2: Clone map repositories ---
console.log("\n=== Cloning map repositories ===");
execSync(`git clone --depth 1 "${S2MA_REPO_URL}" "${mapRepoDir}"`, {stdio: "inherit"});
execSync(`git clone --depth 1 "${AI_REPO_URL}" "${aiRepoDir}"`, {stdio: "inherit"});

// --- Step 3: Copy the 5v5 maps from ai_repo/maps/5v5 to the map_repo/maps directory and rename as "<map_name>.stormmap" to "<map_name> AI.stormmap" ---
console.log("\n=== Copying 5v5 maps from AI repo to Map repo ===");
const aiMapsDir = path.join(aiRepoDir, "maps", "5v5");
const mapRepoMapsDir = path.join(mapRepoDir, "maps");
await fs.promises.mkdir(mapRepoMapsDir, { recursive: true });

const aiMapFiles = (await fs.promises.readdir(aiMapsDir)).filter((f) =>
  f.endsWith(".stormmap"),
);
await Promise.all(
  aiMapFiles.map(async (file) => {
    const sourcePath = path.join(aiMapsDir, file);
    const destFileName = file.replace(".stormmap", " AI.stormmap");
    const destPath = path.join(mapRepoMapsDir, destFileName);
    await fs.promises.copyFile(sourcePath, destPath);
    console.log(`Copied ${file} to ${destFileName}`);
  }),
);

console.log("\n=== Done ===");

// Loop through the files in the map_repo/maps directory and print their names
console.log("\n=== Final maps in map_repo/maps ===");
const finalMapFiles = (await fs.promises.readdir(mapRepoMapsDir)).filter((f) =>
  f.endsWith(".stormmap"),
);

const plan = getPatchPlan(files);

for (const file of finalMapFiles) {
  console.log(`Patching ${file}`);

  // Copy the .stormmap file to the output directory, then patch it in place
  const destPath = path.join(outputDir, file);
  await fs.promises.copyFile(path.join(mapRepoMapsDir, file), destPath);

  await patchStormmap({
    mapPath: destPath,
    sourceDir,
    plan,
    tempDir,
    log: (msg) => console.log(` >> ${msg}`),
  });
}
