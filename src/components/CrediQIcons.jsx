import React, { useState, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";

// ─── BOTTOM NAVIGATION ICONS (Exact Visual Match to Reference Screenshots) ───

export function NavHomeIcon({ active = false, size = 24 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M3 10.5L12 3L21 10.5M5.5 8.5V19.5C5.5 20.0523 5.94772 20.5 6.5 20.5H10V14.5C10 13.9477 10.4477 13.5 11 13.5H13C13.5523 13.5 14 13.9477 14 14.5V20.5H17.5C18.0523 20.5 18.5 20.0523 18.5 19.5V8.5"
        stroke="currentColor"
        strokeWidth={active ? "2.1" : "1.75"}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function NavStudyIcon({ active = false, size = 24 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 4.5L2.5 9.25L12 14L21.5 9.25L12 4.5Z"
        stroke="currentColor"
        strokeWidth={active ? "2.1" : "1.75"}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M6.5 11.5V16.25C6.5 17.8 8.96 19.25 12 19.25C15.04 19.25 17.5 17.8 17.5 16.25V11.5"
        stroke="currentColor"
        strokeWidth={active ? "2.1" : "1.75"}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M20 10.2V16.5"
        stroke="currentColor"
        strokeWidth={active ? "2.1" : "1.75"}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function NavTestsIcon({ active = false, size = 24 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M6.5 3.5H14.5L18.5 7.5V19C18.5 19.8284 17.8284 20.5 17 20.5H6.5C5.67157 20.5 5 19.8284 5 19V5C5 4.17157 5.67157 3.5 6.5 3.5Z"
        stroke="currentColor"
        strokeWidth={active ? "2.1" : "1.75"}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14 3.5V7.5H18.5"
        stroke="currentColor"
        strokeWidth={active ? "1.9" : "1.6"}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8 11.2L9.4 12.6L11.8 10.2"
        stroke="currentColor"
        strokeWidth={active ? "2" : "1.7"}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M13.5 11.5H15.8"
        stroke="currentColor"
        strokeWidth={active ? "2" : "1.7"}
        strokeLinecap="round"
      />
      <path
        d="M8 15.7L9.4 17.1L11.8 14.7"
        stroke="currentColor"
        strokeWidth={active ? "2" : "1.7"}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M13.5 16H15.8"
        stroke="currentColor"
        strokeWidth={active ? "2" : "1.7"}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function NavProgressIcon({ active = false, size = 24 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4.5 12.5C8.5 11.5 13 9 18.5 4.5"
        stroke="currentColor"
        strokeWidth={active ? "2.1" : "1.75"}
        strokeLinecap="round"
      />
      <path
        d="M15 4.5H18.5V8"
        stroke="currentColor"
        strokeWidth={active ? "2.1" : "1.75"}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        x="5"
        y="15.5"
        width="3"
        height="4.5"
        rx="0.6"
        stroke="currentColor"
        strokeWidth={active ? "1.9" : "1.6"}
      />
      <rect
        x="10.5"
        y="13"
        width="3"
        height="7"
        rx="0.6"
        stroke="currentColor"
        strokeWidth={active ? "1.9" : "1.6"}
      />
      <rect
        x="16"
        y="10"
        width="3"
        height="10"
        rx="0.6"
        stroke="currentColor"
        strokeWidth={active ? "1.9" : "1.6"}
      />
    </svg>
  );
}

export function NavProfileIcon({ active = false, size = 24 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle
        cx="12"
        cy="8"
        r="3.8"
        stroke="currentColor"
        strokeWidth={active ? "2.1" : "1.75"}
      />
      <path
        d="M5 19.5C5 16.4624 8.13401 14 12 14C15.866 14 19 16.4624 19 19.5"
        stroke="currentColor"
        strokeWidth={active ? "2.1" : "1.75"}
        strokeLinecap="round"
      />
    </svg>
  );
}

// ─── BESPOKE CREDIQ BRAND ICONS (Zero Colored Emojis Anywhere) ───────────────
// Crafted in Deep Forest (#0B4644), Leaf Green (#16684A), and Signature Gold (#FAB008)

export function BellOutlineIcon({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M18 8.5C18 5.18629 15.3137 2.5 12 2.5C8.68629 2.5 6 5.18629 6 8.5C6 15.5 3 17.5 3 17.5H21C21 17.5 18 15.5 18 8.5Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M13.73 21C13.5542 21.3031 13.3019 21.5547 12.9982 21.7295C12.6946 21.9044 12.3504 21.9965 12 21.9965C11.6496 21.9965 11.3054 21.9044 11.0018 21.7295C10.6982 21.5547 10.4458 21.3031 10.27 21"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ChecklistPillIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect
        x="4.5"
        y="3.5"
        width="15"
        height="17.5"
        rx="2.5"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <path
        d="M8.5 3.5V2.5C8.5 1.94772 8.94772 1.5 9.5 1.5H14.5C15.0523 1.5 15.5 1.94772 15.5 2.5V3.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <path d="M8 9.5L9.3 10.8L11.5 8.6" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M13.5 9.8H16" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
      <path d="M8 14L9.3 15.3L11.5 13.1" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M13.5 14.3H16" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
      <path d="M8 18.2H16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.5" />
    </svg>
  );
}

export function GoldStarIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="#FAB008" aria-hidden="true">
      <path d="M12 2.2L14.95 8.18L21.55 9.14L16.77 13.8L17.9 20.37L12 17.27L6.1 20.37L7.23 13.8L2.45 9.14L9.05 8.18L12 2.2Z" />
    </svg>
  );
}

export function ArrowRightBoldIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 12H19M19 12L13 6M19 12L13 18"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BrandUniversityIcon({ size = 20, color = "#0B4644" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M3 9.5L12 4L21 9.5H3Z"
        stroke={color}
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M6 9.5V17.5M10 9.5V17.5M14 9.5V17.5M18 9.5V17.5" stroke={color} strokeWidth="1.85" strokeLinecap="round" />
      <path d="M3.5 19.5H20.5" stroke={color} strokeWidth="2" strokeLinecap="round" />
      <circle cx="12" cy="7.2" r="1" fill="#FAB008" />
    </svg>
  );
}

export function BrandSlidersIcon({ size = 20, color = "#0B4644" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 7H10M14 7H20" stroke={color} strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="12" cy="7" r="2.3" fill="#FAB008" stroke={color} strokeWidth="1.7" />
      <path d="M4 12H14M18 12H20" stroke={color} strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="16" cy="12" r="2.3" fill="#FFFFFF" stroke={color} strokeWidth="1.7" />
      <path d="M4 17H6M10 17H20" stroke={color} strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="8" cy="17" r="2.3" fill="#16684A" stroke={color} strokeWidth="1.5" />
    </svg>
  );
}

export function BrandCalendarIcon({ size = 20, color = "#0B4644" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3.5" y="5" width="17" height="15.5" rx="3" stroke={color} strokeWidth="1.85" />
      <path d="M8 3V6.5M16 3V6.5M3.5 9.5H20.5" stroke={color} strokeWidth="1.85" strokeLinecap="round" />
      <rect x="7.5" y="12.5" width="3" height="3" rx="0.8" fill="#FAB008" />
      <rect x="13.5" y="12.5" width="3" height="3" rx="0.8" fill="#16684A" />
    </svg>
  );
}

export function BrandSparkIcon({ size = 20, color = "#0B4644" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 3L14.2 9.8L21 12L14.2 14.2L12 21L9.8 14.2L3 12L9.8 9.8L12 3Z"
        stroke={color}
        strokeWidth="1.85"
        strokeLinejoin="round"
        fill="rgba(250, 176, 8, 0.25)"
      />
      <circle cx="18.5" cy="5.5" r="1.5" fill="#FAB008" />
    </svg>
  );
}

export function BrandShieldCheckIcon({ size = 20, color = "#0B4644" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 3L4.5 6.5V11.8C4.5 16.4 7.7 20.2 12 21.5C16.3 20.2 19.5 16.4 19.5 11.8V6.5L12 3Z"
        stroke={color}
        strokeWidth="1.85"
        strokeLinejoin="round"
      />
      <path
        d="M8.8 12.2L11 14.4L15.4 9.8"
        stroke="#16684A"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BrandBulbIcon({ size = 18, color = "#0B4644" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M9.5 18H14.5M10.2 21H13.8M12 3C8.686 3 6 5.686 6 9C6 11.22 7.207 13.16 9 14.2V15.5C9 16.05 9.448 16.5 10 16.5H14C14.552 16.5 15 16.05 15 15.5V14.2C16.793 13.16 18 11.22 18 9C18 5.686 15.314 3 12 3Z"
        stroke={color}
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="9" r="1.6" fill="#FAB008" />
    </svg>
  );
}

export function BrandSpeakerIcon({ size = 18, color = "#0B4644", active = false }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M11 5L6.5 9H3.5V15H6.5L11 19V5Z"
        stroke={color}
        strokeWidth="1.9"
        strokeLinejoin="round"
        fill={active ? "rgba(250,176,8,0.3)" : "none"}
      />
      <path
        d="M15.2 8.8C16.2 9.7 16.8 10.8 16.8 12C16.8 13.2 16.2 14.3 15.2 15.2"
        stroke={color}
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M18.2 6.2C20 7.7 21 9.8 21 12C21 14.2 20 16.3 18.2 17.8"
        stroke={color}
        strokeWidth="1.9"
        strokeLinecap="round"
        opacity={active ? "1" : "0.55"}
      />
    </svg>
  );
}

export function BrandClockIcon({ size = 18, color = "#0B4644" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" stroke={color} strokeWidth="1.9" />
      <path d="M12 7.5V12L15 14" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="1.4" fill="#FAB008" />
    </svg>
  );
}

export function BrandStreakFlameIcon({ size = 16, color = "#FAB008" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12.5 2.5C12.5 2.5 17.5 6.8 17.5 12.2C17.5 16.1 14.8 19.5 11.5 20.5C12.6 18.6 12.4 16.2 10.8 14.8C9.8 16.2 9.4 17.9 10 19.8C7.4 18.6 6 15.8 6 12.8C6 9.5 8.1 7.2 9.5 5.8C9.3 7.4 10 8.5 10.8 9C10.5 6.4 11.3 4.2 12.5 2.5Z"
        fill={color}
        stroke="#0B4644"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BrandTargetIcon({ size = 18, color = "#FAB008" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" stroke={color} strokeWidth="1.85" />
      <circle cx="12" cy="12" r="4.5" stroke={color} strokeWidth="1.85" />
      <circle cx="12" cy="12" r="1.8" fill={color} />
    </svg>
  );
}

export function BrandScholarAvatar({ name = "T", size = 60 }) {
  const initial = ((name || "S").trim()[0] || "S").toUpperCase();
  const badgeSize = Math.max(14, Math.round(size * 0.37));
  const badgeFont = Math.max(8, Math.round(badgeSize * 0.54));
  const badgeBorder = size <= 40 ? "1.4px" : "1.8px";
  const badgeOffset = size <= 40 ? "-2px" : "-2px";
  return (
    <div
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: "50%",
        background: "#E8EFEA",
        border: size <= 40 ? "1.6px solid #0B4644" : "2px solid #0B4644",
        position: "relative",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      {/* Clean geometric scholar silhouette + initial crest */}
      <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <circle cx="18" cy="12.5" r="6" fill="#0B4644" />
        <path
          d="M7.5 29.5C7.5 24.2 12.2 20.5 18 20.5C23.8 20.5 28.5 24.2 28.5 29.5"
          stroke="#0B4644"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      </svg>
      {/* Small gold scholar badge on bottom-right — scales proportionally with avatar size */}
      <span
        style={{
          position: "absolute",
          right: badgeOffset,
          bottom: badgeOffset,
          width: `${badgeSize}px`,
          height: `${badgeSize}px`,
          borderRadius: "50%",
          background: "#FAB008",
          border: `${badgeBorder} solid #0B4644`,
          color: "#0B4644",
          fontSize: `${badgeFont}px`,
          fontWeight: 800,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          lineHeight: 1,
        }}
      >
        {initial}
      </span>
    </div>
  );
}

// Custom Test Mode Icons (Guided, Standard Test, Exam Mock, Custom)
export function TestModeBrandIcon({ modeId = "guided", active = false }) {
  const fg = active ? "#FAF7F0" : "#083A38";
  const bg = active ? "#083A38" : "#FAF7F0";
  const border = active ? "#083A38" : "#ECE7DB";

  let svg = null;
  if (modeId === "guided") {
    svg = (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <path
          d="M12 3.5C8.686 3.5 6 6.186 6 9.5C6 11.72 7.21 13.66 9 14.7V16.2C9 16.75 9.45 17.2 10 17.2H14C14.55 17.2 15 16.75 15 16.2V14.7C16.79 13.66 18 11.72 18 9.5C18 6.186 15.314 3.5 12 3.5Z"
          stroke={fg}
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M10 20H14" stroke={fg} strokeWidth="1.9" strokeLinecap="round" />
        <circle cx="12" cy="9.5" r="1.6" fill="#FAB008" />
      </svg>
    );
  } else if (modeId === "test") {
    svg = (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <rect x="5" y="3.5" width="14" height="17" rx="2.5" stroke={fg} strokeWidth="1.9" />
        <path d="M8.5 9L10.2 10.7L13 7.9" stroke={active ? "#FAB008" : "#083A38"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M8.5 14.5H15.5" stroke={fg} strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  } else if (modeId === "mock") {
    svg = (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="13" r="7.5" stroke={fg} strokeWidth="1.9" />
        <path d="M12 9V13L14.8 14.8" stroke={fg} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M9.5 2.8H14.5" stroke={fg} strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  } else {
    svg = (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <path d="M4 8H11M15 8H20" stroke={fg} strokeWidth="1.9" strokeLinecap="round" />
        <circle cx="13" cy="8" r="2.2" fill="#FAB008" stroke={fg} strokeWidth="1.7" />
        <path d="M4 16H9M13 16H20" stroke={fg} strokeWidth="1.9" strokeLinecap="round" />
        <circle cx="11" cy="16" r="2.2" fill="#FFFFFF" stroke={fg} strokeWidth="1.7" />
      </svg>
    );
  }

  return (
    <span
      style={{
        width: "42px",
        height: "42px",
        borderRadius: "13px",
        background: bg,
        border: `1px solid ${border}`,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      {svg}
    </span>
  );
}

// ─── SUBJECT CARD BADGE ICONS (Matching Home Screenshot) ────────────────────

export function SubjectIconBadge({ subject }) {
  const s = (subject || "").toLowerCase();

  let bg = "#E6F2EB";
  let fg = "#0B4644";
  let icon = null;

  if (s.includes("biology") || s.includes("agric")) {
    bg = "#E3F2EA";
    fg = "#16684A";
    icon = (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="7.5" stroke={fg} strokeWidth="1.5" />
        <path
          d="M9 15C9 11 11.5 8.5 15.5 8.5C15.5 12.5 13 15 9 15Z"
          stroke={fg}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M9 15L14 10" stroke={fg} strokeWidth="1.3" strokeLinecap="round" />
      </svg>
    );
  } else if (s.includes("chemistry")) {
    bg = "#FBF0D6";
    fg = "#4B4330";
    icon = (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <path
          d="M10 4H14M11 4V9.5L6.6 17.2C6.05 18.15 6.74 19.35 7.84 19.35H16.16C17.26 19.35 17.95 18.15 17.4 17.2L13 9.5V4"
          stroke={fg}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M8.5 14.5H15.5" stroke={fg} strokeWidth="1.3" strokeLinecap="round" />
      </svg>
    );
  } else if (s.includes("english") || s.includes("literature")) {
    bg = "#E5EFFA";
    fg = "#27476E";
    icon = (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <path
          d="M12 6.5C10.5 5.3 8.2 5 5.5 5.5V17.5C8.2 17 10.5 17.3 12 18.5M12 6.5C13.5 5.3 15.8 5 18.5 5.5V17.5C15.8 17 13.5 17.3 12 18.5M12 6.5V18.5"
          stroke={fg}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  } else if (s.includes("physics")) {
    bg = "#EAE4FA";
    fg = "#42336B";
    icon = (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <ellipse cx="12" cy="12" rx="8.5" ry="3.4" transform="rotate(30 12 12)" stroke={fg} strokeWidth="1.4" />
        <ellipse cx="12" cy="12" rx="8.5" ry="3.4" transform="rotate(-30 12 12)" stroke={fg} strokeWidth="1.4" />
        <ellipse cx="12" cy="12" rx="8.5" ry="3.4" transform="rotate(90 12 12)" stroke={fg} strokeWidth="1.4" />
        <circle cx="12" cy="12" r="1.4" fill={fg} />
      </svg>
    );
  } else if (s.includes("math")) {
    bg = "#E3F2F1";
    fg = "#0B4644";
    icon = (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <rect x="5" y="4" width="14" height="16" rx="2.5" stroke={fg} strokeWidth="1.5" />
        <path d="M8 8H16M8.5 12.5H10.5M13.5 12.5H15.5M8.5 16H10.5M13.5 16H15.5" stroke={fg} strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  } else if (s.includes("econom") || s.includes("account") || s.includes("commerce") || s.includes("business")) {
    bg = "#FBF0D6";
    fg = "#694D12";
    icon = (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <path d="M5 18.5H19M7 15V11M12 15V7M17 15V9.5" stroke={fg} strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    );
  } else {
    bg = "#E8EFEA";
    fg = "#0B4644";
    icon = (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="7.5" stroke={fg} strokeWidth="1.5" />
        <path d="M4.8 12H19.2M12 4.5C14.2 6.7 15.2 9.3 15.2 12C15.2 14.7 14.2 17.3 12 19.5C9.8 17.3 8.8 14.7 8.8 12C8.8 9.3 9.8 6.7 12 4.5Z" stroke={fg} strokeWidth="1.4" />
      </svg>
    );
  }

  return (
    <span className="cq-subject-icon-wrap" style={{ background: bg, color: fg }}>
      {icon}
    </span>
  );
}

// ─── OFFICIAL Q MASCOT PICTURE COMPONENT (Responsive WebP 256 / 384 / 512) ───

export function QMascotImage({
  pose = "helpful",
  alt = "Q, the CrediQ mascot",
  priority = false,
  size = 384,
  className = "",
  style = {},
}) {
  const validPoses = ["neutral", "helpful", "attentive", "proud", "thinking", "supportive", "celebration"];
  const safePose = validPoses.includes(pose) ? pose : "helpful";

  return (
    <picture className={className}>
      <source
        type="image/webp"
        srcSet={`/images/q/256/q-${safePose}.webp 256w, /images/q/384/q-${safePose}.webp 384w, /images/q/512/q-${safePose}.webp 512w`}
        sizes="(max-width: 380px) 140px, (max-width: 640px) 180px, 240px"
      />
      <img
        src={`/images/q/${size}/q-${safePose}.webp`}
        width={size}
        height={size}
        alt={alt}
        decoding="async"
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        style={style}
      />
    </picture>
  );
}

// ─── CINEMATIC SPOTLIGHT DIRECTOR OVERLAY (Movie Character Intro / Big-App Tour) ───
// Never imprints onto the page layout! Floats over the live UI with a real SVG spotlight
// cutout, golden pointer callout, animated Q mascot, and Next / Skip controls.

const Q_TOUR_STEPS = {
  home: [
    {
      selector: "[data-tour='home-nbs']",
      pose: "helpful",
      badge: "01 · YOUR DAILY DIRECTOR",
      title: "Your Next Move.",
      line: "Every time you open CrediQ, I scan your recent study history and queue up the single highest-impact move right here.",
    },
    {
      selector: "[data-tour='home-pill']",
      pose: "proud",
      badge: "02 · EXAM CONTEXT",
      title: "Separate Tracks, Zero Confusion.",
      line: "Tap this pill anytime to switch between JAMB and JUPEB or adjust your subjects—each exam keeps its own clean record.",
    },
    {
      selector: "[data-tour='home-subjects']",
      pose: "supportive",
      badge: "03 · QUICK JUMP",
      title: "Dive Straight Into Any Subject.",
      line: "Pick any of your configured subjects below to open its syllabus topics and visual lessons.",
    },
  ],
  study: [
    {
      selector: "[data-tour='study-recommended']",
      pose: "helpful",
      badge: "01 · RECOMMENDED LESSON",
      title: "Start With What Matters Most.",
      line: "I highlight the exact topic that will move your understanding forward fastest today.",
    },
    {
      selector: "[data-tour='study-topics']",
      pose: "attentive",
      badge: "02 · INTERACTIVE LESSONS",
      title: "Tap Play to Enter the Lesson.",
      line: "Each lesson builds the core idea visually first, lets you switch to 'Explain Simply' if stuck, and tests your intuition.",
    },
  ],
  tests: [
    {
      selector: "[data-tour='tests-modes']",
      pose: "helpful",
      badge: "01 · FOUR WAYS TO PRACTISE",
      title: "Pick Your Arena.",
      line: "Use Guided Practice when you want my hints, Standard Test for a 30-question check, or Exam Mock for real hall timing.",
    },
    {
      selector: "[data-tour='tests-config']",
      pose: "proud",
      badge: "02 · TAILORED SETUP",
      title: "Choose Your Subject & Focus.",
      line: "Select your subject, narrow down to a single syllabus topic in Custom mode, and press Start when ready.",
    },
  ],
  progress: [
    {
      selector: "[data-tour='progress-hero']",
      pose: "proud",
      badge: "01 · LIVE SCORE PROJECTION",
      title: "Know Where You Stand.",
      line: "Watch your projected UTME score or JUPEB points climb after every completed session.",
    },
    {
      selector: "[data-tour='progress-breakdown']",
      pose: "supportive",
      badge: "02 · SUBJECTS & WEAK SPOTS",
      title: "Fix What Holds You Back.",
      line: "Weak topics appear right inside each subject row. Tap 'Fix' to jump straight to that lesson.",
    },
  ],
};

export function QScreenCoach({ screenId = "home", userName = "" }) {
  const storageKey = `cq_qtour_seen_${screenId}_v3`;
  const steps = Q_TOUR_STEPS[screenId] || [];

  const [stepIdx, setStepIdx] = useState(0);
  const [open, setOpen] = useState(() => {
    if (!steps.length) return false;
    try {
      return localStorage.getItem(storageKey) !== "1";
    } catch {
      return false;
    }
  });
  const [rect, setRect] = useState(null);

  const currentStep = steps[stepIdx] || null;

  const measureTarget = useCallback(() => {
    if (!open || !currentStep?.selector || typeof document === "undefined") {
      setRect(null);
      return;
    }
    const el = document.querySelector(currentStep.selector);
    if (!el) {
      setRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    setRect({
      top: Math.max(8, r.top - 8),
      left: Math.max(8, r.left - 8),
      width: Math.min(window.innerWidth - 16, r.width + 16),
      height: r.height + 16,
      centerX: r.left + r.width / 2,
      bottom: r.bottom + 8,
    });
  }, [open, currentStep]);

  useEffect(() => {
    if (!open || !currentStep) return;
    const prevOverflow = document.body.style.overflow;
    const el = currentStep.selector ? document.querySelector(currentStep.selector) : null;
    if (el) {
      el.scrollIntoView({ behavior: "instant", block: "center" });
    }
    document.body.style.overflow = "hidden";
    const t1 = setTimeout(measureTarget, 60);
    const t2 = setTimeout(measureTarget, 260);
    window.addEventListener("resize", measureTarget);
    window.addEventListener("scroll", measureTarget, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener("resize", measureTarget);
      window.removeEventListener("scroll", measureTarget, true);
    };
  }, [open, stepIdx, currentStep, measureTarget]);

  const finishTour = () => {
    try {
      localStorage.setItem(storageKey, "1");
    } catch {}
    setOpen(false);
  };

  const handleNext = () => {
    if (stepIdx + 1 < steps.length) {
      setStepIdx((i) => i + 1);
    } else {
      finishTour();
    }
  };

  if (!open || !currentStep) return null;

  const vw = typeof window !== "undefined" ? window.innerWidth : 400;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;

  // Decide whether the director card sits below or above the spotlighted element
  const placeCardAbove = rect && rect.top > vh * 0.48;
  const cleanName =
    userName && userName !== "Learner" && userName !== "Student"
      ? userName.split(" ")[0]
      : "";

  return (
    <AnimatePresence>
      <motion.div
        key={`qtour-${screenId}`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25 }}
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 9990,
          pointerEvents: "auto",
        }}
        role="dialog"
        aria-modal="true"
        aria-label="Q interactive guide"
      >
        {/* SVG Darkened Backdrop with Crisp Rounded Cutout Spotlight */}
        <svg
          width="100%"
          height="100%"
          style={{ position: "fixed", inset: 0, pointerEvents: "none" }}
        >
          <defs>
            <mask id={`cq-spot-mask-${screenId}`}>
              <rect x="0" y="0" width="100%" height="100%" fill="white" />
              {rect && (
                <rect
                  x={rect.left}
                  y={rect.top}
                  width={rect.width}
                  height={rect.height}
                  rx="22"
                  ry="22"
                  fill="black"
                />
              )}
            </mask>
          </defs>
          <rect
            x="0"
            y="0"
            width="100%"
            height="100%"
            fill="rgba(7, 36, 34, 0.76)"
            mask={`url(#cq-spot-mask-${screenId})`}
          />
          {/* Glowing Gold Frame Around the Spotlighted Element */}
          {rect && (
            <rect
              x={rect.left}
              y={rect.top}
              width={rect.width}
              height={rect.height}
              rx="22"
              ry="22"
              fill="none"
              stroke="#FAB008"
              strokeWidth="2.5"
            />
          )}
        </svg>

        {/* Clickable backdrop dismiss */}
        <div
          onClick={handleNext}
          style={{ position: "fixed", inset: 0, cursor: "pointer" }}
        />

        {/* Cinematic Director Callout Card */}
        <motion.div
          key={`step-${stepIdx}`}
          initial={{ opacity: 0, y: placeCardAbove ? -18 : 18, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 280, damping: 24 }}
          onClick={(e) => e.stopPropagation()}
          style={{
            position: "fixed",
            left: "16px",
            right: "16px",
            maxWidth: "430px",
            margin: "0 auto",
            ...(placeCardAbove ? { top: "20px" } : { bottom: "24px" }),
            maxHeight: "calc(100dvh - 44px)",
            overflowY: "auto",
            background: "#FFFCF3",
            border: "2px solid #FAB008",
            borderRadius: "24px",
            padding: "16px 18px 16px",
            boxShadow: "0 20px 50px rgba(0, 0, 0, 0.45)",
            zIndex: 9995,
          }}
        >
          {/* Directional Gold Pointer Stem */}
          {rect && (
            <div
              style={{
                position: "absolute",
                left: `${Math.min(
                  Math.max(36, rect.centerX - Math.max(16, (vw - Math.min(vw - 32, 430)) / 2)),
                  Math.min(vw - 32, 430) - 36
                )}px`,
                ...(placeCardAbove ? { bottom: "-10px" } : { top: "-10px" }),
                width: "16px",
                height: "16px",
                background: "#FFFCF3",
                borderLeft: placeCardAbove ? "none" : "2px solid #FAB008",
                borderTop: placeCardAbove ? "none" : "2px solid #FAB008",
                borderRight: placeCardAbove ? "2px solid #FAB008" : "none",
                borderBottom: placeCardAbove ? "2px solid #FAB008" : "none",
                transform: "rotate(45deg)",
              }}
            />
          )}

          {/* Skip action only — no noisy badge header */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
              marginBottom: "6px",
            }}
          >
            <button
              type="button"
              onClick={finishTour}
              style={{
                background: "none",
                border: "none",
                color: "#56645E",
                fontSize: "13px",
                fontWeight: 700,
                cursor: "pointer",
                padding: "2px 6px",
              }}
            >
              Skip
            </button>
          </div>

          {/* Mascot + Spoken Direction */}
          <div style={{ display: "flex", alignItems: "center", gap: "14px", marginBottom: "14px" }}>
            <motion.div
              initial={{ scale: 0.8, rotate: -6 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 260, damping: 16 }}
              style={{ width: "68px", height: "68px", flexShrink: 0 }}
            >
              <QMascotImage
                pose={currentStep.pose}
                size={256}
                alt="Q directing"
                style={{ width: "100%", height: "100%", objectFit: "contain" }}
              />
            </motion.div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: "18px",
                  fontWeight: 800,
                  color: "#0B4644",
                  lineHeight: 1.18,
                  letterSpacing: "-0.015em",
                  marginBottom: "4px",
                }}
              >
                {cleanName && stepIdx === 0
                  ? `${cleanName}, ${currentStep.title.charAt(0).toLowerCase()}${currentStep.title.slice(1)}`
                  : currentStep.title}
              </div>
              <div
                style={{
                  fontSize: "13.5px",
                  color: "#56645E",
                  lineHeight: 1.44,
                }}
              >
                {currentStep.line}
              </div>
            </div>
          </div>

          {/* Step Dots + Next CTA */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              paddingTop: "10px",
              borderTop: "1px solid #EAE7DC",
            }}
          >
            <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
              {steps.map((_, idx) => (
                <span
                  key={idx}
                  style={{
                    width: idx === stepIdx ? "20px" : "7px",
                    height: "7px",
                    borderRadius: "999px",
                    background: idx === stepIdx ? "#0B4644" : "#D5DDD8",
                    transition: "all 200ms ease",
                  }}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={handleNext}
              style={{
                background: "#0B4644",
                color: "#FFFFFF",
                border: "none",
                borderRadius: "12px",
                padding: "9px 18px",
                fontSize: "13.5px",
                fontWeight: 800,
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
              }}
            >
              <span>{stepIdx + 1 < steps.length ? "Next" : "Got it"}</span>
              <ArrowRightBoldIcon size={15} />
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

// Reusable circled "i" info button + plain-English explanation sheet
export function InfoTip({ title, body, bullets = [], onDark = false, size = 16 }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        aria-label={`What is ${title}?`}
        title={`Learn about ${title}`}
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: `${size + 6}px`,
          height: `${size + 6}px`,
          borderRadius: "50%",
          border: "none",
          background: "transparent",
          padding: 0,
          cursor: "pointer",
          color: onDark ? "rgba(255, 252, 243, 0.78)" : "#7A8983",
          flexShrink: 0,
          verticalAlign: "middle",
        }}
      >
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="16" x2="12" y2="12" />
          <circle cx="12" cy="8" r="0.8" fill="currentColor" stroke="none" />
        </svg>
      </button>

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={(e) => {
                  e.stopPropagation();
                  setOpen(false);
                }}
                style={{
                  position: "fixed",
                  inset: 0,
                  zIndex: 99999,
                  background: "rgba(6, 22, 21, 0.72)",
                  backdropFilter: "blur(5px)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "20px",
                  textAlign: "left",
                }}
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.94, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.94, y: 10 }}
                  transition={{ duration: 0.18 }}
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    width: "100%",
                    maxWidth: "360px",
                    background: "var(--cq-surface, #FFFCF3)",
                    border: "1.5px solid var(--cq-border, #E4E8E3)",
                    borderRadius: "22px",
                    padding: "20px 20px 18px",
                    boxShadow: "0 24px 56px rgba(0, 0, 0, 0.36)",
                    fontFamily: "'Onest', sans-serif",
                    color: "var(--cq-text, #0B4644)",
                  }}
                >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "9px",
                  marginBottom: "10px",
                }}
              >
                <span
                  style={{
                    width: "26px",
                    height: "26px",
                    borderRadius: "50%",
                    background: "#FDF3D7",
                    border: "1px solid #F2D794",
                    color: "#0B4644",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "13px",
                    fontWeight: 800,
                    flexShrink: 0,
                  }}
                >
                  i
                </span>
                <div style={{ fontSize: "16px", fontWeight: 800, color: "#0B4644", lineHeight: 1.25 }}>
                  {title}
                </div>
              </div>

              <div
                style={{
                  fontSize: "14px",
                  lineHeight: 1.55,
                  color: "#3F4F49",
                  fontWeight: 500,
                  marginBottom: bullets.length > 0 ? "12px" : "16px",
                }}
              >
                {body}
              </div>

              {bullets.length > 0 && (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "7px",
                    background: "#FFFFFF",
                    border: "1px solid #E4E8E3",
                    borderRadius: "14px",
                    padding: "11px 13px",
                    marginBottom: "16px",
                  }}
                >
                  {bullets.map((b, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: "8px",
                        fontSize: "13px",
                        lineHeight: 1.45,
                        color: "#0B4644",
                        fontWeight: 600,
                      }}
                    >
                      <span style={{ color: "#16684A", fontWeight: 800 }}>•</span>
                      <span>{b}</span>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => setOpen(false)}
                style={{
                  width: "100%",
                  height: "44px",
                  borderRadius: "13px",
                  border: "none",
                  background: "#0B4644",
                  color: "#FFFCF3",
                  fontSize: "14px",
                  fontWeight: 800,
                  cursor: "pointer",
                  fontFamily: "'Onest', sans-serif",
                }}
              >
                Got it
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
          document.body
        )}
    </>
  );
}
