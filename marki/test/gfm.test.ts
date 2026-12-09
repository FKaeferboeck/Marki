import { describe, expect, test } from 'vitest'
import { MarkdownParser, MarkdownParserTraits } from '../src/markdown-parser';
import { MarkdownRendererInstance } from '../src/renderer/renderer';
import { MarkiDocument } from '../src/markdown-types';
import { extendGFM } from "../src/gfm/traits";
import { markdownRendererTraits_standard } from '../src/renderer/renderer-standard';

const clearify = (s: string) => s.replace(/\t/g, '[\\t]');

type Format = undefined | "left" | "right" | "center" | "header" | "bb1" | "bb2";
const formats: Record<string, Format> = { H: 'header',  r: 'right',  l: 'left',  c: 'center',  '-': "bb1",  '=': "bb2" };
function tableTest(s: string) {
    let format: Format[] = [],  vsep: number[] = [];
    const headerFlags: boolean[] = [];
    const eltName = (i: number, elt0: string) => (headerFlags[i] ? 'th' : elt0);
    const doRow = (row: string, elt0: string) => row.split(',').map((s, i) => {
        let styleClass: string[] = [],  c = '',  vsep_l = 0,  vsep_r = 0;
        if((c = s[0]) === '0' || c === '1' || c === '2') {
            vsep_l = +c;
            s = s.slice(1);
        }
        if((c = s[s.length - 1]) === '1' || c === '2') {
            vsep_r = +c;
            s = s.slice(0, s.length - 1);
        }
        const bb = s[0] === 'v' && formats[s[1]];
        if(bb === "bb1" || bb === "bb2") {
            s = s.slice(2);
            styleClass.push(bb);
        }
        if(Math.max(vsep[i + 1] || 0, vsep_r))
            styleClass.push(`br${Math.max(vsep[i + 1] || 0, vsep_r)}`);
        if(i === 0 && Math.max(vsep[0] || 0, vsep_l))
            styleClass.push(`bl${Math.max(vsep[0] || 0, vsep_l)}`);
        return `<${eltName(i, elt0)}${format[i]?` align="${format[i]}"`:''}${styleClass.length ? ` class="${styleClass.join(' ')}"` : ''}>${s}</${eltName(i, elt0)}>`;
    }).join('\n');

    return s.replace(/T{.*?}/gs, table => {
        const rows = table.slice(2, table.length - 1).split(';')
            .filter(row => {
                let i = 0;
                if(row.startsWith('A:')) {
                    format = row.slice(2).split('').map(c => formats[c]).filter(f => {
                        if(f === "header") {
                            headerFlags[i] = true;
                            return false;
                        }
                        headerFlags[i++] ||= false;
                        return true;
                    });
                    return false;
                }
                if(row.startsWith('B:')) {
                    vsep = row.slice(2).split('').map(c => +c);
                    return false;
                }
                return true;
            })        
            .map(row => (row.startsWith('H:') ? { header: true,   txt: `<tr>\n${doRow(row.slice(2), 'th')}\n</tr>` }
                                              : { header: false,  txt: `<tr>\n${doRow(row, 'td')}\n</tr>` }));
        let h: boolean | undefined;
        const arr: string[] = [ '<table>' ];
        for(const row of rows) {
            if(row.header !== h) {
                if(h !== undefined)
                    arr.push(h ? '</thead>' : '</tbody>');
                arr.push(row.header ? '<thead>' : '<tbody>');
                h = row.header;
            }
            arr.push(row.txt);
        }
        if(h !== undefined)
            arr.push(h ? '</thead>' : '</tbody>');
        arr.push('</table>');
        return arr.join('\n');
    });
}


export function makeTestExecutor(test_MDPT: MarkdownParserTraits) {
    const parser   = new MarkdownParser(test_MDPT);
    const renderer = new MarkdownRendererInstance(parser);
    return function doTest(idx: number | string, input: string, myParserResult: string | string[]) {
        test('' + idx, async () => {
            const doc: MarkiDocument = {
                URL: `Marki-UnitTest-${idx}.sdsmd`,
                title: undefined,
                input,
                LLs: [],
                blocks: [],
                localCtx: { }
            }

            await parser.processDocument(doc);
            const my_result_custom = clearify(renderer.renderAsString(doc.blocks));
            if(typeof myParserResult !== "string")
                myParserResult = myParserResult.join('\n') + '\n';
            const expected_result = tableTest(myParserResult);

            expect(my_result_custom).toEqual(expected_result);
        });
    };
}


