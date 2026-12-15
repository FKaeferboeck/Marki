import { describe, expect } from 'vitest'
import { MarkdownParserTraits } from '../src/markdown-parser';
import { extendTier2 } from '../src/extensions-tier-2/traits';
import { markdownRendererTraits_standard } from '../src/renderer/renderer-standard';
import { makeTestExecutor } from './gfm.test';
import { SourceInclude, SourceIncludeTraits_extra } from '../src/extensions-tier-2/blocks/source-include';
import { basename, posix, resolve } from 'path';
import { ExtensionBlockTraits } from '../src/traits';

const tier2_MDPT = new MarkdownParserTraits();
extendTier2(tier2_MDPT, markdownRendererTraits_standard);

// Very simplistic include path resolver for testing only
// We don't use physical sub-directories here, they get simulated
const si_traits = tier2_MDPT.getBlockTraits("ext_tier1_sourceInclude") as ExtensionBlockTraits<SourceInclude, SourceIncludeTraits_extra>;
si_traits.sourceIncludeResolve = (filepath, _called_from, ifctx) => {
    filepath = posix.normalize(filepath);
    const pathOnly = posix.dirname(filepath);
    const fileOnly = basename(filepath);
    let fp = `./test/data/${fileOnly}`;
    fp = resolve(fp);

    if(posix.isAbsolute(filepath)) {
        ifctx.mode   = "absolute";
        ifctx.prefix = pathOnly;
    }
    else
        ifctx.prefix = posix.join(ifctx.prefix, pathOnly);
    return fp;
}

const doTest = makeTestExecutor(tier2_MDPT);



describe('#include', () => {
    /* A fairly complex (but realistic) scenario: An include which contains another include, which contains a link def that is referenced in the the main document;
     * It demonstrates: * Recursive includes
     *                  * That includes are performed before any inline processing
     *                  * Guarding against circular includes
     */
    doTest(1, `# Main file
Main text

#include <testinclude.sdsmd>
Afterwards, [foodoo]`, `<h1 id="sec-1"><span class="sec-tag">1</span>Main file</h1>
<p>Main text</p>
<h1 id="sec-2"><span class="sec-tag">2</span>File included</h1>
<p>Second degree</p>
<div>Could not include file: Circular include of "testinclude.sdsmd": skipping it</div>
<p>Hi there!</p>
<p>Afterwards, <a href="urloo" title="This works!">foodoo</a></p>\n`);

    doTest(2, `Hi!\n\n#include Marki-UnitTest-Tier2-2.sdsmd`,
            [ '<p>Hi!</p>',
              '<div>Could not include file: Circular include of "Marki-UnitTest-Tier2-2.sdsmd": skipping it</div>' ]);

    /* If a Markdown file is included by a relative path that results in a different directory, we need to make sure that hyperlinks/image URLs in that included file
     * point to the correct location in the rendered HTML. Therefore the relative path resulting from the include must be prepended to all URLs.
     * This affects link definition blocks, inline links, and images.
     */
    doTest(3, `[foo]\n\n#include dir-1/dir-2-1/testinclude3.sdsmd`,
              `<p><a href="dir-1/dir-2-2/dir-3-2/index.html" title="This works!">foo</a></p>\n<p><a href="dir-1/dir-2-2/dir-3-3/index.html">direct link</a>
<img src="dir-1/dir-2-2/dir-3-3/img.gif" alt="direct img" /></p>\n`);
});


describe('Styling', () => {
    doTest(1, 'A paragraph $c1{with *style* content}, does this work?',
              '<p>A paragraph <span class="style-1">with <em>style</em> content</span>, does this work?</p>\n');
});


