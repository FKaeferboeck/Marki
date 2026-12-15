import { sectionHeader_trimEndMarker } from "../../blocks/sectionHeader.js";
import { measureColOffset, standardBlockStart } from "../../linify.js";
import { BlockTraits } from "../../traits.js";
import { blockIterator, makeBlockContentIterator, sliceLL_to } from "../../util.js";
import { MarkdownRendererInstance, Inserter, EasyInserter } from "../../renderer/renderer.js";
import { Block_Extension, Block_Leaf, BlockBase, BlockType, MarkdownParserContext, MarkiDocument } from "../../markdown-types.js";
import { ParsingContext } from "../../block-parser.js";
import { urlEncode } from "../../renderer/util.js";


export interface SectionHeaderNumberingElement { label?: string;  num: number; };

export interface SectionHeader_ext {
	level:      number;
    anon:       boolean; // anonymous section (i.e. without label)
    anchor?:    string;
    label?:     string; // individual label overriding natural numbering
    numbering?: (SectionHeaderNumberingElement | { anon: number[]; })[];
}

export type SectionHeaderBlock = Block_Leaf<"sectionHeader"> & SectionHeader_ext;

export interface SectionHeaderTraitsExt {
    allowAnonymous:         boolean;
    allowCustomLabels:      boolean;
    allowCustomAnchors:     boolean;
    autoPageTitle:          boolean;
    sectionAwareBlockTypes: BlockType[]; // block types for which it will be recorded which section they're in
}

// add this to a block to enable it to store which section it lies in.
export interface SectionAware {
    inSection?: SectionHeaderBlock;
}


interface SectionNumbering_ctx {
    doc_title?:          BlockBase<BlockType>;
    section_headers:     SectionHeaderBlock[];
    auto_title_detected: boolean;
}

export function getSectionNumbering_ctx(ctx: ParsingContext) {
    const t_o_c = (ctx.localCtx as MarkdownParserContext as SectionNumbering_ctx);
    t_o_c.section_headers         ||= [];
    t_o_c.auto_title_detected     ||= false;
    return t_o_c;
}

export type SectionHeaderExt_Traits = BlockTraits<"sectionHeader", SectionHeader_ext, SectionHeaderTraitsExt>;

