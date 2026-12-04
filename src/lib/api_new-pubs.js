// src/lib/api_new-pubs.js
// "New Publications": published pubs from the last N publication years,
// ordered by when they were added to the pubs DB (date_created), newest first.

import { getPubTypeLabel } from './api_publications.js';

const DIRECTUS_URL = 'https://kgs.uky.edu/dpub';

// How many publication years count as "new" (2 = this year + last year).
export const NEW_PUBS_YEARS = 2;

// For the first GRACE_MONTHS of the year, reach back one extra year so the
// page isn't nearly empty in January (Jan–Jun 2027 shows 2025–2027; Jul on, 2026–2027).
export const GRACE_MONTHS = 6;

export function getMinYear(years = NEW_PUBS_YEARS, now = new Date()) {
  const extra = now.getMonth() < GRACE_MONTHS ? 1 : 0; // getMonth(): Jan = 0
  return now.getFullYear() - (years - 1) - extra;
}

const FIELDS = [
  'id',
  'status',
  'title',
  'cover',
  'publication_year',
  'series',
  'issue',
  'url_webpage',
  'url_download',
  'doi',
  'pages',
  'comments',
  'date_created',
  'author_id.authors_id.last_name',
  'author_id.authors_id.first_name',
  'author_id.authors_id.middle_name',
  'type.name',
  'source.sources_code',
];

/**
 * @param {Object}  [options]
 * @param {number}  [options.years=NEW_PUBS_YEARS] - publication years to include, counting this year
 * @param {number}  [options.limit=-1]             - max rows (-1 = all)
 * @returns {Promise<Array>}
 */
export async function fetchNewPublications({ years = NEW_PUBS_YEARS, limit = -1 } = {}) {
  const minYear = getMinYear(years);

  try {
    const params = new URLSearchParams({
      limit: String(limit === -1 ? -1 : limit + 10), // a little headroom for superseded pubs dropped below
      fields: FIELDS.join(','),
      sort: '-date_created,-id',
      filter: JSON.stringify({
        _and: [
          { status: { _eq: 'published' } },
          { publication_year: { _gte: minYear } },
        ],
      }),
    });

    const response = await fetch(`${DIRECTUS_URL}/items/publications?${params}`);
    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new Error(`${response.status}: ${body.slice(0, 300)}`);
    }

    const result = await response.json();
    const pubs = (result.data || []).filter(
      (p) => !(p.comments || '').toLowerCase().includes('superseded by')
    );

    return limit === -1 ? pubs : pubs.slice(0, limit);
  } catch (error) {
    console.error('Error fetching new publications:', error);
    return [];
  }
}

// ── Display helpers, shaped like the collection configs so PublicationCard can use them ──

export const newPubsConfig = {
  title: 'Recent Publications',
  description: 'Recent publications from the Kentucky Geological Survey, most recently added first.',
  icon: 'fa-star',
  activePage: 'newpubs',

  // Badge label = the pub type from the pubs DB
  categorizer: (pub) => getPubTypeLabel(pub),

  getCategoryColor: (category) => {
    const c = category.toLowerCase();
    if (c.includes('annual')) return 'blue';
    if (c.includes('fact')) return 'green';
    if (c.includes('map')) return 'cyan';
    if (c.includes('thesis') || c.includes('dissertation')) return 'purple';
    if (c.includes('data') || c.includes('digital')) return 'amber';
    if (c.includes('report') || c.includes('circular') || c.includes('bulletin')) return 'blue';
    return 'gray';
  },

  getCategoryIcon: (category) => {
    const c = category.toLowerCase();
    if (c.includes('annual')) return 'fa-newspaper';
    if (c.includes('external')) return 'fa-user-group';
    if (c.includes('fact')) return 'fa-info-circle';
    if (c.includes('map')) return 'fa-map';
    if (c.includes('thesis') || c.includes('dissertation')) return 'fa-graduation-cap';
    if (c.includes('data') || c.includes('digital')) return 'fa-database';
    if (c.includes('report') || c.includes('circular') || c.includes('bulletin')) return 'fa-file-lines';
    return 'fa-file-alt';
  },
};

export function getPublicationTypes(pubs) {
  return [...new Set(pubs.map(newPubsConfig.categorizer))].sort();
}

export function getPublicationYears(pubs) {
  return [...new Set(pubs.map((p) => p.publication_year).filter(Boolean))].sort((a, b) => b - a);
}

// Added within the last `days` days?
export function isRecentlyAdded(pub, days = 30) {
  if (!pub.date_created) return false;
  return Date.now() - new Date(pub.date_created).getTime() < days * 24 * 60 * 60 * 1000;
}

export function formatAddedDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}