import React, { useMemo } from "react";
import "katex/dist/katex.min.css";
import {
  normalizeLearningText,
  parseContentBlocks,
  tokenizeInlineContent,
  renderLatexSafe,
  validateLearningContent,
} from "../services/contentParser";

/**
 * CrediQ Unified Content Renderer
 * Single reusable component for Study Notes, Worked Examples, AI Tutor,
 * MCQ Questions & Options, and Structured Theory Model Answers.
 *
 * Guarantees:
 *  - Zero raw LaTeX leaks (offline-ready bundled KaTeX + Unicode fallback)
 *  - Real responsive scrollable tables (mobile-safe, numeric right-alignment)
 *  - Subject-aware presentation (Physics Given/Required/Formula/Solution/Final Answer,
 *    Chemistry notation, English natural prose)
 *  - Full Light & Dark Mode support via CSS vars or optional `dark` prop
 */

function MathSpan({ latex, displayMode = false }) {
  const rendered = useMemo(() => renderLatexSafe(latex, displayMode), [latex, displayMode]);

  if (rendered.html) {
    return displayMode ? (
      <div
        className="cq-math-block-inner"
        data-no-slide-swipe="true"
        style={{ overflowX: "auto", overflowY: "hidden", textAlign: "center", maxWidth: "100%" }}
        dangerouslySetInnerHTML={{ __html: rendered.html }}
      />
    ) : (
      <span
        className="cq-math-inline"
        dangerouslySetInnerHTML={{ __html: rendered.html }}
      />
    );
  }

  if (!rendered.fallbackText) return null;
  return displayMode ? (
    <div
      style={{
        textAlign: "center",
        fontWeight: 700,
        fontSize: "15.5px",
        letterSpacing: "0.01em",
      }}
    >
      {rendered.fallbackText}
    </div>
  ) : (
    <span style={{ fontWeight: 600 }}>{rendered.fallbackText}</span>
  );
}

/**
 * Compact inline renderer for MCQ question stems, answer options (A/B/C/D),
 * headings, and list items. Handles inline math, bold, italic, code, and
 * auto-recovers unwrapped LaTeX (`m\cdot ps^{-1}`, `3.5 kN\cdot m^{-1}`).
 */
export function InlineContent({ text, subject = "", strongColor = "var(--cq-ink, #0B4644)" }) {
  const tokens = useMemo(() => {
    if (!text) return [];
    const normalized = normalizeLearningText(text, { subject });
    return tokenizeInlineContent(normalized);
  }, [text, subject]);

  if (!tokens.length) return null;

  return (
    <>
      {tokens.map((tok, i) => {
        if (tok.type === "mathBlock") {
          return (
            <span
              key={i}
              style={{ display: "block", margin: "10px 0", overflowX: "auto", textAlign: "center" }}
            >
              <MathSpan latex={tok.latex} displayMode={true} />
            </span>
          );
        }
        if (tok.type === "mathInline") {
          return <MathSpan key={i} latex={tok.latex} displayMode={false} />;
        }
        if (tok.type === "bold") {
          return (
            <strong key={i} style={{ fontWeight: 800, color: strongColor }}>
              <InlineContent text={tok.text} subject={subject} strongColor={strongColor} />
            </strong>
          );
        }
        if (tok.type === "italic") {
          return (
            <em key={i} style={{ fontStyle: "italic", fontWeight: 600 }}>
              {tok.text}
            </em>
          );
        }
        if (tok.type === "code") {
          return (
            <code
              key={i}
              style={{
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                fontSize: "0.9em",
                padding: "1px 5px",
                borderRadius: "6px",
                background: "rgba(11, 70, 68, 0.08)",
              }}
            >
              {tok.text}
            </code>
          );
        }
        return <React.Fragment key={i}>{tok.text}</React.Fragment>;
      })}
    </>
  );
}

/**
 * Full structured block renderer for Study Notes, Worked Examples, AI Tutor,
 * and Theory Model Answers.
 */
