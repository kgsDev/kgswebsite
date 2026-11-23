// src/middleware.js
// Runs on every page: at build time for prerendered pages, and per request
// for server-rendered ones. Masks email addresses in HTML (see
// src/lib/maskEmails.js). JSON, RSS, files, and API responses pass through.

import { defineMiddleware } from 'astro:middleware';
import { maskEmails } from './lib/maskEmails.js';

export const onRequest = defineMiddleware(async (context, next) => {
  const response = await next();

  const type = response.headers.get('content-type') || '';
  if (!type.includes('text/html')) return response;

  const html = await response.text();
  const masked = maskEmails(html);

  const headers = new Headers(response.headers);
  headers.delete('content-length'); // body length may have changed

  return new Response(masked, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
});
