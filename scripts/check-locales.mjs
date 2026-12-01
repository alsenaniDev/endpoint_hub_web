import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = join(process.cwd(), 'src', 'app');
const locales = ['en', 'ar'].map(language => ({
  language,
  values: JSON.parse(readFileSync(join(process.cwd(), 'src', 'assets', 'i18n', `${language}.json`), 'utf8'))
}));
const used = new Set();
const templateMatcher = /['"]([A-Za-z][A-Za-z0-9]*(?:\.[A-Za-z0-9]+)+)['"]\s*\|\s*t\b/g;
const serviceMatcher = /\.(?:t|translate)\(\s*['"]([A-Za-z][A-Za-z0-9]*(?:\.[A-Za-z0-9]+)+)['"]/g;

function visit(directory) {
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) visit(path);
    else if (/\.(?:ts|html)$/.test(entry)) {
      const source = readFileSync(path, 'utf8');
      for (const match of source.matchAll(templateMatcher)) used.add(match[1]);
      for (const match of source.matchAll(serviceMatcher)) used.add(match[1]);
    }
  }
}

visit(root);
const missing = locales.flatMap(({ language, values }) =>
  [...used].filter(key => !(key in values)).map(key => `${language}: ${key}`));
const mismatched = [...new Set([
  ...Object.keys(locales[0].values).filter(key => !(key in locales[1].values)).map(key => `ar missing: ${key}`),
  ...Object.keys(locales[1].values).filter(key => !(key in locales[0].values)).map(key => `en missing: ${key}`)
])];

if (missing.length || mismatched.length) {
  console.error('Localization validation failed.');
  for (const item of [...missing, ...mismatched]) console.error(`- ${item}`);
  process.exitCode = 1;
} else {
  console.log(`Localization validation passed (${used.size} referenced keys, ${Object.keys(locales[0].values).length} keys per locale).`);
}
