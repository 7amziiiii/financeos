# Translation workflow

FinanceOS supports English (`en`) and Arabic for Palestine (`ar-PS`). User-facing copy belongs in the domain catalogs under `apps/web/src/lib/i18n/messages/{en,ar-PS}/`; the English file supplies canonical keys, and the Arabic file supplies the corresponding translation. The root catalog modules aggregate domain pairs. Use `useLocale().t(key, vars)` in client components and `getRequestLocale()` plus `translate(locale, key, vars)` in server components. Preserve placeholders such as `{count}` in both languages.

Use the [Arabic finance glossary](arabic-glossary.md) for consistent terminology. Keep currency codes, account identifiers, email addresses, URLs, product/provider names, and user-entered data as recorded. Check mixed Arabic/Latin strings for bidirectional readability. New visible text needs an English key and Arabic translation; missing Arabic keys fall back to English during development and must be resolved before release.

## Upstream updates

The local `origin` is `7amziiiii/financeos`; `upstream` is `shimentosh/financeos`. Keep `main` aligned with upstream and merge into `feature/arabic`:

```bash
git fetch upstream
git switch main
git merge --ff-only upstream/main
git push origin main
git switch feature/arabic
git merge main
git push origin feature/arabic
```

When an upstream change adds or changes copy, update both catalogs in the same feature branch. Resolve component conflicts and review both English and Arabic screens before pushing.
