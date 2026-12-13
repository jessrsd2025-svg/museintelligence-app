# Prompt Window Component Fix & Gate E3 Deployment Verification

**Target Repository:** `jessrsd2025-svg/museintelligence-app`  
**Target Branch:** `justaskgemini/no-drift-corpus-push`  
**Pull Request:** PR #5 (12 commits, 9 files, +2,180, able to merge)  
**Governance Authorization:** Gate E3 GO — Authorized by Jesse (Merge PR #5 & Deploy Live)  
**Doctrine State:** Canonical writes pre-Gate-E3 = 0. Writes UI staged-only, PC-001 fail-closed, FAR 28.204-1 collateral LOCKED.  

---

## 1. Identified Gap & Root Cause

In the initial code state of `museintelligence-app` (grounded against Python stdlib, `src/components/GsaPortalSection.tsx`, and `src/pages/DashboardPage.tsx`), there existed no dedicated prompt-window component supporting interactive file attachments, dynamic search/filter across attachments, entry point monitoring, and live fail-closed policy enforcement.

This fix delivers:
- `prompt-window/index.html`: A self-contained, zero-dependency static interface designed for direct deployment to GitHub Pages.
- Interactive prompt textarea with runtime capability toggles (Google Search Grounding and Code Execution).
- Accessible plus (`+`) add-files button with dropdown options (Native file input upload, Google Drive link entry, and disabled NOT STATED placeholders).
- Real-time attached file filter/search box.
- Fail-closed incompatibility detector: AI Studio PDF (`application/pdf`) + Code Execution incompatibility surfaces immediately by disabling code execution and displaying an alert, while preserving Google Search Grounding.
- Direct entry point registry view covering all 12 canonical Entry Points (`EP-SVG-01..05`, `EP-MCP-01..05`, `EP-SYNC-01..02`) with strict Read (8) vs. Write (4) segregation and sanitized inline SVG diagram (zero `<script>` tags, zero external resources).
- Staged-only write architecture preventing untracked POST mutations (`canonical_writes=0`).

---

## 2. Inventory of Delivered Files

1. `prompt-window/index.html`  
   - Standalone static web application.
   - Zero external CDNs or network fetches; safe for isolated or restricted hosting.
   - Built-in accessible ARIA roles, keyboard navigation (Escape closes menus), and sanitized inline SVG architecture view.
2. `prompt-window/prompt-window-fix.md`  
   - Comprehensive fix overview, deployment workflow, verify-live checklist, fail-closed specifications, and rollback procedures.

---

## 3. How to Deploy (PR #5 Merge & GitHub Pages)

### Step 3.1: Merge PR #5 to Main
Under Gate E3 GO authorization:
```bash
# Fetch and verify PR #5
git fetch origin pull/5/head:pr-5-eval
git checkout main
git merge --no-ff pr-5-eval -m "Merge PR #5: Gate E3 GO Jesse authorized prompt window & SVG Read/Write"
git push origin main