describe('Section numbering', () => {
    /* Sections marked with an asterisk remain unnumbered. */
    doTest(1, '#* First\n## Inside first\n# Second\n##* Inside second', [
              '<h1 id="sec-anon-1">First</h1>',
              '<h2 id="sec-anon-1.1">Inside first</h2>',
              '<h1 id="sec-1"><span class="sec-tag">1</span>Second</h1>',
              '<h2 id="sec-1.anon-1">Inside second</h2>' ]);
    
    /* By default sections are numbered by 1, 2, ... but you can use a colon to give custom labels.
     * If they need to contain spaces you can enclose them in { ... }
     */
    doTest(2, '#:A First\n## Inside first\n#:{Appändix B} Second\n## Inside second', [
              '<h1 id="sec-A"><span class="sec-tag">A</span>First</h1>',
              '<h2 id="sec-A.1"><span class="sec-tag">A.1</span>Inside first</h2>',
              '<h1 id="sec-App%C3%A4ndix-B"><span class="sec-tag">Appändix B</span>Second</h1>',
              '<h2 id="sec-App%C3%A4ndix-B.1"><span class="sec-tag">Appändix B.1</span>Inside second</h2>' ]);

    /* HTML link anchors are added from the section labels. Thus they are subject to change if sections are added before the present one.
     * To achieve persistent link anchors (e.g. for hyperlinks from outside the document) you can use @ to set custom link anchors without
     * affecting the visible link label.
     * Custom anchors don't get inherited from parent sections.
     */
    doTest(3, '#@A First\n## Inside first\n#@B:{Appendix B} Second', [
              '<h1 id="sec-A"><span class="sec-tag">1</span>First</h1>',
              '<h2 id="sec-1.1"><span class="sec-tag">1.1</span>Inside first</h2>',
              '<h1 id="sec-B"><span class="sec-tag">Appendix B</span>Second</h1>' ]);

    /* In common Markdown usage the first section level (#) is reserved for the document title.
     * However that may be inconvenient, and for that purpose this extension provides the command $title as an alternative.
     */
    doTest(4, '$title Main doc\n# First', [
              '<div class="document-title">Main doc</div>',
              '<h1 id="sec-1"><span class="sec-tag">1</span>First</h1>' ],
              doc => expect(doc.title).toBe('Main doc'));

    /* If the normal hierarchy of sections is not enough for bigger documents you can also organize them into
     * "major sections" using this extension.
     * They are numbered with capital letters, and regular sections are numbered across them without resetting.
     */
    doTest(5, '$section Part the First\n# Sec A\n\n$section Part the Second\n# Sec B', [
        '<h1 id="major-sec-A" class="major-section-header"><span class="sec-tag">A</span>Part the First</h1>',
        '<h1 id="sec-1"><span class="sec-tag">1</span>Sec A</h1>',
        '<h1 id="major-sec-B" class="major-section-header"><span class="sec-tag">B</span>Part the Second</h1>',
        '<h1 id="sec-2"><span class="sec-tag">2</span>Sec B</h1>' ]);

    doTest(6, '$tableofcontents(1)\n# First\n## Inside first\n# Second\n$tableofcontents\n## Inside second', [
              '<fieldset class="table-of-content">',
              '<legend>Table of Contents</legend>',
              '<div class="level-1"><div>1</div><div><a href="#sec-1">First</a></div></div>',
              '<div class="level-1"><div>2</div><div><a href="#sec-2">Second</a></div></div>',
              '</fieldset>',
              '<h1 id="sec-1"><span class="sec-tag">1</span>First</h1>',
              '<h2 id="sec-1.1"><span class="sec-tag">1.1</span>Inside first</h2>',
              '<h1 id="sec-2"><span class="sec-tag">2</span>Second</h1>',
              '<fieldset class="table-of-content">',
              '<legend>Table of Contents</legend>',
              '<div class="level-1"><div>2</div><div><a href="#sec-2">Second</a></div></div>',
              '<div class="level-2"><div>2.1</div><div><a href="#sec-2.1">Inside second</a></div></div>',
              '</fieldset>',
              '<h2 id="sec-2.1"><span class="sec-tag">2.1</span>Inside second</h2>' ]);
});


