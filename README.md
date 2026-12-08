# Cisco NetAcad CCNA 2 (SRWE) & CCNA 3 (ENSA) v7.0 — Exam Workbench

Interactive technical exam workbench (mobile + desktop responsive, deployed on GitHub Pages) containing all **394 official Cisco NetAcad Final Exam questions** across **CCNA 2 v7.0 (SRWE)** and **CCNA 3 v7.0 (ENSA)** in English, with **99 locally bundled high-resolution network topologies & CLI exhibits**, strict NetAcad multi-select scoring, and spaced mistake repetition.

## Course Banks Included
- **CCNA 2 // SRWE v7.0 (`179 Questions` · `49 High-Res Exhibits` · `Modules 1–16`)**:
  - Switching Concepts, VLANs, Inter-VLAN Routing, STP, EtherChannel, DHCPv4/v6, FHRP, L2 Security, WLANs, Static Routing.
- **CCNA 3 // ENSA v7.0 (`215 Questions` · `50 High-Res Exhibits` · `Modules 1–14`)**:
  - Single-Area OSPFv2, Network Security, ACLs, NAT, WAN Concepts, VPN/IPsec, QoS, Network Management, Design, Troubleshooting, Virtualization & Network Automation.

## Features
- **Instant Course Switcher (`?course=ccna2` / `?course=ccna3`)**: Zero-reload switching in the top masthead with independent paused-session recovery and deep-link sharing.
- **4 Operation Modes**:
  1. **Interactive Practice**: Instant verification with Cisco `Topic M.X.Y` references and detailed explanations.
  2. **NetAcad Simulation**: 60-question / 75-minute timed exam, exact multi-choice & matching grading, and 70% pass report.
  3. **Mistake Repetition**: Queues missed items and requires **2 consecutive correct answers** to mark them Mastered.
  4. **Saved Items** & **Searchable Question Bank Explorer**.
- **High-Resolution Topologies**: All 99 exhibits stored locally inside `public/images/questions/` with a native `<dialog>` zoom lightbox.
- **Cross-Device Sync**: Export/import your `.json` backup via **CONFIG** to sync stats across mobile and desktop.

## Run Locally

```bash
npm install
npm run dev
```

## Rebuild Question Banks & Exhibits

```bash
python scripts/build_question_bank.py
```
