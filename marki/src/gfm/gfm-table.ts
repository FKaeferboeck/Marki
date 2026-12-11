import { BlockTraits_, BlockTraits, castExtensionBlock } from "../traits.js";
import { isSpaceLine, LogicalLine, LogicalLine_text, LogicalLine_with_cmt, Slice, sliceLine, sliceLine_fromTo, standardBlockStart } from "../linify.js";
import { AnyBlock, Block_Extension, ExtensionBlockType, InlineContent } from "../markdown-types.js";
import { MarkdownParserTraits } from "../markdown-parser.js";
import { Inserter, MarkdownRendererInstance, MarkdownRendererTraits } from "../renderer/renderer.js";
import { addParagraphStopper, endRejectingLines, ParagraphStopper } from "../blocks/paragraph.js";
import { BlockParser, ParsingContext } from "../block-parser.js";
import { InlineParserProvider, InlineParsingContext } from "../inline-parsing-context.js";
import { makeBlockContentIterator } from "../util.js";
import { pairUpDelimiters } from "../delimiter-processing.js";
import { quickRow } from "../renderer/util.js";
import { codeSpan_traits } from "../inline/code-span.js";

export type TabularHalign = null | "left" | "right" | "center" | "justify";
const halign_finder: Record<string, TabularHalign> = { '<': "left",  '>': "right",  '><': "center",  '<>': "justify" };

export type MarkdownTabularBorderStyle = 0 | 1 | 2; // none/single/double

export interface MarkdownTabularCellStyle {
    borderBottom?: MarkdownTabularBorderStyle;
    hsep_l?:       MarkdownTabularBorderStyle; // vertical line at the left edge of the column; only applies to the first column
    hsep?:         MarkdownTabularBorderStyle; // vertical line at the right edge of the column
}

export interface TabularColumnFormat {
    halign:     TabularHalign;
    hsep_l?:    MarkdownTabularBorderStyle; // vertical line at the left edge of the column; only applies to the first column
    hsep?:      MarkdownTabularBorderStyle; // vertical line at the right edge of the column
    headerCol?: boolean; // if instead of (or in addition to) a header row we have a header column, and this is it
}

export interface TableCell extends MarkdownTabularCellStyle // bottom border
{
    LL: Slice<LogicalLine>;
    inlineContent: InlineContent;
}

export interface MarkdownTabularRow {
    LL: LogicalLine_text;
    cells: TableCell[];
}




export interface MarkdownTabularSection {
    LLs:  (LogicalLine_text & MarkdownTabularCellStyle)[];
    rows: MarkdownTabularRow[];
}

export interface MarkdownTabular {
    head:     MarkdownTabularSection;
    body:     MarkdownTabularSection;
    format:   TabularColumnFormat[];
    nColumns: number;
}

type TableParsingStage = "header"| "delimiter" | "body";


interface GFM_TableTraits_Extra {
    allowHeaderless:       boolean;
    allowMultilineHeaders: boolean;
    arrowAlignmentMarker:  boolean;
    allowRowContinuations: boolean; // can a table row be split over multiple source lines by using "|\" at the end?
    allowSepLines: boolean;
}

type GFM_TableTraits = BlockTraits<ExtensionBlockType, MarkdownTabular, GFM_TableTraits_Extra>;


function processDelimiterRow(LL: LogicalLine, traits: GFM_TableTraits) {
    if (!standardBlockStart(LL))
        return false;
    if(!/^[\s\-:><H]*\|[\s\-|:><H]*$/.test(LL.content))
        return false;

    const rex = /\s*(\\*\|)\s*/g,  s = LL.content;
    const formats: TabularColumnFormat[] = [];
    let startPos = 0,  H: TabularColumnFormat = { halign: null };

    while(true) {
        const rexres = rex.exec(s);
        if(rexres && (rexres[1].length % 2) === 0) // even length == odd number of backslashes == escaped pipe
            continue;
        const nSeplines = (rexres && traits.allowSepLines && s[rex.lastIndex] === '|' ? s[rex.lastIndex + 1] === '|' ? 2 : 1 : 0);
        rex.lastIndex += nSeplines;
        if(nSeplines)
            H.hsep = nSeplines;

        let s_col = s.slice(startPos, rexres?.index).trim();
        if(startPos > 0 && rexres && !s_col) // empty column specifiers can only be before the first or after the last "|"
            return false;
        if(s_col) {
            const rexres1 = /^(?::?-+:?|-*(><?|<>?)-*)$/.exec(s_col);
            if(!rexres1)
                return false;
            H.halign = (s_col.startsWith(':') ? s_col.endsWith(':') ? "center" : "left"
                                              : s_col.endsWith(':') ? "right"  : null);
            if(!H.halign && (H.halign = halign_finder[rexres1[1]] || null) && !traits.arrowAlignmentMarker)
                return false; // arrow alignment marker found, but not allowed in this configuration
        }
        if(startPos > 0  || s_col) { // the only time it's not a real column is empty space before the first "|"
            formats.push(H);
            H = { halign: null };
        }
        else if(H.hsep)
            // since there is no column left of the first boundary, we represent its border as the left border of the first actual column
            H = { halign: null,  hsep_l: H.hsep };

        if(!rexres) {
            if(s_col)
                return formats; // ending without a closing "|"
            break;
        }
        if(traits.arrowAlignmentMarker && s[rex.lastIndex] === 'H') {
            H.headerCol = true;
            ++rex.lastIndex;
        }
        startPos = rex.lastIndex;
    }
    // we arrive here if we ended on a closing "|"

    H = formats.pop()!;
    if(!H || formats.length === 0) // impossible
        return false;
    if(H.headerCol)
        return false;
    /*if(H.hsep)
        formats[formats.length - 1].hsep_r = true;*/
    return formats;
}


