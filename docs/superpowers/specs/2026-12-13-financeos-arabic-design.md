# FinanceOS Arabic Product Design

## Intent

Provide a usable Arabic interface across all of FinanceOS while keeping a personal GitHub fork easy to update from `shimentosh/financeos`.

## Goals

- Support English and Modern Standard Arabic (`ar-PS`) across all web routes: public site, sign-in and onboarding, the signed-in application, platform Admin, billing, settings, help and error pages.
- Localize user-facing emails, notifications, generated report narratives, and desktop-shell text where FinanceOS owns that text. Preserve user-entered data, third-party names, and protocol fields as recorded.
- Make Arabic screens right-to-left, including navigation, forms, dialogs, charts and mixed Arabic/Latin financial values. Preserve readable account numbers, emails and currency codes.
- Give each user a language choice in Preferences, persist it with existing user preferences, and remember it for sign-in. Let visitors switch language on public and authentication pages. English remains the default for accounts and visitors without a choice.
- Translate labels, help text, validation feedback, empty states and accessibility text. Format dates and numbers for `ar-PS`; currency values retain their actual ISO currency and ledger amounts.
- Keep upstream `main` clean in a fork under GitHub user `7amziiiii`, with localization on a feature branch. Preserve the existing uncommitted ILS picker change on that branch. Regularly merge upstream changes into the feature branch.
- Use lower-cost subagents on independent screen groups after the shared localization system is established. Review terminology and RTL behavior centrally.

## Non-goals

- Translation of user-entered data, model-generated AI output, external integration payloads, or developer-only logs and source comments.
- Changing accounting rules, exchange rates, or existing recorded amounts.
- Deploying or publishing the fork as part of translation work.

## Approaches

1. **Shared translation system and locale files (chosen):** Move app copy to English and Arabic catalogs, store user choice, and make shared layout respond to direction. More initial work, but translation lives in predictable files and upstream merges are manageable.
2. **Replace English strings inline:** Faster first screen, but loses English and creates conflicts in every upstream component edit.
3. **Browser translation:** No repository work, but financial terms, errors, and RTL layout are unreliable.

## Design

- Keep one canonical message key set, English source messages, and Arabic translations grouped by feature. Add development checks for missing or unused keys and a clear English fallback during incomplete phases.
- Use locale provider/helpers in the web app so server and client components render the same language. Persist preference in the existing user settings JSON through the account preferences API; use a locale cookie for signed-out visitors. Apply language and direction to the document across public, auth, app, and admin routes.
- Apply the same message catalog conventions to API-owned user-facing text such as email templates, notifications, and generated reports. Keep machine-readable API codes stable and localize their presentation at the appropriate boundary.
- Set language and direction for the app's document/layout; prefer CSS logical properties and direction-aware icons. Validate tables, charts, dialogs, date inputs, and mixed script content in both directions.
- Implement in slices: foundation and shared shell; public and auth/onboarding; money; planning; business; wealth/goals; settings and AI Inbox/insights; Admin and billing; API-owned notifications/emails/reports and desktop shell; final coverage and terminology review. Each slice can be reviewed independently and falls back to English until translated.
- Add a short contributor guide for new message keys and the upstream sync workflow. Use an Arabic finance glossary, reviewed before finalizing financial labels.
- GitHub: fork `shimentosh/financeos` to `7amziiiii/financeos`; set local `origin` to the fork and `upstream` to the source. Keep `main` fast-forwardable with `upstream/main`. Commit ILS and Arabic work on `feature/arabic`; push that branch to the fork. Merge current upstream into the branch regularly and resolve conflicts there.

## Acceptance

- A user can switch between English and Arabic, refresh and sign out/in without losing the choice.
- Every user-facing FinanceOS route and owned message displays Arabic with RTL layout, while amounts, account numbers, codes and dates stay understandable. English still works.
- Missing translations are detectable; final user-facing screens and messages have no visible untranslated UI copy except names, user data, third-party content, and model-generated content.
- The fork can fetch upstream and merge its current main branch into `feature/arabic`; the existing ILS choice remains available.

## Builder decisions

- Select the specific i18n library or lightweight mechanism that fits Next.js 16 server/client components.
- Divide translation files and agent assignments by feature without overlapping edits.
- Choose the exact review checks for Arabic terminology, RTL screenshots, and key coverage.
