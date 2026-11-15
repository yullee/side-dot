import { inputRules, textblockTypeInputRule } from "prosemirror-inputrules";
import type { Schema } from "prosemirror-model";

const MAX_LEVEL = 3;

// #, ##, or ### at the start of a paragraph turns it into a heading
export function headingRules(schema: Schema) {
  return inputRules({
    rules: [
      textblockTypeInputRule(
        new RegExp(`^(#{1,${MAX_LEVEL}})\\s$`),
        schema.nodes.heading,
        (match) => ({ level: match[1].length }),
      ),
    ],
  });
}
