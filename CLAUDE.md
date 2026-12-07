# Tláloc

Restaurant platform: landing site, QR menu, reservations, admin back office.
Next.js 16 App Router · React 19 · TypeScript · Prisma 7/PostgreSQL · next-intl (en, pt).

## Commands
- `npm run dev` — dev server
- `npm run lint`, `npm test`, `npm run build` — required before merge
- `npm test` — unit tests (Vitest, `tests/unit/<module>.test.ts`); `npm run test:changed` — only tests affected by uncommitted changes
- `npm run prisma:migrate` — create/apply migrations

## Layout
- `src/app/[locale]/**` public pages; `src/app/admin/**` back office; `src/app/api/**` routes
- `src/lib/*-store.ts` DB access; other `src/lib` modules hold business rules
- `src/components/` UI; `messages/{en,pt}.json` translations; `prisma/` schema + migrations

## Design
- Redesign is split: `001-public-site-redesign` (done), `002-admin-redesign` (done, pending owner
  device pass). The admin has a light and a dark theme (`--a-*` tokens in `src/app/admin/admin.css`,
  attribute `data-admin-theme` on `<html>`); there is no legacy admin look any more. Main actions use
  `--a-accent`; red (`--a-danger`) is for destructive confirms only. See `docs/design.md`.
- Shape rule: page content is square (2px on buttons/inputs); the glass layer (header, floating
  controls, sheets, modals, booking panel) is rounded. See `docs/design.md`.
- Use the `frontend-design` skill (`.claude/skills/frontend-design`) for UI work. Tokens live in `src/app/globals.css`; see constitution VII.
- After building or changing UI, audit it with `web-design-guidelines` (a11y/UX) and
  `vercel-react-best-practices` (React/Next.js performance).
- Copy conflict: `web-design-guidelines` asks for Title Case headings/buttons; our copy
  is sentence case and bilingual (en/pt). Follow the design spec for copy style and
  ignore that rule.

## Spec-driven development (Spec Kit)
- Principles: `.specify/memory/constitution.md` — read before planning or implementing.
- Workflow skills: `/speckit-specify`, `/speckit-clarify`, `/speckit-plan`, `/speckit-tasks`,
  `/speckit-analyze`, `/speckit-implement`, `/speckit-converge`.
- Feature artifacts live in `specs/<NNN-feature>/`. Don't write code for a feature
  without an approved spec and plan.
