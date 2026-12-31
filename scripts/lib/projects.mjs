// The Projects page body, and what the home page says about it. Stamped into
// projects/index.html by scripts/build.mjs.
//
// Everything comes from data/projects.json. Only projects with "show": true appear. With none,
// the row on the home page and the item in the bar are gone too (menuItems in data.mjs).

import { shownProjects } from './data.mjs';
import { attr, curly, joinWords, statusAfter, text } from './html.mjs';

/** The home page's row: how many projects show, their titles, and a status if any has one. */
export function projectsRow(data) {
  const projects = shownProjects(data);
  return {
    count: projects.length,
    detail: joinWords(projects.map((project) => curly(project.title))),
    // On the home page the tag sits beside "Projects", so it shows only while it is true of every project.
    status: projects.length && projects.every((project) => project.status === projects[0].status) ? projects[0].status : undefined,
  };
}

export function projectsLines(data) {
  const projects = shownProjects(data);
  return [
    '<!-- mke:projects -->',
    '<h1>Projects</h1>',
    ...(projects.length ? [
      '<p class="muted projects-lede">Work in progress.</p>',
      '<ul class="rows rows--ruled">',
      ...projects.flatMap(projectLines).map((line) => '    ' + line),
      '</ul>',
    ] : ['<p class="muted empty-state">Nothing here yet.</p>']),
    '<!-- /mke:projects -->',
  ];
}

function projectLines({ title, text: about, url, kind, status, essay, credit }) {
  return [
    '<li class="row">',
    `    <h2>${link(url, curly(title))}${statusAfter(status)}</h2>`,
    `    <p class="row-text">${text(curly(about))}</p>`,
    ...(essay ? [`    <p class="meta">Essay: ${link(essay.url, curly(essay.title))}, ${text(essay.outlet)}</p>`] : []),
    ...(credit ? [`    <p class="meta">${text(curly(credit))}</p>`] : []),
    '</li>',
  ];
}

function link(url, label) {
  return `<a href="${attr(url)}"${/^https:/.test(url) ? ' rel="noopener"' : ''}>${text(label)}</a>`;
}
