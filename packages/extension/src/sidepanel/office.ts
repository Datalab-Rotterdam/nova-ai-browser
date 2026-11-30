// The text of Excel (.xlsx) and PowerPoint (.pptx) files, read on the device like PDF and Word.
// Both are zip files of XML; this reads only what the model needs (cell values, slide text), with
// plain string matching so it also runs without a DOM (the tests).
import JSZip from 'jszip';

const decode = (text: string) =>
    text
        // Excel writes control characters as _x000D_ and so on.
        .replace(/_x([0-9A-Fa-f]{4})_/g, (_, code: string) => String.fromCharCode(parseInt(code, 16)))
        .replace(/&(?:#x([0-9A-Fa-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/g, (_, hex?: string, decimal?: string, name?: string) =>
            hex ? String.fromCodePoint(parseInt(hex, 16))
                : decimal ? String.fromCodePoint(parseInt(decimal, 10))
                    : ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[name as 'amp']);

/** The value of an attribute of a start tag. */
const attribute = (tag: string, name: string) => {
    const match = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
    return match ? decode(match[1]) : undefined;
};

/** Every element `name` (with or without a namespace prefix): its start tag and its content. */
function* elements(xml: string, name: string): Generator<{ tag: string; body: string }> {
    const pattern = new RegExp(`<(?:\\w+:)?${name}(?=[\\s/>])[^>]*?(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${name}>)`, 'g');
    for (const match of xml.matchAll(pattern)) yield { tag: match[0].slice(0, match[0].indexOf('>') + 1), body: match[1] ?? '' };
}

/** The joined text of the `<t>` elements in a piece of XML (rich text runs, slide text). */
const texts = (xml: string, name = 't') => Array.from(elements(xml, name), (element) => decode(element.body)).join('');

async function file(zip: JSZip, path: string): Promise<string | undefined> {
    return zip.file(path)?.async('string');
}

/** Targets of a relationships file by id, as paths in the zip. */
function relationships(xml: string, folder: string): Map<string, string> {
    const targets = new Map<string, string>();
    for (const { tag } of elements(xml, 'Relationship')) {
        const id = attribute(tag, 'Id');
        const target = attribute(tag, 'Target');
        if (!id || !target) continue;
        targets.set(id, target.startsWith('/') ? target.slice(1) : normalize(`${folder}/${target}`));
    }
    return targets;
}

const normalize = (path: string) => {
    const parts: string[] = [];
    for (const part of path.split('/')) {
        if (part === '..') parts.pop();
        else if (part && part !== '.') parts.push(part);
    }
    return parts.join('/');
};

// --- Excel ---------------------------------------------------------------------------------

/** Built-in number formats that show a date or time. */
const DATE_FORMATS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);

/** Per cell style (`s`), whether it shows a date. */
function dateStyles(styles: string | undefined): boolean[] {
    if (!styles) return [];
    const custom = new Map<number, string>();
    for (const { tag } of elements(styles, 'numFmt')) {
        custom.set(Number(attribute(tag, 'numFmtId')), attribute(tag, 'formatCode') ?? '');
    }
    const cellXfs = /<(?:\w+:)?cellXfs[^>]*>([\s\S]*?)<\/(?:\w+:)?cellXfs>/.exec(styles)?.[1] ?? '';
    return Array.from(elements(cellXfs, 'xf'), ({ tag }) => {
        const id = Number(attribute(tag, 'numFmtId') ?? 0);
        if (DATE_FORMATS.has(id)) return true;
        // Without quoted text and [colours]: a date format has d, m, y, h or s in it.
        const code = custom.get(id)?.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '');
        return !!code && /[dmyhs]/i.test(code);
    });
}

/** An Excel date number (days since 1899-12-30) as an ISO date, with the time when it has one. */
function excelDate(serial: number): string {
    const date = new Date(Math.round((serial - 25569) * 86_400_000));
    if (Number.isNaN(date.getTime())) return String(serial);
    const iso = date.toISOString();
    return serial % 1 === 0 ? iso.slice(0, 10) : iso.slice(0, 16).replace('T', ' ');
}

/** The column number (0-based) of a cell reference such as "BC12". */
function column(reference: string | undefined): number | undefined {
    const letters = reference && /^[A-Z]+/.exec(reference)?.[0];
    if (!letters) return undefined;
    let number = 0;
    for (const letter of letters) number = number * 26 + letter.charCodeAt(0) - 64;
    return number - 1;
}

