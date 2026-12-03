import { describe, expect, test } from 'vitest'
import { global_MDPT, MarkdownParser, MarkdownParserTraits } from '../src/markdown-parser';
import { MarkdownRendererInstance } from '../src/renderer/renderer';
import { extendTier2 } from '../src/extensions-tier-2/traits';
import { markdownRendererTraits_standard } from '../src/renderer/renderer-standard';
import { MarkiDocument } from '../src/markdown-types';
import { extendGFM } from '../src/gfm/traits';
import { makeTestExecutor } from './gfm.test';

const tier1_MDPT = new MarkdownParserTraits();

extendTier2(tier1_MDPT, markdownRendererTraits_standard);

const doTest = makeTestExecutor(tier1_MDPT);



describe('Styling', () => {
    doTest(1, 'A paragraph $c1{with *style* content}, does this work?',
              '<p>A paragraph <span class="style-1">with <em>style</em> content</span>, does this work?</p>\n');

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

    // comment lines can come inbetween table rows (in fact this was the biggest reason for developing the comment line feature in the first place)
    /*doTest(3, '|#|H2|\n|-|--|\n|1|AA|\n<!-- cmt\n\nline -->\n|2|BB|',
        '<table>\n<thead>\n  <tr><th>#</th><th>H2</th></tr>\n</thead>\n<tbody>\n  <tr><td>1</td><td>AA</td></tr>\n  <tr><td>2</td><td>BB</td></tr>\n</tbody>\n</table>\n')
    */
});
