export type PlanNode = { id: string; dependsOn: string[] };

/** Independent steps share a wave. A step waits until every dependency is in an earlier wave. */
export function waves(steps: PlanNode[]) {
  const remaining = steps.map((step) => ({ ...step, dependsOn: [...step.dependsOn] }));
  const done = new Set<string>();
  const groups: string[][] = [];
  let guard = 0;
  while (remaining.length && guard < steps.length + 2) {
    const ready = remaining.filter((step) => step.dependsOn.every((id) => done.has(id)));
    if (!ready.length) break;
    groups.push(ready.map((step) => step.id));
    for (const step of ready) done.add(step.id);
    for (const step of ready) {
      const index = remaining.findIndex((item) => item.id === step.id);
      if (index >= 0) remaining.splice(index, 1);
    }
    guard += 1;
  }
  if (remaining.length) groups.push(remaining.map((step) => step.id));
  return groups;
}

export type Review = { agent: string; text: string; issues: string[] };

export function reviewOutputs(goal: string, outputs: { agent: string; text: string }[]): Review[] {
  return outputs.map((output) => {
    const issues: string[] = [];
    if (!output.text.trim()) issues.push("Empty result.");
    if (/\b\d+(?:\.\d+)?%/.test(output.text) && !/\[placeholder\]|source:/i.test(output.text)) issues.push("A percentage is not sourced.");
    if (output.text.length < 12) issues.push("The result is too thin for the goal.");
    if (!output.text.toLowerCase().split(/\W+/).some((word) => goal.toLowerCase().includes(word) && word.length > 3)) {
      issues.push("The result does not mention the goal.");
    }
    return { agent: output.agent, text: output.text, issues };
  });
}

/** Two agents conflict when they assert opposite directions on the same words. */
export function conflicts(outputs: { agent: string; text: string }[]) {
  const found: { a: string; b: string; note: string }[] = [];
  const pairs: [RegExp, RegExp, string][] = [
    [/\bincrease/i, /\bdecrease/i, "increase vs decrease"],
    [/\bapprove/i, /\breject/i, "approve vs reject"],
    [/\byes\b/i, /\bno\b/i, "yes vs no"],
  ];
  for (let i = 0; i < outputs.length; i += 1) {
    for (let j = i + 1; j < outputs.length; j += 1) {
      for (const [left, right, note] of pairs) {
        const a = outputs[i].text;
        const b = outputs[j].text;
        if ((left.test(a) && right.test(b)) || (right.test(a) && left.test(b))) {
          found.push({ a: outputs[i].agent, b: outputs[j].agent, note });
        }
      }
    }
  }
  return found;
}

export function resolveConflict(note: string) {
  return `Hold both claims. Ask which source supports "${note}" before either is treated as decided.`;
}
