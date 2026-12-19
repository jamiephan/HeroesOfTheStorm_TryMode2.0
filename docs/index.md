---
title: 🏠 Home
nav_order: 0
last_modified_date: 2026-12-19 16:50:00
---

# Heroes of the Storm - Try Mode 2.0
{: .no_toc }
Welcome to Heroes of the Storm - Try Mode 2.0. A modified Try Mode Map for [Heroes of the Storm](https://heroesofthestorm.com/) to create a better experience with enhanced functionalities.

![Try Mode 2.0 demo](https://i.imgur.com/TTtE3fq.gif)

- Table of Contents
{:toc}

---

## What is this?

[Heroes of the Storm](https://heroesofthestorm.com/) has a built-in Try Mode that can be launched with any hero and any available skin from the Collection tab. The Try Mode includes basic cheats such as setting level, toggling a *slow* cooldown reset, and resetting talents.

However, it lacks many features, such as changing heroes, spawning units, adding extra AI players, interacting with game data, and a *fast* cooldown reset.

This project provides extra functionality built on top of the original Try Mode, along with additional tools for customization.

## What you can do:

- Basic features:

  - Toggle cooldowns instantly without the built-in 0.5s delay

  - Gain 1000 or more quest stacks every second

  - Modify your HP, Mana, Speed, Height, and Size

  - Spawn any units in the game (provided it was loaded)

  - Control any unit, including non-Heroes and Target Dummies

  - Instantly kill or respawn units, and set the respawn timer and location

  - *and more*

- Advanced features:

  - Data mine and view hidden or unavailable skins, mounts, voice lines, emojis, abilities, art, and more

  - Create your own abilities (to a degree, with the help of the SC2 Editor)

  - Create your own assets (such as models and music) and add or replace in-game ones

  - Test interactions between heroes, abilities, behaviours, effects, and more

  - *and more...*

---

## Internal Debug Menus

### Debug Menu

Internally, there is a hidden debug menu. By forcing enable debug mode (`libCore_gv_dEBUGDebuggingEnabled`), you can now use it as well by pressing the hotkey `\` (backslash).

It has various functionalities such as switching heroes, setting levels, etc., which can save a significant amount of time. Here is an overview:

![debug menu](https://i.imgur.com/gPI9we8.png)

### QA Cheat Menu

Based on the naming of the internal variables, this menu is likely intended for QA testers. To use it, type `-devcheats` in the chat (on either Ally or All chats only).

>Note: The `\` key is synced with both the QA Cheat menu and the Debug menu, so pressing `\` opens both menus together. This behavior may change in a future update.

Here is an overview of the QA cheat menu:

![QA cheat menu](https://i.imgur.com/lrg8G3M.png)

---

## FAQ:

### How does it work?

Heroes of the Storm is built on top of the StarCraft II engine, inheriting some features such as loading custom maps and mods.

Try Mode 2.0 aims to add extra functionality to the original Try Mode and provide various tools for customization. It also generates `.stormmap` map files that include these extra functionalities for various maps that can be loaded into the game. 

### Can I get banned from using it?

The Try Mode 2.0 (including the official in-game one and tutorial maps) runs on your computer locally (offline) without connecting to Blizzard's server, therefore it is **not possible** to, for example, level up your account, gain gold and loot boxes, alter Match History, or carry altered files into other online maps or modes, including Custom Games.

Strictly speaking, Blizzard can ban users for doing so. However, there is not a single known instance of this occurring, despite multiple instances of side-loading being shown on the official Forums and Subreddit — to which Blizzard even replied (on unrelated topics). The loaded map runs offline and cannot interact with other online maps or modes.

- Will Blizzard eventually patch the game and remove the possibility of loading the map? Possibly, but it is extremely unlikely.

- Will Blizzard ban players for loading an **offline-only** custom map that **does not** interfere with online game modes? Extremely unlikely.

> Disclaimer: The author is not responsible for any account action taken as a result of using this project.

### Can I play the map with my friends?

As stated above, Try Mode 2.0, or all other custom maps are **offline only**, similar to the official Try Mode / Tutorial. Hence it is currently **not possible** to play with your friends. 

This should not be confused with the official "Custom Games" mode, which is connected to Blizzard's servers, supports playing with friends, and appears in your match history.

---

## Project TODOs:

- [ ]  Create a Tool to generate a custom camera Object
- [x]  Tools to patch the actual Try Mode with live game data automatically
- [ ]  Actually modify the map / Create a new map in SC2 Editor (Work in Progress)
- [x]  GitHub Release more `stormmaps` which patch the live maps such as Cursed Hollow or Infernal Shrines. (Completed. Check the [Release](https://github.com/jamiephan/HeroesOfTheStorm_TryMode2.0/releases) Page.)


