import { isEOF_line, measureColOffset, standardBlockStart } from "../linify.js";
import { makeBlockContainerTraits } from "../traits.js";

export interface BlockQuote {
    prefix: string;
};


export const blockQuote_traits = makeBlockContainerTraits("blockQuote", {
    containerMode: "Container",

    startsHere(LL) {
        if(!(standardBlockStart(LL) && LL.content.startsWith('>')))
            return -1;
        return (/^>\s/.test(LL.content) ? 2 : 1) + LL.indent;
    },

    continuesHere(LL) {
        if(isEOF_line(LL))
            return "end";
        if(!standardBlockStart(LL)) // indented code blocks do not interrups block quotes
            return "soft";
        const rexres = /^>\s?/.exec(LL.content);
        if(!rexres)
            return "soft";
        return measureColOffset(LL, rexres[0].length) + LL.indent;
    },

    allowSoftContinuations: true,
    allowCommentLines: true,
    isInterrupter: true,
    defaultBlockInstance: { prefix: '' }
});
