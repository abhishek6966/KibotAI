export type AssistantFacts = {
  chat: boolean;
  image: boolean;
  video: boolean;
  routines: number;
};

export type AssistantLink = { href: string; label: string };

export type AssistantCapability = {
  id: "connectors" | "routines" | "drafts" | "media" | "meetings";
  title: string;
  today: string;
  needs: string;
  links: AssistantLink[];
};

const keysLink: AssistantLink = { href: "/settings/keys", label: "API keys" };

function mediaNeeds(facts: AssistantFacts) {
  if (facts.image && facts.video) {
    return "Image and video models are saved. A studio still shows a file only after one is stored.";
  }
  if (facts.image) return "An image model is saved. Video still needs a key such as Gemini Veo or OpenAI Sora.";
  if (facts.video) return "A video model is saved. Images still need a key from OpenAI, Gemini, Fal, Together, or Replicate.";
  return "An image key (OpenAI, Gemini, Fal, Together, or Replicate) and a video key (Gemini Veo or OpenAI Sora).";
}

/** Honest map of assistant work this workspace can do today. Links are real screens only. */
export function assistantCapabilities(facts: AssistantFacts): AssistantCapability[] {
  const routineCount = Math.max(0, facts.routines);
  return [
    {
      id: "connectors",
      title: "Connectors",
      today: "Gmail, Calendar, Drive, Sheets, Notion, Slack, GitHub, Figma, Canva, and Outlook are listed in Settings. Each grant is per agent and starts denied. MCP accepts an http(s) URL or a single program name.",
      needs: "The matching server key, such as GOOGLE_CLIENT_ID or SLACK_CLIENT_ID. The browser never stores it. Revoke is on the same screen.",
      links: [{ href: "/settings/connectors", label: "Connectors" }],
    },
    {
      id: "routines",
      title: "Routines",
      today:
        routineCount > 0
          ? `${routineCount} ${routineCount === 1 ? "routine is" : "routines are"} saved. Cron is edited on the agent page, not here. A schedule runs the prompt. It does not approve a send, a payment, or a delete.`
          : "Cron is edited on the agent page. Open Experts, then an agent, and set a five-field schedule. A routine runs that prompt. It does not approve a send, a payment, or a delete.",
      needs: facts.chat
        ? "A chat model is saved, so a due routine can ask it. The schedule itself is still not an approval."
        : "A chat key before a due routine can answer. Until then the worker records that a key is missing.",
      links: facts.chat ? [{ href: "/experts", label: "Open experts" }] : [{ href: "/experts", label: "Open experts" }, keysLink],
    },
    {
      id: "drafts",
      title: "Drafts",
      today: "Email, Slack, and pull requests open as a held draft with Send, Edit, and Discard. Nothing is sent until you press Send, and Send stays held when that connector’s key is missing.",
      needs: facts.chat
        ? "A chat model is saved, so a document can be rewritten by a model. The local draft still saves if that call fails."
        : "A chat key only if you want a model to rewrite the document. Slide and website outlines still draft locally.",
      links: facts.chat
        ? [
            { href: "/documents", label: "Documents" },
            { href: "/slides", label: "Slides" },
            { href: "/websites", label: "Websites" },
          ]
        : [
            { href: "/documents", label: "Documents" },
            { href: "/slides", label: "Slides" },
            { href: "/websites", label: "Websites" },
            keysLink,
          ],
    },
    {
      id: "media",
      title: "Media",
      today: "Image Studio and Video Studio write a library file only after the provider returns bytes. A missing file stays missing.",
      needs: mediaNeeds(facts),
      links:
        facts.image && facts.video
          ? [
              { href: "/images", label: "Image Studio" },
              { href: "/videos", label: "Video Studio" },
            ]
          : [
              { href: "/images", label: "Image Studio" },
              { href: "/videos", label: "Video Studio" },
              keysLink,
            ],
    },
    {
      id: "meetings",
      title: "Meetings",
      today: "A Meet, Zoom, or Teams link can be prepared for a bot. Join stays off until you approve, and the consent line says the meeting is being transcribed.",
      needs: "MEETING_BOT_KEY on the server. Without it, nothing joins.",
      links: [{ href: "/documents", label: "Draft an agenda" }, { href: "/settings/connectors", label: "Meeting bot" }],
    },
  ];
}
