import { LogicalLine, LogicalLine_text, standardBlockStart } from "../linify.js";
import { MarkdownParser, MarkdownParserTraits } from "../markdown-parser.js";
import { MarkdownRendererTraits } from "../renderer/renderer.js";
import { register } from "./inline/custom-styling.js";
import { ext_tier2_title_render, markdown_doc_title_traits, markdown_doc_title_type } from "./blocks/markdown-doc-title.js";
import { gfm_table_traits } from "../gfm/gfm-table.js";
import { extendTier1 } from "../extensions-tier-1/traits.js";
import { sourceInclude_render, sourceInclude_traits } from "./blocks/source-include.js";
import { sectionHeader_ext_render } from "../exports/index-extensions.js";
import { sectionHeader_ext_traits, SectionHeaderExt_Traits } from "../extensions-tier-1/blocks/section-numbering.js";
import { major_section_ext_traits, markdown_table_of_contents_traits, ext_tier2_table_of_contents_render } from "./blocks/table-of-contents.js";

export interface Tier2_ctx {
    tier2_command_char: string;
}

/* Reasonable choices for the command char are things like $, #, %, !, or \ — whichever is most appropriate for your syntax style preference */
export function set_tier2_command_char(MDPT: MarkdownParserTraits, command_char: string) {
    if(command_char.length != 1)
        throw new Error(`set_tier2_command_char: Illegal command char "${command_char}", must be a single character`);
    (MDPT.globalCtx as Tier2_ctx).tier2_command_char = command_char;
}

export function tier2_command_char(MDP: MarkdownParser) {
    return (MDP.globalCtx as Tier2_ctx).tier2_command_char;
}

export function startChar_tier2(this: MarkdownParserTraits) {
    return [ (this.globalCtx as Tier2_ctx).tier2_command_char || '$' ];
}

export const tier2_command_block_start = (MDP: MarkdownParser, LL: LogicalLine): LL is LogicalLine_text =>
    (standardBlockStart(LL) && LL.content.startsWith(tier2_command_char(MDP)));



export function extendTier2(MDPT: MarkdownParserTraits, MDRT? : MarkdownRendererTraits) {
    extendTier1(MDPT, MDRT);

    set_tier2_command_char(MDPT, '$');

    const sec_traits = MDPT.getBlockTraits("sectionHeader", true) as SectionHeaderExt_Traits; // make a copy of the traits object
    sec_traits.allowAnonymous     = true;
    sec_traits.allowCustomLabels  = true;
    sec_traits.allowCustomAnchors = true;
    MDPT.blockTraitsList.sectionHeader = sec_traits;

    MDPT.addExtensionBlocks(markdown_doc_title_traits, "last");
    MDPT.addExtensionBlocks(major_section_ext_traits, "last");
    MDPT.addExtensionBlocks(markdown_table_of_contents_traits, "last");
    sec_traits.sectionAwareBlockTypes.push(markdown_table_of_contents_traits.blockType);

    MDPT.addExtensionBlocks(sourceInclude_traits, "first");

    const tier2_table_traits = { ... gfm_table_traits };
    tier2_table_traits.allowCommentLines     = true;
    tier2_table_traits.allowHeaderless       = true;
    tier2_table_traits.allowMultilineHeaders = true;
    tier2_table_traits.allowRowContinuations = true;
    tier2_table_traits.arrowAlignmentMarker  = true;
    tier2_table_traits.allowSepLines         = true;
    MDPT.addExtensionBlocks(tier2_table_traits, "replace");

    if(MDRT) {
        MDRT.blockHandler[markdown_doc_title_type] = ext_tier2_title_render;
        MDRT.blockHandler[major_section_ext_traits.blockType] = sectionHeader_ext_render;
        MDRT.blockHandler[markdown_table_of_contents_traits.blockType] = ext_tier2_table_of_contents_render;
        MDRT.blockHandler[sourceInclude_traits.blockType] = sourceInclude_render;
    }

    register(MDPT, MDRT);
}
