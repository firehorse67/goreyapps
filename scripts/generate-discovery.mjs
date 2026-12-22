// Writes sitemap.xml, llms.txt and each page's structured data from the pages themselves, so
// a new app or blog post only has to be added to the HTML. Wrangler runs this before each deploy
// (`build` in wrangler.jsonc). To run it by hand: node scripts/generate-discovery.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SITE = 'https://goreyapps.com';
const read = (file) => (existsSync(ROOT + file) ? readFileSync(ROOT + file, 'utf8') : '');

// Only writes real changes, so `wrangler dev` doesn't reload for nothing.
function write(file, text) {
  if (read(file) === text) return;
  writeFileSync(ROOT + file, text);
  console.log(`Updated ${file}`);
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };
const plain = (html) =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&(amp|lt|gt|quot|#39);/g, (_, name) => ENTITIES[name])
    .replace(/\s+/g, ' ')
    .trim();
const escapeXml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');

// Stops the build with a clear message if a page no longer has something this script reads.
function find(html, pattern, what) {
  const match = html.match(pattern);
  if (!match) throw new Error(`generate-discovery: could not find ${what}`);
  return match[1];
}

// Pages: every HTML file with a canonical address, unless it is marked noindex.
const files = [
  'index.html',
  ...readdirSync(ROOT).filter((f) => f.endsWith('.html') && f !== 'index.html').sort(),
  ...readdirSync(ROOT + 'blog').filter((f) => f.endsWith('.html')).sort().map((f) => `blog/${f}`),
];
const pages = files
  .map((file) => ({ file, html: read(file) }))
  .filter(({ html }) => !/<meta\s+name="robots"\s+content="[^"]*noindex/.test(html))
  .map(({ file, html }) => ({
    file,
    html,
    url: find(html, /<link rel="canonical" href="([^"]+)"/, `the canonical link in ${file}`),
    title: plain(find(html, /<h1>([\s\S]*?)<\/h1>/, `the h1 in ${file}`)),
    description: plain(
      find(html, /<meta\s+name="description"\s+content="([^"]*)"/, `the description in ${file}`),
    ),
  }));

// Apps: the cards on the home page.
const home = read('index.html');
const apps = [...home.matchAll(/<a class="app" href="([^"]+)">([\s\S]*?)<\/a>/g)].map(
  ([, url, card]) => ({
    url,
    name: plain(
      find(card, /<h3>([\s\S]*?)<\/h3>/, `the name of ${url}`).replace(/<span class="tag">.*?<\/span>/, ''),
    ),
    description: plain(find(card, /<p>([\s\S]*?)<\/p>/, `the description of ${url}`)),
    image: SITE + find(card, /src="([^"]+)"/, `the screenshot of ${url}`),
  }),
);
if (!apps.length) throw new Error('generate-discovery: no apps found in index.html');

// Structured data. Every page describes the site and its author, then itself.
const PERSON = { '@id': `${SITE}/#michael-gorey` };
const WEBSITE = { '@id': `${SITE}/#website` };
const homePage = pages.find((p) => p.file === 'index.html');
const homeDescription = homePage.description;
const website = {
  '@type': 'WebSite',
  ...WEBSITE,
  url: `${SITE}/`,
  name: 'Gorey Apps',
  description: homeDescription,
  inLanguage: 'en-AU',
  publisher: PERSON,
};
const person = {
  '@type': 'Person',
  ...PERSON,
  name: 'Michael Gorey',
  url: `${SITE}/about`,
  image: `${SITE}/img/michael-gorey.webp`,
  sameAs: [
    'https://www.gorey.com.au/',
    'https://www.linkedin.com/in/michael-gorey/',
    'https://x.com/GoreyThings',
    'https://github.com/firehorse67',
  ],
};
const isPost = ({ file }) => file.startsWith('blog/') && file !== 'blog/index.html';
const postDetails = (page) => ({
  '@type': 'BlogPosting',
  '@id': `${page.url}#post`,
  url: page.url,
  headline: page.title,
  description: page.description,
  datePublished: find(page.html, /<time datetime="([^"]+)"/, `the date in ${page.file}`),
  image: find(page.html, /<meta property="og:image" content="([^"]+)"/, `og:image in ${page.file}`),
  inLanguage: 'en-AU',
  author: PERSON,
  publisher: PERSON,
});
const appDetails = (app) => ({
  '@type': 'WebApplication',
  '@id': `${app.url}#app`,
  url: app.url,
  name: app.name,
  description: app.description,
  image: app.image,
  author: PERSON,
});