/**********************************************************************************************************************/

const MDPT_GFM = new MarkdownParserTraits();
extendGFM(MDPT_GFM, markdownRendererTraits_standard);

const doTest = makeTestExecutor(MDPT_GFM);


describe('GFM table', () => {
    // Just a simple table
    doTest( 1, '|H1a|H1b\n|-|-|\n|B1a|B1b|\n|B2a|B2b|',
               'T{H:H1a,H1b;B1a,B1b;B2a,B2b}\n');
    
    // Table cells (header and body) can be empty. Columns in the delimiter row cannot.
    doTest( 2, '||H1b\n|-|-|\n|B1a||\n|  |B2b|\n\n|H1a|H1b|\n|--||\n|B1a|B1b|',
               'T{H:,H1b;B1a,;,B2b}\n<p>|H1a|H1b|\n|--||\n|B1a|B1b|</p>\n');
    
    // There is regular inline processing in table cells; | can occur through backslash escaping
    doTest( 3, '|H1a|H1 *italic* b\n|-|-|\n|B1a|B\\|1\\\\\\|b\\\\|\n|B2a|B2b|',
               'T{H:H1a,H1 <em>italic</em> b;B1a,B|1\\|b\\;B2a,B2b}\n');
    
    // Pipes must be escaped even in preformatted content because column splitting is done before inline parsing
    doTest( 4, '`Q\\|Q`\n\n|H1a|H1b\n|-|-|\n|`B1a|a`|B1b|\n|`B2\\|a`|B2b|',
               '<p><code>Q\\|Q</code></p>\nT{H:H1a,H1b;`B1a,a`;<code>B2|a</code>,B2b}\n');
    
    // GFM tables do not allow multiple header lines
    doTest( 5, '|h1a|\n|h2a|\n|-|\n|b1a|',
               '<p>|h1a|</p>\nT{H:h2a;b1a}\n');

    // GFM tables do not allow multi-line rows
    doTest( 6, '|H1a|H1b\n|-|-\n|b1a|\\\n|b2a|',
               'T{H:H1a,H1b;b1a,\\;b2a,}\n');

    // A GFM table can interrupt a paragraph
    doTest( 7, 'P\nH1a\n|-|\n|B1a|',
               '<p>P</p>\nT{H:H1a;B1a}\n');

    // .. but not other soft-continued block content
    doTest( 8, '* L1\nL2\nH1\n|-|\n|B1|',
               '<ul>\n<li>L1\nL2\nH1\n|-|\n|B1|</li>\n</ul>\n');

    // Leading and trailing |s can be ommitted from the delimiter line, but if ther is only one column, interpretation as a SETEXT header will take precedence.
    doTest( 9, '|H1|\n----\n|B1|',
               '<h2>|H1|</h2>\n<p>|B1|</p>\n');

    // There can be space surrounding cell content, including in the delimiter row
    doTest(10, '| H1a |\n|  ----  |  \n| B1a |',
               'T{H:H1a;B1a}\n');
    
    // Differences in surrounding |s are fine though.
    doTest(11, ' |H1a|H1b|H1c|  \n--|--|--\n|B1a|B1b|B1c|',
               'T{H:H1a,H1b,H1c;B1a,B1b,B1c}\n');
    
    // Headerless tables do not exist in CFM.
    doTest(12, '--|--|--\n|B1a|B1b|B1c|',
               '<p>--|--|--\n|B1a|B1b|B1c|</p>\n');

    // Tables without body are allowed.
    doTest(13, '|H1a|H1b|H1c|\n--|--|--',
               'T{H:H1a,H1b,H1c}\n');
    
    // Deviating numbers of columns in body rows are trimmed away or padded with empty cells, respectively.
    doTest(14, '|H1a|H1b|\n--|--\n |B1a|B1b|B1c|\n B2a',
               'T{H:H1a,H1b;B1a,B1b;B2a,}\n');

    // horizontal cell alignment
    doTest(15, '|H1a|H1b|H1c|\n-:|:-|:-:\n|B1a|B1b|B1c|',
               'T{A:rlc;H:H1a,H1b,H1c;B1a,B1b,B1c}\n');
    
    // hard block starts end a table
    doTest(16, '|H1a|H1b|\n|-|-|\n|B1a|B1b|\n> Quote',
               'T{H:H1a,H1b;B1a,B1b}\n<blockquote>\n<p>Quote</p>\n</blockquote>\n');
    
    // comment blocks end a table
    doTest(17, '|H1a|H1b\n|-|-|\n|B1a|B1b|\n<!-- a comment -->\n|B2a|B2b|',
             [ 'T{H:H1a,H1b;B1a,B1b}', '<!-- a comment -->', '<p>|B2a|B2b|</p>' ]);
});


