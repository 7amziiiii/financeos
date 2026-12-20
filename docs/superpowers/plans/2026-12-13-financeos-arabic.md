# FinanceOS Arabic Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add bilingual English/Arabic support across every user-facing FinanceOS surface and keep the result in a fork that can merge upstream changes.

**Architecture:** One typed message catalog with `en` and `ar-PS`, locale persistence in user preferences plus a cookie for signed-out routes, and document-level language/direction. Shared framework lands first; independent feature domains then translate messages without overlapping files.

**Tech Stack:** Next.js 16, NestJS 12, TypeScript, pnpm, PostgreSQL, GitHub fork.

**Spec:** `docs/superpowers/specs/2026-12-13-financeos-arabic-design.md`

## Global Constraints

- Preserve financial values, codes, and API contracts; translate presentation only.
- Do not alter user data, tax rules, exchange rates, or historical amounts.
- Preserve the existing ILS picker change on the Arabic branch.
- Use lower-cost subagents for independent translation groups; review central terminology and RTL behavior.
- Keep `main` aligned with `shimentosh/financeos`, with custom changes on `feature/arabic`.

## Review Focus

- Locale survives refresh, sign-out, and sign-in.
- English fallback exposes missing Arabic strings without broken keys.
- RTL leaves mixed numbers, email addresses, currency codes, and charts readable.
- Server and client render the same locale without hydration mismatch.
- New upstream changes can merge without losing the locale framework or ILS choice.

---

### Task 1: Fork and preserve work

**Files:** `packages/core/src/constants.ts`, this spec and plan; Git remotes.

- [x] Create `7amziiiii/financeos` fork; rename local upstream remote and set fork as origin.
- [x] Create `feature/arabic`, commit ILS plus approved docs there, push branch; keep local `main` fast-forwardable.
- [x] Verify remotes, branch, and clean worktree.

### Task 2: Locale framework

**Files:** `apps/web/src/lib/i18n*`, route layouts/providers, account preferences contracts/API, locale catalogs, formatters.

- [ ] Implement `en` and `ar-PS` catalog lookup with English fallback and variable interpolation.
- [ ] Persist user language, provide a visitor cookie and language switcher, set document `lang` and `dir` consistently.
- [ ] Add checks for missing keys and exercises for locale persistence, server/client rendering, and mixed-script formatting.
- [ ] Verify English remains functional and Arabic shell switches RTL.

### Task 3: Public, auth, onboarding

**Files:** `(public)` and `(auth)` routes, onboarding components, public/auth catalogs.

- [ ] Extract and translate visible text, validation, accessibility labels, and metadata.
- [ ] Verify sign-up, sign-in, onboarding, and public navigation in both locales.

### Task 4: Daily finance app

**Files:** app shell and accounts, transactions, planning, business, wealth, goals, AI Inbox, insights, settings components and catalogs.

- [ ] Divide non-overlapping feature groups among lower-cost subagents.
- [ ] Extract and translate all owned UI text, including empty states, forms, dialogs, feedback, and chart labels.
- [ ] Review Arabic financial glossary, RTL layout, and currency/date formatting; verify key flows in both locales.

### Task 5: Admin, billing, integrations

**Files:** admin, billing, integration routes/components and catalogs.

- [ ] Translate user-facing text and apply the shared locale framework to these routes.
- [ ] Verify permissions and action labels stay intelligible in both locales.

### Task 6: API messages, reports, desktop

**Files:** API email/notification/report templates, desktop shell text, shared catalogs/helpers as needed.

- [ ] Localize FinanceOS-owned output, using recipient locale where available and English fallback otherwise.
- [ ] Keep API machine codes and stored financial records unchanged; verify generated content and desktop entry.

### Task 7: Coverage and upstream sync

**Files:** locale catalogs, contributor guide, affected UI files.

- [ ] Audit visible English strings and missing keys across all user-facing surfaces.
- [ ] Run relevant typechecks, tests, builds, and browser checks for both locales.
- [ ] Fetch current upstream, merge into `feature/arabic`, verify ILS and locale support, and push the branch.
