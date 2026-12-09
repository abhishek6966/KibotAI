export function isConversationCountQuery(query: string) {
  return /\b(?:how many|count|number of|total)\b/i.test(query)
    && /\b(?:chats?|conversations?|threads?)\b/i.test(query);
}

export function extractConversationSearchTerm(query: string) {
  const cleaned = query
    .toLowerCase()
    .replace(/\b(?:please|go|open|find|search|summarize|summary|summarise|give|provide|me|my|the|all|full|entire|chat|chats|conversation|conversations|thread|threads|history|message|messages|and|of|it|from|about|for|in|to|what|did|we|discuss|say|last|recent|latest)\b/g, " ")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || null;
}

export function formatConversationCounts(counts: { chats: number; agentThreads: number; total: number }) {
  return [
    "I checked your saved KibotAI database:",
    `- Chat threads: ${counts.chats}`,
    `- Agent threads: ${counts.agentThreads}`,
    `- Total conversation threads: ${counts.total}`,
    "These are conversation records, not individual messages.",
  ].join("\n");
}
