/**
 * CrediQ Unified Learning Content Parser, Math Normalizer, Table Engine & Validator
 * Single source of truth for Study Notes, Worked Examples, AI Tutor, MCQ Questions/Options,
 * and Structured Theory Answers across JAMB & JUPEB.
 */

import katex from "katex";

// ─── SUBJECT CLASSIFICATION ──────────────────────────────────────────────────

const LANGUAGE_SUBJECT_RE =
  /\b(use of english|english|literature|french|igbo|yoruba|hausa|crs|christian religious|irs|islamic religious|history|government)\b/i;

const CHEMISTRY_SUBJECT_RE = /\b(chemistry|chem)\b/i;
const PHYSICS_SUBJECT_RE = /\b(physics|phy)\b/i;
const MATH_SUBJECT_RE = /\b(math|mathematics|further mathematics|statistics)\b/i;

export function getSubjectCategory(subject = "") {
  const s = String(subject || "").trim();
  if (!s) return "general";
  if (CHEMISTRY_SUBJECT_RE.test(s)) return "chemistry";
  if (PHYSICS_SUBJECT_RE.test(s)) return "physics";
  if (MATH_SUBJECT_RE.test(s)) return "mathematics";
  if (LANGUAGE_SUBJECT_RE.test(s)) return "language";
  return "general";
}

export function isLanguageSubject(subject = "") {
  return getSubjectCategory(subject) === "language";
}

// ─── LATEX SANITIZATION, REPAIR & SAFE FALLBACK ──────────────────────────────

const UNICODE_SUPER = {
  "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4",
  "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9",
  "⁻": "-", "⁺": "+", "ⁿ": "n", "ⁱ": "i",
};
const TO_UNICODE_SUPER = {
  "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴",
  "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹",
  "-": "⁻", "+": "⁺", "n": "ⁿ", "i": "ⁱ",
};
const TO_UNICODE_SUB = {
  "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄",
  "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉",
  "+": "₊", "-": "₋",
};

const SUPER_CHARS = Object.keys(UNICODE_SUPER).join("");

/**
 * Repairs common LLM/database LaTeX typos before handing to KaTeX so students
 * never see red KaTeX error commands like `\cdotp`.
 */
export function repairLatexExpression(expr) {
  if (!expr) return "";
  let s = String(expr).trim();

  // Common broken/non-standard macros emitted by LLMs
  s = s
    .replace(/\\cdotp\b/g, "\\cdot ")
    .replace(/\\cdot\s*p\b/g, "\\cdot ")
    .replace(/\\degree\b/g, "^{\\circ}")
    .replace(/°/g, "^{\\circ}")
    .replace(/\\text\s*\{([^}]*)\}/g, (_, inner) => `\\text{${inner}}`)
    // Fix stray unit glue like "m\cdot ps^{-1}" -> "m\cdot s^{-1}" (LLM typo for \cdotp)
    .replace(/([A-Za-z0-9])\s*\\cdot\s*p([A-Za-z])/g, "$1\\cdot $2")
    // Normalize chemistry arrows
    .replace(/<=>/g, "\\rightleftharpoons ")
    .replace(/⇌/g, "\\rightleftharpoons ")
    .replace(/-->/g, "\\longrightarrow ")
    // Strip trailing orphan backslash
    .replace(/\\+$/, "");

  // Balance mismatched curly braces if the LLM dropped a closing brace
  let openBraces = 0;
  for (let i = 0; i < s.length; i += 1) {
    if (s[i] === "{" && s[i - 1] !== "\\") openBraces += 1;
    else if (s[i] === "}" && s[i - 1] !== "\\") openBraces -= 1;
  }
  if (openBraces > 0) {
    s += "}".repeat(openBraces);
  } else if (openBraces < 0) {
    // Remove excess trailing closing braces
    let excess = Math.abs(openBraces);
    while (excess > 0 && s.endsWith("}")) {
      s = s.slice(0, -1);
      excess -= 1;
    }
  }

  return s;
}

/**
 * Converts a LaTeX expression into clean, human-readable Unicode plain text
 * ONLY if KaTeX still cannot parse it after repair — guarantees raw LaTeX
 * commands like `\cdot`, `\frac`, `\text`, `\sqrt` NEVER leak to students.
 */
