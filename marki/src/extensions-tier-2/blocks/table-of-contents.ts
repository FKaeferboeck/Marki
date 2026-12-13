import { Block_Extension } from "../../markdown-types.js";
import { MarkdownRendererInstance, Inserter, EasyInserter } from "../../renderer/renderer.js";
import { getSectionNumbering_ctx, makeSectionHeader_handle, SectionHeader_ext } from "../../extensions-tier-1/blocks/section-numbering.js";
import { measureColOffset } from "../../linify.js";
import { castExtensionBlock, ExtensionBlockTraits } from "../../traits.js";
import { tier2_command_block_start } from "../traits.js";

const markdown_major_section_type = "ext_tier2_major_section" as const;


export const major_section_ext_traits: ExtensionBlockTraits<SectionHeader_ext> = {
    blockType: markdown_major_section_type,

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

const markdown_table_of_contents_type = "ext_tier2_table_of_contents" as const;

interface TableOfContentsParams {
    levels: number;
}

export const markdown_table_of_contents_traits: ExtensionBlockTraits<TableOfContentsParams> = {
    blockType: markdown_table_of_contents_type,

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

    allowSoftContinuations: false,
    allowCommentLines: false,
    defaultBlockInstance: { levels: 3 }
};



export function ext_tier2_table_of_contents_render(this: MarkdownRendererInstance, B: Block_Extension, I: Inserter) {
    if(!castExtensionBlock(B, markdown_table_of_contents_traits))    return;
    const ctx = getSectionNumbering_ctx(this.ctx);
    I.add('<fieldset class="table-of-content">');
    const I1 = (new EasyInserter(I)).add(`<legend>`);
    if(B.inlineContent?.length)
        this.renderBlockContent(B, I1, "trimmed");
    else
        I1.add(ctx.table_of_contents_title);
    I.appendInserter(I1.add(`</legend>`));
    for(const B1 of ctx.section_headers) {
        if(B1.level > 2)
            continue;
        const H = makeSectionHeader_handle(B1);
        const I1 = (new EasyInserter(I)).add(`<div class="level-${B1.level}"><div>${H.label || ''}</div><div><a href="#${H.anchor}">`);
        I.appendInserter(this.renderBlockContent(B1, I1).add(`</a></div></div>`));
    }
    I.add('</fieldset>');
};