function appendLL(LL: Slice<LogicalLine>, LL1: Slice<LogicalLine>) {
    let LL0: LogicalLine_with_cmt = LL;
    while(LL0.next)
        LL0 = LL0.next;
    LL0.next = LL1;
}

function splitRow(LL: LogicalLine, traits: GFM_TableTraits, prev_row: TableCell[] | false, row_out: TableCell[]) {
    if (!standardBlockStart(LL))
        return false;
    const rex = /\s*(\\*\|)/g,  rex_space = /\s*/y,  s = LL.content,  nPfx = LL.prefix.length;
    let rexres: RegExpMatchArray | null = null;
    let startPos = 0,  firstFind = true;
    const cells: Slice<LogicalLine>[] = [];
    const seps: (0|1|2)[] = [];

    while(rexres = rex.exec(s)) {
        const nMatch = rexres[1].length;
        if((nMatch % 2) === 0) // even length == odd number of backslashes == escaped pipe
            continue;

        const nSeplines = (traits.allowSepLines && s[rex.lastIndex] === '|' ? s[rex.lastIndex + 1] === '|' ? 2 : 1 : 0);
        rex.lastIndex += nSeplines;
        seps.push(nSeplines);
        const LL1 = sliceLine_fromTo(LL, nPfx + startPos, rexres.index! - startPos + nMatch - 1);

        rex_space.lastIndex = rex.lastIndex;
        rex_space.exec(s); // skip space
        startPos = rex.lastIndex = rex_space.lastIndex;

        if(firstFind) {
            firstFind = false;
            if(isSpaceLine(LL1)) // to the left of an initial | there is no cell, but maybe space
                continue;
            seps.unshift(0);
        }
        cells.push(LL1);
    }

    let toBeContd = false;
    if(startPos < s.length) { // there's something remaining after the last delimiter
        if(traits.allowRowContinuations && s[startPos] === '\\') {
            toBeContd = true;
            ++startPos;
        }
        let LL1 = sliceLine(LL, nPfx + startPos);
        if(!isSpaceLine(LL1)) { // ... and it's not just space
            if(toBeContd) {
                toBeContd = false;
                LL1 = sliceLine(LL, nPfx + (--startPos));
            }
            cells.push(LL1);
        }
    }

    if(prev_row && traits.allowSepLines &&
       prev_row[0].borderBottom === undefined) // this excludes multiple separator rows for one content row
    {
        const sepTypes: MarkdownTabularBorderStyle[] = [];
        let sepFound = false;
        if(!cells.some(LL => {
            if(isSpaceLine(LL))
                sepTypes.push(0);
            else if (/^\s*(?:-+|=+)\s*$/.test(LL.content)) {
                sepTypes.push(LL.content.trimStart()[0] === '=' ? 2 : 1);
                sepFound = true;
            } else
                return true;
            return false;
        }) && sepFound) // a row of only empty cells is not a separator row
        {
            // it's a separator line
            const iMax = sepTypes.length - 1;
            // for columns beyond the range of the separator row, the last given separator type is used:
            prev_row.forEach((C, i) => C.borderBottom = (sepTypes[Math.min(i, iMax)] || 0));
            return "sep";
        }
    }

    cells.forEach((LL, i) => {
        let cell0 = row_out[i];
        if(!cell0)
            row_out.push(cell0 = { LL,  inlineContent: [] });
        else
            appendLL(cell0.LL, LL); // TODO!! Harmonize borders etc.
        if((seps[i + 1] || 0) > (cell0.hsep || 0))
            cell0.hsep = seps[i + 1];
        if(i == 0 && (seps[0] || 0) > (cell0.hsep_l || 0))
            cell0.hsep_l = seps[0];
    });
    return { nCells: cells.length,  toBeContd };
}


