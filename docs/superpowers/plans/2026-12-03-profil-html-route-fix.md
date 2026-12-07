# Fixing the `/profil.html` Route Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make `/profil.html` render the shared-footer EJS page instead of the stale static HTML file.

**Architecture:** Register the six public EJS page routes before `express.static` in `server.js`. Keep static asset serving, the existing HTML aliases, and admin routes intact; do not delete `public/profil.html`.

**Tech Stack:** Node.js, Express, EJS, Node.js built-in test runner.

**Spec:** Existing conversation-approved shared EJS footer refactor; this plan addresses the remaining `/profil.html` route collision.

## Global Constraints

- Do not delete `public/profil.html` or alter database contents.
- If starting the app for route checks, use `db_hiqma_staging` only.
- Do not display or request `.env`, passwords, tokens, or other secrets.
- Preserve the six public page URLs, static assets, and admin routes.
- Do not include unrelated `.github/` or `agents.md` files in this repair.

## Review Focus

- `/profil.html` must render `views/pages/profil.ejs` despite the old file existing under `public/`.
- Other public friendly URLs and `.html` aliases must remain reachable.
- Static assets and admin pages must still be served after middleware ordering changes.
- Route checks must not depend on production data or perform database writes.

---

### Task 1: Route public pages through EJS before static files

**Files:**
- Modify: `server.js`
- Test: `test/footer.test.js` (existing EJS render checks)

**Interfaces:**
- Consumes: Existing `app.get` handlers for `/`, `/profil`, `/publikasi`, `/prestasi`, `/publikasi/detail/:id`, `/booking`, and their `.html` aliases.
- Produces: Requests for those routes reach their EJS handlers before Express checks files in `public/`.

- [ ] **Step 1: Reproduce the route collision**

With the app configured to use `db_hiqma_staging`, request `/profil.html` and confirm it returns the old public HTML rather than the shared EJS footer. Do not run any database write.

- [ ] **Step 2: Move the public page routes ahead of `express.static`**

In `server.js`, place the existing public page `app.get` handlers before `app.use(express.static(...))`. Keep the static middleware in place after those routes so CSS, JavaScript, images, and other unmatched paths continue to be served.

- [ ] **Step 3: Run the existing footer render tests**

Run: `node --test test/footer.test.js`

Expected: all 7 tests pass.

- [ ] **Step 4: Verify the actual routes**

With `db_hiqma_staging` configured, check `/profil.html` and `/profil` return the shared footer; check one static asset and the admin dashboard route still respond. Do not modify the database.

- [ ] **Step 5: Review the change**

Run `git diff --check` and inspect `git status --short`. Confirm only the intended routing change is included and `public/profil.html`, `.github/`, and `agents.md` were not deleted or staged.
