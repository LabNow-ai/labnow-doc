import {
  closeSync,
  constants,
  existsSync,
  ftruncateSync,
  openSync,
  readFileSync,
  readdirSync,
  unlinkSync,
  writeFileSync,
  writeSync,
} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import remarkGfm from 'remark-gfm';
import remarkMdx from 'remark-mdx';
import remarkParse from 'remark-parse';
import remarkStringify from 'remark-stringify';
import {unified} from 'unified';
import {visit} from 'unist-util-visit';
import {wikiSlugPart} from '../wiki-slugs.mjs';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '../..');
const configuration = JSON.parse(
  readFileSync(path.join(repoRoot, 'web/sidebar-sections.json'), 'utf8'),
);
const configuredSections = new Set(
  configuration.sections.map(({pluginDirectory}) => pluginDirectory),
);
const wikiRoot = path.join(repoRoot, 'doc');
const contentsRoot = path.join(wikiRoot, 'contents');
const sidebarPath = path.join(wikiRoot, '_Sidebar.md');
const sidebarStart = '<!-- BEGIN AUTO-GENERATED SIDEBAR -->';
const sidebarEnd = '<!-- END AUTO-GENERATED SIDEBAR -->';
const pageMarker = '<!-- AUTO-GENERATED WIKI PAGE: ';
const args = process.argv.slice(2);
const checkOnly = args.length === 1 && args[0] === '--check';
const migrate = args.length === 1 && args[0] === '--migrate';
const markdownProcessor = unified()
  .use(remarkParse)
  .use(remarkMdx)
  .use(remarkGfm)
  .use(remarkStringify);

if (args.length > 0 && !checkOnly && !migrate) {
  throw new Error(`Unknown argument: ${args.join(' ')}`);
}

function humanize(value) {
  return value
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function parseScalar(value) {
  const trimmed = value.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return trimmed.slice(1, -1);
    }
  }
  if (trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replaceAll("''", "'");
  }
  return trimmed;
}

function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) {
    return {metadata: {}, body: content};
  }

  const metadata = Object.fromEntries(
    match[1]
      .split(/\r?\n/)
      .map((line) => line.match(/^([A-Za-z0-9_-]+):\s*(.*?)\s*$/))
      .filter(Boolean)
      .map(([, key, value]) => [key, parseScalar(value)]),
  );
  return {metadata, body: content.slice(match[0].length)};
}