export default function ContentRenderer({
  content,
  subject = "",
  compact = false,
  validate = false,
  className = "",
  style = undefined,
}) {
  const blocks = useMemo(() => {
    if (!content) return [];
    if (validate && typeof console !== "undefined") {
      const report = validateLearningContent(content, { subject });
      if (!report.valid) {
        console.warn("[CrediQ ContentValidator]", { subject, issues: report.issues });
      }
    }
    return parseContentBlocks(content, { subject });
  }, [content, subject, validate]);

  if (!blocks.length) return null;

  return (
    <div
      className={`cq-rich-content ${className}`.trim()}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: compact ? "10px" : "14px",
        fontFamily: "var(--cq-font, 'Onest', sans-serif)",
        color: "var(--cq-ink, #0B4644)",
        fontSize: compact ? "14px" : "15.5px",
        lineHeight: 1.65,
        minWidth: 0,
        maxWidth: "100%",
        wordBreak: "break-word",
        ...style,
      }}
    >
      {blocks.map((block, idx) => {
        if (block.type === "mathBlock") {
          return (
            <div
              key={idx}
              style={{
                background: "var(--cq-surface-soft, #FFFDF6)",
                border: "1.5px solid var(--cq-gold-border, #F2D794)",
                borderRadius: "14px",
                padding: "14px 16px",
                margin: "2px 0",
                overflowX: "auto",
                WebkitOverflowScrolling: "touch",
                color: "var(--cq-ink, #0B4644)",
              }}
            >
              <MathSpan latex={block.latex} displayMode={true} />
            </div>
          );
        }

        if (block.type === "table") {
          return (
            <div
              key={idx}
              style={{
                width: "100%",
                maxWidth: "100%",
                overflowX: "auto",
                WebkitOverflowScrolling: "touch",
                touchAction: "pan-x pan-y pinch-zoom",
                borderRadius: "14px",
                border: "1.5px solid var(--cq-border, #DCE5DF)",
                background: "var(--cq-surface, #FFFFFF)",
                margin: "4px 0",
              }}
              data-no-slide-swipe="true"
            >
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  fontSize: compact ? "13px" : "14px",
                  lineHeight: 1.45,
                  minWidth: block.headers.length > 3 ? "420px" : "100%",
                }}
              >
                <thead>
                  <tr
                    style={{
                      background: "#0B4644",
                      color: "#FFFCF3",
                    }}
                  >
                    {block.headers.map((h, hIdx) => (
                      <th
                        key={hIdx}
                        style={{
                          padding: "10px 14px",
                          fontWeight: 800,
                          textAlign: block.alignments?.[hIdx] || "left",
                          borderBottom: "2px solid #FAB008",
                          whiteSpace: "nowrap",
                        }}
                      >
                        <InlineContent text={h} subject={subject} strongColor="#FFFCF3" />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rIdx) => (
                    <tr
                      key={rIdx}
                      style={{
                        background:
                          rIdx % 2 === 1
                            ? "var(--cq-surface-soft, #F7FAF8)"
                            : "var(--cq-surface, #FFFFFF)",
                        borderBottom:
                          rIdx < block.rows.length - 1
                            ? "1px solid var(--cq-border, #E4ECE6)"
                            : "none",
                      }}
                    >
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          style={{
                            padding: "9px 14px",
                            textAlign: block.alignments?.[cIdx] || "left",
                            fontWeight: cIdx === 0 ? 600 : 500,
                            color: "var(--cq-ink, #0B4644)",
                            fontVariantNumeric:
                              block.alignments?.[cIdx] === "right" ? "tabular-nums" : "normal",
                          }}
                        >
                          <InlineContent text={cell} subject={subject} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        if (block.type === "heading") {
          const sizes = { 1: "19px", 2: "17px", 3: "15.5px", 4: "14.5px" };
          return (
            <div
              key={idx}
              style={{
                fontSize: sizes[block.level] || "15.5px",
                fontWeight: 800,
                color: "var(--cq-emerald, #16684A)",
                letterSpacing: "-0.01em",
                marginTop: idx > 0 ? "6px" : 0,
              }}
            >
              <InlineContent text={block.text} subject={subject} />
            </div>
          );
        }

        if (block.type === "workedStep") {
          if (block.isFinal) {
            return (
              <div
                key={idx}
                style={{
                  background: "var(--cq-emerald-soft, #E8F5EE)",
                  border: "1.5px solid #16684A",
                  borderRadius: "14px",
                  padding: "12px 15px",
                  marginTop: "4px",
                }}
              >
                <div
                  style={{
                    fontSize: "11px",
                    fontWeight: 800,
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                    color: "#16684A",
                    marginBottom: block.body ? "4px" : 0,
                  }}
                >
                  ✓ {block.label}
                </div>
                {block.body && (
                  <div style={{ fontSize: "15.5px", fontWeight: 800, color: "var(--cq-ink, #0B4644)" }}>
                    <InlineContent text={block.body} subject={subject} />
                  </div>
                )}
              </div>
            );
          }

          return (
            <div
              key={idx}
              style={{
                borderLeft: "3px solid #FAB008",
                paddingLeft: "12px",
                marginTop: idx > 0 ? "4px" : 0,
              }}
            >
              <div
                style={{
                  fontSize: "11.5px",
                  fontWeight: 800,
                  letterSpacing: "0.07em",
                  textTransform: "uppercase",
                  color: "var(--cq-emerald, #16684A)",
                  marginBottom: block.body ? "3px" : 0,
                }}
              >
                {block.label}
              </div>
              {block.body && (
                <div style={{ color: "var(--cq-ink, #0B4644)" }}>
                  <InlineContent text={block.body} subject={subject} />
                </div>
              )}
            </div>
          );
        }

        if (block.type === "callout") {
          return (
            <div
              key={idx}
              style={{
                background: "#0B4644",
                color: "#FFFCF3",
                borderRadius: "16px",
                padding: "14px 16px",
              }}
            >
              <div
                style={{
                  fontSize: "10.5px",
                  fontWeight: 800,
                  letterSpacing: "0.1em",
                  textTransform: "uppercase",
                  color: "#FAB008",
                  marginBottom: "6px",
                }}
              >
                {block.label}
              </div>
              <div style={{ fontSize: "15px", fontWeight: 600, lineHeight: 1.55, color: "#FFFCF3" }}>
                <InlineContent text={block.text} subject={subject} strongColor="#FAB008" />
              </div>
            </div>
          );
        }

        if (block.type === "orderedList") {
          return (
            <ol
              key={idx}
              style={{
                margin: 0,
                paddingLeft: "22px",
                display: "flex",
                flexDirection: "column",
                gap: "8px",
              }}
            >
              {block.items.map((item, li) => (
                <li key={li} style={{ paddingLeft: "4px" }}>
                  <InlineContent text={item} subject={subject} />
                </li>
              ))}
            </ol>
          );
        }

        if (block.type === "unorderedList") {
          return (
            <ul
              key={idx}
              style={{
                margin: 0,
                paddingLeft: "20px",
                display: "flex",
                flexDirection: "column",
                gap: "7px",
              }}
            >
              {block.items.map((item, li) => (
                <li key={li} style={{ paddingLeft: "4px" }}>
                  <InlineContent text={item} subject={subject} />
                </li>
              ))}
            </ul>
          );
        }

        return (
          <p key={idx} style={{ margin: 0 }}>
            <InlineContent text={block.text} subject={subject} />
          </p>
        );
      })}
    </div>
  );
}
