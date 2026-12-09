"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Mascot } from "@/components/mascot/mascot";
import { Button } from "@/components/ui/button";
import { Badge, Card, Field, TextArea, TextInput } from "@/components/ui/bits";
import { MASCOT_ACCESSORIES, MASCOT_BODIES, MASCOT_EARS, MASCOT_HATS, MASCOT_SWATCHES, defaultMascot, type MascotConfig, type MascotState } from "@/lib/mascot";

type Template = { key: string; name: string; description: string; instructions: string; tools: string[]; mascot: MascotConfig };

const QUESTIONS = [
  { id: "purpose", label: "Purpose", hint: "What is this agent for?" },
  { id: "jobs", label: "Jobs", hint: "Which jobs should it take, and which should it refuse?" },
  { id: "audience", label: "Audience", hint: "Who will read what it writes?" },
  { id: "tone", label: "Tone", hint: "How should it sound?" },
  { id: "tools", label: "Tools", hint: "Which studios and tools may it use?" },
  { id: "models", label: "Models", hint: "Should Northstar pick, or is one model locked?" },
  { id: "memory", label: "Memory", hint: "What should it remember after the chat ends?" },
  { id: "access", label: "Access", hint: "What may it touch on this PC?" },
  { id: "limitations", label: "Limitations", hint: "What must it never do on its own?" },
  { id: "approval", label: "Approval rules", hint: "Which actions always wait for a card?" },
  { id: "questions", label: "Questions to ask", hint: "What should it ask before it starts?" },
  { id: "schedules", label: "Schedules", hint: "When should a routine run, and when should it stay quiet?" },
  { id: "collaborators", label: "Collaborators", hint: "Which other agents can it hand work to?" },
  { id: "success", label: "Success criteria", hint: "How will you know the result is good enough?" },
] as const;

const SUGGESTED: Record<string, string> = {
  purpose: "Finish the task in front of the person without inventing a second one.",
  jobs: "Research, draft, and hand the result back with the source named.",
  audience: "The person who opened this workspace.",
  tone: "Specific, short, and calm.",
  tools: "Documents and search. Sending and paying stay off.",
  models: "Northstar picks. Lock a model only when the job needs it.",
  memory: "Remember the project name and the decision, not the whole chat.",
  access: "This PC through the Desktop Helper. No cloud computer.",
  limitations: "Do not send, pay, delete, or book without an approval card.",
  approval: "Ask before a write, a terminal command, or a message.",
  questions: "Ask who it is for and what the first screen must do.",
  schedules: "Weekday morning, and stay quiet if nothing changed.",
  collaborators: "Hand research to Ada and decks to Ivo.",
  success: "The person can use the result without asking what it means.",
};