export const sectionHeader_ext_traits: SectionHeaderExt_Traits = {
    blockType: "sectionHeader",

    startsHere(LL, B) {
        if(!standardBlockStart(LL))
            return -1;
        let rexres = /^(#{1,6})(\*?)((?:@[A-Za-z\d\-_]+|:(?!\{)[^\s@]+|:\{[^\}]+\})*)(?:\s+|$)/.exec(LL.content);
        if(!rexres)
            return -1;

        B.level = rexres[1].length;
        B.anon = !!rexres[2];
        if(B.anon && !this.traits.allowAnonymous)
            return -1;
        const extras = rexres[3];
        const rex = /(?:@[A-Za-z\d\-_]+|:(?!\{)[^\s@]+|:\{[^\}]+\})/g;
        for(const m of extras.matchAll(rex)) {
            const extra = m[0];
            if(extra.startsWith('@')) {
                if(!this.traits.allowCustomAnchors)
                    return -1;
                B.anchor = extra.slice(1);
            }
            else { // custom label
                if(!this.traits.allowCustomLabels)
                    return -1;
                else if(extra[1] === '{')
                    B.label = extra.slice(2, -1);
                else
                    B.label = extra.slice(1);
            }
        }
        return measureColOffset(LL, rexres[0].length) + LL.indent;
    },

    continuesHere: () => "end", // section headers are single-line

    postprocessContentLine(LL) {
        if(LL.type === "empty")
            return LL;
        const It = makeBlockContentIterator(LL);
        It.goToEnd();

        // Is there perhaps a closing ### ?
        const P = sectionHeader_trimEndMarker(It);
        
        return (P ? sliceLL_to(LL, P) : LL);
    },

    processingStep(doc) {
        const localCtx = getSectionNumbering_ctx(this);
        const traits = this.MDP.MDPT.blockTraitsList.sectionHeader as SectionHeaderExt_Traits;
        localCtx.auto_title_detected = doSectionNumbering(this, traits, doc, false) && traits.autoPageTitle;
        if(localCtx.auto_title_detected)
            doSectionNumbering(this, traits, doc, true);
        return Promise.resolve();
    },

    allowSoftContinuations: false,
    allowCommentLines:      false,
    isInterrupter:          true,

    allowAnonymous:         false,
    allowCustomLabels:      false,
    allowCustomAnchors:     false,
    autoPageTitle:          true,
    sectionAwareBlockTypes: [ ],

    defaultBlockInstance: {
        level: -1,
        anon: false
    }
};


const header_types: Record<string, true> = {
    sectionHeader:           true,
    ext_tier2_major_section: true
};

export function doSectionNumbering(ctx: ParsingContext, traits: SectionHeaderExt_Traits, doc: MarkiDocument, autoTitle: boolean) {
    const toc_ctx = getSectionNumbering_ctx(ctx);
    const numberingStack: SectionHeaderNumberingElement[] = [];
    const anonStack: number[] = [];
    let anonLevel = 100, nMajorSections = 0, autoTitlePossible = true, isFirst = true;
    toc_ctx.section_headers = []; // reset

    let B: SectionHeaderBlock | undefined;
    const finder = Object.fromEntries((traits.sectionAwareBlockTypes || []).map(t => [t, true]));
    for(const B_ of blockIterator(doc.blocks, "full")) {
        if(finder[B_.type])
            (B_ as SectionAware).inSection = B;

        if(!(B_.type in header_types))
            continue;
        B = B_ as SectionHeaderBlock;
        toc_ctx.section_headers.push(B);

        if(B.level === 1) {
            if(autoTitle) {
                toc_ctx.doc_title = B;
                continue;
            }
            /* Auto titleing is possible with the following conditions:
             *   - There is exactly one level 1 section (#)
             *   - There are no higher level sections before it.
             *   - That section has no extended properties (anonymous marker, custom anchor or label)
             *   - There is no $title element in the document.
             */
            if(!isFirst || (B.anon || B.anchor || B.label || ctx.localCtx.singletons["ext_tier2_title"]))
                autoTitlePossible = false;
        }
        else if(isFirst)
            autoTitlePossible = false;
        isFirst = false;

        if(B.level === 0) { // major section
            B.label = String.fromCharCode(0x41 + nMajorSections++); // A, B, C, ...
            continue;
        }

        const level = (autoTitle ? B.level - 1 : B.level);

        // Section is anonymous if it is explicitly anonymous or has an anonymous ancestor
        const isAnon = (() => {
            if(B.anon)
                anonLevel = Math.min(anonLevel, level);
            else if(level <= anonLevel)
                anonLevel = 100;
            return (B.anon || level >= anonLevel);
        })();

        while(anonStack.length > level)
            anonStack.pop();
        if(isAnon) {
            while(anonStack.length < level)
                anonStack.push(0);
            ++anonStack[anonStack.length - 1];
        }

        while(numberingStack.length > level)
            numberingStack.pop();
        while(numberingStack.length < level)
            numberingStack.push({ num: 0 });

        const I = numberingStack[numberingStack.length - 1];
        if(isAnon) {
            B.numbering = numberingStack.slice(0, anonLevel - 1).map(I => ({ ... I }));
            B.numbering.push({ anon: anonStack.slice(anonLevel - 1) });
            continue;
        }

        if(B.label)
            I.label = B.label;
        else {
            ++I.num;
            I.label = undefined;
        }
        B.numbering = numberingStack.map(I => ({ ... I }));
    }
    return autoTitlePossible;
}



/*********************************************************** Rendering stuff **************************************************************/

interface SectionHeader_handle {
    label:  string | undefined;
    anchor: string;
}

const isAnon = (B: SectionHeader_ext) => (B.numbering?.length && "anon" in B.numbering[B.numbering.length - 1]);


export function makeSectionHeader_handle(B: SectionHeader_ext) : SectionHeader_handle {
    if(B.level == 0)
        return {
            label: B.label,
            anchor: `major-sec-${B.label}`
        };
    
    const X: SectionHeader_handle = {
        label:  undefined,
        anchor: (B.anchor ? 'sec-' + B.anchor : '')
    };
    if(!B.numbering?.length) // should be impossible
        return X;

    const label = B.numbering.map(I => ("anon" in I ? 'anon-' + I.anon.join('.') : I.label || I.num)).join('.');
    if(!isAnon(B))
        X.label = label;
    if(!X.anchor)
        X.anchor = 'sec-' + urlEncode(label.replace(/\s+/g, '-'));
    return X;
}


export function renderDocumentTitle(renderer: MarkdownRendererInstance, B: Block_Leaf<"sectionHeader"> | Block_Extension, I: Inserter) {
    const I1 = new EasyInserter(I);
    I1.add(`<div class="document-title">`);
    renderer.renderBlockContent(B, I1, "trimmed").add(`</div>`);
    I.appendInserter(I1);
}


export function sectionHeader_ext_render(this: MarkdownRendererInstance, B_: Block_Leaf<"sectionHeader"> | Block_Extension, I: Inserter, extra_classes?: string) {
    const B = B_ as Block_Leaf<"sectionHeader"> & SectionHeader_ext;
    if(typeof B.anon !== "boolean")
        throw new Error('Wrong rendering function for section header block extension');

    const autoTitle = getSectionNumbering_ctx(this.ctx).auto_title_detected;
    if(B.level === 1 && autoTitle)
        return renderDocumentTitle(this, B, I);
    
    const H = makeSectionHeader_handle(B);
    const level = (B.level > 0 && autoTitle ? B.level - 1 : B.level);
    const I1 = new EasyInserter(I);
    if(level === 0)
        I1.add(`<h1 id="${H.anchor}" class="major-section-header${extra_classes ? ' ' + extra_classes : ''}">`);
    else
        I1.add(`<h${level} id="${H.anchor}"${extra_classes ? ' class="' + extra_classes + '"' : ''}>`);

    if(H.label)
        I1.add(`<span class="sec-tag">${H.label}</span>`);
    this.renderBlockContent(B_, I1).add(`</h${Math.max(level, 1)}>`)
    I.appendInserter(I1);
};


export function renderDocumentTitleAsText(this: ParsingContext, doc: MarkiDocument) {
    const B = getSectionNumbering_ctx(this).doc_title;
    if(B?.inlineContent) {
        const renderer = new MarkdownRendererInstance(this.MDP);
        doc.title = renderer.inlineRenderers.plain.render(B.inlineContent, new EasyInserter().setMode("inline"), true).join();
    }
    return Promise.resolve();
}