export function latexToReadableFallback(expr) {
  if (!expr) return "";
  let s = repairLatexExpression(expr);

  // Unwrap \begin{cases}...\end{cases} into readable lines
  s = s.replace(/\\begin\{cases\}([\s\S]*?)\\end\{cases\}/g, (_, body) =>
    body
      .split(/\\\\/)
      .map((row) => row.replace(/&/g, " — ").trim())
      .filter(Boolean)
      .join("; ")
  );
  s = s.replace(/\\begin\{[a-z*]+\}|\\end\{[a-z*]+\}/gi, "");

  // Replace \text{...}, \mathrm{...}, \mathbf{...}, \operatorname{...}
  s = s.replace(/\\(?:text|mathrm|mathbf|mathit|operatorname|rm)\{([^}]*)\}/g, "$1");

  // Fractions \frac{a}{b} -> (a)/(b)
  for (let pass = 0; pass < 3; pass += 1) {
    s = s.replace(/\\d?frac\{([^{}]+)\}\{([^{}]+)\}/g, "($1)/($2)");
  }

  // Square roots \sqrt{x} -> √(x)
  s = s.replace(/\\sqrt\[([^\]]+)\]\{([^{}]+)\}/g, "$1√($2)");
  s = s.replace(/\\sqrt\{([^{}]+)\}/g, "√($1)");

  // Superscripts & subscripts -> Unicode
  s = s.replace(/\^\{([^{}]+)\}/g, (_, inner) =>
    inner.split("").map((ch) => TO_UNICODE_SUPER[ch] || ch).join("")
  );
  s = s.replace(/\^([0-9n+-])/g, (_, ch) => TO_UNICODE_SUPER[ch] || `^${ch}`);
  s = s.replace(/_\{([^{}]+)\}/g, (_, inner) =>
    inner.split("").map((ch) => TO_UNICODE_SUB[ch] || ch).join("")
  );
  s = s.replace(/_([0-9+-])/g, (_, ch) => TO_UNICODE_SUB[ch] || `_${ch}`);

  // Common symbols & Greek letters
  const symbolMap = {
    "\\cdot": "·",
    "\\times": "×",
    "\\div": "÷",
    "\\pm": "±",
    "\\mp": "∓",
    "\\approx": "≈",
    "\\leq": "≤",
    "\\le": "≤",
    "\\geq": "≥",
    "\\ge": "≥",
    "\\neq": "≠",
    "\\ne": "≠",
    "\\equiv": "≡",
    "\\propto": "∝",
    "\\infty": "∞",
    "\\rightarrow": "→",
    "\\longrightarrow": "→",
    "\\to": "→",
    "\\leftarrow": "←",
    "\\rightleftharpoons": "⇌",
    "\\Rightarrow": "⇒",
    "\\circ": "°",
    "\\theta": "θ",
    "\\pi": "π",
    "\\lambda": "λ",
    "\\mu": "μ",
    "\\omega": "ω",
    "\\Omega": "Ω",
    "\\Delta": "Δ",
    "\\delta": "δ",
    "\\alpha": "α",
    "\\beta": "β",
    "\\gamma": "γ",
    "\\sigma": "σ",
    "\\Sigma": "Σ",
    "\\phi": "φ",
    "\\rho": "ρ",
    "\\eta": "η",
    "\\tau": "τ",
    "\\varepsilon": "ε",
    "\\epsilon": "ε",
    "\\left": "",
    "\\right": "",
    "\\quad": " ",
    "\\qquad": "  ",
    "\\,": " ",
    "\\;": " ",
    "\\!": "",
  };

  for (const [cmd, rep] of Object.entries(symbolMap)) {
    s = s.split(cmd).join(rep);
  }

  // Strip any remaining unknown \command names cleanly while preserving arguments
  s = s.replace(/\\[a-zA-Z]+/g, "").replace(/[{}]/g, "").replace(/\s{2,}/g, " ").trim();
  return s;
}

/**
 * Renders LaTeX to sanitized HTML via bundled KaTeX (100% synchronous, offline-ready).
 * Never returns red KaTeX error markup or raw LaTeX source.
 */
export function renderLatexSafe(rawExpr, displayMode = false) {
  const repaired = repairLatexExpression(rawExpr);
  if (!repaired) return { html: "", fallbackText: "", ok: true };

  try {
    const html = katex.renderToString(repaired, {
      displayMode: Boolean(displayMode),
      throwOnError: true,
      strict: false,
      trust: false,
      macros: {
        "\\cdotp": "\\cdot",
      },
    });
    return { html, fallbackText: "", ok: true };
  } catch {
    // Second pass: strip \text{} wrappers or problematic environments and retry
    try {
      const simplified = repaired
        .replace(/\\left(?![(\[|.\\{])/g, "")
        .replace(/\\right(?![)\]|.\\}])/g, "");
      const html = katex.renderToString(simplified, {
        displayMode: Boolean(displayMode),
        throwOnError: true,
        strict: false,
        trust: false,
      });
      return { html, fallbackText: "", ok: true };
    } catch {
      const readable = latexToReadableFallback(repaired);
      return { html: null, fallbackText: readable, ok: false };
    }
  }
}

