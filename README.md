# CCNA 2 v7.0 (SRWE) — Interactive Final Exam & Topology Prep

Interactive web application (mobile + desktop responsive, ready for GitHub Pages) containing all **179 official Cisco NetAcad CCNA 2 v7.0 — Switching, Routing, and Wireless Essentials (SRWE) Final Exam questions** in English (`#1`–`#174` + all multi-case variants), with **49 locally bundled high-resolution network topologies & CLI exhibits**, exact NetAcad multi-select scoring, and smart mistake repetition.

## Features
- **Exact CCNA 2 v7.0 Final Exam Bank (179 Questions / 49 High-Res Exhibits)**:
  - Extracted strictly from `CCNA 2 v7.0 Course Final Exam Answers (Full)` with zero duplicate checkpoint/self-quiz bloat.
  - Every question mapped via its official Cisco `Topic M.X.Y` reference to **Modules 1–16** and the **5 SRWE Module Blocks** (`1–4`, `5–6`, `7–9`, `10–13`, `14–16`).
- **4 Study Modes**:
  1. **Interactive Practice**: Instant answer checking with Cisco Topic references and detailed explanations.
  2. **NetAcad Exam Simulator**: 60-question / 75-minute simulation, strict multi-choice & matching grading, flag-for-review navigator grid, and 70% pass report.
  3. **Smart Mistake Drill**: Queues missed questions and requires **2 consecutive correct answers** to mark them Mastered.
  4. **Bookmarked Review** & **Searchable Question Bank Explorer**.
- **High-Resolution Topologies**: All 49 exhibits stored locally inside `public/images/questions/` with a native `<dialog>` modal zoom viewer and white contrast framing for dark mode.
- **Cross-Device Sync**: Export/import your progress `.json` file from **Settings** to carry stats between mobile and desktop.

## Run Locally

```bash
npm install
npm run dev
```

## Publish to GitHub Pages (Share with Friends on Mobile & PC)

Pre-configured with `base: './'` in `vite.config.ts` and an automatic GitHub Actions workflow in `.github/workflows/deploy.yml`:

1. Create a new repository on GitHub (e.g., `ccna2-srwe-prep`).
2. Push this folder:
   ```bash
   git init
   git add .
   git commit -m "CCNA 2 SRWE interactive prep app"
   git branch -M main
   git remote add origin https://github.com/<YOUR_USERNAME>/ccna2-srwe-prep.git
   git push -u origin main
   ```
3. On GitHub, go to **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
4. Share `https://<YOUR_USERNAME>.github.io/ccna2-srwe-prep/` with your friends on mobile or desktop.
