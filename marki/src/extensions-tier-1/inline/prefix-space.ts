import { ExtInlEltTraits } from "../../traits.js";

/* This element is not used in Marki. It is provided as a utility for any extension
 * that wants to give meaning to leading space in block content.
 * Example: Preformatted content
 */

export type LinePrefixSpace = {
    content: string;
}

export const ext_tier1_prefix_space_traits: ExtInlEltTraits<LinePrefixSpace> = {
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
        type:    "ext_tier1_prefix_space",
        content: ''
    }
};
