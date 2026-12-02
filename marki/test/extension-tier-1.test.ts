import { describe } from 'vitest'
import { MarkdownParserTraits } from '../src/markdown-parser';
import { extendTier1 } from "../src/extensions-tier-1/traits";
import { markdownRendererTraits_standard } from '../src/renderer/renderer-standard';
import { sourceInclude_traits } from '../src/extensions-tier-1/blocks/source-include';
import { resolve, basename, posix } from 'path';
import { makeTestExecutor } from './gfm.test';
import { extendGFM } from '../src/gfm/traits';

const tier1_MDPT = new MarkdownParserTraits();

extendGFM(tier1_MDPT, markdownRendererTraits_standard);
extendTier1(tier1_MDPT, markdownRendererTraits_standard);


// Very simplistic include path resolver for testing only
// We don't use physical sub-directories here, they get simulated
sourceInclude_traits.sourceIncludeResolve = (filepath, _called_from, ifctx) => {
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

const doTest = makeTestExecutor(tier1_MDPT);


/**********************************************************************************************************************/

//describe('#include', () => {
//    /* A fairly complex (but realistic) scenario: An include which contains another include, which contains a link def that is referenced in the the main document;
//     * It demonstrates: * Recursive includes
//     *                  * That includes are performed before any inline processing
//     *                  * Guarding against circular includes
//     */
//    doTest(1, `# Main file
//Main text
//
//#include <testinclude.sdsmd>
//Afterwards, [foodoo]`, `<h1>Main file</h1>
//<p>Main text</p>
//<h1>File included</h1>
//<p>Second degree</p>
//<div>Could not include file: Circular include of "testinclude.sdsmd": skipping it</div>
//<p>Hi there!</p>
//<p>Afterwards, <a href="urloo" title="This works!">foodoo</a></p>\n`);
//
//    doTest(2, `Hi!\n\n#include Marki-UnitTest-Tier1-2.sdsmd`, '<p>Hi!</p>\n<div>Could not include file: Circular include of "Marki-UnitTest-Tier1-2.sdsmd": skipping it</div>\n');
//
//    /* If a Markdown file is included by a relative path that results in a different directory, we need to make sure that hyperlinks/image URLs in that included file
//     * point to the correct location in the rendered HTML. Therefore the relative path resulting from the include must be prepended to all URLs.
//     * This affects link definition blocks, inline links, and images.
//     */
//    doTest(3, `[foo]\n\n#include dir-1/dir-2-1/testinclude3.sdsmd`,
//              `<p><a href="dir-1/dir-2-2/dir-3-2/index.html" title="This works!">foo</a></p>\n<p><a href="dir-1/dir-2-2/dir-3-3/index.html">direct link</a>
//<img src="dir-1/dir-2-2/dir-3-3/img.gif" alt="direct img" /></p>\n`);
//});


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

    // comment lines can come inbetween table rows (in fact this was the biggest reason for developing the comment line feature in the first place)
    /*doTest(3, '|#|H2|\n|-|--|\n|1|AA|\n<!-- cmt\n\nline -->\n|2|BB|',
        '<table>\n<thead>\n  <tr><th>#</th><th>H2</th></tr>\n</thead>\n<tbody>\n  <tr><td>1</td><td>AA</td></tr>\n  <tr><td>2</td><td>BB</td></tr>\n</tbody>\n</table>\n')
    */
});