// ─── LANGUAGE SUBJECT BOGUS-MATH CLEANER (Test E) ────────────────────────────

/**
 * Converts bogus LaTeX `\begin{cases}` blocks inside language/humanities subjects
 * (e.g. `$$\text{Word limit} = \begin{cases} 30\text{--}40 \text{ words} & \text{for passages } < 150 \\ ... \end{cases}$$`)
 * into clean natural-language heading + bullet points.
 */
function convertLanguageCasesToProse(text) {
  return text.replace(
    /\$\$\s*([^$]*?\\begin\{cases\}[\s\S]*?\\end\{cases\}[^$]*?)\$\$/g,
    (_, inner) => {
      const eqIdx = inner.indexOf("=");
      const labelRaw = eqIdx > -1 ? inner.slice(0, eqIdx) : "";
      const label = latexToReadableFallback(labelRaw).trim();
      const casesMatch = /\\begin\{cases\}([\s\S]*?)\\end\{cases\}/.exec(inner);
      if (!casesMatch) return latexToReadableFallback(inner);

      const rows = casesMatch[1]
        .split(/\\\\/)
        .map((r) => r.trim())
        .filter(Boolean)
        .map((row) => {
          const [valPart, condPart] = row.split("&").map((p) => latexToReadableFallback(p || "").trim());
          if (condPart && valPart) {
            return `- ${condPart.charAt(0).toUpperCase() + condPart.slice(1)}: ${valPart}`;
          }
          return `- ${valPart || condPart}`;
        });

      const heading = label ? `**${label}**\n` : "";
      return `\n${heading}${rows.join("\n")}\n`;
    }
  );
}

// ─── UNWRAPPED RAW LATEX RECOVERY (Tests A & B) ──────────────────────────────

/**
 * Detects raw LaTeX expressions sitting OUTSIDE `$...$` delimiters
 * (e.g. `m\cdot ps^{-1}`, `3.5 kN\cdot m^{-1}`, `kg\cdot m\cdot s^{-2}`, `\frac{1}{2}`, `\sqrt{2g h}`)
 * and wraps only the math span in `$...$` so KaTeX typesets it cleanly.
 */
function replaceOutsideMath(line, regex, replacer) {
  return line
    .split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g)
    .map((seg) => {
      if (!seg) return seg;
      if ((seg.startsWith("$$") && seg.endsWith("$$")) || (seg.startsWith("$") && seg.endsWith("$"))) {
        return seg;
      }
      return seg.replace(regex, replacer);
    })
    .join("");
}

function wrapUnwrappedLatexInLine(line) {
  if (!line || !/[\\^_]/.test(line)) return line;

  let out = line;

  // 1. Normalize malformed `\cdotp` or `\cdot p` unit sequences outside math first
  out = replaceOutsideMath(out, /\\cdotp\b/g, "\\cdot ");
  out = replaceOutsideMath(out, /([A-Za-z0-9])\s*\\cdot\s*p([A-Za-z])/g, "$1\\cdot $2");

  // 2. Wrap unwrapped compound unit / product expressions containing \cdot or \times
  //    e.g., `3.5 kN\cdot m^{-1}`, `m\cdot s^{-1}`, `kg\cdot m\cdot s^{-2}`, `8.3145 J/mol\cdot K`
  out = replaceOutsideMath(
    out,
    /(?:\d+(?:\.\d+)?\s*)?[A-Za-z0-9°/]+(?:\^\{?[+-]?\d+\}?|_\{?[A-Za-z0-9+-]+\}?)?(?:\s*\\(?:cdot|times)\s*[A-Za-z0-9°/]+(?:\^\{?[+-]?\d+\}?|_\{?[A-Za-z0-9+-]+\}?)?)+/g,
    (match) => `$${match.trim()}$`
  );

  // 3. Wrap standalone unwrapped \frac{...}{...} and \sqrt{...}
  out = replaceOutsideMath(
    out,
    /(\\d?frac\{[^{}]+\}\{[^{}]+\}|\\sqrt(?:\[[^\]]+\])?\{[^{}]+\})/g,
    (match) => `$${match}$`
  );

  // 4. Wrap unwrapped standalone Greek/math commands (\theta, \pi, \Delta, \pm, \leq, \geq, \neq, \approx, \rightarrow, \rightleftharpoons)
  out = replaceOutsideMath(
    out,
    /(\\(?:theta|pi|lambda|mu|omega|Omega|Delta|delta|alpha|beta|gamma|sigma|Sigma|phi|rho|eta|tau|pm|mp|div|times|cdot|approx|leq|le|geq|ge|neq|ne|propto|infty|rightarrow|longrightarrow|rightleftharpoons|Rightarrow)\b)/g,
    (match) => `$${match}$`
  );

  // 5. Wrap unwrapped explicit LaTeX superscripts/subscripts like `s^{-1}`, `m^{2}`, `x_{1}`
  out = replaceOutsideMath(
    out,
    /([A-Za-z0-9]+(?:\^\{[+-]?[A-Za-z0-9]+\}|_\{[A-Za-z0-9+-]+\})+)/g,
    (match) => `$${match}$`
  );

  return out;
}

