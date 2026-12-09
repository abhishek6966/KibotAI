# Assistant capabilities

Agents run on your PC through the Desktop Helper. There is no cloud computer.

Provider features stay off until the matching key is set on the server. The browser never stores those secrets. Settings → Connectors shows which key is missing and can grant or revoke each connector per agent.

| Capability | Key |
| --- | --- |
| Gmail, Calendar, Drive, Sheets | `GOOGLE_CLIENT_ID` |
| Notion | `NOTION_CLIENT_ID` |
| Slack | `SLACK_CLIENT_ID` |
| GitHub, including opening a pull request | `GITHUB_CLIENT_ID` |
| Figma | `FIGMA_CLIENT_ID` |
| Canva | `CANVA_CLIENT_ID` |
| Outlook | `MICROSOFT_CLIENT_ID` |
| Phone calls | `TWILIO_AUTH_TOKEN` |
| Meeting transcripts | `MEETING_BOT_KEY` |
| MCP | A URL (`https://` or `http://`) or a single program name for stdio. No shell syntax. |

Messages, pull requests, and meeting invites are drafts. Send, Edit, and Discard are explicit. Nothing is sent on its own. A call or a meeting join waits for approval. The meeting gets a consent line: the bot is transcribing for the person who invited it.

Purchases and bookings wait on an approval card. Card numbers live in the encrypted vault and are filled by the helper. The model sees vault names only.

Routines can fire on a cron, a new email, a webhook, a GitHub event, a file change, or a website change. If nothing new arrived, a quiet routine records “Nothing new” and does not speak.

Image, video, voice memo, and speech-to-text use the model key you already saved for that job. Video understanding needs a multimodal key. If it is missing, the studio says so.
