// scripts/security-scan.mjs — CrediQ Codebase Secret-Leak Scanner
import fs from "node:fs";
import path from "node:path";

const SKIP_DIRS = new Set([".git", "node_modules", "dist", "build", ".vercel"]);
const SKIP_EXTS = new Set([
  ".png", ".jpg", ".jpeg", ".webp", ".gif", ".ico",
  ".mp4", ".mp3", ".woff", ".woff2", ".ttf", ".pdf", ".docx",
]);

const PATTERNS = [
  { name: "Paystack Live Secret Key", re: /\bsk_live_[A-Za-z0-9]{20,}\b/g },
  { name: "Brevo API Key", re: /\bxkeysib-[A-Za-z0-9-]{20,}\b/g },
  { name: "GitHub Personal Access Token", re: /\bghp_[A-Za-z0-9]{30,}\b/g },
  { name: "Groq API Key", re: /\bgsk_[A-Za-z0-9]{30,}\b/g },
  { name: "Google / Gemini API Key", re: /\bAIzaSy[A-Za-z0-9_-]{30,}\b/g },
  { name: "Private Key Block", re: /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
  { name: "Hardcoded Supabase Service Role JWT", re: /SUPABASE_SERVICE_ROLE_KEY\s*=\s*["']eyJ[A-Za-z0-9._-]{30,}["']/g },
];

const findings = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else {
      if (SKIP_EXTS.has(path.extname(entry.name).toLowerCase())) continue;
      if (entry.name.startsWith(".env")) continue;
      if (full.endsWith("security-scan.mjs")) continue;
      let text = "";
      try {
        text = fs.readFileSync(full, "utf8");
      } catch {
        continue;
      }
      for (const p of PATTERNS) {
        p.re.lastIndex = 0;
        if (p.re.test(text)) {
          // Firebase web client apiKey in src/firebase.js is public by design
          if (p.name === "Google / Gemini API Key" && full.replace(/\\/g, "/").endsWith("src/firebase.js")) {
            continue;
          }
          findings.push(`${p.name} detected in ${full}`);
        }
      }
    }
  }
}

walk(".");

if (findings.length > 0) {
  console.error("CRITICAL SECRET LEAK DETECTED:");
  for (const f of findings) console.error(" - " + f);
  process.exit(1);
}

console.log("CrediQ Secret Leak Scan PASSED: 0 live keys found in repository.");