/**
 * Normalizes Unicode superscripts (e.g. `s⁻¹`, `MT⁻²`, `cm³`) outside math spans.
 */
function convertUnicodeSuperscriptsSafe(text) {
  if (!text) return text;
  const supClass = `[${SUPER_CHARS}]`;
  const spanRegex = new RegExp(`[A-Za-z0-9\\[\\]\\(\\)]*(?:${supClass}+[A-Za-z0-9\\[\\]\\(\\)]*)+`, "g");
  const segments = text.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g);
  return segments
    .map((seg) => {
      if ((seg.startsWith("$$") && seg.endsWith("$$")) || (seg.startsWith("$") && seg.endsWith("$"))) {
        return seg;
      }
      return seg.replace(spanRegex, (span) => {
        const converted = span.replace(new RegExp(`${supClass}+`, "g"), (run) => {
          const normalized = run.split("").map((ch) => UNICODE_SUPER[ch]).join("");
          return `^{${normalized}}`;
        });
        return `$${converted}$`;
      });
    })
    .join("");
}

/**
 * Full text normalizer: safe HTML cleanup, delimiter unification, unwrapped LaTeX
 * recovery, language-subject bogus-math guard, and theory list structuring.
 */
export function normalizeLearningText(raw, options = {}) {
  if (raw === null || raw === undefined) return "";
  const { subject = "" } = options;

  let text = String(raw)
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    // Strip UTF-8 mojibake artifacts from legacy DB imports (e.g. "4Â & 4Â", "â€™", "Ã—")
    .replace(/\u00c2\u00a0/g, " ")
    .replace(/Â\s/g, " ")
    .replace(/Â(?=[&\\,;:\)\]\}])/g, "")
    .replace(/Â/g, "")
    .replace(/â€™/g, "'")
    .replace(/â€“|â€”/g, "-")
    .replace(/âˆ’/g, "-")
    .replace(/Ã—/g, "×")
    .replace(/Ã·/g, "÷");

  // 1. Convert safe legacy HTML tags found in older DB questions into clean Markdown/text
  text = text
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>\s*<p[^>]*>/gi, "\n\n")
    .replace(/<\/?p[^>]*>/gi, "\n")
    .replace(/<(?:strong|b)[^>]*>([\s\S]*?)<\/(?:strong|b)>/gi, "**$1**")
    .replace(/<(?:em|i)[^>]*>([\s\S]*?)<\/(?:em|i)>/gi, "*$1*")
    .replace(/<sup[^>]*>([\s\S]*?)<\/sup>/gi, (_, inner) => `^{${inner.trim()}}`)
    .replace(/<sub[^>]*>([\s\S]*?)<\/sub>/gi, (_, inner) => `_{${inner.trim()}}`);

  // Convert HTML <table>...</table> into Markdown pipe tables so they share the exact same responsive table UI
  text = text.replace(/<table[^>]*>([\s\S]*?)<\/table>/gi, (_, tableInner) => {
    const rows = [];
    const rowMatches = tableInner.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) || [];
    for (const r of rowMatches) {
      const cells = (r.match(/<t[hd][^>]*>[\s\S]*?<\/t[hd]>/gi) || []).map((c) =>
        c.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()
      );
      if (cells.length > 0) rows.push(`| ${cells.join(" | ")} |`);
    }
    if (rows.length >= 2) {
      const colCount = rows[0].split("|").filter((x) => x.trim() !== "").length;
      const sep = `| ${Array(colCount).fill("---").join(" | ")} |`;
      return `\n\n${rows[0]}\n${sep}\n${rows.slice(1).join("\n")}\n\n`;
    }
    return rows.join("\n");
  });

  // Strip any remaining unsafe HTML tags (never touch `<` in math like `x < 5`)
  text = text.replace(/<\/?(?:div|span|font|img|iframe|object|embed|svg|form|input|button|a|ul|ol|li|h[1-6]|tr|td|th|thead|tbody)[^>]*>/gi, (tag) => {
    if (/^<li/i.test(tag)) return "\n- ";
    if (/^<\/?(?:div|h[1-6]|ul|ol)/i.test(tag)) return "\n";
    return "";
  });

  // Decode HTML entities (decode &amp; first to catch double-escaped &amp;rarr; etc.)
  text = text
    .replace(/&amp;/gi, "&")
    .replace(/&nbsp;/gi, " ")
    .replace(/&rarr;|&#8594;|&#x2192;/gi, "→")
    .replace(/&larr;|&#8592;|&#x2190;/gi, "←")
    .replace(/&harr;|&rlhar;|&rightleftharpoons;|&#8652;/gi, "⇌")
    .replace(/&deg;/gi, "°")
    .replace(/&times;/gi, "×")
    .replace(/&divide;/gi, "÷")
    .replace(/&plusmn;/gi, "±")
    .replace(/&le;/gi, "≤")
    .replace(/&ge;/gi, "≥")
    .replace(/&ne;/gi, "≠")
    .replace(/&asymp;/gi, "≈")
    .replace(/&infin;/gi, "∞")
    .replace(/&radic;/gi, "√")
    .replace(/&pi;/g, "π")
    .replace(/&theta;/gi, "θ")
    .replace(/&alpha;/gi, "α")
    .replace(/&beta;/gi, "β")
    .replace(/&gamma;/gi, "γ")
    .replace(/&Delta;/g, "Δ")
    .replace(/&Omega;/g, "Ω")
    .replace(/&mu;/gi, "μ")
    .replace(/&lambda;/gi, "λ")
    .replace(/&mdash;/gi, "—")
    .replace(/&ndash;/gi, "–")
    .replace(/&rsquo;|&lsquo;|&#39;/gi, "'")
    .replace(/&ldquo;|&rdquo;|&quot;/gi, '"')
    .replace(/&hellip;/gi, "…")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");

  // 2. Unify LaTeX delimiters: \[...\] -> $$...$$, \(...\) -> $...$
  text = text
    .replace(/\\\[([\s\S]*?)\\\]/g, (_, inner) => `$$${inner.trim()}$$`)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_, inner) => `$${inner.replace(/\s*\n\s*/g, " ").trim()}$`)
    .replace(/^[ \t]*\$\$[ \t]*\n([\s\S]*?)\n[ \t]*\$\$[ \t]*$/gm, (_, inner) => `$$${inner.trim()}$$`)
    .replace(/^[ \t]*\$[ \t]*\n([\s\S]*?)\n[ \t]*\$[ \t]*$/gm, (_, inner) => `$${inner.replace(/\s*\n\s*/g, " ").trim()}$`)
    .replace(/([A-Za-z]{1,3})\u20D7/g, (_, letters) => `$\\overrightarrow{${letters}}$`);

  // 3. Language-subject guard: turn bogus `\begin{cases}` math formulas in English/Arts into natural bullets
  if (isLanguageSubject(subject)) {
    text = convertLanguageCasesToProse(text);
  }

  // 4. Unicode superscripts + unwrapped raw LaTeX recovery line-by-line
  text = convertUnicodeSuperscriptsSafe(text);
  text = text
    .split("\n")
    .map((ln) => wrapUnwrappedLatexInLine(ln))
    .join("\n");

  return text;
}

// ─── TABLE PARSING (Supports BOTH standard GFM & divider-less pipe tables!) ──

function isPipeTableRow(line) {
  const t = line.trim();
  if (!t.includes("|")) return false;
  // Must have at least 2 cells separated by |
  const stripped = t.replace(/^\|/, "").replace(/\|$/, "");
  const cells = stripped.split("|");
  return cells.length >= 2;
}

function isPipeDividerRow(line) {
  const t = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells = t.split("|").map((c) => c.trim());
  return cells.length >= 2 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function splitPipeCells(line) {
  const t = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return t.split("|").map((c) => c.trim());
}

function isNumericCell(val) {
  const clean = String(val || "").replace(/[$₦%,\s]/g, "");
  return clean.length > 0 && /^[+-]?\d+(\.\d+)?$/.test(clean);
}

// ─── STRUCTURED THEORY & WORKED EXAMPLE PARSER ───────────────────────────────

const WORKED_SECTION_RE =
  /^(?:\*\*|#{1,4}\s*)?(Given|Required|To Find|Formula|Equation|Solution|Working|Conversion|Step\s*\d+|Final Answer|Answer|Explanation|Reason|Conclusion)(?:\*\*)?\s*[:—-]?\s*(.*)$/i;

/**
 * Splits jammed inline numbered lists in long theory answers
 * (e.g. "1. Methane 2. Ethane 3. Propane. Explanation: Boiling point...")
 * into real list items + separate explanation block without altering academic text.
 */
function expandJammedInlineOrdering(line) {
  const trimmed = line.trim();
  // Only split if line starts with `1.` or `(i)` AND contains at least `2.` and `3.` inline
  if (/^1\.\s+/.test(trimmed) && /\s2\.\s+/.test(trimmed) && /\s3\.\s+/.test(trimmed)) {
    let expanded = trimmed.replace(/\s+(?=\d+\.\s+)/g, "\n");
    expanded = expanded.replace(/\s+(?=(?:Explanation|Reason|Therefore|Note)\s*[:—-])/gi, "\n\n");
    return expanded;
  }
  return line;
}

/**
 * Parses normalized learning text into typed render blocks:
 *   - { type: "table", headers: string[], rows: string[][], alignments: ("left"|"right")[] }
 *   - { type: "mathBlock", latex: string }
 *   - { type: "heading", level: number, text: string }
 *   - { type: "workedStep", label: string, body: string, isFinal: boolean }
 *   - { type: "callout", label: string, text: string }
 *   - { type: "orderedList", items: string[] }
 *   - { type: "unorderedList", items: string[] }
 *   - { type: "paragraph", text: string }
 */
export function parseContentBlocks(raw, options = {}) {
  let normalized = normalizeLearningText(raw, options);
  if (!normalized.trim()) return [];
  // Collapse blank lines between consecutive Markdown pipe-table rows so tables ALWAYS render
  normalized = normalized.replace(/(\|[^\n]+)\n{2,}(?=\|)/g, "$1\n");

  // Expand jammed inline numbered theory answers cleanly
  const preLines = normalized
    .split("\n")
    .flatMap((ln) => expandJammedInlineOrdering(ln).split("\n"));

  const blocks = [];
  let i = 0;

  while (i < preLines.length) {
    const line = preLines[i];
    const trimmed = line.trim();

    // Skip blank lines & horizontal rules
    if (!trimmed || /^[-*_]{3,}$/.test(trimmed)) {
      i += 1;
      continue;
    }

    // 1. Multi-line or single-line Display Math Block $$...$$
    if (trimmed.startsWith("$$")) {
      if (trimmed.endsWith("$$") && trimmed.length > 4) {
        blocks.push({ type: "mathBlock", latex: trimmed.slice(2, -2).trim() });
        i += 1;
        continue;
      }
      // Collect until closing $$
      const mathLines = [trimmed.slice(2)];
      i += 1;
      while (i < preLines.length) {
        const cur = preLines[i].trim();
        if (cur.endsWith("$$")) {
          mathLines.push(cur.slice(0, -2));
          i += 1;
          break;
        }
        mathLines.push(cur);
        i += 1;
      }
      blocks.push({ type: "mathBlock", latex: mathLines.join("\n").trim() });
      continue;
    }

    // 2. Markdown Pipe Table (supports BOTH with `|---|---|` divider AND without!)
    if (isPipeTableRow(trimmed) && i + 1 < preLines.length && isPipeTableRow(preLines[i + 1].trim())) {
      const tableLines = [];
      while (i < preLines.length && isPipeTableRow(preLines[i].trim())) {
        tableLines.push(preLines[i].trim());
        i += 1;
      }

      if (tableLines.length >= 2) {
        const headers = splitPipeCells(tableLines[0]);
        const startRow = isPipeDividerRow(tableLines[1]) ? 2 : 1;
        const rows = tableLines
          .slice(startRow)
          .filter((r) => !isPipeDividerRow(r))
          .map((r) => {
            const cells = splitPipeCells(r);
            while (cells.length < headers.length) cells.push("");
            return cells.slice(0, headers.length);
          });

        // Auto-detect numeric columns for clean right-alignment
        const alignments = headers.map((_, colIdx) => {
          const nonEmpty = rows.map((r) => r[colIdx]).filter(Boolean);
          if (nonEmpty.length === 0) return "left";
          const numericCount = nonEmpty.filter(isNumericCell).length;
          return numericCount / nonEmpty.length >= 0.7 ? "right" : "left";
        });

        blocks.push({ type: "table", headers, rows, alignments });
        continue;
      }
    }

    // 3. Markdown Headings (#, ##, ###, ####)
    const mdHeading = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (mdHeading) {
      blocks.push({ type: "heading", level: mdHeading[1].length, text: mdHeading[2].trim() });
      i += 1;
      continue;
    }

    // 4. Worked Example Structured Labels (Given / Required / Formula / Solution / Final Answer)
    const workedMatch = WORKED_SECTION_RE.exec(trimmed);
    if (workedMatch && trimmed.length < 180) {
      const label = workedMatch[1].trim();
      const rest = (workedMatch[2] || "").replace(/^\*\*\s*/, "").trim();
      const isFinal = /^(final answer|answer)$/i.test(label);
      blocks.push({ type: "workedStep", label, body: rest, isFinal });
      i += 1;
      continue;
    }

    // 5. Standalone Bold Subheading (**Title**)
    if (/^\*\*[^*\n]{2,110}\*\*$/.test(trimmed)) {
      blocks.push({ type: "heading", level: 3, text: trimmed.slice(2, -2).trim() });
      i += 1;
      continue;
    }

    // 6. Problem / Example Callout Card
    if (/^(\*\*)?(Problem|Question|Example\s*\d*)\s*[:—-]/i.test(trimmed)) {
      const cleaned = trimmed.replace(/^(\*\*)?(Problem|Question|Example\s*\d*)\s*[:—-](\*\*)?\s*/i, "");
      const labelMatch = /^(?:\*\*)?(Problem|Question|Example\s*\d*)/i.exec(trimmed);
      blocks.push({
        type: "callout",
        label: (labelMatch?.[1] || "Problem").toUpperCase(),
        text: cleaned,
      });
      i += 1;
      continue;
    }

    // 7. Ordered List (1. / 2. / (i) / (ii))
    if (/^(?:\d+[.)]|\([ivx]+\))\s+/i.test(trimmed)) {
      const items = [];
      while (i < preLines.length) {
        const cur = preLines[i].trim();
        const m = /^(?:\d+[.)]|\([ivx]+\))\s+(.+)$/i.exec(cur);
        if (!m) break;
        items.push(m[1].trim());
        i += 1;
      }
      if (items.length > 0) {
        blocks.push({ type: "orderedList", items });
        continue;
      }
    }

    // 8. Unordered List (- / * / •)
    if (/^[-•*]\s+/.test(trimmed)) {
      const items = [];
      while (i < preLines.length) {
        const cur = preLines[i].trim();
        const m = /^[-•*]\s+(.+)$/.exec(cur);
        if (!m) break;
        items.push(m[1].trim());
        i += 1;
      }
      if (items.length > 0) {
        blocks.push({ type: "unorderedList", items });
        continue;
      }
    }

    // 9. Standard Paragraph (merge contiguous plain lines until blank line or structural block)
    const paraLines = [trimmed];
    i += 1;
    while (i < preLines.length) {
      const next = preLines[i].trim();
      if (
        !next ||
        /^[-*_]{3,}$/.test(next) ||
        next.startsWith("$$") ||
        /^#{1,4}\s+/.test(next) ||
        /^\*\*[^*\n]{2,110}\*\*$/.test(next) ||
        /^(?:\d+[.)]|\([ivx]+\))\s+/i.test(next) ||
        /^[-•*]\s+/.test(next) ||
        WORKED_SECTION_RE.test(next) ||
        isPipeTableRow(next)
      ) {
        break;
      }
      paraLines.push(next);
      i += 1;
    }
    blocks.push({ type: "paragraph", text: paraLines.join(" ") });
  }

  return blocks;
}

