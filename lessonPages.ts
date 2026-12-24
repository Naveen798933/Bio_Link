import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import type { Plugin } from 'vite';
import lessons from './src/data/notes.json';
const escape = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
export function lessonPages(): Plugin {
  return {
    name: 'lesson-pages',
    apply: 'build',
    closeBundle() {
      const template = readFileSync('dist/index.html', 'utf8');
      mkdirSync('dist/lessons', { recursive: true });
      const content = lessons
        .filter((n) => n.isPublic && n.status === 'published')
        .map((n) => {
          const title = escape(n.title);
          const path = '/notes/day/' + n.day;
          const url = 'https://python-mama.vercel.app' + path;
          const pageTitle = 'Day ' + n.day + ' · ' + title + ' | Python Mama';
          const description = escape(n.description);
          const body =
            '<p>' +
            escape(n.summary) +
            '</p><ul>' +
            n.keyTakeaways.map((x) => '<li>' + escape(x) + '</li>').join('') +
            '</ul>' +
            (n.codeSnippet
              ? '<pre>' +
                escape(n.codeSnippet.code) +
                '</pre><b>Output</b><pre>' +
                escape(n.codeSnippet.output) +
                '</pre>'
              : '') +
            ('studyNotes' in n && n.studyNotes
              ? '<p style="white-space:pre-wrap">' +
                escape(n.studyNotes) +
                '</p>'
              : '');
          const head =
            '<link data-static-seo rel="canonical" href="' +
            url +
            '"><meta data-static-seo property="og:url" content="' +
            url +
            '">';
          const page = template
            .replace(
              /<title>.*?<\/title>/,
              '<title>' + pageTitle + '</title>' + head,
            )
            .replace(
              /(<meta\s+(?:name|property)="(?:og:|twitter:)?description"\s+content=")[^"]*/g,
              (_, prefix) => prefix + description,
            )
            .replace(
              /(<meta\s+(?:name|property)="(?:og:|twitter:)title"\s+content=")[^"]*/g,
              (_, prefix) => prefix + pageTitle,
            )
            .replace(
              '<div id="root"></div>',
              () =>
                '<div id="root"><main style="margin:auto;max-width:680px;padding:24px;line-height:1.65;overflow-wrap:anywhere"><a href="/notes">Python Mama · All lessons</a><h1>Day ' +
                n.day +
                ' · ' +
                title +
                '</h1>' +
                body +
                '<a href="/quizzes/day/' +
                n.day +
                '">Practice quiz</a></main></div>',
            );
          writeFileSync('dist/lessons/' + n.day + '.html', page);
          return (
            '<details><summary>Day ' +
            n.day +
            ' · ' +
            title +
            '</summary>' +
            body +
            '<a href="' +
            path +
            '">Open online lesson →</a></details>'
          );
        })
        .join('');
      const reader =
        '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Python Mama · Offline reader</title><style>body{background:#080f20;color:#eef5ff;font:17px/1.6 system-ui;max-width:680px;margin:2rem auto;padding:0 18px}h1{color:#ffda58}details{padding:16px;background:#101c30;border-radius:14px;margin:12px 0}summary,a{color:#76e4d5;cursor:pointer;font-weight:bold}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#050914;padding:12px;border-radius:10px}</style><body data-offline-reader><a href="/notes">← Back to Python Mama</a><h1>Offline reader</h1><p>Open a lesson to review key points and examples. Reconnect for quizzes, PDFs and the editor.</p>' +
        content +
        '</body></html>';
      // Every /notes/day/1-100 URL is rewritten to /lessons/N.html (vercel.json).
      // Days without a published lesson get the plain SPA shell so they never 404.
      const built = new Set(
        lessons.filter((n) => n.isPublic && n.status === 'published').map((n) => n.day),
      );
      for (let day = 1; day <= 100; day++) {
        if (!built.has(day)) writeFileSync('dist/lessons/' + day + '.html', template);
      }
      writeFileSync('dist/offline.html', reader);
      writeFileSync(
        'dist/sw.js',
        readFileSync('public/sw.js', 'utf8').replace(
          '__VERSION__',
          createHash('sha256').update(reader).digest('hex').slice(0, 12),
        ),
      );
    },
  };
}
