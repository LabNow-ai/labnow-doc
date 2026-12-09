# Website

This website is built using [Docusaurus](https://docusaurus.io/), a modern static website generator.

### Development Container

```bash
./tool/cicd/run-dev.sh up
./tool/cicd/run-dev.sh enter
npx pnpm i
npm run start
```

### Installation

```
$ (cd web && npx pnpm i)
```

### Local Development

```
$ (cd web && pnpm run start)
```

This command starts a local development server and opens up a browser window. Most changes are reflected live without having to restart the server.

Important for i18n:
- `docusaurus start` serves a single locale in dev mode.
- To run English dev: `pnpm run start:en`
- To run Chinese dev: `pnpm run start:zh-CN`
- To verify real multi-locale routes like `/zh-CN/` and `/zh-CN/docs/intro`, use: `pnpm run preview:i18n`

### Build

```
$ (cd web && pnpm run build)
```

This command generates static content into the `build` directory and can be served using any static contents hosting service.

### i18n content workflow (`en` + `zh-CN`)

This project uses Docusaurus i18n with:

- default locale: `en`
- secondary locale: `zh-CN`

When adding new content, keep both locales in sync:

- English docs: `../doc/contents/en/docusaurus-plugin-content-docs/current/...`
- Chinese docs: `../doc/contents/zh-CN/docusaurus-plugin-content-docs/current/...`
- English blog: `../doc/contents/en/docusaurus-plugin-content-blog/...`
- Chinese blog: `../doc/contents/zh-CN/docusaurus-plugin-content-blog/...`

Recommended practice:

- Create Chinese and English versions together for every new doc/blog post.
- Keep the same relative path/filename across locales to make maintenance easier.

### GitHub Wiki export

Wiki page files stay in the localized content tree and use language-prefixed filenames.
After adding, renaming, or moving content, migrate the source files in place:

```bash
(cd web && npx pnpm run wiki:migrate)
```

This updates Wiki links while preserving Docusaurus document IDs and routes. Then regenerate
`doc/_Sidebar.md`:

```bash
(cd web && npx pnpm run wiki:gen-sidebar)
```

Commit the renamed source files and sidebar in the `doc` wiki submodule. The deployment workflow checks that the sidebar is up to date.

### Documentation writing conventions

- Use short, task-focused headings and numbered steps for procedures.
- Keep official product spellings consistent across locales, such as TokenGrid. Use the exact menu and button labels shown in each locale, and bold them in instructions.
- State prerequisites and availability before the steps. Indicate when a feature is in preview, requires separate enablement, or is unavailable.

### Deployment

```bash
# Using SSH:
$ (cd web && USE_SSH=true npm run deploy)

# Not using SSH:
$ (cd web && GIT_USER=<Your GitHub username> npm run deploy)
```

If you are using GitHub pages for hosting, this command is a convenient way to build the website and push to the `gh-pages` branch.