interface GFM_TableParserExtra {
    tableParsingStage: TableParsingStage;
    row_toBeContd:     null | MarkdownTabularRow;
}

type GFM_TableParser = BlockParser<ExtensionBlockType, BlockTraits_<ExtensionBlockType, MarkdownTabular, {}>> & GFM_TableParserExtra;

const cast_GFM_TableParser = (P: BlockParser<ExtensionBlockType, BlockTraits_<ExtensionBlockType, MarkdownTabular, {}>>) => {
    const P1 = P as GFM_TableParser;
    P1.tableParsingStage ||= "header";
    P1.row_toBeContd ||= null;
    return P1;
}

function inlineProcessTabularSection(ctx: ParsingContext, IPP: InlineParserProvider, S: MarkdownTabularSection) {
    for(const R of S.rows) {
        for(const C of R.cells) {
            const context = new InlineParsingContext(IPP, ctx);
            context.inlineParseLoop(makeBlockContentIterator(C.LL), C.inlineContent);
            pairUpDelimiters(C.inlineContent);
        }
    }
}


export const gfm_table_traits: GFM_TableTraits = {
    blockType: "ext_gfm_table",

    startsHere(LL, B) {
        if(LL.type != "text")
            return -1;
        B.head.LLs.push({ ... LL });
        const P = cast_GFM_TableParser(this);
        P.tableParsingStage = "header";

        if(this.traits.allowHeaderless) {
            const format = processDelimiterRow(LL, this.traits);
            if(format) {
                B.format   = format;
                B.nColumns = format.length;
                P.tableParsingStage = "delimiter";
            }
        }
        return LL.indent; // because this will only be called when all other possibilities have been excluded
    },

    continuesHere(LL) {
        if(LL.type !== "text") {
            // If we hit an empty line and there wasn't a delimiter row until then it isn't a table.
            // In practise that means it can only be a SETEXT header.
            if(cast_GFM_TableParser(this).tableParsingStage === "header")
                return "reject";
            return "end";
        }

        // See paragraph.ts for an explanation of this property:
        if(LL.isSoftContainerContinuation)
            return "soft";

        if(this.B.format.length > 0) { // after delimiter row -> is content row
            cast_GFM_TableParser(this).tableParsingStage = "body";
            return "soft";
        }

        // delimiter or header row
        const format = processDelimiterRow(LL, this.traits);
        if(format) { // delimiter row
            if(format.length !== this.B.nColumns)
                /* This is an impossible case since we only try to parse a GFM table if those lines were rejected as paragraph content,
                 * which operation already checked the column counts.
                 */
                return "reject";
            cast_GFM_TableParser(this).tableParsingStage = "delimiter";
            this.B.format = format;
        } else if(!this.traits.allowMultilineHeaders)
            return "reject";
        else {
            /* Here we could check if the number of columns matches between header rows */
        }
        return LL.indent;
    },

    postprocessContentLine(LL) {
        const P = cast_GFM_TableParser(this);
        if(P.tableParsingStage === "delimiter" || LL.type !== "text") {
            P.row_toBeContd = null;
            return LL;
        }
        const Rs = (P.tableParsingStage === "header" ? this.B.head : this.B.body).rows;

        const cells: TableCell[] = P.row_toBeContd?.cells || [];
        const SR = splitRow(LL, this.traits,
                            P.tableParsingStage === "body" && Rs.length > 0 && Rs[Rs.length - 1].cells,
                            cells);
        if(!SR)
            throw new Error('WTF?');

        if(SR === "sep") {
            P.row_toBeContd = null;
            return LL;
        }

        if(P.tableParsingStage === "header") {
            if(this.B.nColumns === 0)
                this.B.nColumns = SR.nCells;
            else if(this.B.nColumns !== SR.nCells)
                throw new Error("rgergregergerhrtyh")
        }

        // body row
        while(cells.length > this.B.nColumns)
            cells.pop();
        while(cells.length < this.B.nColumns)
            cells.push({ LL: sliceLine(LL, LL.prefix.length + LL.content.length) /* empty slice */,  inlineContent: [] });

        if(!P.row_toBeContd)
            Rs.push({ LL,  cells });

        P.row_toBeContd = (SR.toBeContd ? Rs[Rs.length - 1] : null);
        return LL;
    },

    inlineProcessing(B) {
        if(!castExtensionBlock(B, gfm_table_traits))
            return;

        const IPP = this.MDP.MDPT.customInlineParserProviders[gfm_table_traits.blockType];
        if(!IPP)
            return;

        inlineProcessTabularSection(this, IPP, B.head);
        inlineProcessTabularSection(this, IPP, B.body);
    },

    allowSoftContinuations: false,
    canBeSoftContinuation: false,
    allowCommentLines: false,

    allowRowContinuations: false,
    allowSepLines: false,
    allowHeaderless: false,
    allowMultilineHeaders: false,
    arrowAlignmentMarker: false,
    
    defaultBlockInstance: {
        head: { LLs: [],  rows: [] },
        body: { LLs: [],  rows: [] },
        format: [],
        nColumns: 0
    }
}


