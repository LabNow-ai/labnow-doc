import {themes as prismThemes} from 'prism-react-renderer';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import type * as Preset from '@docusaurus/preset-classic';
import remarkWikiLinks from './remark-wiki-links.mjs';

const require = createRequire(`${process.cwd()}/docusaurus.config.ts`);
const searchThemeEntry = require.resolve('@docusaurus/theme-search-algolia');
const searchThemeRequire = createRequire(searchThemeEntry);
const docsPluginClientEntry = searchThemeRequire.resolve(
  '@docusaurus/plugin-content-docs/client',
);
const themeCommonEntry = searchThemeRequire.resolve('@docusaurus/theme-common');
const themeCommonInternalEntry = searchThemeRequire.resolve(
  '@docusaurus/theme-common/internal',
);
const mermaidRequire = createRequire(require.resolve('@docusaurus/theme-mermaid'));
const mermaidEntry = mermaidRequire.resolve('mermaid');
const d3Entry = createRequire(mermaidEntry).resolve('d3');
const d3TransitionEntry = createRequire(mermaidEntry).resolve('d3-transition');

type SidebarLocale = {
  id: string;
  htmlLang: string;
};

type SidebarSection = {
  id: string;
  sourcePath: string;
  routeBasePath: string;
};

type SidebarConfiguration = {
  siteUrl: string;
  locales: SidebarLocale[];
  sections: SidebarSection[];
};

const sidebarConfiguration = JSON.parse(
  readFileSync('./sidebar-sections.json', 'utf8'),
) as SidebarConfiguration;
const docsSection = sidebarConfiguration.sections.find(({id}) => id === 'docs');
const blogSection = sidebarConfiguration.sections.find(({id}) => id === 'blog');
const techSection = sidebarConfiguration.sections.find(({id}) => id === 'tech');
const localeFlagIndex = process.argv.indexOf('--locale');
const cliLocale =
  localeFlagIndex >= 0 ? process.argv[localeFlagIndex + 1] : undefined;
const currentLocale =
  process.env.DOCUSAURUS_CURRENT_LOCALE ?? cliLocale ?? 'en';

if (!docsSection || !blogSection || !techSection) {
  throw new Error('Sidebar configuration must define docs, blog, and tech sections.');
}

const github_org = 'LabNow-ai';
const github_repo = 'doc-labnow';
const github_dir = 'web';
const name_brand = 'LabNow';
const ga_tracking_id = 'G-BL1B7QW4VB';
const gtm_container_id = 'GTM-T9X96FS3';
const docsearch_app_id = process.env.DOCSEARCH_APP_ID;
const docsearch_api_key = process.env.DOCSEARCH_API_KEY;
const docsearch_index_name = process.env.DOCSEARCH_INDEX_NAME;

