import { ExtInlEltType } from "../../markdown-types.js";
import { ExtInlEltTraits } from "../../traits.js";

export const name_linePrefixSpace: ExtInlEltType = "ext_tier1_prefix_space";

export type LinePrefixSpace = {
    content: string;
}

export const ext_tier1_prefix_space_2traits: ExtInlEltTraits<LinePrefixSpace> = {
    startChars: [ '\n' ],

    parse(It, B) {
        const pfx = It.getPrefixSpace();
        if(!pfx)
            return false;
        It.pop();
        B.content = pfx;
        return true;
    },

    defaultElementInstance: {
        type:    name_linePrefixSpace,
        content: ''
    }
};