const cellClasses = (C: TableCell, F: TabularColumnFormat) => {
    const styleClasses: string[] = [];
    if(C.borderBottom)
        styleClasses.push(`bb${C.borderBottom}`);
    let sep: number = 0;
    if(sep = Math.max(F.hsep || 0, C.hsep || 0))
        styleClasses.push(`br${sep}`);
    if(sep = Math.max(F.hsep_l || 0, C.hsep_l || 0))
        styleClasses.push(`bl${sep}`);
    return (styleClasses.length > 0 ? ` class="${styleClasses.join(' ')}"` : '');
}

function gfm_table_render(this: MarkdownRendererInstance, B: Block_Extension, I: Inserter) {
    if(!castExtensionBlock(B, gfm_table_traits))
        return;
    I.add('<table>');
    if(B.head.rows.length > 0) {
        I.add('<thead>');
        for(const R of B.head.rows) {
            I.add('<tr>');
            R.cells.forEach((C, i) => {
                const F = B.format[i];
                quickRow(this, I, F.halign ? `<th align="${F.halign}"${cellClasses(C, F)}>` : `<th${cellClasses(C, F)}>`,
                        C as TableCell & AnyBlock, undefined, `</th>`);
            });
            I.add('</tr>');
        }
        I.add('</thead>');
    }

    if(B.body.rows.length > 0) {
        I.add('<tbody>');
        for(const R of B.body.rows) {
            I.add('<tr>');
            R.cells.forEach((C, i) => {
                const F = B.format[i];
                const elem   = (F.headerCol ? 'th' : 'td');
                const styleClasses: string[] = [];
                if(C.borderBottom)
                    styleClasses.push(`bb${C.borderBottom}`);

                quickRow(this, I, F.halign ? `<${elem} align="${F.halign}"${cellClasses(C, F)}>` : `<${elem}${cellClasses(C, F)}>`,
                         C as TableCell & AnyBlock, undefined, `</${elem}>`);
            });
            I.add('</tr>');
        }
        I.add('</tbody>');
    }
    I.add('</table>');
}


const spreadContent = (LL: LogicalLine | undefined) => {
    if(!LL)
        return undefined;
    let LL1: LogicalLine_with_cmt | undefined = LL;
    const LLs: LogicalLine_with_cmt[] = [];
    do LLs.push(LL1);
    while(LL1 = LL1.next);
    return LLs;
}


const gfmTable_ParagraphStopper: ParagraphStopper = function(LL, isFirst, isSoftContainerContinuation) {
    if(isSoftContainerContinuation)
        return undefined;

    const tableTraits = this.MDP.MDPT.getBlockTraits(gfm_table_traits.blockType) as GFM_TableTraits;
    const colFormats = processDelimiterRow(LL, tableTraits);
    if(!colFormats) // not a delimiter row
        return undefined;

    if(isFirst)
        return (tableTraits.allowHeaderless ? "reject" : undefined);

    const content = spreadContent(this.B.content);
    if(!content)
        return undefined;

    let nHeaderLines = 0;
    for(let i = 0;  tableTraits.allowMultilineHeaders || i < 1;  ++i) {
        const LL = content.pop();
        if(!LL)
            break;
        const row: TableCell[] = [];
        const nHeader = splitRow(LL as LogicalLine, tableTraits, false, row);
        if(!nHeader || nHeader === "sep" || nHeader.nCells !== colFormats.length) // column count mismatch between header and delimiter row
            break;
        ++nHeaderLines;
    }

    if(nHeaderLines === 0) {
        return (tableTraits.allowHeaderless ? "end" : undefined);
    }
    return endRejectingLines(this, nHeaderLines); // this line will become the table header
}


export function register_gfm_table(MDPT: MarkdownParserTraits, MDRT?: MarkdownRendererTraits) {
    MDPT.addExtensionBlocks(gfm_table_traits, "before", "sectionHeader_setext");
    if(MDRT)
        MDRT.blockHandler[gfm_table_traits.blockType] = gfm_table_render;
    addParagraphStopper(MDPT, gfmTable_ParagraphStopper);

    const table_cell_parser = new InlineParserProvider(MDPT, MDPT.inlineParser_standard);
    (table_cell_parser.traits["codeSpan"] = { ... codeSpan_traits }).escapedPipes = true;
    MDPT.customInlineParserProviders[gfm_table_traits.blockType] = table_cell_parser;
}
