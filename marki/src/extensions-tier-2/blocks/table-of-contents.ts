import { Block_Extension } from "../../markdown-types.js";
import { MarkdownRendererInstance, Inserter, EasyInserter } from "../../renderer/renderer.js";
import { getSectionNumbering_ctx, makeSectionHeader_handle, SectionAware, SectionHeader_ext } from "../../extensions-tier-1/blocks/section-numbering.js";
import { measureColOffset } from "../../linify.js";
import { castExtensionBlock, ExtensionBlockTraits } from "../../traits.js";
import { tier2_command_block_start } from "../traits.js";
import { MarkdownParserTraits } from "src/markdown-parser.js";


export const major_section_ext_traits: ExtensionBlockTraits<SectionHeader_ext> = {
    blockType: "ext_tier2_major_section",

    startsHere(LL, B) {
        if(!tier2_command_block_start(this.MDP, LL))
            return -1;
        const rexres = /^.section\s*/i.exec(LL.content);
        if(!rexres)
            return -1;
        B.level = 0;
        return measureColOffset(LL, rexres[0].length) + LL.indent;
    },

    continuesHere: () => "end",

    allowSoftContinuations: false,
    allowCommentLines: false,
    isInterrupter: true,

    defaultBlockInstance: {
        level: -1,
        anon: false
    }
};


/******************************************************************************************************************************************/

interface TableOfContentsParams extends SectionAware {
    levels: number;
}

interface TableOfContentsTraits_Ext {
    table_of_contents_title: string;
}

export type TableOfContentsTraits = ExtensionBlockTraits<TableOfContentsParams, TableOfContentsTraits_Ext>;


export const markdown_table_of_contents_traits: TableOfContentsTraits = {
    blockType: "ext_tier2_table_of_contents",

    startsHere(LL, B) {
        if(!tier2_command_block_start(this.MDP, LL))
            return -1;
        const rexres = /^.tableofcontents(\s*\(\s*\d+\s*\)|\s*\[\s*\d+\s*\]|\s*\{\s*\d+\s*\}|\s+\d+)?\s*/i.exec(LL.content);
        if(!rexres)
            return -1;
        if(rexres[1]) {
            let level = rexres[1].trim();
            if(level[0] in { '(': true,  '[': true,  '{': true })
                level = level.slice(1, -1);
            B.levels = +level;
        }
        return measureColOffset(LL, rexres[0].length) + LL.indent;
    },

    continuesHere: () => "end",

    table_of_contents_title: 'Table of Contents',

    allowSoftContinuations: false,
    allowCommentLines: false,
    defaultBlockInstance: { levels: 3 }
};



export function ext_tier2_table_of_contents_render(this: MarkdownRendererInstance, B: Block_Extension, I: Inserter) {
    const traits = this.getBlockTraits(B.type) as TableOfContentsTraits;
    if(!traits || !castExtensionBlock(B, markdown_table_of_contents_traits))
        return;
    
    const ctx = getSectionNumbering_ctx(this.ctx);
    I.add('<fieldset class="table-of-content">');
    const I1 = (new EasyInserter(I)).add(`<legend>`);
    if(B.inlineContent?.length)
        this.renderBlockContent(B, I1, "trimmed");
    else
        I1.add(traits.table_of_contents_title);
    I.appendInserter(I1.add(`</legend>`));

    let i = 0,  minLevel = 0;
    if(B.inSection) {
        i = Math.max(ctx.section_headers.findIndex(S => S === B.inSection), 0);
        minLevel = B.inSection.level;
    }
    for(let iN = ctx.section_headers.length;  i < iN; ) {
        const B1 = ctx.section_headers[i];
        if(B1.level <= minLevel + B.levels)
        {
            const H = makeSectionHeader_handle(B1);
            const I1 = (new EasyInserter(I)).add(`<div class="level-${B1.level}"><div>${H.label || ''}</div><div><a href="#${H.anchor}">`);
            I.appendInserter(this.renderBlockContent(B1, I1).add(`</a></div></div>`));
        }
        if (++i < iN && ctx.section_headers[i].level <= minLevel)
            break;
    }
    I.add('</fieldset>');
};


export const getTableOfContentsTraits = (MDPT: MarkdownParserTraits) => {
    const traits = MDPT.getBlockTraits(markdown_table_of_contents_traits.blockType) as TableOfContentsTraits;
    if(!traits)
        throw new Error(`Traits for extension ${markdown_table_of_contents_traits.blockType} not available!`);
    return traits;
};