// What is particular to each kind of page. Any other page is a plain WebPage.
function pageDetails(page) {
  switch (page.file) {
    case 'index.html':
      return {
        '@type': 'CollectionPage',
        mainEntity: {
          '@type': 'ItemList',
          itemListElement: apps.map((app, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            item: appDetails(app),
          })),
        },
      };
    case 'about.html':
      return { '@type': 'AboutPage', mainEntity: PERSON };
    case 'contact.html':
      return { '@type': 'ContactPage' };
    case 'blog/index.html':
      return {
        '@type': 'CollectionPage',
        mainEntity: {
          '@type': 'Blog',
          '@id': `${page.url}#blog`,
          url: page.url,
          name: 'Gorey Apps Blog',
          author: PERSON,
          blogPost: pages.filter(isPost).map(postDetails),
        },
      };
    default:
      return isPost(page) ? { '@type': 'WebPage', mainEntity: postDetails(page) } : { '@type': 'WebPage' };
  }
}

const block = /(<script type="application\/ld\+json" id="structured-data">)[\s\S]*?(<\/script>)/;
for (const page of pages) {
  const data = {
    '@context': 'https://schema.org',
    '@graph': [
      website,
      person,
      {
        '@id': `${page.url}#webpage`,
        url: page.url,
        name: plain(find(page.html, /<title>([^<]*)<\/title>/, `the title in ${page.file}`)),
        description: page.description,
        inLanguage: 'en-AU',
        isPartOf: WEBSITE,
        ...pageDetails(page),
      },
    ],
  };
  // "<" is escaped so that no text can close the script element.
  const json = JSON.stringify(data, null, 2).replace(/</g, '\\u003c');
  find(page.html, block, `the structured-data script in ${page.file}`);
  write(page.file, page.html.replace(block, (_, open, close) => `${open}\n${json}\n    ${close}`));
}

// Sitemap. A date is the page's last commit, or today if it has uncommitted changes. Cloudflare
// may build from a copy without full history, where commit dates would be wrong, so there the
// dates already in sitemap.xml are kept. Apps have no date: this repository can't know when they
// last changed, and Google ignores dates it finds unreliable.
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
function hasFullHistory() {
  try {
    return git('rev-parse', '--is-shallow-repository') === 'false';
  } catch {
    return false;
  }
}
const fullHistory = hasFullHistory();
const oldSitemap = read('sitemap.xml');
function lastmod({ file, url }) {
  if (!fullHistory) {
    return oldSitemap.split('<url>').find((e) => e.includes(`<loc>${url}</loc>`))?.match(/<lastmod>(.*?)</)?.[1];
  }
  if (git('status', '--porcelain', '--', file)) {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Melbourne' });
  }
  return git('log', '-1', '--format=%cs', '--', file);
}
const entry = (url, date) =>
  `  <url>\n    <loc>${escapeXml(url)}</loc>\n${date ? `    <lastmod>${date}</lastmod>\n` : ''}  </url>\n`;
write(
  'sitemap.xml',
  '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    pages.map((page) => entry(page.url, lastmod(page))).join('') +
    apps.map((app) => entry(app.url)).join('') +
    '</urlset>\n',
);

// llms.txt: https://llmstxt.org
const link = ({ title, name, url, description }) => `- [${name ?? title}](${url}): ${description}\n`;
write(
  'llms.txt',
  `# Gorey Apps\n\n> ${homeDescription}\n\n` +
    'Michael Gorey made these apps for personal use and released them publicly for anyone to use. ' +
    'Each app has its own web address. The code is at https://github.com/firehorse67.\n\n' +
    `## Apps\n\n${apps.map(link).join('')}\n` +
    `## Pages\n\n${pages.filter((p) => p.file !== 'index.html').map(link).join('')}`,
);
