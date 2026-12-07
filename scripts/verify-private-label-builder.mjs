import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import Module from 'node:module';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(site, 'package.json'));
const { transformSync, buildSync } = require('esbuild');
const purePath = path.join(site, 'src/scripts/private-label-brief.ts');
const compiled = transformSync(fs.readFileSync(purePath, 'utf8'), { loader: 'ts', format: 'cjs', target: 'es2022' }).code;
const mod = new Module(purePath);
mod._compile(compiled, purePath);
const { buildSummary, validClock, OPTIONS, TEXT_LIMITS, BRIEF_LIMIT, DRAFT_TTL, BRIEF_KEY, DRAFT_KEY, SOURCE_PATH, CONTACT_PATH } = mod.exports;

// Real boundary: every allowed free-text field at its maximum, longest enum
// labels, and maximum legal numeric text must survive the entire handoff.
const fields = Object.fromEntries(Object.entries(TEXT_LIMITS).map(([key, limit]) => [key, 'Я'.repeat(limit)]));
for (const [key, choices] of Object.entries(OPTIONS)) fields[key] = Object.keys(choices).sort((a, b) => choices[b].length - choices[a].length)[0];
for (const key of ['quantity', 'budget', 'packWeight']) fields[key] = '9'.repeat(18);
const maximum = buildSummary(fields);
assert.ok(maximum.length <= BRIEF_LIMIT, `All legal inputs need ${maximum.length} characters, limit ${BRIEF_LIMIT}`);
for (const [key, limit] of Object.entries(TEXT_LIMITS)) assert.ok(maximum.includes('Я'.repeat(limit)), `${key} lost its full input`);
assert.ok(maximum.endsWith('Прошу уточнить условия для чая, фасовки и печати, а также стоимость платного образца и поставки.'), 'Last summary field/footer cannot be silently cut');
assert.ok(maximum.includes('Это ориентир, не цена поставщика.'), 'Buyer budget must not become a supplier quote');
const empty = buildSummary({});
assert.ok(empty.includes('Количество: пока не определено.'));
assert.ok(empty.includes('Бюджет покупателя: ориентир пока не задан.'));
assert.ok(!empty.includes('200 кг'));
const literal = buildSummary({ tea: '<script>tea</script>', destination: 'Москва & область' });
assert.ok(literal.includes('<script>tea</script>'), 'Summary stays literal text, not HTML rendering');
assert.ok(literal.includes('Москва & область'));
const now = Date.now();
const clock = { createdAt: new Date(now).toISOString(), expiresAt: new Date(now + DRAFT_TTL).toISOString() };
assert.ok(validClock(clock, now));
assert.ok(!validClock(clock, now + DRAFT_TTL));
assert.ok(!validClock({ ...clock, expiresAt: new Date(now + DRAFT_TTL + 1).toISOString() }, now));
assert.ok(!validClock({ ...clock, createdAt: new Date(now + 1).toISOString() }, now));
assert.ok(!validClock({ createdAt: 'bad', expiresAt: 'bad' }, now));
assert.equal(BRIEF_LIMIT, 1800);
assert.equal(BRIEF_KEY, 'puerhdirect.privateLabelBrief.v1');
assert.equal(DRAFT_KEY, 'puerhdirect.privateLabelDraft.v1');
assert.equal(SOURCE_PATH, '/private-label/');
assert.equal(CONTACT_PATH, '/contact/?topic=private-label#inquiry-form');

// Compile the actual browser entry without running a browser or making requests.
const bundle = buildSync({ entryPoints: [path.join(site, 'src/scripts/private-label-builder.ts')], bundle: true, write: false, format: 'esm', platform: 'browser', target: 'es2022' });
assert.equal(bundle.outputFiles.length, 1);
const source = fs.readFileSync(path.join(site, 'src/scripts/private-label-builder.ts'), 'utf8');
assert.ok(!/\bfetch\s*\(|XMLHttpRequest|sendBeacon|\bym\s*\(|localStorage|innerHTML|insertAdjacentHTML/.test(source), 'Builder cannot send or inject private text');
assert.ok(source.includes('window.location.assign(CONTACT_PATH)'));
assert.ok(!source.includes('URLSearchParams'));
const component = fs.readFileSync(path.join(site, 'src/components/PrivateLabelBuilder.astro'), 'utf8');
assert.equal((component.match(/data-plb-step="[1-5]"/g) || []).length, 5);
assert.ok(component.includes('ym-disable-keys ym-hide-content'));
assert.ok(component.includes('maxlength="1800"'));
assert.ok(component.includes('<noscript>'));
assert.ok(!/<input[^>]+type="file"/.test(component));
assert.ok(!/<form\b/.test(component), 'Native Enter must never serialize buyer input to a URL');
console.log(JSON.stringify({ status: 'PASS', type: 'Pure summary, expiry, privacy and compile boundary checks; no Browser/network/form POST', maxLegalSummaryCharacters: maximum.length, limit: BRIEF_LIMIT, emptySummaryCharacters: empty.length, entryCompiled: true, ttlMinutes: DRAFT_TTL / 60000, keys: [BRIEF_KEY, DRAFT_KEY] }));
