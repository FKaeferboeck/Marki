import { getSectionNumbering_ctx } from "../../exports/index-extensions.js";
import { measureColOffset } from "../../linify.js";
import { Block_Extension } from "../../markdown-types.js";
import { EasyInserter, Inserter, MarkdownRendererInstance } from "../../renderer/renderer.js";
import { ExtensionBlockTraits, castExtensionBlock } from "../../traits.js";
import { tier2_command_block_start } from "../traits.js";

export const markdown_doc_title_type = "ext_tier2_title" as const;

export interface MarkdownDocTitle {
    title: string;
}


export const markdown_doc_title_traits: ExtensionBlockTraits<MarkdownDocTitle> = {
    blockType: markdown_doc_title_type,

    startsHere(LL) {
        if(!tier2_command_block_start(this.MDP, LL))
            return -1;
        const rexres = /^.title\s+/i.exec(LL.content);
        if(!rexres)
            return -1;
        const start = rexres[0].length;
        this.B.title = LL.content.slice(start).trim();
        return measureColOffset(LL, start) + LL.indent;
    },

    continuesHere: () => "end",

    processingStep() {
        const B = this.localCtx.singletons[markdown_doc_title_traits.blockType];
        if(B)
            getSectionNumbering_ctx(this).doc_title = B;
        return Promise.resolve();
    },

    isSingleton: "first",
    allowSoftContinuations: false,
    allowCommentLines: false,
    defaultBlockInstance: { title: '' }
};



/* Rendering stuff */

export function ext_tier2_title_render(this: MarkdownRendererInstance, B: Block_Extension, I: Inserter) {
    if(!castExtensionBlock(B, markdown_doc_title_traits))    return;
    if(this.isTheSingleton(B)) {
        const I1 = new EasyInserter(I);
        I1.add(`<div class="document-title">`);
        this.renderBlockContent(B, I1, "trimmed").add(`</div>`);
        I.appendInserter(I1);
    }
};