describe('Tabular', () => {
    // === arrow alignment syntax
    /* Tier 1 extended tables are (with a few small exceptions) a superset of GFM tables.
     * In addition to GFM's syntac :---, ---:, :--: for column alignment we also allow an alternative scheme using
     * "<", ">", "><" anywhere in a delimiter row cell.
     * "<>" for justified cell content is a planned feature.
     * Additionally a column specifier can be prefixed with "H" to make its cells <th> instead <td> for a table that has its header at the left side (for example).
     */
    doTest(1, '|H1a|H1b| | |\n|H->|><|-><-|-|\n|C1a  |  C2b|\n\nafterwards',
              'T{A:Hrcc0;H:H1a,H1b,,;C1a,C2b,,}\n<p>afterwards</p>\n');

    // === multiple and missing header rows ===
    /* With this extension a table can have multiple header rows. Following the GFM rule they must all have
     * matching column counts, unlike table body rows.
     */
    doTest(2, '|H1a|H1b|H1c|\nH2a|H2b|H2c\n|--|--|--|\n|B1a|B1b|B1c|\n\n|H1a|H1b|\nH2a|H2b|H2c\n|H3a|H3b|H3c|\n|--|--|--|\n|B1a|B1b|B1c|',
            [ 'T{H:H1a,H1b,H1c;H:H2a,H2b,H2c;B1a,B1b,B1c}',
              '<p>|H1a|H1b|</p>',
              'T{H:H2a,H2b,H2c;H:H3a,H3b,H3c;B1a,B1b,B1c}' ]);

    /* A table can also be without a header, unlike in GFM — a delimiter row is required in any case! */
    doTest(3, '|--|--|--|\n|B1a|B1b|B1c|\n\n|H1a|H1b|\n|--|--|--|\n|B1a|B1b|B1c|',
              'T{B1a,B1b,B1c}\n<p>|H1a|H1b|</p>\nT{B1a,B1b,B1c}\n');

    /* A table with neither header nor body is possible but of course pointless. */
    doTest(4, '|--|--|--|',
              '<table>\n</table>\n');

    // === line continuations ===
    /* A table row (header or body) can be split into multiple physical lines by ending all but the last with "|\".
     * Line continuation markers before table delimiter or table end are ignored.
     */
    doTest(5, '|H1a|H1b|H1c|\\\nH2a|H2b|H2c|\\\n|--|--|--|\n|`B1a|*B1b|B1c|\\\n|B2a`|B2b*',
              'T{H:H1a\nH2a,H1b\nH2b,H1c\nH2c;<code>B1a B2a</code>,<em>B1b\nB2b</em>,B1c}\n');

    // === separator rows ===
    doTest(6, '|H1a|H1b| |\n|H-|><|-><-|\n|B1a|B1b|B1c|\n|---|   | = |\n|B2a|B2b|B2c|',
              'T{A:H0cc0;H:H1a,H1b,;v-B1a,B1b,v=B1c;B2a,B2b,B2c}\n');

    /* If a separator row has fewer cells than the table, the missing columns will adopt the last occuring separator.
     * This is for convenience, so that a single |--| or |==| can be used to make a separator spanning the full table width.
     */
    doTest(7, '|H1a|H1b| |\n|H-|><|-><-|\n|B1a|B1b|B1c|\n|   |===|\n|B2a|B2b|B2c|',
              'T{A:H0cc0;H:H1a,H1b,;B1a,v=B1b,v=B1c;B2a,B2b,B2c}\n');
    
    /* A separator row can only appear in the table body, and only immediately after a content row. Otherwise it's parsed as a regular content line
     * (or the delimiter line if it matches that format)
     */
    doTest(8, '|H1a|H1b| |\n|H-|><|-><-|\n|---|---|---|\n|B1a|B1b|B1c|\n|   |===|\n|   |===|\n|B2a|B2b|B2c|',
              'T{A:H0cc0;H:H1a,H1b,;---,---,---;B1a,v=B1b,v=B1c;,===,;B2a,B2b,B2c}\n');

    /* As with any table line, the outer "|"s of a separator row can be omitted.
     * A line of empty cells doesn't count as a separater row.
     */
    doTest(9, '|H1a|H1b| |\n|H-|><|-><-|\n|B1a|B1b|B1c|\n| | | |\n|B2a|B2b|B2c|\n  --| |===',
              'T{A:H0cc0;H:H1a,H1b,;B1a,B1b,B1c;,,;v-B2a,B2b,v=B2c}\n');

    // === vertical separators ===
    /* Vertical lines can be specified by writing "||" (single line) or "|||" (double line) instead of "|" in the delimiter row. */
    doTest(10, '|H1a|H1b|H1c|\n||--|||--|--||\n|B1a|B1b|B1c|\n|---|',
               'T{B:1201;H:H1a,H1b,H1c;v-B1a,v-B1b,v-B1c}\n');

    /* Individual cells can also specify separator lines, which take precedence over those from the delimiter row.
     * NOTE! This marks an incompatibility with GFM, because now an empty cell must at least contain a space character.
     */
    doTest(11, '|H1a|H1b|H1c|\n||--|||--|--||\n|||B1a||B1b|B1c|\n|---|',
               'T{B:1201;H:H1a,H1b,H1c;2v-B1a,v-B1b,v-B1c}\n');

    /* A final "heavy" example to demonstrate single and double borders around specific cells. */
    doTest(12, `|H1a|H1b|
|----|------|
|    |      |
|----|      |
||AA||      |
|----|======|
|    |||BB|||
|    |======|`, 'T{H:H1a,H1b;v-,;1v-AA1,v=;02,v=BB2}\n');

    // comment lines still work as in tier 1
    doTest(13, '|#|H2a|\n|-|--|\n|L1a|AA|\n<!-- cmt\n\nline -->\n|L2a|BB|',
               'T{H:#,H2a;L1a,AA;L2a,BB}\n');
    doTest(14, '|#|H2a|\n|-|--|\n|L1a|`AA|\\\n<!-- cmt -->\n<!-- line -->\n|L2a|BB`|',
               'T{H:#,H2a;L1a\nL2a,<code>AA BB</code>}\n');
});
