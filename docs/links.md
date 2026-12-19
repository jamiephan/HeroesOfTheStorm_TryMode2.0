---
title: 🔗 Useful Resources
nav_order: 7
last_modified_date: 2026-12-19 16:50:00
---

# 🔗 Useful Resources

## Related Projects

- [Try Mode 2.0 Repo](https://github.com/jamiephan/HeroesOfTheStorm_TryMode2.0)
  - The main repo for this Try Mode 2.0 project
- [Try Mode 2.0 Installer Repo](https://github.com/jamiephan/HeroesOfTheStorm_TryMode2.0Installer)
  - The source code for the Try Mode 2.0 Installer application
- [Stormmap Generator](https://stormmap.jamiephan.net) ([Source Code](https://github.com/jamiephan/HeroesOfTheStorm_StormMapGenerator))
  - An experimental tool to generate your own `stormmap` file with a mod editor, which can be loaded in the game.
- [Heroes Gamedata Repo](https://github.com/jamiephan/HeroesOfTheStorm_Gamedata)
  - An automated repo for automatically extracting the game files. You can get the latest game files from here, e.g. for data mining and assisting with modding
- [Heroes S2MA Repo](https://github.com/jamiephan/HeroesOfTheStorm_S2MA)
  - An automated repo for automatically extracting the game files, particularly s2ma files, which are the MPQ files for `stormmod` (mod file) and `stormmap` (map file) in Heroes.
- [Heroes AI Maps Repo](https://github.com/jamiephan/HeroesOfTheStorm_AIMaps)
  - An automated repo for automatically patching the map files from the s2ma repo, then generating the AI composition matrix (e.g. 1v1, 3v2, 4v5 or spectator mode: no player and watching 5v5 AIs)
- [CascLib/StormLib NAPI Binding Mono Repo](https://github.com/jamiephan/casclib-stormlib-monorepo)
  - A Node.js native binding library for CascLib and StormLib. Used by the other projects above for game data extraction and MPQ file management. Because it's a native binding, it is significantly faster than calling the CLI tools (e.g. `CascView.exe` or `MPQEditor.exe`).

## External Projects (Many thanks to the authors!)

- [CascLib](https://github.com/ladislav-zezula/CascLib)
  - For Heroes game file extractions and the interaction of the CASC Protocol
- [StormLib](https://github.com/ladislav-zezula/StormLib)
  - For MPQ file management (extract, create), which is used by Heroes's `stormmod` and `stormmap` files.
- [wowdev](https://wowdev.wiki/NGDP)
  - A comprehensive source of information about Blizzard's game data management and file formats