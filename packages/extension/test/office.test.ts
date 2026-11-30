import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { presentationText, spreadsheetText } from '../src/sidepanel/office';

const rels = (entries: Array<[string, string]>) =>
    `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${entries
        .map(([id, target]) => `<Relationship Id="${id}" Type="x" Target="${target}"/>`).join('')}</Relationships>`;

async function workbook(): Promise<ArrayBuffer> {
    const zip = new JSZip();
    zip.file('xl/workbook.xml', `<workbook xmlns:r="r"><sheets>
        <sheet name="Klas 3B" sheetId="1" r:id="rId1"/><sheet name="Leeg" sheetId="2" r:id="rId2"/></sheets></workbook>`);
    zip.file('xl/_rels/workbook.xml.rels', rels([['rId1', 'worksheets/sheet1.xml'], ['rId2', '/xl/worksheets/sheet2.xml']]));
    zip.file('xl/sharedStrings.xml', `<sst><si><t>Naam</t></si><si><t>Cijfer</t></si><si><r><t>Anna </t></r><r><t>de Vries</t></r></si>
        <si><t>Bram, &amp; co</t></si><si><t>Toets</t></si></sst>`);
    zip.file('xl/styles.xml', `<styleSheet><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts>
        <cellXfs count="3"><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="2"/></cellXfs></styleSheet>`);
    zip.file('xl/worksheets/sheet1.xml', `<worksheet><sheetData>
        <row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="D1" t="s"><v>4</v></c></row>
        <row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2" s="2"><v>7.5</v></c><c r="D2" s="1"><v>46000</v></c></row>
        <row r="3"><c r="A3" t="s"><v>3</v></c><c r="B3"><v>8</v></c><c r="C3" t="b"><v>1</v></c></row>
        <row r="5"><c r="A5" t="inlineStr"><is><t>Gemiddeld</t></is></c><c r="B5"><f>AVERAGE(B2:B3)</f><v>7.75</v></c></row>
        <row r="6"><c r="A6" s="0"/></row>
    </sheetData></worksheet>`);
    zip.file('xl/worksheets/sheet2.xml', '<worksheet><sheetData/></worksheet>');
    return zip.generateAsync({ type: 'arraybuffer' });
}

describe('office documents', () => {
    it('reads each sheet of a workbook as CSV, with dates and quoting', async () => {
        expect(await spreadsheetText(await workbook())).toBe([
            '## Klas 3B',
            'Naam,Cijfer,,Toets',
            'Anna de Vries,7.5,,2025-12-09',
            '"Bram, & co",8,TRUE',
            '',
            'Gemiddeld,7.75'
        ].join('\n'));
    });

    it('reads slide text and notes in slide order', async () => {
        const zip = new JSZip();
        zip.file('ppt/presentation.xml', '<p:presentation xmlns:r="r"><p:sldIdLst><p:sldId id="257" r:id="rId3"/><p:sldId id="256" r:id="rId2"/></p:sldIdLst></p:presentation>');
        zip.file('ppt/_rels/presentation.xml.rels', rels([['rId2', 'slides/slide1.xml'], ['rId3', 'slides/slide2.xml']]));
        zip.file('ppt/slides/slide1.xml', '<p:sld><p:sp><a:p><a:r><a:t>Tweede</a:t></a:r></a:p></p:sp></p:sld>');
        zip.file('ppt/slides/slide2.xml', '<p:sld><p:sp><a:p><a:pPr/><a:r><a:t>Eerste </a:t></a:r><a:r><a:t>dia</a:t></a:r></a:p><a:p/></p:sp></p:sld>');
        zip.file('ppt/slides/_rels/slide2.xml.rels', rels([['rId1', '../notesSlides/notesSlide1.xml']]));
        zip.file('ppt/notesSlides/notesSlide1.xml', '<p:notes><a:p><a:r><a:t>Spreek langzaam</a:t></a:r></a:p></p:notes>');
        expect(await presentationText(await zip.generateAsync({ type: 'arraybuffer' })))
            .toBe('## Slide 1\nEerste dia\nNotes:\nSpreek langzaam\n\n## Slide 2\nTweede');
    });
});