export default {
  title: 'LabNow.ai',
  url: sidebarConfiguration.siteUrl, // production url of the site

  favicon: 'img/logo.svg',
  tagline: 'A platform where people and AI Agents work together',

  // Set the /<baseUrl>/ pathname under which your site is served
  // For GitHub pages deployment, it is often '/<projectName>/'
  baseUrl: '/',

  // GitHub pages deployment config. If you aren't using GitHub pages, you don't need these.
  organizationName: `${github_org}`, // Usually your GitHub org/user name.
  projectName: `${github_repo}`, // Usually your repo name.

  onBrokenLinks: 'throw',

  // Even if you don't use internationalization, you can use this field to set useful metadata like html lang.
  i18n: {
    defaultLocale: 'en',
    locales: sidebarConfiguration.locales.map(({id}) => id),
    localeConfigs: Object.fromEntries(
      sidebarConfiguration.locales.map(({id, htmlLang}) => [
        id,
        {path: id, htmlLang, translate: true},
      ]),
    ),
  },
  markdown: {
    hooks: {
      onBrokenMarkdownLinks: "warn"
    },
    mermaid: true,
  },
  plugins: [
    function preserveI18nSymlinkPaths() {
      return {
        name: 'preserve-i18n-symlink-paths',
        configureWebpack(_config, isServer) {
          return {
            resolve: {
              symlinks: false,
              alias: {
                '@docusaurus/plugin-content-docs/client$':
                  docsPluginClientEntry,
                '@docusaurus/theme-common$': themeCommonEntry,
                '@docusaurus/theme-common/internal$':
                  themeCommonInternalEntry,
                ...(isServer
                  ? {
                      mermaid$: require.resolve('./src/mermaid-server-stub.js'),
                      'd3-transition$': require.resolve('./src/mermaid-server-stub.js'),
                    }
                  : {
                      d3$: d3Entry,
                      'd3-transition$': d3TransitionEntry,
                    }),
              },
            },
          };
        },
      };
    },
    [
      '@docusaurus/plugin-content-blog',
      {
        id: 'tech',
      path: `./i18n/${process.env.DOCUSAURUS_CURRENT_LOCALE ?? 'en'}/${techSection.sourcePath}`,
        routeBasePath: 'tech',
        beforeDefaultRemarkPlugins: [remarkWikiLinks],
        showReadingTime: true,
        blogSidebarCount: 'ALL',
        blogSidebarTitle: 'Tech Notes',
        editLocalizedFiles: true,
        editUrl: `https://github.com/${github_org}/${github_repo}/tree/main/${github_dir}/`,
      },
    ],
  ],
  clientModules: ['./src/d3-transition.js'],
  themes: ['@docusaurus/theme-mermaid'],
  presets: [
    [
      'classic',
      {
        docs: {
          path: `./i18n/${currentLocale}/${docsSection.sourcePath}`,
          exclude:
            currentLocale === 'zh-CN'
              ? ['**/en-*.{md,mdx}', '**/en-*/**']
              : undefined,
          routeBasePath: docsSection.routeBasePath,
          sidebarPath: './sidebars.ts',
          beforeDefaultRemarkPlugins: [remarkWikiLinks],
          editLocalizedFiles: true,
          // Please change this to your repo. Remove this to remove the "edit this page" links.
          editUrl: `https://github.com/${github_org}/${github_repo}/tree/main/${github_dir}/`,
        },
        blog: {
          path: `./i18n/${currentLocale}/${blogSection.sourcePath}`,
          routeBasePath: blogSection.routeBasePath,
          beforeDefaultRemarkPlugins: [remarkWikiLinks],
          showReadingTime: true,
          editLocalizedFiles: true,
          // Please change this to your repo. Remove this to remove the "edit this page" links.
          editUrl: `https://github.com/${github_org}/${github_repo}/tree/main/${github_dir}/`,
        },
        theme: {
          customCss: './src/css/custom.css',
        },
        gtag: {trackingID: ga_tracking_id, anonymizeIP: false,},
        googleTagManager: {containerId: gtm_container_id},
      } satisfies Preset.Options,
    ],
  ],

  themeConfig: {
    // Replace with your project's social card
    image: 'img/docusaurus-social-card.jpg',
    metadata: [
      {name: 'algolia-site-verification', content: 'A89E4EE560590E02'},
    ],
    navbar: {
      title: `${name_brand}`,
      logo: { alt: 'Logo', src: 'img/logo.svg', },
      items: [
        {type: 'docSidebar', label: 'Tutorial', position: 'left', sidebarId: 'tutorialSidebar',},
        {label: 'Blog', position: 'left',to: '/blog', },
        {label: 'Tech Notes', position: 'left', to: '/tech',},
        ...(docsearch_app_id && docsearch_api_key && docsearch_index_name
          ? [{type: 'search', position: 'right'} as const]
          : []),
        {type: 'localeDropdown', position: 'right',},
        {label: 'GitHub', position: 'right', href: `https://github.com/${github_org}/`,},
      ],
    },
    ...(docsearch_app_id && docsearch_api_key && docsearch_index_name
      ? {
          algolia: {
            appId: docsearch_app_id,
            apiKey: docsearch_api_key,
            indexName: docsearch_index_name,
            contextualSearch: true,
          },
        }
      : {}),
    footer: {
      style: 'dark',
      links: [
        {
          title: 'Docs',
          items: [
            { label: 'Tutorial', to: '/docs/intro', },
            { label: 'Blog', to: '/blog', },
            { label: 'Tech Notes', to: '/tech', },
            { label: 'Home', href: 'https://labnow.ai',},
          ],
        },
        {
          title: 'Community',
          items: [
            { label: 'Publish | Medium', href: 'https://medium.com/@labnow',},
            { label: 'Feed | X', href: 'https://x.com/LabNowAi',},
            { label: 'Forum | Discourse', href: 'https://labnow.discourse.group/',},
            { label: 'Chat | Discord', href: 'https://discord.gg/kHUzgQxgbJ',},
          ],
        },
        {
          title: 'More',
          items: [
            { label: 'GitHub', href: `https://github.com/${github_org}`, },
            { label: 'DockerHub Repos', href: `http://hub.docker.com/u/LabNow`, },
            { label: 'Quay.io Repos', href: `https://quay.io/organization/labnow`, },
          ],
        },
      ],
      copyright: `
<div class="footer-contact-email" aria-label="Contact email">
  <img src="/img/contact-labnow.svg" alt="LabNow contact email" loading="lazy" />
</div>
<div>Copyright © 2024-${new Date().getFullYear()} ${name_brand}.</div>
`,
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.dracula,
    },
    mermaid: {
      theme: {
        light: 'neutral',
        dark: 'dark',
      },
    },
  } satisfies Preset.ThemeConfig,
};
