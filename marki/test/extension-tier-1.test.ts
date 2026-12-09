import { describe } from 'vitest'
import { MarkdownParserTraits } from '../src/markdown-parser';
import { extendTier1 } from "../src/extensions-tier-1/traits";
import { markdownRendererTraits_standard } from '../src/renderer/renderer-standard';
import { sourceInclude_traits } from '../src/extensions-tier-1/blocks/source-include';
import { resolve, basename, posix } from 'path';
import { makeTestExecutor } from './gfm.test';
import { linify } from '../src/linify';

const tier1_MDPT = new MarkdownParserTraits();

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


describe('Symbols', () => {
    doTest(1, '!= --> -> <--> <-> <==> <== <=> <= <> <-- <- ==> => >=',
              '<p>&ne; &rarr; &rarr; &harr; &harr; &hArr; &lArr; &hArr; &le; &ne; &larr; &larr; &#x21D2; &#x21D2; &ge;</p>\n');
});


describe('Tabular', () => {
    // === arrow alignment syntax
    /* Feature not active in tier 1 */
    doTest(1, '|H1a|H1b| | |\n|H->|><|-><-|-|\n|C1a  |  C2b|\n\nafterwards',
            [ '<p>|H1a|H1b| | |\n|H&rarr;|&gt;&lt;|&rarr;&larr;|-|\n|C1a  |  C2b|</p>',
              '<p>afterwards</p>' ]);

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
    /* Feature not active in tier 1 */
    doTest(6, '|H1a|H1b| |\n|--|--|---|\n|B1a|B1b|B1c|\n|---|   | = |\n|B2a|B2b|B2c|',
              'T{H:H1a,H1b,;B1a,B1b,B1c;---,,=;B2a,B2b,B2c}\n');

    // === vertical separators ===
    /* Feature not active in tier 1 */
    doTest(10, '|H1a|H1b|H1c|\n||--|||--|--||\n|B1a|B1b|B1c|\n|---|',
             [ '<p>|H1a|H1b|H1c|\n||--|||--|--||\n|B1a|B1b|B1c|</p>',
               '<table>\n</table>' ]);

    /* Feature not active in tier 1 */
    doTest(11, '|H1a|H1b|H1c|\n||--|||--|--||\n|||B1a||B1b|B1c|\n|---|',
             [ '<p>|H1a|H1b|H1c|\n||--|||--|--||\n|||B1a||B1b|B1c|</p>',
               '<table>\n</table>' ]);

    // comment lines can come inbetween table rows (in fact this was the biggest reason for developing the comment line feature in the first place)
    doTest(12, '|#|H2a|\n|-|--|\n|L1a|AA|\n<!-- cmt\n\nline -->\n|L2a|BB|',
               'T{H:#,H2a;L1a,AA;L2a,BB}\n');
    doTest(13, '|#|H2a|\n|-|--|\n|L1a|`AA|\\\n<!-- cmt -->\n<!-- line -->\n|L2a|BB`|',
               'T{H:#,H2a;L1a\nL2a,<code>AA BB</code>}\n');
});
