import { PrismaClient } from "@prisma/client";
import { hash } from "bcryptjs";
import { AGENT_TEMPLATES } from "../lib/agents/templates";
import { buildOutline } from "../lib/slides/outline";
import { draftDocument } from "../lib/docs/export";
import { generateSite, questionsFor } from "../lib/sites/generate";

const prisma = new PrismaClient();

async function main() {
  const hosted = process.env.HOSTED === "true" || process.env.HOSTED === "1";
  const email = process.env.DEMO_EMAIL || "maya@kibotai.app";
  const password = process.env.DEMO_PASSWORD || "kibotai-demo";
  if (hosted && (process.env.SEED_DEMO !== "true" || password === "kibotai-demo")) {
    console.log("Skipping demo seed on a hosted deploy.");
    return;
  }
  const legacy = await prisma.user.findUnique({ where: { email: "maya@vela.app" } });
  if (legacy && email !== legacy.email) {
    const taken = await prisma.user.findUnique({ where: { email } });
    if (!taken) {
      await prisma.user.update({ where: { id: legacy.id }, data: { email, passwordHash: await hash(password, 10) } });
    }
  }
  const user = await prisma.user.upsert({
    where: { email },
    update: { onboarded: true, plan: "Paid", allowance: 2_000_000 },
    create: {
      email,
      name: "Maya Ellison",
      passwordHash: await hash(password, 10),
      plan: "Paid",
      allowance: 2_000_000,
      onboarded: true,
    },
  });

  const now = new Date();
  const yesterday = new Date(now.getTime() - 26 * 60 * 60 * 1000);
  const agents = [];
  for (const [index, template] of AGENT_TEMPLATES.slice(0, 2).entries()) {
    const agent = await prisma.agent.upsert({
      where: { id: `seed_agent_${template.key}` },
      update: {},
      create: {
        id: `seed_agent_${template.key}`,
        userId: user.id,
        name: template.name,
        description: template.description,
        instructions: template.instructions,
        tools: JSON.stringify(template.tools),
        mascot: JSON.stringify(template.mascot),
        templateKey: template.key,
      },
    });
    agents.push(agent);
    if (index === 0) {
      await prisma.memory.upsert({
        where: { id: "seed_memory_ada" },
        update: {},
        create: { id: "seed_memory_ada", agentId: agent.id, content: "Maya prefers short sentences and linen, not cotton, in examples." },
      });
    }
  }

  const chat = await prisma.conversation.upsert({
    where: { id: "seed_chat_today" },
    update: { activityAt: now },
    create: { id: "seed_chat_today", userId: user.id, title: "Linen campaign headlines", kind: "chat", activityAt: now },
  });
  await prisma.message.upsert({
    where: { id: "seed_msg_user" },
    update: {},
    create: { id: "seed_msg_user", conversationId: chat.id, role: "user", content: "Give me three headlines for a washed-linen campaign." },
  });
  await prisma.message.upsert({
    where: { id: "seed_msg_assistant" },
    update: {},
    create: { id: "seed_msg_assistant", conversationId: chat.id, role: "assistant", content: "1. Washed once, softer forever.\n2. Flax that already knows your weather.\n3. The sheet that gets better after laundry." },
  });

  const older = await prisma.conversation.upsert({
    where: { id: "seed_chat_yesterday" },
    update: { activityAt: yesterday },
    create: { id: "seed_chat_yesterday", userId: user.id, title: "Tone of the shop letter", kind: "chat", activityAt: yesterday },
  });
  await prisma.message.upsert({
    where: { id: "seed_msg_y" },
    update: {},
    create: { id: "seed_msg_y", conversationId: older.id, role: "user", content: "Keep the letter warm and specific." },
  });

  const outline = buildOutline("Pitch Harbor Goods, a washed-linen shop, to patient investors.", 5, "Professional");
  await prisma.deck.upsert({
    where: { id: "seed_deck" },
    update: { activityAt: now, outlineJson: JSON.stringify(outline), count: outline.length },
    create: {
      id: "seed_deck",
      userId: user.id,
      title: "Harbor Goods",
      prompt: "Pitch Harbor Goods, a washed-linen shop, to patient investors.",
      outlineJson: JSON.stringify(outline),
      count: 5,
      status: "outline",
      activityAt: now,
    },
  });

  const doc = draftDocument("A one-page brief for the spring linen drop.");
  await prisma.document.upsert({
    where: { id: "seed_doc" },
    update: {},
    create: { id: "seed_doc", userId: user.id, title: doc.title, prompt: "A one-page brief for the spring linen drop.", markdown: doc.markdown, activityAt: yesterday },
  });

  const brief = "A linen shop called Harbor Goods that sells washed flax bedding.";
  const built = generateSite({
    brief,
    answers: { audience: "Customers", goal: "Explain the offer", tone: "Quiet and editorial", pages: "Home, About, Contact" },
  });
  await prisma.website.upsert({
    where: { id: "seed_site" },
    update: { filesJson: JSON.stringify(built.files), hideBadge: true },
    create: {
      id: "seed_site",
      userId: user.id,
      name: "Harbor Goods",
      slug: "harbor-goods",
      brief,
      status: "ready",
      filesJson: JSON.stringify(built.files),
      questionsJson: JSON.stringify(questionsFor(brief)),
      answersJson: JSON.stringify({ audience: "Customers", goal: "Explain the offer", tone: "Quiet and editorial", pages: "Home, About, Contact" }),
      warningsJson: JSON.stringify(built.warnings),
      awake: false,
      published: false,
      hideBadge: true,
      activityAt: now,
    },
  });

  await prisma.project.upsert({
    where: { id: "seed_project" },
    update: {},
    create: {
      id: "seed_project",
      userId: user.id,
      name: "Spring launch",
      description: "Copy, a deck, and the shop site for the April drop.",
      agentIds: JSON.stringify(agents.map((agent) => agent.id)),
      activityAt: yesterday,
      files: { create: [{ id: "seed_file", name: "notes.md", content: "Lead with the wash, not the thread count." }] },
    },
  });

  const library = [
    { id: "seed_lib_linen", kind: "image", title: "Coast at dusk", href: "/images/seed_lib_linen", preview: "/studio/photos/coast.webp", activityAt: yesterday },
    { id: "seed_lib_harbor", kind: "image", title: "From orbit", href: "/images/seed_lib_harbor", preview: "/studio/photos/astro.webp", activityAt: yesterday },
    { id: "seed_lib_portrait", kind: "image", title: "Portrait", href: "/images/seed_lib_portrait", preview: "/studio/photos/portrait.webp", activityAt: now },
    { id: "seed_lib_meadow", kind: "image", title: "Meadow", href: "/images/seed_lib_meadow", preview: "/studio/photos/meadow.webp", activityAt: now },
    { id: "seed_lib_deck", kind: "deck", title: "Harbor Goods", href: "/slides/seed_deck", preview: null, activityAt: now, refId: "seed_deck" },
    { id: "seed_lib_doc", kind: "doc", title: doc.title, href: "/documents/seed_doc", preview: null, activityAt: yesterday, refId: "seed_doc" },
    { id: "seed_lib_site", kind: "site", title: "Harbor Goods", href: "/websites/seed_site", preview: null, activityAt: now, refId: "seed_site" },
  ];
  for (const item of library) {
    await prisma.libraryItem.upsert({
      where: { id: item.id },
      update: { activityAt: item.activityAt, preview: item.preview, title: item.title },
      create: { ...item, userId: user.id, sample: item.kind === "image", metaJson: "{}", refId: "refId" in item ? item.refId : null },
    });
  }

  await prisma.usageEvent.upsert({
    where: { id: "seed_usage" },
    update: {},
    create: { id: "seed_usage", userId: user.id, provider: "local", modelId: "northstar", useCase: "chat", promptTokens: 120000, completionTokens: 60000 },
  });
}

main().finally(() => prisma.$disconnect());
