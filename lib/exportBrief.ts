type BriefValue = string | string[] | undefined;

export type Brief = Record<string, BriefValue>;

const LABELS: Record<string, string> = {
  goal: "Goal",
  deliverables: "Deliverables",
  timeline: "Timeline",
  budget: "Budget",
  tech: "Tech",
  dod: "Definition of done",
};

/** Turns the brief object into plain text that is easy to paste. */
export function briefToText(brief: Brief): string {
  const lines = Object.entries(LABELS).map(([key, label]) => {
    const value = brief[key];
    const text = Array.isArray(value) ? value.join("; ") : value;
    return `${label}: ${text || "To be confirmed"}`;
  });

  return ["Project Brief", "-------------", ...lines].join("\n");
}

/** Turns the client questions into a numbered list that is easy to paste. */
export function questionsToText(questions: string[]): string {
  const lines = questions.map((q, i) => `${i + 1}. ${q}`);
  return ["Questions for the Client", "-------------------------", ...lines].join("\n");
}
/** Copies the brief and the questions into one message. */
export function allToText(brief: Brief, questions: string[]): string {
  return [briefToText(brief), "", questionsToText(questions)].join("\n");
}

/** Saves text as a file in the browser. */
export function downloadText(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
