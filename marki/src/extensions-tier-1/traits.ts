import { gfm_table_traits } from "../gfm/gfm-table.js";
import { MarkdownParserTraits } from "../markdown-parser.js";
import { MarkdownRendererTraits } from "../renderer/renderer.js";
import { sourceInclude_render, sourceInclude_traits } from "./blocks/source-include.js";
import { ext_tier1_tabular_render, tabular_type } from "./blocks/tabular.js";
import { register_hardEmphasis } from "./inline/hard-emphasis.js";


export function extendTier1(MDPT: MarkdownParserTraits, MDRT? : MarkdownRendererTraits) {
    MDPT.makeCommentLines = true;

    //extend_tier1_tabular(MDPT, MDRT);

    MDPT.addExtensionBlocks(sourceInclude_traits, "first");
    //MDPT.addExtensionBlocks(markdown_tabular_traits, "last");
    //MDPT.afterBlockParsingSteps.push(sourceInclude_traits.blockType);
    
    const tier1_table_traits = { ... gfm_table_traits };
    tier1_table_traits.allowHeaderless       = true;
    tier1_table_traits.allowMultilineHeaders = true;
    tier1_table_traits.allowRowContinuations = true;
    tier1_table_traits.arrowAlignmentMarker  = true;
    tier1_table_traits.allowSepLines         = true;
    MDPT.addExtensionBlocks(tier1_table_traits, "replace");

    if(MDRT) {
        MDRT.blockHandler[sourceInclude_traits.blockType] = sourceInclude_render;
        MDRT.blockHandler[tabular_type] = ext_tier1_tabular_render;
    }

    register_hardEmphasis(MDPT, MDRT);
}