export function AgentWizard() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [name, setName] = useState("Piper");
  const [instructions, setInstructions] = useState("Help with the task in front of you. Be specific.");
  const [tools, setTools] = useState<string[]>(["document"]);
  const [mascot, setMascot] = useState<MascotConfig>(defaultMascot(3));
  const [preview, setPreview] = useState<MascotState>("idle");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [modelRef, setModelRef] = useState("auto");
  const [memory, setMemory] = useState("");
  const [routine, setRoutine] = useState("every Monday 9am");
  const [voice, setVoice] = useState("alloy");
  const last = QUESTIONS.length + 1;

  useEffect(() => {
    void fetch("/api/agents").then((response) => response.json()).then((body) => {
      const list = (body.templates ?? []) as Template[];
      setTemplates(list);
      const key = new URLSearchParams(window.location.search).get("template");
      const chosen = key ? list.find((item) => item.key === key) : undefined;
      if (chosen) apply(chosen);
    }).catch(() => setTemplates([]));
  }, []);

  function apply(template: Template) {
    setName(template.name);
    setInstructions(template.instructions);
    setTools(template.tools);
    setMascot(template.mascot);
    setAnswers({
      ...SUGGESTED,
      purpose: template.description,
      jobs: template.instructions,
      tools: template.tools.join(", "),
    });
    setStep(1);
  }

  function suggest(id: string) {
    setAnswers((current) => ({ ...current, [id]: SUGGESTED[id] ?? "" }));
  }

  async function create() {
    const brief = QUESTIONS.map((question) => `${question.label}: ${answers[question.id] || SUGGESTED[question.id]}`).join("\n");
    const response = await fetch("/api/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        instructions: `${instructions}\n\n${brief}`,
        mascot,
        tools,
        modelRef,
        voice: { voice, rate: 1, pushToTalk: false },
        memory: memory || undefined,
        routine: routine ? { cron: routine, prompt: `Run ${name}'s routine.` } : undefined,
        permissions: Object.fromEntries(tools.map((tool) => [tool, "allow"])),
        skills: ["presentation-designer"],
      }),
    });
    const body = await response.json();
    if (!response.ok) return setError(body.error || "Could not create the agent.");
    router.push(`/agents/${body.id}`);
  }

  const question = step > 0 && step <= QUESTIONS.length ? QUESTIONS[step - 1] : null;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">New agent</h1>
      <p className="mt-2 text-sm text-muted">Step {step + 1} of {last + 1}. {step === 0 ? "Choose a template." : question ? question.label : "Mascot"}</p>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full bg-emerald" style={{ width: `${((step + 1) / (last + 1)) * 100}%` }} /></div>
      {step === 0 ? (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {templates.map((template) => (
            <li key={template.key}>
              <button type="button" className="h-full w-full text-left" onClick={() => apply(template)}>
                <Card>
                  <div className="flex items-center gap-3">
                    <Mascot config={template.mascot} size={48} state="idle" label="" />
                    <div>
                      <p className="font-medium">{template.name}</p>
                      <p className="text-sm text-muted">{template.description}</p>
                    </div>
                  </div>
                </Card>
              </button>
            </li>
          ))}
          <li>
            <button type="button" className="h-full w-full text-left" onClick={() => setStep(1)}>
              <Card><p className="font-medium">Blank</p><p className="text-sm text-muted">Answer each question yourself. Suggested answers stay one click away.</p></Card>
            </button>
          </li>
        </ul>
      ) : null}
      {question ? (
        <Card className="mt-6 grid gap-3">
          <Field label={question.label} hint={question.hint}>
            <TextArea value={answers[question.id] ?? ""} onChange={(event) => setAnswers((current) => ({ ...current, [question.id]: event.target.value }))} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setStep(step - 1)}>Back</Button>
            <Button variant="secondary" onClick={() => suggest(question.id)}>Suggest an answer</Button>
            <Button onClick={() => setStep(step + 1)}>Next</Button>
          </div>
        </Card>
      ) : null}
      {step === last ? (
        <div className="mt-6 grid gap-4 md:grid-cols-[200px_1fr]">
          <Card className="flex flex-col items-center">
            <Mascot config={mascot} state={preview} size={140} label={name} />
            <div className="mt-3 flex flex-wrap justify-center gap-1">
              {(["idle", "thinking", "success"] as MascotState[]).map((item) => <Button key={item} size="sm" variant={preview === item ? "default" : "secondary"} onClick={() => setPreview(item)}>{item}</Button>)}
            </div>
          </Card>
          <Card className="grid gap-3">
            <Field label="Name"><TextInput value={name} onChange={(event) => setName(event.target.value)} /></Field>
            <Field label="Model"><TextInput aria-label="Model" value={modelRef} onChange={(event) => setModelRef(event.target.value)} placeholder="auto" /></Field>
            <Field label="Voice"><TextInput aria-label="Voice" value={voice} onChange={(event) => setVoice(event.target.value)} /></Field>
            <Field label="Memory"><TextArea aria-label="Memory" value={memory} onChange={(event) => setMemory(event.target.value)} placeholder="Remember that…" className="min-h-16" /></Field>
            <Field label="Routine"><TextInput aria-label="Routine" value={routine} onChange={(event) => setRoutine(event.target.value)} placeholder="every Monday 9am" /></Field>
            <div className="flex flex-wrap gap-2">{tools.map((tool) => <Badge key={tool}>{tool}</Badge>)}</div>
            <div className="flex flex-wrap gap-2">{MASCOT_BODIES.map((body) => <Button key={body} size="sm" variant="secondary" onClick={() => setMascot((current) => ({ ...current, body }))}>{body}</Button>)}</div>
            <div className="flex flex-wrap gap-2">{MASCOT_EARS.map((ears) => <Button key={ears} size="sm" variant="secondary" onClick={() => setMascot((current) => ({ ...current, ears }))}>{ears}</Button>)}</div>
            <div className="flex flex-wrap gap-2">{MASCOT_HATS.map((hat) => <Button key={hat} size="sm" variant="secondary" onClick={() => setMascot((current) => ({ ...current, hat }))}>{hat}</Button>)}</div>
            <div className="flex flex-wrap gap-2">{MASCOT_ACCESSORIES.map((accessory) => <Button key={accessory} size="sm" variant="secondary" onClick={() => setMascot((current) => ({ ...current, accessory }))}>{accessory}</Button>)}</div>
            <div className="flex flex-wrap gap-2">{MASCOT_SWATCHES.map((color) => <button type="button" key={color} aria-label={color} className="h-8 w-8 rounded-full border border-line" style={{ background: color }} onClick={() => setMascot((current) => ({ ...current, color }))} />)}</div>
            {error ? <p className="text-sm text-danger">{error}</p> : null}
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setStep(step - 1)}>Back</Button>
              <Button onClick={() => void create()}>Create {name}</Button>
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
