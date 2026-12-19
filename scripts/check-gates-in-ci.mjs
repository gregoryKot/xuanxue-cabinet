#!/usr/bin/env node
// Каждый гейт из `npm run gates` обязан стоять шагом в CI. CI перечисляет
// гейты по одному, и новый легко добавить в package.json, а в workflow забыть:
// так `check-name-collisions.mjs` и `check-control-font-size.mjs` жили только
// локально, и 2026-12-18 в `main` уехали пары файлов, различающиеся одним
// регистром, — на macOS упали tsc и тесты, Linux-CI остался зелёным.
//
// Разбор — чистая функция без fs, тест гоняет её на строках.
import { readFileSync } from 'fs';
import { pathToFileURL } from 'url';

const SCRIPT_REF = /scripts\/([\w-]+\.mjs)/g;

/** Скрипты из строки `gates`, которых нет ни в одном workflow. */
export function findGatesMissingInCi(gatesCommand, workflowTexts) {
  const inCi = new Set(
    workflowTexts.flatMap((text) => [...text.matchAll(SCRIPT_REF)].map((m) => m[1])),
  );
  const local = [...gatesCommand.matchAll(SCRIPT_REF)].map((m) => m[1]);
  return [...new Set(local)].filter((name) => !inCi.has(name)).sort();
}

function main() {
  const pkg = JSON.parse(
    readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
  );
  const ci = readFileSync(
    new URL('../.github/workflows/ci.yml', import.meta.url),
    'utf8',
  );
  const missing = findGatesMissingInCi(pkg.scripts.gates ?? '', [ci]);
  if (missing.length > 0) {
    console.error('❌ гейты есть в `npm run gates`, но не запускаются в CI:');
    for (const name of missing) console.error(`   scripts/${name}`);
    console.error('Добавь шаг в .github/workflows/ci.yml (job `checks`).');
    process.exit(1);
  }
  console.log('✓ все гейты из `npm run gates` запускаются в CI');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