describe('GFM task list item', () => {
    doTest(279, '- [ ] foo\n- [x] bar',
                '<ul>\n<li><input disabled="" type="checkbox"> foo</li>\n<li><input checked="" disabled="" type="checkbox"> bar</li>\n</ul>\n');

    /* Behind the checkbox marker there has to be whitespace AND some paragraph content.
     * The whitespace is swallowed by the task list item (i.e. it won't cause the following content to be an indented code block)
     * and is passed through as-is.
     */
    doTest(279.1, '- [ ] \n- [ ]foo\n- [x]\t  bar',
                  '<ul>\n<li>[ ] </li>\n<li>[ ]foo</li>\n<li><input checked="" disabled="" type="checkbox">[\\t]  bar</li>\n</ul>\n');

    doTest(280, '- [x] foo\n  - [ ] bar\n  - [x] baz\n- [ ] bim',
                '<ul>\n<li><input checked="" disabled="" type="checkbox"> foo\n' + 
                '<ul>\n<li><input disabled="" type="checkbox"> bar</li>\n<li><input checked="" disabled="" type="checkbox"> baz</li>\n' + 
                '</ul>\n</li>\n<li><input disabled="" type="checkbox"> bim</li>\n</ul>\n');
});


describe('GFM strikethrough', () => {
    doTest(491,   '~~Hi~~ Hello, ~there~ world!',
                  '<p><del>Hi</del> Hello, <del>there</del> world!</p>\n');
    doTest(491.1, '~~Outside, also ~~inside~~ nested~~', '<p><del>Outside, also <del>inside</del> nested</del></p>\n');
    doTest(491.2, '~~Outside, also ~~inside~~ ~~', '<p>~~Outside, also <del>inside</del> ~~</p>\n');
    doTest(491.3, '~~Outside, also ~~inside~~~', '<p>~~Outside, also ~~inside~~~</p>\n');
    doTest(492,   'This ~~has a\n\nnew paragraph~~.',
                  '<p>This ~~has a</p>\n<p>new paragraph~~.</p>\n');
    doTest(493,   'This will ~~~not~~~ strike.',
                  '<p>This will ~~~not~~~ strike.</p>\n');
    doTest(493.1, 'But \\~~~this\\~~~ will. But \\\\~~~not~~ this.',
                  '<p>But ~<del>this~</del> will. But \\~~~not~~ this.</p>\n');
});


