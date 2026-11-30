// Checks the store build (packages/extension/dist-store, from `npm run build:store`) and zips it into
// release/nova-ai-browser-extension.zip for the Chrome Web Store and Edge Add-ons. Fails on anything
// the stores would reject, so CI catches it before a release does.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'packages/extension/dist-store');
const out = join(root, 'release');
const zip = join(out, 'nova-ai-browser-extension.zip');

const problems = [];
const manifestPath = join(dist, 'manifest.json');
if (!existsSync(manifestPath)) {
    console.error(`Missing ${manifestPath}; run npm run build:store first.`);
    process.exit(1);
}
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const pkg = JSON.parse(readFileSync(join(root, 'packages/extension/package.json'), 'utf8'));

if (manifest.manifest_version !== 3) problems.push('manifest_version must be 3');
if ('key' in manifest) problems.push('manifest has a "key"; the store rejects it (build with --mode store)');
if (!/^\d+(\.\d+){0,3}$/.test(manifest.version) || manifest.version.split('.').some((part) => Number(part) > 65535)) {
    problems.push(`version "${manifest.version}" is not 1-4 dot-separated integers up to 65535`);
}
if (manifest.version !== pkg.version) problems.push(`manifest version ${manifest.version} differs from package.json ${pkg.version}`);
// Name and description come from _locales (__MSG_name__); check every language's text.
const message = (value, locale) => {
    const key = /^__MSG_(\w+)__$/.exec(value ?? '')?.[1];
    if (!key) return value;
    const file = join(dist, '_locales', locale, 'messages.json');
    return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8'))[key]?.message : undefined;
};
const locales = manifest.default_locale && existsSync(join(dist, '_locales'))
    ? readdirSync(join(dist, '_locales'))
    : [undefined];
if (manifest.default_locale && !locales.includes(manifest.default_locale)) problems.push(`_locales/${manifest.default_locale} is missing`);
for (const locale of locales) {
    const name = message(manifest.name, locale);
    const description = message(manifest.description, locale);
    const where = locale ? ` (${locale})` : '';
    if (!name || name.length > 75) problems.push(`name must be 1-75 characters${where}`);
    if (!description || description.length > 132) problems.push(`description must be 1-132 characters${where}`);
}
if (!manifest.icons?.['128']) problems.push('a 128px icon is required');

// Every file the manifest points at must be in the package.
const referenced = [
    ...Object.values(manifest.icons ?? {}),
    manifest.background?.service_worker,
    manifest.side_panel?.default_path,
    ...(manifest.content_scripts ?? []).flatMap((script) => [...(script.js ?? []), ...(script.css ?? [])])
].filter(Boolean);
for (const file of referenced) {
    if (!existsSync(join(dist, file))) problems.push(`manifest references missing file ${file}`);
}

if (problems.length) {
    console.error(`Chrome Web Store package check failed:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    process.exit(1);
}

rmSync(zip, { force: true });
mkdirSync(out, { recursive: true });
execFileSync('zip', ['-r', '-X', '-q', zip, '.', '-x', '*.map', '-x', '.*'], { cwd: dist, stdio: 'inherit' });
console.log(`Packaged Nova AI ${manifest.version} for the Chrome Web Store: ${zip} (${Math.round(statSync(zip).size / 1024)} KiB)`);