// ─── INLINE TOKENIZER ────────────────────────────────────────────────────────

const PROSE_WORD_RE =
  /\b(and|its|is|the|of|for|to|that|this|with|are|has|have|means|which|where|when|since|because|then|than|but|not|from)\b/gi;

function isAccidentalProseSpan(inner) {
  // If it contains real LaTeX commands (\frac, \text, \begin, \cdot, etc.), it is math!
  if (/\\[a-zA-Z]+/.test(inner)) return false;
  const matches = inner.match(PROSE_WORD_RE);
  return Boolean(matches && matches.length >= 3);
}

/**
 * Splits an inline string into typed tokens:
 *   - { type: "mathBlock", latex }
 *   - { type: "mathInline", latex }
 *   - { type: "bold", text }
 *   - { type: "italic", text }
 *   - { type: "code", text }
 *   - { type: "text", text }
 */
export function tokenizeInlineContent(text) {
  if (!text) return [];
  const tokens = String(text).split(
    /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$|\*\*[^*\n]+?\*\*|\*[^*\n]+?\*|`[^`\n]+?`)/g
  );

  const out = [];
  for (const tok of tokens) {
    if (!tok) continue;
    if (tok.startsWith("$$") && tok.endsWith("$$") && tok.length > 4) {
      const inner = tok.slice(2, -2).trim();
      if (isAccidentalProseSpan(inner)) out.push({ type: "text", text: inner });
      else out.push({ type: "mathBlock", latex: inner });
    } else if (tok.startsWith("$") && tok.endsWith("$") && tok.length > 2) {
      const inner = tok.slice(1, -1).trim();
      if (isAccidentalProseSpan(inner)) out.push({ type: "text", text: inner });
      else out.push({ type: "mathInline", latex: inner });
    } else if (tok.startsWith("**") && tok.endsWith("**") && tok.length > 4) {
      out.push({ type: "bold", text: tok.slice(2, -2) });
    } else if (tok.startsWith("*") && tok.endsWith("*") && tok.length > 2) {
      out.push({ type: "italic", text: tok.slice(1, -1) });
    } else if (tok.startsWith("`") && tok.endsWith("`") && tok.length > 2) {
      out.push({ type: "code", text: tok.slice(1, -1) });
    } else {
      out.push({ type: "text", text: tok });
    }
  }
  return out;
}

// ─── CONTENT VALIDATION ENGINE (Section 8) ───────────────────────────────────

const RAW_LATEX_LEAK_RE =
  /\\(?:cdot|cdotp|frac|dfrac|text|begin|end|sqrt|times|div|pm|theta|lambda|omega|Delta|alpha|beta|gamma|rightarrow|rightleftharpoons)\b/;

/**
 * Validates learning content before/after normalization & rendering.
 * Never mutates answer keys — returns structured issues so broken content can
 * be logged, flagged, or audited cleanly.
 */
export function validateLearningContent(raw, options = {}) {
  const { subject = "" } = options;
  const issues = [];

  if (!raw || !String(raw).trim()) {
    return { valid: false, issues: [{ code: "EMPTY_CONTENT", message: "Content is empty" }] };
  }

  const rawStr = String(raw);
  const normalized = normalizeLearningText(rawStr, { subject });
  const blocks = parseContentBlocks(rawStr, { subject });

  // 1. Suspicious math notation in language-only subjects (checked on raw input)
  if (isLanguageSubject(subject) && /\\begin\{cases\}|\\frac\{/.test(rawStr)) {
    issues.push({
      code: "MATH_IN_LANGUAGE_SUBJECT",
      message: `Language subject (${subject}) contained mathematical LaTeX structure; auto-converted to prose.`,
    });
  }

  // 2. Check for unbalanced $ delimiters on non-display lines
  const lines = normalized.split("\n");
  lines.forEach((ln, idx) => {
    const withoutDisplay = ln.replace(/\$\$[\s\S]*?\$\$/g, "");
    const singleDollars = (withoutDisplay.match(/(?<!\\)\$/g) || []).length;
    if (singleDollars % 2 !== 0) {
      issues.push({
        code: "UNBALANCED_MATH_DELIMITER",
        line: idx + 1,
        message: `Unbalanced $ delimiter on line ${idx + 1}`,
      });
    }
  });

  // 3. Verify every parsed block & inline token has zero raw LaTeX leaks after rendering
  for (const block of blocks) {
    if (block.type === "mathBlock") {
      const res = renderLatexSafe(block.latex, true);
      if (!res.ok) {
        issues.push({
          code: "INVALID_MATH_BLOCK",
          expr: block.latex.slice(0, 80),
          message: "Display equation required readable Unicode fallback",
        });
      }
    } else if (block.type === "table") {
      if (block.headers.length < 2 || block.rows.length === 0) {
        issues.push({ code: "MALFORMED_TABLE", message: "Table has missing headers or rows" });
      }
    } else {
      const textToCheck =
        block.type === "orderedList" || block.type === "unorderedList"
          ? block.items.join(" ")
          : block.text || block.body || "";
      const inlineTokens = tokenizeInlineContent(textToCheck);
      for (const tok of inlineTokens) {
        if (tok.type === "text" && RAW_LATEX_LEAK_RE.test(tok.text)) {
          issues.push({
            code: "RAW_LATEX_LEAK",
            sample: tok.text.slice(0, 80),
            message: "Unrendered LaTeX command found in plain text token",
          });
        }
        if (tok.type === "mathInline" || tok.type === "mathBlock") {
          const res = renderLatexSafe(tok.latex, tok.type === "mathBlock");
          if (!res.ok) {
            issues.push({
              code: "INVALID_INLINE_MATH",
              expr: tok.latex.slice(0, 80),
              message: "Inline equation required readable Unicode fallback",
            });
          }
        }
      }
    }
  }

  return {
    valid: issues.length === 0,
    issues,
    blockCount: blocks.length,
  };
}
