import {readdirSync, readFileSync, realpathSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {visit} from 'unist-util-visit';
import {wikiSlugPart} from './wiki-slugs.mjs';

const webRoot = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(webRoot, '..');
const wikiContents = path.join(repositoryRoot, 'doc', 'contents');
const configuration = JSON.parse(
  readFileSync(path.join(webRoot, 'sidebar-sections.json'), 'utf8'),
);

function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) return {};
  return Object.fromEntries(
    match[1]
      .split(/\r?\n/)
      .map((line) => line.match(/^([A-Za-z0-9_-]+):\s*['"]?(.*?)['"]?\s*$/))
      .filter(Boolean)
      .map(([, key, value]) => [key, value]),
  );
}

function markdownFiles(directory) {
  return readdirSync(directory, {withFileTypes: true}).flatMap((entry) => {
    const filePath = path.join(directory, entry.name);
    if (entry.isDirectory()) return markdownFiles(filePath);
    return /\.(md|mdx)$/i.test(entry.name) ? [filePath] : [];
  });
}

function buildSlugMap() {
  const slugMap = new Map();
  for (const locale of configuration.locales) {
    for (const section of configuration.sections) {
      const directory = path.join(wikiContents, locale.id, section.sourcePath);
      for (const filePath of markdownFiles(directory)) {
        const relativePath = path.relative(directory, filePath).split(path.sep).join('/');
        const metadata = parseFrontmatter(readFileSync(filePath, 'utf8'));
        const pageId =
          (section.strategy === 'docs' && metadata.slug?.replace(/^\/+/, '')) ||
          (section.strategy === 'docs' && metadata.id) ||
          (section.strategy === 'blog' && metadata.slug) ||
          relativePath.replace(/\.(md|mdx)$/i, '').replace(/(^|\/)index$/i, '') ||
          'index';
        const slug = `${locale.id}-${wikiSlugPart(pageId)}`;
        slugMap.set(slug.toLowerCase(), realpathSync(filePath));
      }
    }
  }
  return slugMap;
}

const slugMap = buildSlugMap();

export default function remarkWikiLinks() {
  return (tree, file) => {
    const currentPath = realpathSync(file.path);
    const rewrite = (url) => {
      if (typeof url !== 'string') return url;
      const suffixIndex = url.search(/[?#]/);
      const pathname = suffixIndex === -1 ? url : url.slice(0, suffixIndex);
      const suffix = suffixIndex === -1 ? '' : url.slice(suffixIndex);
      const targetPath = slugMap.get(pathname.toLowerCase());
      if (!targetPath) return url;

      const relativePath = path
        .relative(path.dirname(currentPath), targetPath)
        .split(path.sep)
        .join('/');
      return `${relativePath.startsWith('.') ? relativePath : `./${relativePath}`}${suffix}`;
    };

    visit(tree, (node) => {
      if (node.type === 'link' || node.type === 'definition') {
        node.url = rewrite(node.url);
      } else if (
        (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') &&
        Array.isArray(node.attributes)
      ) {
        for (const attribute of node.attributes) {
          if (
            attribute.type === 'mdxJsxAttribute' &&
            attribute.name === 'href' &&
            typeof attribute.value === 'string'
          ) {
            attribute.value = rewrite(attribute.value);
          }
        }
      }
    });
  };
}
