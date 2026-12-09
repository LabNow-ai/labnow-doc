# Repository guidance

- The Docusaurus site lives in `web/`. Localized docs and blog sources live in the `doc/` Wiki submodule under `contents/{en,zh-CN}/`; `web/i18n` links to this content. Edit the source files, not exported copies.
- Keep English and Simplified Chinese content aligned where translations exist. Follow nearby frontmatter and naming conventions, preserve document IDs and routes, and use concise task-focused headings, numbered procedures, and exact localized UI labels.
- After adding, moving, or renaming Wiki-exported pages, run from the repository root:

  ```bash
  (cd web && npx pnpm run wiki:migrate)
  (cd web && npx pnpm run wiki:gen-sidebar)
  (cd web && npx pnpm run wiki:chk-sidebar)
  ```

  Do not hand-edit the generated region of `doc/_Sidebar.md`. Include Wiki submodule changes and its updated gitlink in the parent repository change.
- Install and run the site from `web/` with `npx pnpm install`, `npx pnpm run start` (or `start:en` / `start:zh-CN`), and `npx pnpm run build`.
- The GitHub Actions workflow in `.github/workflows/deploy-docusaurus.yml` checks the Wiki sidebar and builds the site; deployments to GitHub Pages run from `main`.
