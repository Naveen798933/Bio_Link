import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const origin = 'https://python-mama.vercel.app/';
const lessons = JSON.parse(readFileSync(join(process.cwd(), 'src/data/notes.json'), 'utf8'));

async function publicList(key) {
  const base = process.env.VITE_API_BASE_URL?.replace(/\/$/, '');
  if (!base) return [];
  const response = await fetch(base + '/api/' + key, {signal: AbortSignal.timeout(5500)});
  if (!response.ok) throw new Error('Public content unavailable');
  const data = await response.json();
  if (!Array.isArray(data[key])) throw new Error('Invalid public content');
  return data[key];
}

export default async function handler(_request, response) {
  let partial = false;
  const fallback = () => { partial = true; return []; };
  const [notes, jobs] = await Promise.all([
    publicList('notes').catch(fallback), publicList('opportunities').catch(fallback)
  ]);
  const paths = new Set(['', 'notes', 'quizzes', 'careers', 'about']);
  for (const n of [...lessons.filter(n => n.isPublic && n.pdfUrl), ...notes]) {
    if (n && n.status === 'published' && n.isPublic !== false &&
        Number.isInteger(n.day) && n.day >= 1 && n.day <= 100)
      paths.add('notes/day/' + n.day);
  }
  for (const j of jobs) {
    if (!j || j.status !== 'active' || !j.role || !j.companyId ||
        !j.applyUrl || typeof j.slug !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(j.slug)) continue;
    if (j.expiryDate) {
      const expiry = new Date(j.expiryDate);
      expiry.setUTCHours(23,59,59,999);
      if (!(expiry.getTime() >= Date.now())) continue;
    }
    paths.add('careers/job/' + j.slug);
  }
  response.setHeader('Content-Type','application/xml; charset=utf-8');
  response.setHeader('Cache-Control', partial ? 'no-store' : 'public, max-age=0, s-maxage=600, stale-while-revalidate=60');
  response.status(200).send('<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    Array.from(paths, path => '  <url><loc>' + origin + path + '</loc></url>').join('\n') +
    '\n</urlset>\n');
}
