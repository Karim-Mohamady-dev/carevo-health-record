# Carevo — Patient Health Record

An original rebuild of the "Carevo" patient health record dashboard shown in a
Code & Chill video. All code was written from scratch for this project; no
source code from the video or the seller was copied.

## What it is

A desktop dashboard with a dark/black left sidebar (lime Carevo logo, nav:
Overview, Records, Appointments, Medications, Lab results, Settings) and a
light main area. Lime green `#A3E635` / `#84CC16`, black `#111827` / `#0F0F0F`,
and white. Bilingual: English and Arabic (full RTL support), with a language
toggle saved under the `carevo-lang` key.

## Features

- **Overview — vitals:** blood oxygen 98.0% in an animated circular gauge;
  steps 2,140 of 9,000 in a progress ring; live pulse (starts at 64 bpm and
  fluctuates between 62–66 bpm every couple of seconds) with an animated
  scrolling ECG line chart; HRV 49 ms with a 7-day bar chart.
- **Breathing exercise:** "Breathe in 3 of 5" — Start begins a guided session
  of 5 breaths (4-second inhale / 4-second exhale) with an animated
  expanding/contracting circle, breath progress dots, pause/resume and stop.
  Completing a session increments the "sessions today" count.
- **Water:** 3 of 8 glasses, tappable to add or remove.
- **Appointments:** next appointment 19 Nov (Dr. Sarah Ahmed, cardiology
  check-up, 10:30) plus two more visits; each can be confirmed or cancelled,
  and a cancelled one can be rebooked — status updates live.
- **Medications:** four prescriptions with "Mark taken" buttons and a
  taken-count; all-doses-taken shows a confirmation note.
- **Records:** expandable history entries (blood test, cardiology visit,
  chest X-ray) with details.
- **Lab results:** table of four results (hemoglobin, glucose, cholesterol,
  vitamin D) with reference ranges and Normal/Low status.
- **Settings:** language switch and a reset-demo-data button.
- **Persistence:** water, medication state, appointment statuses and breathing
  sessions are saved in `localStorage` under `carevo-state-v1`.

## Demo data

All values shown are demo data, labeled as such in the app. They are examples,
not medical advice.

## Run

```bash
npm run build   # type-check + production build
npm run dev     # local dev server
npm run preview # preview the production build
```

Node modules are symlinked from the shared template
(`code-chill-copies/template/node_modules`); no `npm install` needed.