describe('GFM autolink', () => {
    doTest(622, 'www.commonmark.org',
                '<p><a href="http://www.commonmark.org">www.commonmark.org</a></p>\n');
    doTest(623, 'Visit www.commonmark.org/help for more information.',
                '<p>Visit <a href="http://www.commonmark.org/help">www.commonmark.org/help</a> for more information.</p>\n');
    doTest(624, 'Visit www.commonmark.org.\n\nVisit www.commonmark.org/a.b.', [
                '<p>Visit <a href="http://www.commonmark.org">www.commonmark.org</a>.</p>',
                '<p>Visit <a href="http://www.commonmark.org/a.b">www.commonmark.org/a.b</a>.</p>' ]);
    doTest(625, 'www.google.com/search?q=Markup+(business)\n\nwww.google.com/search?q=Markup+(business)))\n\n(www.google.com/search?q=Markup+(business))\n\n(www.google.com/search?q=Markup+(business)', [
                '<p><a href="http://www.google.com/search?q=Markup+(business)">www.google.com/search?q=Markup+(business)</a></p>',
                '<p><a href="http://www.google.com/search?q=Markup+(business)">www.google.com/search?q=Markup+(business)</a>))</p>',
                '<p>(<a href="http://www.google.com/search?q=Markup+(business)">www.google.com/search?q=Markup+(business)</a>)</p>',
                '<p>(<a href="http://www.google.com/search?q=Markup+(business)">www.google.com/search?q=Markup+(business)</a></p>' ]);
    doTest(626, 'www.google.com/search?q=(business))+ok',
                '<p><a href="http://www.google.com/search?q=(business))+ok">www.google.com/search?q=(business))+ok</a></p>\n');
    doTest(627, 'www.google.com/search?q=commonmark&hl=en\n\nwww.google.com/search?q=commonmark&hl;', [
                '<p><a href="http://www.google.com/search?q=commonmark&amp;hl=en">www.google.com/search?q=commonmark&amp;hl=en</a></p>',
                '<p><a href="http://www.google.com/search?q=commonmark">www.google.com/search?q=commonmark</a>&amp;hl;</p>' ]);
    doTest(628, 'www.commonmark.org/he<lp',
                '<p><a href="http://www.commonmark.org/he">www.commonmark.org/he</a>&lt;lp</p>\n');
    doTest(629, 'http://commonmark.org\n\n(Visit https://encrypted.google.com/search?q=Markup+(business))', [
                '<p><a href="http://commonmark.org">http://commonmark.org</a></p>',
                '<p>(Visit <a href="https://encrypted.google.com/search?q=Markup+(business)">https://encrypted.google.com/search?q=Markup+(business)</a>)</p>' ]);
    doTest(630, 'foo@bar.baz',
                '<p><a href="mailto:foo@bar.baz">foo@bar.baz</a></p>\n');
    doTest(631, 'hello@mail+xyz.example isn\'t valid, but hello+xyz@mail.example is.',
                '<p>hello@mail+xyz.example isn\'t valid, but <a href="mailto:hello+xyz@mail.example">hello+xyz@mail.example</a> is.</p>\n');
    doTest(632, 'a.b-c_d@a.b\n\na.b-c_d@a.b.\n\na.b-c_d@a.b-\n\na.b-c_d@a.b_', [
                '<p><a href="mailto:a.b-c_d@a.b">a.b-c_d@a.b</a></p>',
                '<p><a href="mailto:a.b-c_d@a.b">a.b-c_d@a.b</a>.</p>',
                '<p>a.b-c_d@a.b-</p>',
                '<p>a.b-c_d@a.b_</p>' ]);
    doTest(633, 'mailto:foo@bar.baz\n\nmailto:a.b-c_d@a.b\n\nmailto:a.b-c_d@a.b.\n\nmailto:a.b-c_d@a.b/\n\nmailto:a.b-c_d@a.b-\n\nmailto:a.b-c_d@a.b_\n\nxmpp:foo@bar.baz\n\nxmpp:foo@bar.baz.', [
                '<p><a href="mailto:foo@bar.baz">mailto:foo@bar.baz</a></p>',
                '<p><a href="mailto:a.b-c_d@a.b">mailto:a.b-c_d@a.b</a></p>',
                '<p><a href="mailto:a.b-c_d@a.b">mailto:a.b-c_d@a.b</a>.</p>',
                '<p><a href="mailto:a.b-c_d@a.b">mailto:a.b-c_d@a.b</a>/</p>',
                '<p>mailto:a.b-c_d@a.b-</p>',
                '<p>mailto:a.b-c_d@a.b_</p>',
                '<p><a href="xmpp:foo@bar.baz">xmpp:foo@bar.baz</a></p>',
                '<p><a href="xmpp:foo@bar.baz">xmpp:foo@bar.baz</a>.</p>' ]);
    doTest(634, 'xmpp:foo@bar.baz/txt\n\nxmpp:foo@bar.baz/txt@bin\n\nxmpp:foo@bar.baz/txt@bin.com', [
                '<p><a href="xmpp:foo@bar.baz/txt">xmpp:foo@bar.baz/txt</a></p>',
                '<p><a href="xmpp:foo@bar.baz/txt@bin">xmpp:foo@bar.baz/txt@bin</a></p>',
                '<p><a href="xmpp:foo@bar.baz/txt@bin.com">xmpp:foo@bar.baz/txt@bin.com</a></p>' ]);
    doTest(635, 'xmpp:foo@bar.baz/txt/bin', '<p><a href="xmpp:foo@bar.baz/txt">xmpp:foo@bar.baz/txt</a>/bin</p>\n');
});


describe('GFM HTML filter', () => {
    doTest(657, '<strong> <title> <style> <em>\n\n<blockquote>\n  <xmp> is disallowed.  <XMP> is also disallowed.\n</blockquote>', [
                '<p><strong> &lt;title> &lt;style> <em></p>',
                '<blockquote>',
                '  &lt;xmp> is disallowed.  &lt;XMP> is also disallowed.',
                '</blockquote>' ]);
    
    // Also has to work for HTML inline content
    doTest(657.1, 'Document <title>title</Title>',
                  '<p>Document &lt;title>title&lt;/Title></p>\n');
});
