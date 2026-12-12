import assert from "node:assert/strict";
import {
  normalizeLearningText,
  parseContentBlocks,
  tokenizeInlineContent,
  renderLatexSafe,
  validateLearningContent,
} from "../src/services/contentParser.js";

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

console.log("\nCrediQ Content Rendering & Formatting Regression Suite\n");

// Test A — Units: m\cdot ps^{-1}
test("Test A — Units (m\\cdot ps^{-1}) renders cleanly via KaTeX with zero raw LaTeX", () => {
  const input = "Velocity has unit m\\cdot ps^{-1} in SI.";
  const norm = normalizeLearningText(input, { subject: "Physics" });
  const tokens = tokenizeInlineContent(norm);
  const mathTok = tokens.find((t) => t.type === "mathInline");
  assert.ok(mathTok, "Expected inline math token");
  const rendered = renderLatexSafe(mathTok.latex, false);
  assert.ok(rendered.ok && rendered.html.includes("katex"), "Expected KaTeX HTML");
  assert.ok(!rendered.html.includes("katex-error") && !rendered.html.includes("cdotp"));
  assert.equal(validateLearningContent(input, { subject: "Physics" }).valid, true);
});

// Test B — Spring constant: 3.5 kN\cdot m^{-1}
test("Test B — Spring constant (3.5 kN\\cdot m^{-1}) renders multiplication dot and superscript", () => {
  const input = "The spring constant is 3.5 kN\\cdot m^{-1}.";
  const norm = normalizeLearningText(input, { subject: "Physics" });
  const tokens = tokenizeInlineContent(norm);
  const mathTok = tokens.find((t) => t.type === "mathInline");
  assert.ok(mathTok, "Expected inline math token");
  const rendered = renderLatexSafe(mathTok.latex, false);
  assert.ok(rendered.ok && rendered.html.includes("katex") && !rendered.html.includes("katex-error"));
  assert.equal(validateLearningContent(input, { subject: "Physics" }).valid, true);
});

// Test C — Worked calculation (Physics Given / Required / Formula / Solution / Final Answer)
test("Test C — Worked calculation parses Given, Required, Formula, Solution, Final Answer & equations", () => {
  const input = [
    "**Given**",
    "Distance $d = 30.0\\text{ km} = 30000\\text{ m}$, time $t = 2.00\\text{ h} = 7200\\text{ s}$",
    "**Required**",
    "Speed $v$ in $\\text{m}\\cdot\\text{s}^{-1}$",
    "**Formula**",
    "$$v = \\frac{d}{t}$$",
    "**Solution**",
    "$$v = \\frac{30000}{7200} = 4.17\\text{ m}\\cdot\\text{s}^{-1}$$",
    "**Final Answer**",
    "$4.17\\text{ m}\\cdot\\text{s}^{-1}$",
  ].join("\n");
  const blocks = parseContentBlocks(input, { subject: "Physics" });
  const steps = blocks.filter((b) => b.type === "workedStep").map((b) => b.label);
  assert.deepEqual(steps, ["Given", "Required", "Formula", "Solution", "Final Answer"]);
  const mathBlocks = blocks.filter((b) => b.type === "mathBlock");
  assert.equal(mathBlocks.length, 2);
  for (const mb of mathBlocks) {
    const r = renderLatexSafe(mb.latex, true);
    assert.ok(r.ok && r.html.includes("katex"));
  }
});

// Test D — Table (divider-less pipe table AND standard GFM pipe table)
test("Test D — Pipe table (without divider row) renders as real 2-column numeric table", () => {
  const input = [
    "| Mark | Frequency |",
    "| 0 | 1 |",
    "| 1 | 2 |",
    "| 2 | 7 |",
    "| 3 | 5 |",
    "| 4 | 4 |",
    "| 5 | 3 |",
  ].join("\n");
  const blocks = parseContentBlocks(input, { subject: "Mathematics" });
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].type, "table");
  assert.deepEqual(blocks[0].headers, ["Mark", "Frequency"]);
  assert.equal(blocks[0].rows.length, 6);
  assert.deepEqual(blocks[0].rows[2], ["2", "7"]);
  assert.deepEqual(blocks[0].alignments, ["right", "right"]);
});

