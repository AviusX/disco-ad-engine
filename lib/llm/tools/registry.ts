import type { AnyTool } from "./tool";
import { getClarifications } from "./get-clarifications";
import { flagOutOfScope } from "./flag-out-of-scope";
import { searchPublishers } from "./search-publishers";
import { searchPersonas } from "./search-personas";
import { buildCampaignPlan } from "./build-campaign-plan";

/**
 * The agent's entire view of what it can do. Adding a capability means adding a
 * file and one entry here; the runner never changes. A future
 * `render_creative_visual` tool slots in exactly this way.
 */
const ALL: AnyTool[] = [
  getClarifications,
  flagOutOfScope,
  searchPublishers,
  searchPersonas,
  buildCampaignPlan,
];

export type ToolName =
  | "get_clarifications"
  | "flag_out_of_scope"
  | "search_publishers"
  | "search_personas"
  | "build_campaign_plan";

/** Phases expose different subsets, so each call site grants least privilege. */
export function toolsFor(names: ToolName[]): AnyTool[] {
  return names.map((name) => {
    const tool = ALL.find((t) => t.name === name);
    if (!tool) throw new Error(`Unknown tool: ${name}`);
    return tool;
  });
}

export const CLARIFY_TOOLS: ToolName[] = ["get_clarifications", "flag_out_of_scope"];
export const PLANNING_TOOLS: ToolName[] = [
  "search_publishers",
  "search_personas",
  "build_campaign_plan",
];