function readPage(filePath, relativePath) {
  const {metadata, body} = parseFrontmatter(readFileSync(filePath, 'utf8'));
  const heading = body.match(/^#\s+(.+?)\s*#*\s*$/m)?.[1];
  const filename = path.basename(relativePath).replace(/\.(md|mdx)$/i, '');

  return {
    metadata,
    body,
    title: metadata.sidebar_label || metadata.title || heading || humanize(filename),
  };
}

function getMarkdownFiles(directoryPath, relativePath = '') {
  return readdirSync(directoryPath, {withFileTypes: true})
    .sort((left, right) => left.name.localeCompare(right.name))
    .flatMap((entry) => {
      const nextRelativePath = path.join(relativePath, entry.name);
      const nextPath = path.join(directoryPath, entry.name);

      if (entry.isDirectory()) {
        return getMarkdownFiles(nextPath, nextRelativePath);
      }

      return /\.(md|mdx)$/i.test(entry.name)
        ? [{filePath: nextPath, relativePath: nextRelativePath}]
        : [];
    });
}

function removeExtension(value) {
  return value.replace(/\.(md|mdx)$/i, '');
}

function getPageId(section, metadata, relativePath) {
  if (section.strategy === 'docs' && metadata.slug) {
    return String(metadata.slug).replace(/^\/+/, '');
  }
  if (section.strategy === 'docs' && metadata.id) {
    return String(metadata.id);
  }
  if (section.strategy === 'blog' && metadata.slug) {
    const slug = String(metadata.slug).replace(/^\/+/, '');
    const year = String(metadata.date || '').match(/^\d{4}/)?.[0];
    return year && !slug.startsWith(`${year}-`) ? `${year}-${slug}` : slug;
  }

  const pageId = removeExtension(relativePath).replace(/(^|\/)index$/i, '');
  return pageId || 'index';
}

function verifyDiscoveredSections(locale) {
  const localeRoot = path.join(contentsRoot, locale.id);
  if (!existsSync(localeRoot)) {
    throw new Error(`Missing locale directory: ${localeRoot}`);
  }

  const discovered = readdirSync(localeRoot, {withFileTypes: true})
    .filter((entry) => entry.isDirectory() && entry.name.startsWith('docusaurus-plugin-content-'))
    .map((entry) => entry.name);
  const unconfigured = discovered.filter((name) => !configuredSections.has(name));

  if (unconfigured.length > 0) {
    throw new Error(
      `Add sidebar section configuration for ${locale.id}: ${unconfigured.join(', ')}`,
    );
  }
}

function buildPageMap() {
  const pages = [];
  const usedSlugs = new Map();

  for (const locale of configuration.locales) {
    verifyDiscoveredSections(locale);

    for (const section of configuration.sections) {
      const directoryPath = path.join(contentsRoot, locale.id, section.sourcePath);
      if (!existsSync(directoryPath)) {
        continue;
      }

      for (const file of getMarkdownFiles(directoryPath)) {
        const page = readPage(file.filePath, file.relativePath);
        const pageId = getPageId(section, page.metadata, file.relativePath);
        const preferredSlug = `${locale.id}-${wikiSlugPart(pageId)}`;
        let slug = preferredSlug;

        if (usedSlugs.has(slug.toLowerCase())) {
          slug = `${locale.id}-${wikiSlugPart(`${section.id}/${file.relativePath}`)}`;
        }
        if (usedSlugs.has(slug.toLowerCase())) {
          throw new Error(
            `Wiki slug collision "${slug}" for ${file.filePath} and ${usedSlugs.get(slug.toLowerCase())}`,
          );
        }
        usedSlugs.set(slug.toLowerCase(), file.filePath);

        pages.push({
          locale,
          section,
          sourcePath: file.filePath,
          sourceRelativePath: path.relative(wikiRoot, file.filePath).split(path.sep).join('/'),
          relativePath: file.relativePath,
          pageId,
          slug,
          metadata: page.metadata,
          title: page.title,
          body: page.body,
        });
      }
    }
  }

  return {
    pages,
    bySource: new Map(pages.map((page) => [path.resolve(page.sourcePath), page])),
    bySlug: new Map(pages.map((page) => [page.slug.toLowerCase(), page])),
  };
}

function readCategory(directoryPath) {
  const filePath = path.join(directoryPath, '_category_.json');
  if (!existsSync(filePath)) {
    return {
      label: humanize(path.basename(directoryPath)),
      position: undefined,
    };
  }

  const metadata = JSON.parse(readFileSync(filePath, 'utf8'));
  return {
    label: metadata.label || humanize(path.basename(directoryPath)),
    position: Number.isFinite(metadata.position) ? metadata.position : undefined,
  };
}

function compareEntries(left, right) {
  const leftPosition = left.position ?? Number.POSITIVE_INFINITY;
  const rightPosition = right.position ?? Number.POSITIVE_INFINITY;
  return (
    leftPosition - rightPosition ||
    left.label.localeCompare(right.label, undefined, {numeric: true, sensitivity: 'base'})
  );
}

function docsTree(directoryPath, pageMap, relativePath = '') {
  const entries = [];

  for (const entry of readdirSync(directoryPath, {withFileTypes: true})) {
    if (entry.name.startsWith('.')) {
      continue;
    }

    const entryPath = path.join(directoryPath, entry.name);
    const nextRelativePath = path.join(relativePath, entry.name);

    if (entry.isDirectory()) {
      const children = docsTree(entryPath, pageMap, nextRelativePath);
      if (children.length === 0) {
        continue;
      }

      const category = readCategory(entryPath);
      entries.push({
        label: category.label,
        position: category.position,
        children,
      });
      continue;
    }

    if (!/\.(md|mdx)$/i.test(entry.name)) {
      continue;
    }

    const page = pageMap.bySource.get(path.resolve(entryPath));
    if (!page) {
      throw new Error(`No Wiki page mapping found for ${entryPath}`);
    }

    entries.push({
      label: page.title,
      position: Number.isFinite(Number(page.metadata?.sidebar_position))
        ? Number(page.metadata.sidebar_position)
        : undefined,
      href: page.slug,
    });
  }

  return entries.sort(compareEntries);
}

function getBlogDate(page, relativePath) {
  const value = page.metadata.date || relativePath;
  const fullDate = String(value).match(/(\d{4})-(\d{2})-(\d{2})/);
  if (fullDate) return `${fullDate[1]}-${fullDate[2]}-${fullDate[3]}`;
  const year = String(value).match(/\b(\d{4})\b/);
  return year ? `${year[1]}-01-01` : '';
}

function blogEntries(directoryPath, pageMap) {
  const posts = getMarkdownFiles(directoryPath).map(({filePath, relativePath}) => {
    const page = pageMap.bySource.get(path.resolve(filePath));
    if (!page) {
      throw new Error(`No Wiki page mapping found for ${filePath}`);
    }

    return {
      label: page.title,
      date: getBlogDate(page, relativePath),
      href: page.slug,
    };
  });

  posts.sort(
    (left, right) =>
      right.date.localeCompare(left.date) ||
      left.label.localeCompare(right.label, undefined, {sensitivity: 'base'}),
  );

  const years = new Map();
  for (const post of posts) {
    const year = post.date ? post.date.slice(0, 4) : 'Other';
    const group = years.get(year) || [];
    group.push({label: post.label, href: post.href});
    years.set(year, group);
  }

  return [...years.entries()]
    .sort(([left], [right]) => {
      if (left === 'Other') return 1;
      if (right === 'Other') return -1;
      return right.localeCompare(left);
    })
    .map(([label, children]) => ({label, children}));
}

function sectionEntries(section, directoryPath, pageMap) {
  if (section.strategy === 'docs' || section.strategy === 'tree') {
    return docsTree(directoryPath, pageMap);
  }
  if (section.strategy === 'blog') {
    return blogEntries(directoryPath, pageMap);
  }
  throw new Error(`Unknown sidebar generation strategy "${section.strategy}" for ${section.id}.`);
}

function escapeLabel(label) {
  return String(label).replaceAll('\\', '\\\\').replaceAll('[', '\\[').replaceAll(']', '\\]');
}

function renderEntries(entries, depth = 0) {
  return entries.flatMap((entry) => {
    const label = escapeLabel(entry.label);
    const item = entry.href ? `[${label}](${entry.href})` : label;
    return [
      `${'  '.repeat(depth)}- ${item}`,
      ...(entry.children ? renderEntries(entry.children, depth + 1) : []),
    ];
  });
}

function renderSidebar(pageMap) {
  const lines = [sidebarStart];

  for (const locale of configuration.locales) {
    lines.push('', `## ${locale.label}`);

    for (const section of configuration.sections) {
      const directoryPath = path.join(contentsRoot, locale.id, section.sourcePath);
      if (!existsSync(directoryPath)) {
        continue;
      }

      const entries = sectionEntries(section, directoryPath, pageMap);
      if (entries.length === 0) {
        continue;
      }

      lines.push('', `### ${section.labels[locale.id] || section.id}`, ...renderEntries(entries));
    }
  }

  lines.push('', sidebarEnd, '');
  return lines.join('\n');
}

function rewriteUrl(url, page, pageMap) {
  if (!url || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(url) || url.startsWith('/')) {
    return url;
  }

  const suffixIndex = url.search(/[?#]/);
  const pathname = suffixIndex === -1 ? url : url.slice(0, suffixIndex);
  const suffix = suffixIndex === -1 ? '' : url.slice(suffixIndex);
  const wikiTarget = pageMap.bySlug.get(pathname.toLowerCase());
  if (wikiTarget) {
    return `${wikiTarget.slug}${suffix}`;
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    throw new Error(`Invalid encoded link "${url}" in ${page.sourceRelativePath}`);
  }

  const targetPath = path.resolve(path.dirname(page.sourcePath), decodedPath);
  const targetPage = pageMap.bySource.get(targetPath);
  if (targetPage) {
    return `${targetPage.slug}${suffix}`;
  }
  if (/\.(md|mdx)$/i.test(decodedPath)) {
    throw new Error(`No Wiki page mapping for "${url}" in ${page.sourceRelativePath}`);
  }
  if (!existsSync(targetPath)) {
    throw new Error(`Missing local link target "${url}" in ${page.sourceRelativePath}`);
  }

  return url;
}

function transformMarkdownLinks(body, transformUrl) {
  const markerToken = 'DOCUSAURUS_TRUNCATE_MARKER_8A1C';
  const source = body.replace(/<!--\s*truncate\s*-->/g, `\n\n${markerToken}\n\n`);
  const tree = markdownProcessor.parse(source);
  visit(tree, (node) => {
    if (['link', 'image', 'definition'].includes(node.type)) {
      node.url = transformUrl(node.url);
      return;
    }
    if (node.type !== 'mdxJsxFlowElement' && node.type !== 'mdxJsxTextElement') {
      return;
    }

    for (const attribute of node.attributes || []) {
      if (
        attribute.type === 'mdxJsxAttribute' &&
        ['href', 'src'].includes(attribute.name) &&
        typeof attribute.value === 'string'
      ) {
        attribute.value = transformUrl(attribute.value);
      }
    }
  });

  return tree;
}

function rewriteMarkdownLinks(body, page, pageMap) {
  const tree = transformMarkdownLinks(body, (url) => rewriteUrl(url, page, pageMap));
  return String(markdownProcessor.stringify(tree))
    .replaceAll('DOCUSAURUS_TRUNCATE_MARKER_8A1C', '<!-- truncate -->')
    .trim();
}

function addStableDocMetadata(content, page) {
  if (!['docs', 'blog'].includes(page.section.strategy)) {
    return content;
  }

  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  const metadata = match?.[1] || '';
  const additions = [];
  if (page.section.strategy === 'docs') {
    const stableId = path.posix.basename(page.pageId);
    if (!/^id:\s*/m.test(metadata)) additions.push(`id: ${stableId}`);
    if (!/^slug:\s*/m.test(metadata)) additions.push(`slug: /${page.pageId}`);
  } else {
    if (!/^slug:\s*/m.test(metadata)) additions.push(`slug: ${page.pageId}`);
    if (!/^date:\s*/m.test(metadata)) {
      const date = page.relativePath.match(/(\d{4}-\d{2}-\d{2})/)?.[1];
      if (date) additions.push(`date: ${date}`);
    }
  }

  const currentId = metadata.match(/^id:\s*(.*?)\s*$/m)?.[1];
  const stableId = path.posix.basename(page.pageId);
  if (page.section.strategy === 'docs' && currentId && currentId !== stableId) {
    const updatedMetadata = metadata.replace(/^id:\s*.*$/m, `id: ${stableId}`);
    content = content.replace(match[1], updatedMetadata);
  }
  if (additions.length === 0) {
    return content;
  }
  if (match) {
    const insertAt = match.index + match[0].lastIndexOf('---');
    return `${content.slice(0, insertAt)}${additions.join('\n')}\n${content.slice(insertAt)}`;
  }
  return `---\n${additions.join('\n')}\n---\n\n${content}`;
}

function migrateSourcePages(pageMap) {
  const plans = pageMap.pages.map((page) => {
    const source = addStableDocMetadata(readFileSync(page.sourcePath, 'utf8'), page);
    const {body} = parseFrontmatter(source);
    return {
      page,
      targetPath: path.join(
        path.dirname(page.sourcePath),
        `${page.slug}${path.extname(page.sourcePath)}`,
      ),
      content: source,
      body,
    };
  });
  const targets = new Set();

  for (const {page, targetPath} of plans) {
    const normalized = path.resolve(targetPath).toLowerCase();
    if (targets.has(normalized)) {
      throw new Error(`Multiple source pages would be renamed to ${targetPath}`);
    }
    targets.add(normalized);
    if (targetPath !== page.sourcePath && existsSync(targetPath)) {
      throw new Error(`Refusing to overwrite existing source file ${targetPath}`);
    }
  }

  for (const plan of plans) {
    plan.content = `${plan.content.slice(0, plan.content.length - plan.body.length)}${rewriteMarkdownLinks(
      plan.body,
      plan.page,
      pageMap,
    )}\n`;
  }

  for (const {page, targetPath} of plans) {
    if (targetPath !== page.sourcePath) {
      writeFileSync(targetPath, readFileSync(page.sourcePath));
      unlinkSync(page.sourcePath);
    }
  }
  for (const {targetPath, content} of plans) {
    writeFileSync(targetPath, content);
  }

  return plans.length;
}

function generatedPageFiles() {
  return readdirSync(wikiRoot, {withFileTypes: true})
    .filter((entry) => entry.isFile() && /\.md$/i.test(entry.name))
    .map((entry) => path.join(wikiRoot, entry.name))
    .filter((filePath) => readFileSync(filePath, 'utf8').startsWith(pageMarker));
}

function sidebarContents(existing, generated) {
  const start = existing.indexOf(sidebarStart);
  const end = existing.indexOf(sidebarEnd);

  if (start === -1 && end === -1) {
    if (existing.trim()) {
      throw new Error(`${sidebarPath} exists without generated-region markers; refusing to overwrite.`);
    }
    return generated;
  }
  if (start === -1 || end === -1 || end < start) {
    throw new Error(`Invalid generated-region markers in ${sidebarPath}.`);
  }

  const endExclusive = end + sidebarEnd.length;
  return `${existing.slice(0, start)}${generated.trimEnd()}${existing.slice(endExclusive)}`;
}

function planOutputs(pageMap) {
  for (const page of pageMap.pages) {
    if (path.basename(page.sourcePath, path.extname(page.sourcePath)) !== page.slug) {
      throw new Error(
        `Wiki source filename must be "${page.slug}${path.extname(page.sourcePath)}": ${page.sourceRelativePath}. Run \`npm run wiki:migrate\`.`,
      );
    }
  }

  validateSourceLinks(pageMap);
  const stalePages = generatedPageFiles();
  const oldSidebar = existsSync(sidebarPath) ? readFileSync(sidebarPath, 'utf8') : '';
  const sidebar = sidebarContents(oldSidebar, renderSidebar(pageMap));

  return {stalePages, sidebar};
}

function validateSourceLinks(pageMap) {
  for (const page of pageMap.pages) {
    transformMarkdownLinks(page.body, (url) => {
      const rewritten = rewriteUrl(url, page, pageMap);
      if (rewritten !== url) {
        throw new Error(
          `Use Wiki slug "${rewritten}" instead of "${url}" in ${page.sourceRelativePath}`,
        );
      }
      return url;
    });
  }
}

function applyOutputs(outputs) {
  for (const filePath of outputs.stalePages) {
    unlinkSync(filePath);
  }
  const fd = openSync(
    sidebarPath,
    constants.O_RDWR | constants.O_CREAT | constants.O_NOFOLLOW,
    0o666,
  );
  try {
    if (readFileSync(fd, 'utf8') !== outputs.sidebar) {
      const content = Buffer.from(outputs.sidebar);
      let written = 0;
      while (written < content.length) {
        const count = writeSync(fd, content, written, content.length - written, written);
        if (count === 0) {
          throw new Error(`Failed to write Wiki sidebar: ${sidebarPath}`);
        }
        written += count;
      }
      ftruncateSync(fd, content.length);
    }
  } finally {
    closeSync(fd);
  }
}

function checkOutputs(outputs) {
  const stale = outputs.stalePages.map((filePath) => path.relative(wikiRoot, filePath));

  if (
    !existsSync(sidebarPath) ||
    readFileSync(sidebarPath, 'utf8') !== outputs.sidebar
  ) {
    stale.push('_Sidebar.md');
  }

  if (stale.length > 0) {
    console.error(`Wiki export is out of date: ${stale.join(', ')}`);
    console.error('Run `npm run wiki:gen-sidebar` from web/.');
    process.exitCode = 1;
  }
}

const pageMap = buildPageMap();
if (migrate) {
  const count = migrateSourcePages(pageMap);
  console.log(`Renamed ${count} source pages in place and updated Wiki links.`);
} else if (checkOnly) {
  const outputs = planOutputs(pageMap);
  checkOutputs(outputs);
} else {
  const outputs = planOutputs(pageMap);
  applyOutputs(outputs);
  console.log(`Generated _Sidebar.md and removed ${outputs.stalePages.length} exported page copies.`);
}
