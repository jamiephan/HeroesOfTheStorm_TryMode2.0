import fs from "node:fs";
import path from "node:path";
import { parseStringPromise as XMLParser, Builder } from "xml2js";
import {
  Archive,
  MPQ_FILE_REPLACEEXISTING,
  MPQ_FILE_COMPRESS,
} from "@jamiephan/stormlib";

export const TRYMODE_SOURCE_DIR = "(10)trymemode.stormmap";

const matchesPrefix = (file, prefixes) =>
  prefixes.some((prefix) =>
    file.toLowerCase().startsWith(prefix.toLowerCase().replace(/\//g, path.sep)),
  );

/**
 * List all files (relative paths, sorted) inside the Try Mode source directory.
 */
export const listSourceFiles = async (sourceDir) =>
  (
    await Promise.all(
      (await fs.promises.readdir(sourceDir, { recursive: true })).map(
        async (f) => ({
          f,
          isFile: (await fs.promises.stat(path.join(sourceDir, f))).isFile(),
        }),
      ),
    )
  )
    .filter(({ isFile }) => isFile)
    .map(({ f }) => f)
    .toSorted((a, b) => a.localeCompare(b));

/**
 * Work out which source files get injected into a map.
 */
export const getPatchPlan = (files) => {
  const includeXml = files.find((x) =>
    matchesPrefix(x, ["base.stormdata/Includes.xml"]),
  );
  const gameDataXml = files.find((x) =>
    matchesPrefix(x, ["base.stormdata/GameData.xml"]),
  );

  if (!includeXml) throw new Error("base.stormdata/Includes.xml not found in source");
  if (!gameDataXml)
    throw new Error(
      "base.stormdata/GameData.xml not found in source. Run `npm run build:xml` first.",
    );

  // Whitelist dir:
  // base.stormassets/**/*
  // base.stormdata/Mods/**/*
  // base.stormdata/ModuleMimicLibs/**/*
  // base.stormdata/Modules/**/*
  // base.stormdata/LibTryMeMode.galaxy
  const baseFiles = files.filter((x) =>
    matchesPrefix(x, [
      "base.stormassets",
      "base.stormdata/mods",
      "base.stormdata/modulemimiclibraries",
      "base.stormdata/modules",
      "base.stormdata/libtrymemode.galaxy",
    ]),
  );

  return { baseFiles, specialFiles: [includeXml, gameDataXml], includeXml, gameDataXml };
};

/**
 * Patch a .stormmap file in place with the Try Mode 2.0 content.
 *
 * @param {object} opts
 * @param {string} opts.mapPath   Path to the .stormmap to patch (modified in place)
 * @param {string} opts.sourceDir Path to the "(10)trymemode.stormmap" directory
 * @param {ReturnType<typeof getPatchPlan>} opts.plan
 * @param {string} opts.tempDir   Directory for intermediate files
 * @param {(msg: string) => void} [opts.log]
 */
export const patchStormmap = async ({
  mapPath,
  sourceDir,
  plan,
  tempDir,
  log = () => {},
}) => {
  const { baseFiles, specialFiles, includeXml, gameDataXml } = plan;
  const tag = path.basename(mapPath);

  const mapArchive = new Archive();
  mapArchive.open(mapPath);

  try {
    // 1. Patch the MapScript.galaxy file
    // 1.1. Find the line `"include "TriggerLibs/SupportLib"` then insert the line `include "LibTryMeMode"` immediately after it
    // 1.2. Find the line `libSprt_InitLib();` then insert the line `    libTRYM_InitLib();` immediately after it
    // 1.3. Replace `libStEx_InitLib();` with `//libStEx_InitLib();`
    const mapScriptContent = mapArchive
      .readFileAsString("MapScript.galaxy")
      .toString();

    const modifiedMapScriptContent = mapScriptContent
      .replace(
        /include "TriggerLibs\/SupportLib"/,
        `include "TriggerLibs/SupportLib"\ninclude "LibTryMeMode"`,
      )
      .replace(
        /libSprt_InitLib\(\);/,
        `libSprt_InitLib();\n    libTRYM_InitLib();`,
      )
      .replace(/libStEx_InitLib\(\);/, `//libStEx_InitLib();`);

    const tempMapScriptPath = path.join(tempDir, `MapScript_${tag}.galaxy`);
    await fs.promises.writeFile(tempMapScriptPath, modifiedMapScriptContent);
    mapArchive.addFile(tempMapScriptPath, "MapScript.galaxy", {
      flags: MPQ_FILE_REPLACEEXISTING,
    });
    await fs.promises.rm(tempMapScriptPath);

    // 2. Copy each whitelisted source file into the archive, overwriting existing files.
    for (const baseFile of baseFiles) {
      mapArchive.addFile(path.join(sourceDir, baseFile), baseFile, {
        flags: MPQ_FILE_REPLACEEXISTING | MPQ_FILE_COMPRESS,
      });
    }

    // 3. Includes.xml and GameData.xml: merge into the map's version if it exists, otherwise add ours.
    for (const specialFile of specialFiles) {
      if (mapArchive.hasFile(specialFile)) {
        log(`Special Case: Patching ${specialFile} in ${tag}`);
        const archiveXml = await XMLParser(
          mapArchive.readFileAsString(specialFile),
        );
        const trymodeXml = await XMLParser(
          await fs.promises.readFile(path.join(sourceDir, specialFile), "utf-8"),
        );

        if (specialFile === includeXml) {
          archiveXml?.Includes?.Path.push(...(trymodeXml?.Includes?.Path ?? []));
        } else if (specialFile === gameDataXml) {
          archiveXml?.Includes?.Catalog.push(
            ...(trymodeXml?.Includes?.Catalog ?? []),
          );
        } else {
          throw new Error(`Unknown special file: ${specialFile}`);
        }

        const modifiedXmlContent = new Builder().buildObject(archiveXml);
        const tempXmlPath = path.join(
          tempDir,
          `temp_${tag}_${path.basename(specialFile)}`,
        );
        await fs.promises.writeFile(tempXmlPath, modifiedXmlContent);
        mapArchive.addFile(tempXmlPath, specialFile, {
          flags: MPQ_FILE_REPLACEEXISTING,
        });
        await fs.promises.rm(tempXmlPath);
      } else {
        mapArchive.addFile(path.join(sourceDir, specialFile), specialFile, {
          flags: MPQ_FILE_REPLACEEXISTING,
        });
      }
    }

    mapArchive.compact();
  } finally {
    mapArchive.close();
  }
};
