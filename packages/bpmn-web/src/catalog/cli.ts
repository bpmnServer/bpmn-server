#!/usr/bin/env node
/*
 * The catalog's index (docs/design/catalog.md), from the command line:
 *   npx bpmn-web-catalog index [folder]           writes <folder>/catalog.index.json when what it says changed
 *   npx bpmn-web-catalog index [folder] --check   writes nothing; exit code 1 when the file is missing or out of date (CI)
 * The folder: the one given, else DEFINITIONS_PATH, else the current folder. Reads files only; no engine runs.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { updateCatalogIndex, CATALOG_INDEX_FILE } from './catalogIndex.js';

const USAGE = `usage: bpmn-web-catalog index [folder] [--check]

  Compiles a models folder into ${CATALOG_INDEX_FILE}: each model's title, description,
  category, keywords, BPMN features, parts, and each scenario's log (test-cases/).
  --check  writes nothing; exit code 1 when the index is missing or out of date.`;

export function main(argv: string[]): number {
    const [command, ...rest] = argv;
    if (command !== 'index') {
        (['--help', '-h', 'help'].includes(command) ? console.log : console.error)(USAGE);
        return ['--help', '-h', 'help'].includes(command) ? 0 : 2;
    }
    const check = rest.includes('--check');
    const folder = path.resolve(rest.find(a => !a.startsWith('--')) ?? process.env.DEFINITIONS_PATH ?? '.');
    if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) {
        console.error(`No such folder: ${folder}`);
        return 2;
    }
    const { changed, models, index } = updateCatalogIndex(folder, { check });
    const count = Object.keys(index.models).length;
    const which = models.length ? `: ${models.join(', ')}` : '';
    if (check) {
        if (!changed) { console.log(`${CATALOG_INDEX_FILE} is up to date (${count} models)`); return 0; }
        console.error(`${CATALOG_INDEX_FILE} is out of date${which}. Run: bpmn-web-catalog index ${rest.filter(a => a !== '--check').join(' ')}`.trim());
        return 1;
    }
    console.log(changed ? `${CATALOG_INDEX_FILE} written (${count} models)${which}` : `${CATALOG_INDEX_FILE} is up to date (${count} models)`);
    return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href)
    process.exitCode = main(process.argv.slice(2));
