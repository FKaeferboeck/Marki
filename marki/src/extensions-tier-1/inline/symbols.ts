import { MarkdownParserTraits } from "../../markdown-parser.js";
import { ExtInlEltType, InlineElement } from "../../markdown-types.js";
import { MarkdownRendererTraits } from "../../renderer/renderer.js";
import { ExtInlEltTraits } from "../../traits.js";

const name: ExtInlEltType = "ext_tier2_special_symbol";

interface SpecialSymbol {
    symbol: string;
    showAs: string;
}

export interface SpecialSymbolsTraits_Extra {
    specialSymbols: Record<string, [string, string][]>;
}


const ext_tier2_special_symbol_traits: ExtInlEltTraits<SpecialSymbol, SpecialSymbolsTraits_Extra> = {
    startChars: traits => Object.keys(traits.specialSymbols),

    parse(It, B) {
        const candidates = this.traits.specialSymbols[It.peek() as string];
        for(const s of candidates)
            if(It.startsWith(s[0], true)) {
                B.symbol = s[0];
                B.showAs = s[1];
                return true;
            }
        return false;
    },

    specialSymbols: {
        '!': [
            ['!=',   '&ne;']
        ],
        '-': [
            ['-->',  '&rarr;'],
            ['->',   '&rarr;']
        ],
        '<': [
            ['<-->', '&harr;'],
            ['<->',  '&harr;'],
            ['<==>', '&hArr;'],
            ['<==',  '&lArr;'],
            ['<=>',  '&hArr;'],
            ['<=',   '&le;'], // less-or-equal is more likely than left-facing double arrow
            ['<>',   '&ne;'], // SQL style inequality
            ['<--',  '&larr;'],
            ['<-',   '&larr;']
        ],
        '=': [
            ['==>',  '&#x21D2;'],
            ['=>',   '&#x21D2;']
        ],
        '>': [
            ['>=',   '&ge;']
        ]
    },

    defaultElementInstance: {
        type:   name,
        symbol: '',
        showAs: ''
    },

    clone() {
        const specialSymbols = Object.fromEntries(Object.entries(this.specialSymbols).map(P => [ P[0], P[1].map(p => [ p[0], p[1] ] as [string, string])]));
        return { ... this,  specialSymbols };
    }
};


export function register_SpecialSymbol(MDPT: MarkdownParserTraits, MDR?: MarkdownRendererTraits) {
    MDPT.inlineParser_standard.traits[name] = ext_tier2_special_symbol_traits;

    if(MDR)
        MDR.inlineHandlers.normal.elementHandlers[name] = function(elt, I) {
            const X = elt as InlineElement<ExtInlEltType> & SpecialSymbol;
            I.add(X.showAs);
        };
}