const csvCell = (value: string) => (/[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

function sheetRows(xml: string, shared: string[], dates: boolean[]): string[][] {
    const rows: string[][] = [];
    for (const row of elements(xml, 'row')) {
        const cells: string[] = [];
        for (const cell of elements(row.body, 'c')) {
            const type = attribute(cell.tag, 't') ?? 'n';
            const raw = /<(?:\w+:)?v>([\s\S]*?)<\/(?:\w+:)?v>/.exec(cell.body)?.[1];
            let value = '';
            if (type === 'inlineStr') value = texts(cell.body);
            else if (raw === undefined) value = '';
            else if (type === 's') value = shared[Number(raw)] ?? '';
            else if (type === 'b') value = raw === '1' ? 'TRUE' : 'FALSE';
            else if (type === 'n' && dates[Number(attribute(cell.tag, 's') ?? 0)] && raw.trim()) value = excelDate(Number(raw));
            else value = decode(raw);
            const at = column(attribute(cell.tag, 'r')) ?? cells.length;
            while (cells.length < at) cells.push('');
            cells[at] = value;
        }
        while (cells.length && !cells.at(-1)) cells.pop();
        const number = Number(attribute(row.tag, 'r'));
        // Keep empty rows between filled ones (they often separate tables), not more than one.
        if (Number.isInteger(number) && number > rows.length + 1 && rows.length && rows.at(-1)?.length) rows.push([]);
        if (cells.length || rows.at(-1)?.length) rows.push(cells);
    }
    while (rows.length && !rows.at(-1)?.length) rows.pop();
    return rows;
}

/** The sheets of an Excel workbook, each as CSV under its name. */
export async function spreadsheetText(data: ArrayBuffer): Promise<string> {
    const zip = await JSZip.loadAsync(data);
    const workbook = await file(zip, 'xl/workbook.xml');
    if (!workbook) throw new Error('Not an Excel workbook.');
    const targets = relationships((await file(zip, 'xl/_rels/workbook.xml.rels')) ?? '', 'xl');
    const sharedXml = (await file(zip, 'xl/sharedStrings.xml')) ?? '';
    const shared = Array.from(elements(sharedXml, 'si'), (item) =>
        // Phonetic hints (<rPh>) are not part of the text.
        texts(item.body.replace(/<(?:\w+:)?rPh[\s\S]*?<\/(?:\w+:)?rPh>/g, '')));
    const dates = dateStyles(await file(zip, 'xl/styles.xml'));

    const sheets: string[] = [];
    for (const { tag } of elements(workbook, 'sheet')) {
        const name = attribute(tag, 'name') ?? `Sheet ${sheets.length + 1}`;
        const path = targets.get(attribute(tag, 'r:id') ?? '');
        const xml = path && (await file(zip, path));
        if (!xml) continue;
        const rows = sheetRows(xml, shared, dates);
        if (!rows.length) continue;
        sheets.push(`## ${name}\n${rows.map((row) => row.map(csvCell).join(',')).join('\n')}`);
    }
    return sheets.join('\n\n');
}

// --- PowerPoint ----------------------------------------------------------------------------

/** The text of each slide (and its notes), in order. */
export async function presentationText(data: ArrayBuffer): Promise<string> {
    const zip = await JSZip.loadAsync(data);
    const presentation = await file(zip, 'ppt/presentation.xml');
    if (!presentation) throw new Error('Not a PowerPoint presentation.');
    const targets = relationships((await file(zip, 'ppt/_rels/presentation.xml.rels')) ?? '', 'ppt');
    const slides: string[] = [];
    for (const { tag } of elements(presentation, 'sldId')) {
        const path = targets.get(attribute(tag, 'r:id') ?? '');
        const xml = path && (await file(zip, path));
        if (!xml) continue;
        const text = paragraphs(xml);
        const folder = path.slice(0, path.lastIndexOf('/'));
        const slideRels = relationships((await file(zip, `${folder}/_rels/${path.slice(folder.length + 1)}.rels`)) ?? '', folder);
        const notesPath = [...slideRels.values()].find((target) => /notesSlide\d*\.xml$/.test(target));
        const notes = notesPath ? paragraphs((await file(zip, notesPath)) ?? '') : '';
        slides.push([`## Slide ${slides.length + 1}`, text, notes && `Notes:\n${notes}`].filter(Boolean).join('\n'));
    }
    return slides.join('\n\n');
}

/** The non-empty paragraphs (`<a:p>`) of a slide, one per line. */
const paragraphs = (xml: string) =>
    Array.from(elements(xml, 'p'), (paragraph) => texts(paragraph.body).trim()).filter(Boolean).join('\n');
