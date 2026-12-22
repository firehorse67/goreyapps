// Writes sitemap.xml, llms.txt and the home page's structured data from the pages themselves, so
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

// Structured data. "<" is escaped so that no text can close the script element.
const PERSON = `${SITE}/#michael-gorey`;
const homeDescription = pages.find((p) => p.file === 'index.html').description;
const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': `${SITE}/#website`,
      url: `${SITE}/`,
      name: 'Gorey Apps',
      description: homeDescription,
      inLanguage: 'en-AU',
      publisher: { '@id': PERSON },
    },
    {
      '@type': 'Person',
      '@id': PERSON,
      name: 'Michael Gorey',
      url: `${SITE}/about`,
      image: `${SITE}/img/michael-gorey.webp`,
      sameAs: [
        'https://www.gorey.com.au/',
        'https://www.linkedin.com/in/michael-gorey/',
        'https://x.com/GoreyThings',
        'https://github.com/firehorse67',
      ],
    },
    {
      '@type': 'CollectionPage',
      '@id': `${SITE}/#webpage`,
      url: `${SITE}/`,
      name: plain(find(home, /<title>([^<]*)<\/title>/, 'the home page title')),
      description: homeDescription,
      inLanguage: 'en-AU',
      isPartOf: { '@id': `${SITE}/#website` },
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: apps.map((app, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          item: {
            '@type': 'WebApplication',
            '@id': `${app.url}#app`,
            url: app.url,
            name: app.name,
            description: app.description,
            image: app.image,
            author: { '@id': PERSON },
          },
        })),
      },
    },
  ],
};
const json = JSON.stringify(structuredData, null, 2).replace(/</g, '\\u003c');
const block = /(<script type="application\/ld\+json" id="structured-data">)[\s\S]*?(<\/script>)/;
find(home, block, 'the structured-data script in index.html');
write('index.html', home.replace(block, (_, open, close) => `${open}\n${json}\n    ${close}`));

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
    'Michael Gorey made these apps to meet his own needs and released them publicly for anyone to ' +
    'use. Each app has its own web address. The code is at https://github.com/firehorse67.\n\n' +
    `## Apps\n\n${apps.map(link).join('')}\n` +
    `## Pages\n\n${pages.filter((p) => p.file !== 'index.html').map(link).join('')}`,
);
