# Planorwise

Plan, focus and study. A floating timer widget plus a full app with a planner,
a document reader, flashcards and statistics. English and Kurdish (Sorani).

**Website:** https://planorwise.vercel.app ·
**Download:** [latest release](https://github.com/harzhe3n/planorwise/releases/latest)

## Install (or share with friends)

Download from the website or the Releases page, or send one of these files
from the `dist` folder after building:

- **`Planorwise-Setup-2.0.0.exe`**: a normal installer. It adds Desktop and
  Start menu shortcuts and lets you choose the folder.
- **`Planorwise-2.0.0-portable.exe`**: runs without installing.

The files are not code-signed, so Windows may show "Windows protected your PC".
Click **More info → Run anyway**.

To build them again: `npm install`, then `npm run dist`.
To run from source: `npm start` (or double-click `Planorwise.lnk`).

## What's inside

| Section | What it does |
|---|---|
| **Widget** | A transparent timer that floats on your desktop. Stacked or classic digits, a "Click here" pill for timestamps, ↺15 / ↻15 skip buttons, and 13 themes. Double-click the digits for the compact view; right-click for the menu. |
| **Timer** | Stopwatch (with a target), countdown, or pomodoro. Skip step, background sounds (noise or rain), eye-rest reminders. Sessions restart after a set number of hours (28 h by default). |
| **Planner** | A grid of cells for a goal: more cells means more work. Fill cells by hand (right-click marks one as in progress), or let them fill from focus time on a task. Shows the percentage and how much is needed each day before the deadline. |
| **Study** | Make a **subject**, upload its lectures (PDF, Word, PowerPoint) and see how much you have finished: a progress ring per subject, and reaching the last page marks a lecture done. Highlight in 5 colours, add notes, make flashcards from highlights, slide view, and a notebook. Office files are converted with Microsoft Office when it is installed; otherwise you get a simplified view. |
| **Flashcards** | Decks with spaced repetition: rate each card Again, Hard, Good or Easy (keys 1–4). Import from a list or Excel. The **Card map** tab puts cards on a canvas as nodes you can drag, flip and connect with labelled links, then study the whole map. |
| **Rooms** | Study with friends on your own server: shared card maps (edited live, at the same time), notes, plan grids and chat, plus who is online and what they are focusing on. Join with a code or an invite. See [server/README.md](server/README.md). |
| **Tasks** | Name your tasks and pick their colours. Each task card shows today, this week, all time, and the last 14 days. |
| **Statistics** | Day, week, month or year, with "better or slower" compared with the period before. Charts by task, by hour of the day, and a 6-month heatmap. Every day, week and month can be given its own name. CSV export. |
| **Shortcuts** | Global hotkeys you can change, quick-launch buttons for sites, apps, files and folders (they can open automatically when a session starts), and the keys used inside the app. |
| **Settings** | Language (English / کوردی), dark, light or system mode, the theme gallery, widget options, daily goal, and backup / restore. |

## Your data

Saved in `%APPDATA%\Planorwise\planorwise-data.json`, with a backup copy next
to it. Data from the old "Focus Timer" is copied over the first time Planorwise
starts.

## Website

The download page is in [`docs/`](docs/) and is hosted on Vercel at
https://planorwise.vercel.app ([`vercel.json`](vercel.json) serves `docs/` as a static site). Its download
buttons point at the files of the latest GitHub release, so attach
`Planorwise-Setup-<version>.exe` and `Planorwise-<version>-portable.exe` to
each new release.

## Room server

The online Rooms need the small server in [`server/`](server/). Run it on your
own machine or VPS (`npm install`, then `node server.js`); the full guide,
including HTTPS and keeping it running, is in [server/README.md](server/README.md).