// Test E — Use of English bogus \begin{cases} formula auto-converted to prose bullets
test("Test E — Use of English bogus \\begin{cases} formula converted to natural heading & bullets", () => {
  const input =
    "$$\\text{Summary Writing: Word Limit} = \\begin{cases} 30\\text{--}40 \\text{ words} & \\text{for passages below 150 words} \\\\ 40\\text{--}50 \\text{ words} & \\text{for passages of 150 words or more} \\end{cases}$$";
  const blocks = parseContentBlocks(input, { subject: "Use of English" });
  assert.equal(blocks.some((b) => b.type === "mathBlock"), false, "Must NOT render mathBlock in English");
  const list = blocks.find((b) => b.type === "unorderedList");
  assert.ok(list && list.items.length === 2, "Expected 2 natural bullet points");
  // Validator flags the original input as having suspicious math in a language subject
  const report = validateLearningContent(input, { subject: "Use of English" });
  assert.ok(report.issues.some((i) => i.code === "MATH_IN_LANGUAGE_SUBJECT"));
});

// Test F — Theory ordering answer jammed on one line
test("Test F — Theory ordering answer splits into numbered list + separate explanation", () => {
  const input =
    "1. Methane (CH4) 2. Ethane (C2H6) 3. Propane (C3H8) Explanation: Boiling point increases with increasing molecular mass and van der Waals forces.";
  const blocks = parseContentBlocks(input, { subject: "Chemistry" });
  const ol = blocks.find((b) => b.type === "orderedList");
  assert.ok(ol && ol.items.length === 3, "Expected 3-item ordered list");
  const expl = blocks.find((b) => b.type === "workedStep" && /explanation/i.test(b.label));
  assert.ok(expl && expl.body.includes("Boiling point"), "Expected separate Explanation block");
});

// Extra 1 — Reported red \cdotp errors in Ideal Gas Law & Specific Heat
test("Extra 1 — Gas constant (8.3145 J/mol\\cdotp K) & Specific heat (4.184 J/g\\cdotp °C) render cleanly", () => {
  const r1 = renderLatexSafe("8.3145\\text{ J/mol}\\cdotp\\text{K}", false);
  const r2 = renderLatexSafe("4.184\\text{ J/g}\\cdotp^{\\circ}\\text{C}", false);
  assert.ok(r1.ok && !r1.html.includes("katex-error"));
  assert.ok(r2.ok && !r2.html.includes("katex-error"));
});

// Extra 2 — Chemistry equations, fractions, roots, malformed brace repair, legacy HTML table
test("Extra 2 — Chemistry equations, quadratic formula, malformed brace repair, and legacy HTML table", () => {
  const chem = renderLatexSafe("2\\text{H}_2(g) + \\text{O}_2(g) \\rightarrow 2\\text{H}_2\\text{O}(l)", true);
  assert.ok(chem.ok && chem.html.includes("katex"));

  const quad = renderLatexSafe("x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}", true);
  assert.ok(quad.ok && quad.html.includes("katex"));

  const repaired = renderLatexSafe("\\frac{1}{2", false);
  assert.ok(repaired.ok && repaired.html.includes("katex"), "Missing closing brace auto-repaired");

  const htmlTbl = parseContentBlocks(
    "<script>alert(1)</script><table><tr><th>Element</th><th>Symbol</th></tr><tr><td>Sodium</td><td>Na</td></tr></table>",
    { subject: "Chemistry" }
  );
  assert.equal(htmlTbl.length, 1);
  assert.equal(htmlTbl[0].type, "table");
  assert.deepEqual(htmlTbl[0].headers, ["Element", "Symbol"]);
  assert.deepEqual(htmlTbl[0].rows[0], ["Sodium", "Na"]);
});

console.log(`\nALL ${passed} REGRESSION TESTS PASSED!\n`);
