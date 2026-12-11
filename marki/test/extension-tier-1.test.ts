import { describe } from 'vitest'
import { MarkdownParserTraits } from '../src/markdown-parser';
import { extendTier1 } from "../src/extensions-tier-1/traits";
import { markdownRendererTraits_standard } from '../src/renderer/renderer-standard';
import { makeTestExecutor } from './gfm.test';

const tier1_MDPT = new MarkdownParserTraits();
extendTier1(tier1_MDPT, markdownRendererTraits_standard);

const doTest = makeTestExecutor(tier1_MDPT);


describe('Symbols', () => {
    doTest(1, '!= --> -> <--> <-> <==> <== <=> <= <> <-- <- ==> => >=',
              '<p>&ne; &rarr; &rarr; &harr; &harr; &hArr; &lArr; &hArr; &le; &ne; &larr; &larr; &#x21D2; &#x21D2; &ge;</p>\n');

    doTest(2, 'This text is !!strongly emphasized!!.\n\n!!!This one!!! isn\'t.\n\n\\!!!This is.!!',
            [ '<p>This text is <span class="hardEmphasis">strongly emphasized</span>.</p>',
              '<p>!!!This one!!! isn\'t.</p>',
              '<p>!<span class="hardEmphasis">This is.</span></p>' ]);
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
