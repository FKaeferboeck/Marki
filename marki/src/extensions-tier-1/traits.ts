import { extendGFM } from "../gfm/traits.js";
import { gfm_table_traits } from "../gfm/gfm-table.js";
import { MarkdownParserTraits } from "../markdown-parser.js";
import { MarkdownRendererTraits } from "../renderer/renderer.js";
import { register_hardEmphasis } from "./inline/hard-emphasis.js";
import { register_SpecialSymbol } from "./inline/symbols.js";
import { renderDocumentTitleAsText, sectionHeader_ext_render, sectionHeader_ext_traits } from "./blocks/section-numbering.js";


export function extendTier1(MDPT: MarkdownParserTraits, MDRT? : MarkdownRendererTraits) {
    extendGFM(MDPT, MDRT);
    MDPT.makeCommentLines = true;

    MDPT.blockTraitsList.sectionHeader = sectionHeader_ext_traits;
    MDPT.afterBlockParsingSteps.parallel.push("sectionHeader"); // assign numbers to the collected headings after block parsing
    MDPT.addAfterInlineStep(renderDocumentTitleAsText);
    if(MDRT)
        MDRT.blockHandler.sectionHeader = sectionHeader_ext_render;
    
    const tier1_table_traits = { ... gfm_table_traits };
    tier1_table_traits.allowCommentLines     = true;
    tier1_table_traits.allowHeaderless       = true;
    tier1_table_traits.allowMultilineHeaders = true;
    tier1_table_traits.allowRowContinuations = true;
    // The following features are only activated in tier 2:         
    //tier1_table_traits.arrowAlignmentMarker  = true;
    //tier1_table_traits.allowSepLines         = true;
    MDPT.addExtensionBlocks(tier1_table_traits, "replace");

    register_hardEmphasis (MDPT, MDRT);
    register_SpecialSymbol(MDPT, MDRT);
}
