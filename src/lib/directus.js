// src/lib/directus.js
import { createDirectus, rest, readItems } from '@directus/sdk';

const url = import.meta.env.DIRECTUS_URL;
console.log('[directus] URL =', url, '| token set:', !!import.meta.env.DIRECTUS_TOKEN);

export const directus = createDirectus(url).with(rest());

export async function safeRequest(label, query) {
  try {
    const data = await directus.request(query);
    console.log(`[directus] ${label}: ${Array.isArray(data) ? data.length + ' items' : 'ok'}`);
    return data;
  } catch (err) {
    console.error(`[directus] ${label} FAILED`);
    console.error('  status:', err?.response?.status);
    console.error('  errors:', JSON.stringify(err?.errors ?? err?.message ?? err, null, 2));
    return [];
  }
}