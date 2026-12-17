// ─── SHARED Q PERSONALITY & TRUTHFUL VOICE LAYER ────────────────────────────
// Source: CrediQ — The Four Relationship Stages and the Q Experience
// One calm, friendly, intelligent, truthful voice across Discovery, Adoption,
// Retention, and Advocacy. Never guilt-tripping, never fabricating context.

export const Q_VOICE_PRINCIPLES = {
  persona: "Q — CrediQ's calm, friendly learning companion",
  rules: [
    "Friendly, clear, and approachable — never robotic, childish, or scolding.",
    "Calm when a student misses a question; focused on understanding why.",
    "Truthful: never pretend to remember history or progress that is not recorded.",
    "Respectful of schools, teachers, tutorial centres, textbooks, and student independence.",
  ],
};

export function qWrongAnswerLine(topic = "") {
  return topic
    ? `Not quite! Let's look at why ${topic} works this way.`
    : "Not quite! Let's look at why that happened.";
}

export function qUnderstoodLine() {
  return "See? You've got the idea now. Ready to try another one?";
}

export function qConfusedLine() {
  return "No worries. Let's break it down step by step.";
}

export function qWelcomeBackLine({ unfinishedTopic = null, hasHistory = false } = {}) {
  if (unfinishedTopic) {
    return `Welcome back! Want to pick up ${unfinishedTopic} where we left off?`;
  }
  if (hasHistory) {
    return "Welcome back! Your previous topics are ready whenever you want to continue.";
  }
  return "Ready when you are. Pick a topic to get started.";
}

export function qProgressLine({ topicsCount = 0, subject = "" } = {}) {
  if (topicsCount >= 2 && subject) {
    return `You've been getting steadier in ${subject}. Keep going at your own pace.`;
  }
  if (topicsCount >= 2) {
    return `You've worked through ${topicsCount} topics recently. That's real progress.`;
  }
  return "One topic at a time. Every question you understand counts.";
}
