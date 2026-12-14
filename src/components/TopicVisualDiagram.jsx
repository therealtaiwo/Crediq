import React from "react";

// ─── BESPOKE CREDIQ TOPIC ILLUSTRATION ENGINE ────────────────────────────────
// Every topic across Physics, Chemistry, Biology, Mathematics, Use of English,
// Economics, Government, Accounting, and Literature gets its own textbook-accurate
// diagram in CrediQ's warm Cream (#FBF8ED) · Deep Forest (#0B4644) · Leaf (#16684A) · Gold (#FAB008) palette.

export function resolveTopicScene(topicTitle = "", topicId = "", fallbackType = "") {
  const t = `${topicId} ${topicTitle}`.toLowerCase();

  // ── PHYSICS ──
  if (t.includes("unit") || t.includes("measurement") || t.includes("dimension")) return "units";
  if (t.includes("scalar") || t.includes("vector") || t.includes("equilibrium of force")) return "vectors";
  if (t.includes("projectile") || t.includes("linear and projectile") || t.includes("motion")) return "trajectory";
  if (t.includes("circular")) return "circular";
  if (t.includes("newton") || t.includes("momentum") || t.includes("collision") || t.includes("friction")) return "momentum";
  if (t.includes("work") || t.includes("energy") || t.includes("machine") || t.includes("power") || t.includes("elasticity") || t.includes("pressure") || t.includes("liquid") || t.includes("gravitational")) return "energy";
  if ((t.includes("gas") || t.includes("kinetic")) && t.includes("phy")) return "gas_laws";
  if (t.includes("thermodynamic") || t.includes("heat") || t.includes("thermal") || t.includes("temperature") || t.includes("expansion") || t.includes("vapour") || t.includes("change of state")) return "thermo";
  if (t.includes("optic") || t.includes("lens") || t.includes("mirror") || t.includes("refract") || t.includes("reflection") || t.includes("light") || t.includes("dispersion")) return "optics";
  if (t.includes("wave") || t.includes("sound") || t.includes("acoustic")) return "waves";
  if (t.includes("electrostat") || (t.includes("capacit") && !t.includes("current"))) return "electrostatics";
  if (t.includes("magnetic") || t.includes("induction") || t.includes("electromagnet")) return "magnetism";
  if (t.includes("current") || t.includes("kirchhoff") || t.includes("circuit") || t.includes("electric cell") || t.includes("conduction")) return "circuit";
  if (t.includes("photoelectric") || (t.includes("atomic") && t.includes("phy"))) return "quantum";
  if (t.includes("radioactiv") || t.includes("nuclear")) return "nuclear";
  if (t.includes("semiconductor") || t.includes("electronic") || t.includes("diode")) return "semiconductor";

  // ── CHEMISTRY ──
  if (t.includes("separation") || t.includes("mole") || t.includes("stoichiom") || t.includes("combination")) return "stoichiometry";
  if (t.includes("atomic") || t.includes("bonding")) return "bonding";
  if (t.includes("gas law") || t.includes("kinetic molecular")) return "gas_laws";
  if (t.includes("acid") || t.includes("base") || t.includes("neutraliz") || t.includes("redox")) return "acid_base";
  if (t.includes("thermochem") || t.includes("hess")) return "enthalpy";
  if (t.includes("equilibrium") || t.includes("electrolysis")) return "electrolysis";
  if (t.includes("periodic") || t.includes("block") || t.includes("transition") || t.includes("coordination")) return "periodic";
  if (t.includes("organic") || t.includes("homologous") || t.includes("hydrocarbon") || t.includes("isomer") || t.includes("polymer")) return "organic";

  // ── BIOLOGY ──
  if (t.includes("cell")) return "cell";
  if (t.includes("inherit") || t.includes("mendel") || t.includes("genetic") || t.includes("gene") || t.includes("variation")) return "genetics";
  if (t.includes("ecolog") || t.includes("biome") || t.includes("conservation")) return "ecology";
  if (t.includes("plant") || t.includes("crop") || t.includes("growth regulator")) return "plant";
  if (t.includes("microb") || t.includes("taxonomy") || t.includes("laboratory")) return "microbes";
  if (t.includes("excret") || t.includes("osmoreg") || t.includes("homeosta")) return "nephron";
  if (t.includes("physiology") || t.includes("nutrition") || t.includes("respiration") || t.includes("circulation")) return "circulation";

  // ── MATHEMATICS ──
  if (t.includes("set") || t.includes("venn")) return "sets";
  if (t.includes("indice") || t.includes("logarithm") || t.includes("polynomial")) return "algebra";
  if (t.includes("progression") || t.includes("sequence") || t.includes("series")) return "sequences";
  if (t.includes("matri") || t.includes("determinant") || t.includes("coordinate")) return "matrices";
  if (t.includes("differentiat") || t.includes("derivative")) return "differentiation";
  if (t.includes("integrat") || t.includes("area under")) return "integration";

  // ── USE OF ENGLISH & LITERATURE ──
  if (t.includes("oral") || t.includes("vowel") || t.includes("consonant") || t.includes("stress") || t.includes("intonation")) return "phonetics";
  if (t.includes("lexis") || t.includes("concord") || t.includes("tense") || t.includes("idiom")) return "lexis";
  if (t.includes("comprehension") || t.includes("summary")) return "comprehension";
  if (t.includes("wounds") || t.includes("wings") || t.includes("lekki") || t.includes("prescribed") || t.includes("prose") || t.includes("narrative") || t.includes("drama")) return "literature";

  // ── ECONOMICS, GOVERNMENT, ACCOUNTING ──
  if (t.includes("marketing")) return "commerce_marketing";
  if (t.includes("scarcity") || t.includes("choice")) return "ppf";
  if (t.includes("demand") || t.includes("supply") || t.includes("consumer") || t.includes("market")) return "supply_demand";
  if (t.includes("national income") || t.includes("public finance")) return "macro";
  if (t.includes("state") || t.includes("government") || t.includes("constitution") || t.includes("party") || t.includes("election")) return "government";
  if (t.includes("bookkeeping") || t.includes("double entry") || t.includes("reconciliation") || t.includes("account")) return "accounting";
  if (t.includes("stock exchange") || t.includes("financing") || t.includes("money")) return "commerce_finance";
  if (t.includes("business") || t.includes("legal") || t.includes("management") || t.includes("occupation") || t.includes("trade association") || t.includes("ict")) return "commerce_business";
  if (t.includes("commerce") || t.includes("trade") || t.includes("purchase") || t.includes("aids-to-trade")) return "commerce_trade";
  if (t.includes("sovereignty") || t.includes("covenant") || t.includes("leadership") || t.includes("parental") || t.includes("david") || t.includes("greed") || t.includes("exile") || t.includes("justice")) return "crs_ot";
  if (t.includes("birth") || t.includes("miracle") || t.includes("sermon") || t.includes("passion")) return "crs_gospels";
  if (t.includes("early church") || t.includes("justification") || t.includes("forgiveness") || t.includes("second coming")) return "crs_epistles";

  if (fallbackType && fallbackType !== "concept") return fallbackType;
  return "concept_map";
}

export default function TopicVisualDiagram({
  diagramType = "",
  topicId = "",
  showBranches = false,
  topicTitle = "",
}) {
  const scene = resolveTopicScene(topicTitle, topicId, diagramType);

  const wrapStyle = {
    width: "100%",
    borderRadius: "20px",
    overflow: "hidden",
    border: "1.5px solid #E5E8E0",
    background: "#FBF8ED",
    boxShadow: "0 6px 20px rgba(11, 70, 68, 0.05)",
  };

  const renderSvg = () => {
    switch (scene) {
      // 1. UNITS, MEASUREMENTS & DIMENSIONS
      case "units":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <path d="M0 175 Q140 160 280 174 T400 168 L400 210 L0 210 Z" fill="#DCE5D0" opacity="0.65" />
            {/* Vernier Scale Bar */}
            <rect x="38" y="38" width="324" height="44" rx="10" fill="#FFFFFF" stroke="#0B4644" strokeWidth="2.5" />
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((k) => (
              <g key={k}>
                <line x1={58 + k * 28} y1="38" x2={58 + k * 28} y2={k % 5 === 0 ? "62" : "53"} stroke="#0B4644" strokeWidth={k % 5 === 0 ? "2.4" : "1.5"} />
                {k % 5 === 0 && (
                  <text x={54 + k * 28} y="75" fill="#0B4644" fontSize="11" fontWeight="800">{k}</text>
                )}
              </g>
            ))}
            <rect x="114" y="30" width="86" height="20" rx="5" fill="#FAB008" stroke="#0B4644" strokeWidth="2" />
            <text x="128" y="44" fill="#0B4644" fontSize="11" fontWeight="800" className="cq-on-gold">0.01 cm</text>
            {/* Dimensional Balance Blocks */}
            <rect x="48" y="106" width="84" height="54" rx="12" fill="#0B4644" />
            <text x="90" y="130" textAnchor="middle" fill="#FAB008" fontSize="16" fontWeight="800">[M]</text>
            <text x="90" y="148" textAnchor="middle" fill="#FFFCF3" fontSize="11" fontWeight="700">Mass (kg)</text>

            <rect x="158" y="106" width="84" height="54" rx="12" fill="#16684A" />
            <text x="200" y="130" textAnchor="middle" fill="#FFFFFF" fontSize="16" fontWeight="800">[L]</text>
            <text x="200" y="148" textAnchor="middle" fill="#E6F4EC" fontSize="11" fontWeight="700">Length (m)</text>

            <rect x="268" y="106" width="84" height="54" rx="12" fill="#FFFDF6" stroke="#0B4644" strokeWidth="2.2" />
            <text x="310" y="130" textAnchor="middle" fill="#0B4644" fontSize="16" fontWeight="800">[T]</text>
            <text x="310" y="148" textAnchor="middle" fill="#56645E" fontSize="11" fontWeight="700">Time (s)</text>

            <text x="200" y="192" textAnchor="middle" fill="#0B4644" fontSize="13.5" fontWeight="800">
              Force = [M L T⁻²] · Work = [M L² T⁻²]
            </text>
          </svg>
        );

      // 2. SCALARS & VECTORS
      case "vectors":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <path d="M0 182 L400 182 L400 210 L0 210 Z" fill="#DCE5D0" opacity="0.6" />
            {/* Axes */}
            <line x1="72" y1="168" x2="340" y2="168" stroke="#0B4644" strokeWidth="2.4" />
            <polygon points="344,168 334,163 334,173" fill="#0B4644" />
            <line x1="72" y1="168" x2="72" y2="34" stroke="#0B4644" strokeWidth="2.4" />
            <polygon points="72,30 67,40 77,40" fill="#0B4644" />
            {/* Dashed Parallelogram */}
            <line x1="72" y1="64" x2="276" y2="64" stroke="#56645E" strokeWidth="1.6" strokeDasharray="5 5" />
            <line x1="276" y1="168" x2="276" y2="64" stroke="#56645E" strokeWidth="1.6" strokeDasharray="5 5" />
            {/* Components */}
            <line x1="72" y1="168" x2="270" y2="168" stroke="#16684A" strokeWidth="4" />
            <text x="155" y="192" fill="#16684A" fontSize="13.5" fontWeight="800">Fₓ = F cos θ</text>
            <line x1="72" y1="168" x2="72" y2="68" stroke="#16684A" strokeWidth="4" />
            <text x="20" y="118" fill="#16684A" fontSize="13" fontWeight="800">Fᵧ</text>
            {/* Resultant Vector R */}
            <line x1="72" y1="168" x2="270" y2="67" stroke="#FAB008" strokeWidth="4.5" />
            <polygon points="276,64 261,65 267,76" fill="#FAB008" />
            <circle cx="72" cy="168" r="6" fill="#0B4644" />
            <path d="M 118 168 A 46 46 0 0 0 112 147" fill="none" stroke="#0B4644" strokeWidth="2.2" />
            <text x="126" y="158" fill="#0B4644" fontSize="14" fontWeight="800" fontStyle="italic">θ</text>
            <text x="172" y="102" fill="#0B4644" fontSize="15" fontWeight="800">R = √(Fₓ² + Fᵧ²)</text>
          </svg>
        );

      // 3. CIRCULAR MOTION
      case "circular":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <circle cx="190" cy="108" r="68" fill="rgba(22,104,74,0.06)" stroke="#0B4644" strokeWidth="2.5" strokeDasharray="6 4" />
            <circle cx="190" cy="108" r="5" fill="#0B4644" />
            <text x="174" y="125" fill="#0B4644" fontSize="13" fontWeight="800">O</text>
            {/* Centripetal Force inward */}
            <line x1="258" y1="108" x2="204" y2="108" stroke="#16684A" strokeWidth="3.5" />
            <polygon points="198,108 208,103 208,113" fill="#16684A" />
            <text x="208" y="98" fill="#16684A" fontSize="12.5" fontWeight="800">F_c</text>
            {/* Tangential Velocity v */}
            <line x1="258" y1="108" x2="258" y2="44" stroke="#FAB008" strokeWidth="4" />
            <polygon points="258,36 252,48 264,48" fill="#FAB008" />
            <circle cx="258" cy="108" r="9" fill="#0B4644" />
            <text x="270" y="56" fill="#0B4644" fontSize="14" fontWeight="800" fontStyle="italic">v = ωr</text>
            <text x="292" y="128" fill="#0B4644" fontSize="13.5" fontWeight="800">a_c = v² / r</text>
          </svg>
        );

      // 4. NEWTON'S LAWS & LINEAR MOMENTUM
      case "momentum":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <line x1="32" y1="146" x2="368" y2="146" stroke="#0B4644" strokeWidth="2.5" />
            {/* Sphere 1 */}
            <circle cx="132" cy="118" r="28" fill="#0B4644" />
            <text x="132" y="123" textAnchor="middle" fill="#FFFCF3" fontSize="14" fontWeight="800">m₁</text>
            <line x1="72" y1="74" x2="152" y2="74" stroke="#FAB008" strokeWidth="4" />
            <polygon points="160,74 148,68 148,80" fill="#FAB008" />
            <text x="98" y="64" fill="#0B4644" fontSize="13.5" fontWeight="800">u₁ →</text>
            {/* Impact Spark */}
            <polygon points="198,96 205,112 220,108 208,120 214,135 198,125 184,134 190,119 178,108 193,111" fill="#FAB008" />
            {/* Sphere 2 */}
            <circle cx="264" cy="122" r="24" fill="#16684A" />
            <text x="264" y="127" textAnchor="middle" fill="#FFFFFF" fontSize="13.5" fontWeight="800">m₂</text>
            <line x1="324" y1="74" x2="252" y2="74" stroke="#0B4644" strokeWidth="3.2" />
            <polygon points="244,74 256,68 256,80" fill="#0B4644" />
            <text x="272" y="64" fill="#0B4644" fontSize="13.5" fontWeight="800">← u₂</text>
            <text x="200" y="182" textAnchor="middle" fill="#0B4644" fontSize="14" fontWeight="800">
              m₁u₁ + m₂u₂ = m₁v₁ + m₂v₂
            </text>
          </svg>
        );

      // 5. WORK, ENERGY & POWER
      case "energy":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <path d="M 48 56 Q 145 58 205 156 Q 260 176 356 156 L 356 184 L 48 184 Z" fill="#DCE5D0" />
            <path d="M 48 56 Q 145 58 205 156 Q 260 176 356 156" fill="none" stroke="#0B4644" strokeWidth="3.5" />
            {/* Height h */}
            <line x1="68" y1="56" x2="68" y2="168" stroke="#56645E" strokeWidth="1.8" strokeDasharray="4 4" />
            <text x="76" y="118" fill="#0B4644" fontSize="13.5" fontWeight="800" fontStyle="italic">h</text>
            {/* Top Ball (Max PE) */}
            <circle cx="68" cy="46" r="11" fill="#FAB008" stroke="#0B4644" strokeWidth="2.2" />
            <text x="88" y="46" fill="#0B4644" fontSize="13" fontWeight="800">PE = mgh</text>
            {/* Bottom Ball (Max KE) */}
            <circle cx="232" cy="154" r="11" fill="#16684A" stroke="#0B4644" strokeWidth="2.2" />
            <line x1="248" y1="154" x2="296" y2="154" stroke="#FAB008" strokeWidth="3.5" />
            <polygon points="304,154 293,148 293,160" fill="#FAB008" />
            <text x="234" y="134" fill="#16684A" fontSize="13" fontWeight="800">KE = ½mv²</text>
          </svg>
        );

      // 6. GAS LAWS & KINETIC THEORY
      case "gas_laws":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            {/* Cylinder + Piston */}
            <rect x="54" y="42" width="120" height="136" rx="8" fill="#FFFFFF" stroke="#0B4644" strokeWidth="3" />
            <rect x="58" y="72" width="112" height="16" fill="#FAB008" stroke="#0B4644" strokeWidth="2" />
            <line x1="114" y1="24" x2="114" y2="72" stroke="#0B4644" strokeWidth="4" />
            <text x="124" y="40" fill="#0B4644" fontSize="13" fontWeight="800">P ↓</text>
            {[[82, 112], [138, 106], [96, 148], [146, 144], [116, 126]].map(([cx, cy], i) => (
              <circle key={i} cx={cx} cy={cy} r="5.5" fill={i % 2 === 0 ? "#16684A" : "#0B4644"} />
            ))}
            {/* Boyle Isotherm */}
            <line x1="226" y1="172" x2="362" y2="172" stroke="#0B4644" strokeWidth="2.2" />
            <line x1="226" y1="42" x2="226" y2="172" stroke="#0B4644" strokeWidth="2.2" />
            <path d="M 240 54 Q 252 148 352 158" fill="none" stroke="#16684A" strokeWidth="3.2" />
            <text x="268" y="96" fill="#0B4644" fontSize="14" fontWeight="800">PV = nRT</text>
            <text x="340" y="190" fill="#56645E" fontSize="12" fontWeight="800">V</text>
            <text x="208" y="54" fill="#56645E" fontSize="12" fontWeight="800">P</text>
          </svg>
        );

      // 7. THERMODYNAMICS
      case "thermo":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <line x1="68" y1="32" x2="68" y2="176" stroke="#0B4644" strokeWidth="2.5" />
            <line x1="68" y1="176" x2="352" y2="176" stroke="#0B4644" strokeWidth="2.5" />
            <path d="M 108 62 Q 170 132 304 146 L 304 176 L 108 176 Z" fill="rgba(250,176,8,0.22)" />
            <path d="M 108 62 Q 170 132 304 146" fill="none" stroke="#0B4644" strokeWidth="3.2" />
            <path d="M 108 62 Q 148 156 264 166" fill="none" stroke="#16684A" strokeWidth="2.6" strokeDasharray="6 4" />
            <text x="184" y="106" fill="#0B4644" fontSize="13" fontWeight="800">Isothermal</text>
            <text x="132" y="164" fill="#16684A" fontSize="12.5" fontWeight="800">Adiabatic</text>
            <text x="236" y="138" fill="#B47800" fontSize="13.5" fontWeight="800">W = ∫ P dV</text>
            <text x="44" y="44" fill="#0B4644" fontSize="13" fontWeight="800">P</text>
            <text x="338" y="196" fill="#0B4644" fontSize="13" fontWeight="800">V</text>
          </svg>
        );

      // 8. GEOMETRICAL OPTICS & LENSES
      case "optics":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <line x1="28" y1="108" x2="372" y2="108" stroke="#56645E" strokeWidth="1.8" strokeDasharray="5 4" />
            {/* Convex Lens */}
            <path d="M 200 36 Q 224 108 200 180 Q 176 108 200 36 Z" fill="#E3F2EA" stroke="#0B4644" strokeWidth="2.8" />
            {/* Object Arrow */}
            <line x1="86" y1="108" x2="86" y2="58" stroke="#0B4644" strokeWidth="3.5" />
            <polygon points="86,52 80,62 92,62" fill="#0B4644" />
            <text x="72" y="126" fill="#0B4644" fontSize="12.5" fontWeight="800">u</text>
            {/* Rays */}
            <polyline points="86,58 200,58 318,148" fill="none" stroke="#FAB008" strokeWidth="3" />
            <line x1="86" y1="58" x2="318" y2="148" stroke="#16684A" strokeWidth="2.6" />
            <circle cx="264" cy="108" r="4.5" fill="#0B4644" />
            <text x="260" y="126" fill="#0B4644" fontSize="12.5" fontWeight="800">F</text>
            {/* Real Inverted Image */}
            <line x1="318" y1="108" x2="318" y2="148" stroke="#0B4644" strokeWidth="3.5" />
            <polygon points="318,154 312,144 324,144" fill="#0B4644" />
            <text x="256" y="48" fill="#0B4644" fontSize="13.5" fontWeight="800">1/f = 1/u + 1/v</text>
          </svg>
        );

      // 9. WAVES & SOUND
      case "waves":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <line x1="36" y1="108" x2="368" y2="108" stroke="#56645E" strokeWidth="1.5" strokeDasharray="5 5" />
            <line x1="44" y1="32" x2="44" y2="184" stroke="#0B4644" strokeWidth="2.2" />
            <path d="M 44 108 Q 84 26 124 108 T 204 108 T 284 108 T 364 108" fill="none" stroke="#16684A" strokeWidth="3.5" />
            <path d="M 44 108 Q 84 190 124 108 T 204 108 T 284 108 T 364 108" fill="none" stroke="#FAB008" strokeWidth="2.2" strokeDasharray="6 4" />
            <line x1="84" y1="46" x2="244" y2="46" stroke="#0B4644" strokeWidth="2.2" />
            <text x="164" y="38" textAnchor="middle" fill="#0B4644" fontSize="13.5" fontWeight="800">λ (Wavelength)</text>
            <text x="304" y="190" fill="#0B4644" fontSize="14" fontWeight="800">v = f · λ</text>
          </svg>
        );

      // 10. ELECTROSTATICS & CAPACITANCE
      case "electrostatics":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <path d="M 122 106 Q 200 34 278 106" fill="none" stroke="#16684A" strokeWidth="2.2" />
            <path d="M 122 106 Q 200 178 278 106" fill="none" stroke="#16684A" strokeWidth="2.2" />
            <line x1="122" y1="106" x2="278" y2="106" stroke="#FAB008" strokeWidth="3" />
            <polygon points="206,106 195,100 195,112" fill="#0B4644" />
            <circle cx="114" cy="106" r="24" fill="#FAB008" stroke="#0B4644" strokeWidth="2.5" />
            <text x="114" y="112" textAnchor="middle" fill="#0B4644" fontSize="16" fontWeight="800">+Q</text>
            <circle cx="286" cy="106" r="24" fill="#0B4644" />
            <text x="286" y="112" textAnchor="middle" fill="#FFFCF3" fontSize="16" fontWeight="800">−Q</text>
            <text x="200" y="188" textAnchor="middle" fill="#0B4644" fontSize="13.5" fontWeight="800">
              F = k q₁q₂ / r² · C = ε₀A / d
            </text>
          </svg>
        );

      // 11. CURRENT ELECTRICITY & CIRCUITS
      case "circuit":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <rect x="64" y="42" width="272" height="128" rx="12" fill="none" stroke="#0B4644" strokeWidth="3" />
            <rect x="52" y="88" width="24" height="36" fill="#FBF8ED" />
            <line x1="50" y1="98" x2="78" y2="98" stroke="#0B4644" strokeWidth="3.5" />
            <line x1="56" y1="112" x2="72" y2="112" stroke="#FAB008" strokeWidth="4" />
            <text x="22" y="110" fill="#0B4644" fontSize="13.5" fontWeight="800">E, r</text>
            <rect x="156" y="30" width="88" height="24" rx="6" fill="#FFFFFF" stroke="#16684A" strokeWidth="2.5" />
            <text x="200" y="47" textAnchor="middle" fill="#0B4644" fontSize="13" fontWeight="800">R₁ (Ω)</text>
            <circle cx="336" cy="106" r="18" fill="#FAB008" stroke="#0B4644" strokeWidth="2.5" />
            <text x="336" y="111" textAnchor="middle" fill="#0B4644" fontSize="15" fontWeight="800">A</text>
            <rect x="156" y="158" width="88" height="24" rx="6" fill="#E6F4EC" stroke="#0B4644" strokeWidth="2.5" />
            <text x="200" y="175" textAnchor="middle" fill="#0B4644" fontSize="12.5" fontWeight="800">V = I × R</text>
          </svg>
        );

      // 12. MAGNETISM & ELECTROMAGNETIC INDUCTION
      case "magnetism":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <rect x="36" y="72" width="76" height="64" rx="8" fill="#0B4644" />
            <text x="74" y="110" textAnchor="middle" fill="#FAB008" fontSize="20" fontWeight="800">N</text>
            <rect x="288" y="72" width="76" height="64" rx="8" fill="#16684A" />
            <text x="326" y="110" textAnchor="middle" fill="#FFFFFF" fontSize="20" fontWeight="800">S</text>
            {[84, 104, 124].map((y) => (
              <line key={y} x1="116" y1={y} x2="282" y2={y} stroke="#56645E" strokeWidth="1.8" strokeDasharray="6 4" />
            ))}
            <ellipse cx="200" cy="104" rx="26" ry="52" fill="rgba(250,176,8,0.22)" stroke="#FAB008" strokeWidth="3.5" />
            <text x="200" y="186" textAnchor="middle" fill="#0B4644" fontSize="13.5" fontWeight="800">
              ε = −N dΦ / dt · F = BIL sin θ
            </text>
          </svg>
        );

      // 13. PHOTOELECTRIC EFFECT & QUANTUM
      case "quantum":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <rect x="96" y="138" width="208" height="22" rx="6" fill="#0B4644" />
            <text x="200" y="153" textAnchor="middle" fill="#FFFCF3" fontSize="11.5" fontWeight="800">METAL CATHODE (Work Function φ)</text>
            {/* Wavy Photon */}
            <path d="M 64 46 Q 82 32 94 54 T 126 72 T 162 102 L 184 134" fill="none" stroke="#FAB008" strokeWidth="3.8" />
            <text x="96" y="42" fill="#B47800" fontSize="13.5" fontWeight="800">Photon (E = hf)</text>
            {/* Ejected Electron */}
            <line x1="208" y1="134" x2="296" y2="54" stroke="#16684A" strokeWidth="3.5" />
            <circle cx="304" cy="48" r="11" fill="#16684A" />
            <text x="304" y="52" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="800">e⁻</text>
            <text x="200" y="190" textAnchor="middle" fill="#0B4644" fontSize="13.5" fontWeight="800">
              K_max = hf − φ
            </text>
          </svg>
        );

      // 14. RADIOACTIVITY & NUCLEAR
      case "nuclear":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <circle cx="86" cy="112" r="28" fill="#0B4644" />
            <text x="86" y="117" textAnchor="middle" fill="#FAB008" fontSize="14" fontWeight="800">²³⁸U</text>
            {/* Alpha, Beta, Gamma split */}
            <path d="M 118 104 Q 200 94 294 48" fill="none" stroke="#C93B2B" strokeWidth="3" />
            <text x="304" y="50" fill="#C93B2B" fontSize="13" fontWeight="800">β⁻ (fast e⁻)</text>
            <line x1="118" y1="112" x2="294" y2="112" stroke="#FAB008" strokeWidth="3.5" />
            <text x="304" y="116" fill="#0B4644" fontSize="13" fontWeight="800">γ (undeflected)</text>
            <path d="M 118 120 Q 208 128 294 166" fill="none" stroke="#16684A" strokeWidth="3.5" />
            <text x="304" y="170" fill="#16684A" fontSize="13" fontWeight="800">α (⁴He²⁺)</text>
            <text x="150" y="194" fill="#0B4644" fontSize="13" fontWeight="800">N = N₀ (½)^(t / t₁/₂)</text>
          </svg>
        );

      // 15. SEMICONDUCTORS & ELECTRONICS
      case "semiconductor":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <rect x="52" y="54" width="132" height="92" rx="12" fill="#E6F4EC" stroke="#16684A" strokeWidth="2.5" />
            <text x="118" y="84" textAnchor="middle" fill="#16684A" fontSize="15" fontWeight="800">P-Type</text>
            <text x="118" y="112" textAnchor="middle" fill="#0B4644" fontSize="13" fontWeight="700">+ + + Holes</text>
            <rect x="184" y="54" width="32" height="92" fill="#FDF3D7" stroke="#FAB008" strokeWidth="2" />
            <rect x="216" y="54" width="132" height="92" rx="12" fill="#FFFFFF" stroke="#0B4644" strokeWidth="2.5" />
            <text x="282" y="84" textAnchor="middle" fill="#0B4644" fontSize="15" fontWeight="800">N-Type</text>
            <text x="282" y="112" textAnchor="middle" fill="#56645E" fontSize="13" fontWeight="700">− − − Electrons</text>
            <text x="200" y="178" textAnchor="middle" fill="#0B4644" fontSize="13.5" fontWeight="800">
              p–n Junction Depletion Layer (V_b ≈ 0.7V Si)
            </text>
          </svg>
        );

      // 16. ATOMIC STRUCTURE & BONDING
      case "bonding":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <circle cx="152" cy="106" r="56" fill="rgba(22,104,74,0.08)" stroke="#16684A" strokeWidth="2.5" />
            <circle cx="248" cy="106" r="56" fill="rgba(250,176,8,0.14)" stroke="#0B4644" strokeWidth="2.5" />
            <circle cx="144" cy="106" r="16" fill="#0B4644" />
            <text x="144" y="111" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="800">+Z</text>
            <circle cx="256" cy="106" r="16" fill="#16684A" />
            <text x="256" y="111" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="800">+Z</text>
            {/* Shared Covalent Electron Pair */}
            <circle cx="200" cy="94" r="6.5" fill="#FAB008" stroke="#0B4644" strokeWidth="1.8" />
            <circle cx="200" cy="118" r="6.5" fill="#FAB008" stroke="#0B4644" strokeWidth="1.8" />
            <text x="200" y="188" textAnchor="middle" fill="#0B4644" fontSize="13.5" fontWeight="800">
              Shared Electron Pair · Orbital Overlap
            </text>
          </svg>
        );

      // 17. STOICHIOMETRY & MOLE
      case "stoichiometry":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            {/* Mole Triangle */}
            <polygon points="124,40 52,166 196,166" fill="#FFFFFF" stroke="#0B4644" strokeWidth="3" />
            <line x1="88" y1="104" x2="160" y2="104" stroke="#0B4644" strokeWidth="2.2" />
            <line x1="124" y1="104" x2="124" y2="166" stroke="#0B4644" strokeWidth="2.2" />
            <text x="124" y="88" textAnchor="middle" fill="#16684A" fontSize="16" fontWeight="800">m</text>
            <text x="98" y="146" textAnchor="middle" fill="#0B4644" fontSize="16" fontWeight="800">n</text>
            <text x="150" y="146" textAnchor="middle" fill="#B47800" fontSize="16" fontWeight="800">Mᵣ</text>
            {/* Conical Flask */}
            <polygon points="284,48 304,48 304,84 340,158 248,158 284,84" fill="#E6F4EC" stroke="#0B4644" strokeWidth="2.8" />
            <path d="M 259 136 L 329 136 L 338 156 L 250 156 Z" fill="#FAB008" opacity="0.75" />
            <text x="294" y="186" textAnchor="middle" fill="#0B4644" fontSize="13" fontWeight="800">n = C × V (dm³)</text>
          </svg>
        );

      // 18. ACIDS, BASES & TITRATION
      case "acid_base":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <line x1="72" y1="30" x2="72" y2="174" stroke="#0B4644" strokeWidth="2.5" />
            <line x1="72" y1="174" x2="348" y2="174" stroke="#0B4644" strokeWidth="2.5" />
            <line x1="72" y1="102" x2="340" y2="102" stroke="#56645E" strokeWidth="1.4" strokeDasharray="5 4" />
            <path d="M 80 158 C 145 156, 196 150, 206 102 C 216 54, 265 46, 336 44" fill="none" stroke="#16684A" strokeWidth="3.6" />
            <circle cx="206" cy="102" r="7" fill="#FAB008" stroke="#0B4644" strokeWidth="2.2" />
            <text x="220" y="100" fill="#0B4644" fontSize="13" fontWeight="800">Equivalence (pH 7)</text>
            <text x="36" y="44" fill="#0B4644" fontSize="13" fontWeight="800">pH</text>
            <text x="260" y="194" fill="#0B4644" fontSize="12.5" fontWeight="800">Volume of Base →</text>
          </svg>
        );

      // 19. THERMOCHEMISTRY & ENTHALPY
      case "enthalpy":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <line x1="64" y1="30" x2="64" y2="178" stroke="#0B4644" strokeWidth="2.5" />
            <line x1="64" y1="178" x2="356" y2="178" stroke="#0B4644" strokeWidth="2.5" />
            <path d="M 78 118 L 136 118 Q 196 24 256 150 L 336 150" fill="none" stroke="#16684A" strokeWidth="3.5" />
            <line x1="196" y1="58" x2="196" y2="118" stroke="#FAB008" strokeWidth="2.6" strokeDasharray="4 3" />
            <text x="206" y="92" fill="#B47800" fontSize="13.5" fontWeight="800">Eₐ (Activation)</text>
            <text x="278" y="140" fill="#0B4644" fontSize="13.5" fontWeight="800">ΔH &lt; 0</text>
            <text x="82" y="108" fill="#0B4644" fontSize="12.5" fontWeight="800">Reactants</text>
          </svg>
        );

      // 20. EQUILIBRIUM & ELECTROLYSIS
      case "electrolysis":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <rect x="96" y="68" width="208" height="106" rx="14" fill="#E6F4EC" stroke="#0B4644" strokeWidth="2.8" />
            <rect x="132" y="42" width="22" height="96" rx="4" fill="#FAB008" stroke="#0B4644" strokeWidth="2.2" />
            <text x="143" y="34" textAnchor="middle" fill="#0B4644" fontSize="12.5" fontWeight="800">Anode (+)</text>
            <rect x="246" y="42" width="22" height="96" rx="4" fill="#0B4644" />
            <text x="257" y="34" textAnchor="middle" fill="#0B4644" fontSize="12.5" fontWeight="800">Cathode (−)</text>
            <text x="200" y="158" textAnchor="middle" fill="#16684A" fontSize="13" fontWeight="800">m = (I × t × M) / (n × F)</text>
          </svg>
        );

      // 21. PERIODICITY & TRANSITION METALS
      case "periodic":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <rect x="48" y="54" width="54" height="98" rx="8" fill="#0B4644" />
            <text x="75" y="108" textAnchor="middle" fill="#FAB008" fontSize="15" fontWeight="800">s</text>
            <rect x="110" y="84" width="132" height="68" rx="8" fill="#16684A" />
            <text x="176" y="124" textAnchor="middle" fill="#FFFFFF" fontSize="15" fontWeight="800">d-block</text>
            <rect x="250" y="54" width="102" height="98" rx="8" fill="#FFFDF6" stroke="#0B4644" strokeWidth="2.5" />
            <text x="301" y="108" textAnchor="middle" fill="#0B4644" fontSize="15" fontWeight="800">p-block</text>
            <line x1="64" y1="36" x2="336" y2="36" stroke="#FAB008" strokeWidth="3.5" />
            <polygon points="344,36 332,30 332,42" fill="#FAB008" />
            <text x="200" y="27" textAnchor="middle" fill="#0B4644" fontSize="12.5" fontWeight="800">Ionization Energy &amp; Electronegativity ↑</text>
          </svg>
        );

      // 22. ORGANIC CHEMISTRY
      case "organic":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            {/* Benzene Ring */}
            <polygon points="130,48 176,74 176,128 130,154 84,128 84,74" fill="#FFFFFF" stroke="#0B4644" strokeWidth="3" />
            <circle cx="130" cy="101" r="28" fill="none" stroke="#16684A" strokeWidth="2.5" strokeDasharray="6 4" />
            {/* Functional Group Branch */}
            <line x1="176" y1="74" x2="226" y2="54" stroke="#0B4644" strokeWidth="3" />
            <rect x="226" y="36" width="118" height="36" rx="10" fill="#FAB008" stroke="#0B4644" strokeWidth="2.2" />
            <text x="285" y="59" textAnchor="middle" fill="#0B4644" fontSize="14.5" fontWeight="800">−COOH / −OH</text>
            <text x="285" y="118" textAnchor="middle" fill="#16684A" fontSize="14" fontWeight="800">CₙH₂ₙ₊₂ · CₙH₂ₙ</text>
            <text x="285" y="142" textAnchor="middle" fill="#56645E" fontSize="12.5" fontWeight="700">sp³ · sp² · sp Hybrid</text>
          </svg>
        );

      // 23. CELL STRUCTURE
      case "cell":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <rect x="48" y="28" width="304" height="154" rx="44" fill="#E3F2EA" stroke="#16684A" strokeWidth="3.5" />
            <rect x="60" y="40" width="280" height="130" rx="36" fill="#FFFFFF" stroke="#0B4644" strokeWidth="2" strokeDasharray="6 4" />
            <circle cx="145" cy="105" r="32" fill="#FDF3D7" stroke="#0B4644" strokeWidth="2.5" />
            <circle cx="145" cy="105" r="11" fill="#FAB008" />
            <text x="145" y="154" textAnchor="middle" fill="#0B4644" fontSize="12" fontWeight="800">Nucleus (DNA)</text>
            <ellipse cx="265" cy="82" rx="34" ry="17" fill="#FDECEC" stroke="#C93B2B" strokeWidth="2" />
            <path d="M242 82 Q252 72 262 82 T284 82" fill="none" stroke="#C93B2B" strokeWidth="1.8" />
            <text x="265" y="114" textAnchor="middle" fill="#0B4644" fontSize="12" fontWeight="800">Mitochondria</text>
            <ellipse cx="265" cy="142" rx="30" ry="13" fill="#E6F4EC" stroke="#16684A" strokeWidth="2" />
            <text x="265" y="166" textAnchor="middle" fill="#16684A" fontSize="11.5" fontWeight="800">Chloroplast</text>
          </svg>
        );

      // 24. GENETICS & INHERITANCE
      case "genetics":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            {/* DNA Helix */}
            <path d="M 62 38 C 118 68, 42 138, 108 172" fill="none" stroke="#0B4644" strokeWidth="3.5" />
            <path d="M 108 38 C 42 68, 118 138, 62 172" fill="none" stroke="#16684A" strokeWidth="3.5" />
            {/* Punnett Square */}
            <rect x="184" y="42" width="156" height="124" rx="12" fill="#FFFFFF" stroke="#0B4644" strokeWidth="2.6" />
            <line x1="262" y1="42" x2="262" y2="166" stroke="#0B4644" strokeWidth="2" />
            <line x1="184" y1="104" x2="340" y2="104" stroke="#0B4644" strokeWidth="2" />
            <text x="223" y="80" textAnchor="middle" fill="#16684A" fontSize="16" fontWeight="800">TT</text>
            <text x="301" y="80" textAnchor="middle" fill="#16684A" fontSize="16" fontWeight="800">Tt</text>
            <text x="223" y="142" textAnchor="middle" fill="#16684A" fontSize="16" fontWeight="800">Tt</text>
            <text x="301" y="142" textAnchor="middle" fill="#B47800" fontSize="16" fontWeight="800">tt</text>
            <text x="262" y="190" textAnchor="middle" fill="#0B4644" fontSize="13" fontWeight="800">Mendelian 3 : 1 Ratio</text>
          </svg>
        );

      // 25. ECOLOGY & BIOMES
      case "ecology":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <circle cx="72" cy="54" r="20" fill="#FAB008" />
            <polygon points="215,34 155,84 275,84" fill="#0B4644" />
            <text x="215" y="72" textAnchor="middle" fill="#FAB008" fontSize="12" fontWeight="800">Apex (1%)</text>
            <polygon points="150,90 112,134 318,134 280,90" fill="#16684A" />
            <text x="215" y="118" textAnchor="middle" fill="#FFFFFF" fontSize="13" fontWeight="800">Consumers (10%)</text>
            <polygon points="106,140 68,184 362,184 324,140" fill="#DCE5D0" stroke="#0B4644" strokeWidth="2" />
            <text x="215" y="168" textAnchor="middle" fill="#0B4644" fontSize="13.5" fontWeight="800">Producers · Green Plants (100%)</text>
          </svg>
        );

      // 26. PLANT MORPHOLOGY & TRANSPORT
      case "plant":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <rect x="176" y="36" width="48" height="142" rx="10" fill="#E6F4EC" stroke="#16684A" strokeWidth="2.8" />
            <line x1="190" y1="164" x2="190" y2="52" stroke="#0B4644" strokeWidth="3" />
            <polygon points="190,44 184,55 196,55" fill="#0B4644" />
            <line x1="210" y1="52" x2="210" y2="164" stroke="#FAB008" strokeWidth="3" />
            <path d="M 224 88 Q 290 52 312 92 Q 276 124 224 96 Z" fill="#16684A" />
            <text x="98" y="96" fill="#0B4644" fontSize="13" fontWeight="800">Xylem (H₂O ↑)</text>
            <text x="252" y="152" fill="#B47800" fontSize="13" fontWeight="800">Phloem (Sucrose ↕)</text>
          </svg>
        );

      // 27. MICROBIAL TAXONOMY
      case "microbes":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <circle cx="200" cy="105" r="72" fill="#FFFFFF" stroke="#0B4644" strokeWidth="3" />
            <circle cx="200" cy="105" r="62" fill="#F5F8F2" stroke="#16684A" strokeWidth="1.5" strokeDasharray="5 4" />
            <rect x="154" y="76" width="34" height="14" rx="7" fill="#16684A" />
            <rect x="208" y="98" width="38" height="14" rx="7" fill="#0B4644" />
            <circle cx="174" cy="128" r="8" fill="#FAB008" stroke="#0B4644" strokeWidth="1.8" />
            <circle cx="192" cy="132" r="8" fill="#FAB008" stroke="#0B4644" strokeWidth="1.8" />
            <text x="316" y="186" textAnchor="middle" fill="#0B4644" fontSize="12.5" fontWeight="800">Bacilli &amp; Cocci</text>
          </svg>
        );

      // 28. EXCRETION, NEPHRON & HOMEOSTASIS
      case "nephron":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <path d="M 118 56 C 72 56, 72 116, 118 116" fill="none" stroke="#0B4644" strokeWidth="4" />
            <circle cx="104" cy="86" r="16" fill="#FAB008" stroke="#0B4644" strokeWidth="2" />
            <path d="M 118 86 L 184 86 L 184 164 Q 212 184 236 164 L 236 74 L 308 74 L 308 172" fill="none" stroke="#16684A" strokeWidth="3.8" />
            <text x="98" y="42" textAnchor="middle" fill="#0B4644" fontSize="12.5" fontWeight="800">Bowman’s Capsule</text>
            <text x="210" y="196" textAnchor="middle" fill="#16684A" fontSize="12.5" fontWeight="800">Loop of Henle (Osmoregulation)</text>
          </svg>
        );

      // 29. CIRCULATION & RESPIRATION
      case "circulation":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <rect x="64" y="68" width="96" height="74" rx="16" fill="#E6F4EC" stroke="#16684A" strokeWidth="2.6" />
            <text x="112" y="110" textAnchor="middle" fill="#0B4644" fontSize="14" fontWeight="800">Lungs (O₂)</text>
            <rect x="240" y="68" width="96" height="74" rx="16" fill="#0B4644" />
            <text x="288" y="110" textAnchor="middle" fill="#FAB008" fontSize="14" fontWeight="800">Heart Pump</text>
            <path d="M 160 86 Q 200 54 240 86" fill="none" stroke="#FAB008" strokeWidth="3.5" />
            <path d="M 240 124 Q 200 156 160 124" fill="none" stroke="#16684A" strokeWidth="3.5" />
            <text x="200" y="186" textAnchor="middle" fill="#0B4644" fontSize="13" fontWeight="800">Double Circulation · Gas Exchange</text>
          </svg>
        );

      // 30. SETS & VENN DIAGRAMS
      case "sets":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <rect x="44" y="28" width="312" height="154" rx="16" fill="#FFFFFF" stroke="#0B4644" strokeWidth="2.5" />
            <text x="62" y="52" fill="#0B4644" fontSize="15" fontWeight="800">ξ</text>
            <circle cx="166" cy="106" r="52" fill="rgba(22, 104, 74, 0.16)" stroke="#16684A" strokeWidth="2.8" />
            <circle cx="234" cy="106" r="52" fill="rgba(250, 176, 8, 0.24)" stroke="#0B4644" strokeWidth="2.8" />
            <text x="134" y="111" fill="#0B4644" fontSize="16" fontWeight="800">A</text>
            <text x="200" y="111" textAnchor="middle" fill="#0B4644" fontSize="14" fontWeight="800">A ∩ B</text>
            <text x="266" y="111" fill="#0B4644" fontSize="16" fontWeight="800">B</text>
          </svg>
        );

      // 31. INDICES, LOGS & POLYNOMIALS
      case "algebra":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <line x1="74" y1="168" x2="344" y2="168" stroke="#0B4644" strokeWidth="2.4" />
            <line x1="120" y1="28" x2="120" y2="188" stroke="#0B4644" strokeWidth="2.4" />
            <line x1="92" y1="184" x2="292" y2="34" stroke="#56645E" strokeWidth="1.5" strokeDasharray="5 5" />
            <path d="M 86 154 Q 148 146 212 36" fill="none" stroke="#0B4644" strokeWidth="3.2" />
            <text x="218" y="48" fill="#0B4644" fontSize="13.5" fontWeight="800">y = aˣ</text>
            <path d="M 134 184 Q 154 118 326 88" fill="none" stroke="#FAB008" strokeWidth="3.5" />
            <text x="280" y="114" fill="#B47800" fontSize="13.5" fontWeight="800">y = logₐx</text>
          </svg>
        );

      // 32. SEQUENCES & PROGRESSIONS
      case "sequences":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            {[
              { x: 66, h: 36, lbl: "a" },
              { x: 132, h: 62, lbl: "a+d" },
              { x: 198, h: 88, lbl: "a+2d" },
              { x: 264, h: 114, lbl: "a+3d" },
            ].map((b, i) => (
              <g key={i}>
                <rect x={b.x} y={168 - b.h} width="46" height={b.h} rx="8" fill={i === 3 ? "#FAB008" : "#16684A"} stroke="#0B4644" strokeWidth="2" />
                <text x={b.x + 23} y="186" textAnchor="middle" fill="#0B4644" fontSize="12" fontWeight="800">{b.lbl}</text>
              </g>
            ))}
            <text x="200" y="38" textAnchor="middle" fill="#0B4644" fontSize="14" fontWeight="800">Tₙ = a + (n − 1)d · GP: arⁿ⁻¹</text>
          </svg>
        );

      // 33. MATRICES & COORDINATE GEOMETRY
      case "matrices":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <path d="M 68 52 L 54 52 L 54 156 L 68 156" fill="none" stroke="#0B4644" strokeWidth="3.5" />
            <path d="M 168 52 L 182 52 L 182 156 L 168 156" fill="none" stroke="#0B4644" strokeWidth="3.5" />
            <text x="92" y="90" fill="#0B4644" fontSize="18" fontWeight="800">a</text>
            <text x="142" y="90" fill="#16684A" fontSize="18" fontWeight="800">b</text>
            <text x="92" y="136" fill="#16684A" fontSize="18" fontWeight="800">c</text>
            <text x="142" y="136" fill="#0B4644" fontSize="18" fontWeight="800">d</text>
            <line x1="88" y1="78" x2="148" y2="138" stroke="#FAB008" strokeWidth="2.5" />
            <text x="284" y="98" textAnchor="middle" fill="#0B4644" fontSize="15" fontWeight="800">|A| = ad − bc</text>
            <text x="284" y="128" textAnchor="middle" fill="#16684A" fontSize="14" fontWeight="800">y − y₁ = m(x − x₁)</text>
          </svg>
        );

      // 34. DIFFERENTIATION
      case "differentiation":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <line x1="58" y1="174" x2="348" y2="174" stroke="#0B4644" strokeWidth="2.4" />
            <line x1="72" y1="32" x2="72" y2="184" stroke="#0B4644" strokeWidth="2.4" />
            <path d="M 84 158 Q 186 32 326 118" fill="none" stroke="#16684A" strokeWidth="3.5" />
            <line x1="112" y1="138" x2="278" y2="48" stroke="#FAB008" strokeWidth="3.2" />
            <circle cx="195" cy="93" r="6.5" fill="#0B4644" />
            <text x="248" y="64" fill="#0B4644" fontSize="14" fontWeight="800">Tangent: dy/dx = f′(x)</text>
          </svg>
        );

      // 35. INTEGRATION & AREA UNDER CURVE
      case "integration":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <path d="M 124 118 Q 205 46 286 96 L 286 172 L 124 172 Z" fill="rgba(250,176,8,0.28)" />
            <line x1="58" y1="172" x2="348" y2="172" stroke="#0B4644" strokeWidth="2.5" />
            <line x1="72" y1="32" x2="72" y2="184" stroke="#0B4644" strokeWidth="2.5" />
            <path d="M 84 148 Q 205 32 332 114" fill="none" stroke="#0B464A" strokeWidth="3.5" />
            <line x1="124" y1="118" x2="124" y2="172" stroke="#0B4644" strokeWidth="2" strokeDasharray="4 3" />
            <line x1="286" y1="96" x2="286" y2="172" stroke="#0B4644" strokeWidth="2" strokeDasharray="4 3" />
            <text x="205" y="138" textAnchor="middle" fill="#0B4644" fontSize="15" fontWeight="800">Area = ∫ₐᵇ f(x) dx</text>
          </svg>
        );

      // 36. PHONETICS & ORAL ENGLISH
      case "phonetics":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            {[42, 74, 118, 62, 134, 86, 48, 96, 58].map((h, i) => (
              <rect key={i} x={68 + i * 30} y={105 - h / 2} width="16" height={h} rx="8" fill={i === 4 ? "#FAB008" : "#0B4644"} />
            ))}
            <text x="200" y="190" textAnchor="middle" fill="#0B4644" fontSize="13.5" fontWeight="800">
              Primary Stress · Vowel &amp; Consonant Sounds (/iː/ /ə/ /θ/)
            </text>
          </svg>
        );

      // 37. LEXIS, CONCORD & GRAMMAR
      case "lexis":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <rect x="44" y="68" width="106" height="54" rx="14" fill="#0B4644" />
            <text x="97" y="100" textAnchor="middle" fill="#FAB008" fontSize="14" fontWeight="800">Subject</text>
            <line x1="150" y1="95" x2="182" y2="95" stroke="#16684A" strokeWidth="3.5" />
            <rect x="182" y="68" width="84" height="54" rx="14" fill="#16684A" />
            <text x="224" y="100" textAnchor="middle" fill="#FFFFFF" fontSize="14" fontWeight="800">Verb</text>
            <line x1="266" y1="95" x2="294" y2="95" stroke="#FAB008" strokeWidth="3.5" />
            <rect x="294" y="68" width="68" height="54" rx="14" fill="#FFFFFF" stroke="#0B4644" strokeWidth="2.4" />
            <text x="328" y="100" textAnchor="middle" fill="#0B4644" fontSize="13.5" fontWeight="800">Tense</text>
            <text x="200" y="166" textAnchor="middle" fill="#0B4644" fontSize="13.5" fontWeight="800">Concord · Collocations · Idioms</text>
          </svg>
        );

      // 38. COMPREHENSION & SUMMARY
      case "comprehension":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <rect x="76" y="32" width="248" height="146" rx="16" fill="#FFFFFF" stroke="#0B4644" strokeWidth="2.5" />
            <rect x="98" y="54" width="156" height="14" rx="7" fill="#FAB008" opacity="0.55" />
            <rect x="98" y="80" width="204" height="10" rx="5" fill="#DCE5DF" />
            <rect x="98" y="100" width="188" height="10" rx="5" fill="#DCE5DF" />
            <rect x="98" y="126" width="132" height="26" rx="8" fill="#E6F4EC" stroke="#16684A" strokeWidth="2" />
            <text x="164" y="143" textAnchor="middle" fill="#0B4644" fontSize="12" fontWeight="800">Central Thesis &amp; Tone</text>
          </svg>
        );

      // 39. LITERATURE & LEKKI HEADMASTER
      case "literature":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <polyline points="48,158 124,158 206,54 284,136 352,136" fill="none" stroke="#0B4644" strokeWidth="3.8" />
            <circle cx="206" cy="54" r="9" fill="#FAB008" stroke="#0B4644" strokeWidth="2.4" />
            <text x="206" y="38" textAnchor="middle" fill="#0B4644" fontSize="13.5" fontWeight="800">Climax</text>
            <text x="86" y="180" textAnchor="middle" fill="#56645E" fontSize="12" fontWeight="800">Exposition</text>
            <text x="318" y="160" textAnchor="middle" fill="#16684A" fontSize="12" fontWeight="800">Resolution</text>
          </svg>
        );

      // 40. ECONOMICS: PPF, DEMAND/SUPPLY, MACRO
      case "ppf":
      case "supply_demand":
      case "macro":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <line x1="70" y1="28" x2="70" y2="178" stroke="#0B4644" strokeWidth="2.5" />
            <line x1="70" y1="178" x2="346" y2="178" stroke="#0B4644" strokeWidth="2.5" />
            <line x1="96" y1="48" x2="310" y2="162" stroke="#0B4644" strokeWidth="3.2" />
            <text x="318" y="166" fill="#0B4644" fontSize="14" fontWeight="800">D</text>
            <line x1="96" y1="162" x2="310" y2="48" stroke="#16684A" strokeWidth="3.2" />
            <text x="318" y="54" fill="#16684A" fontSize="14" fontWeight="800">S</text>
            <circle cx="203" cy="105" r="7" fill="#FAB008" stroke="#0B4644" strokeWidth="2.2" />
            <text x="218" y="102" fill="#0B4644" fontSize="13.5" fontWeight="800">E (P*, Q*)</text>
          </svg>
        );

      // 41. GOVERNMENT & CIVICS
      case "government":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <polygon points="200,32 64,78 336,78" fill="#0B4644" />
            <text x="200" y="68" textAnchor="middle" fill="#FAB008" fontSize="12.5" fontWeight="800">CONSTITUTION</text>
            {[92, 180, 268].map((x, i) => (
              <g key={i}>
                <rect x={x} y="86" width="40" height="74" rx="6" fill="#FFFFFF" stroke="#0B4644" strokeWidth="2.4" />
                <text x={x + 20} y="182" textAnchor="middle" fill="#0B4644" fontSize="11.5" fontWeight="800">
                  {["Legislature", "Executive", "Judiciary"][i]}
                </text>
              </g>
            ))}
          </svg>
        );

      // 42. ACCOUNTING & LEDGERS
      case "accounting":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <rect x="64" y="38" width="272" height="136" rx="14" fill="#FFFFFF" stroke="#0B4644" strokeWidth="2.5" />
            <line x1="84" y1="74" x2="316" y2="74" stroke="#0B4644" strokeWidth="3" />
            <line x1="200" y1="74" x2="200" y2="156" stroke="#0B4644" strokeWidth="3" />
            <text x="142" y="64" textAnchor="middle" fill="#16684A" fontSize="14" fontWeight="800">DR (Debit)</text>
            <text x="258" y="64" textAnchor="middle" fill="#B47800" fontSize="14" fontWeight="800">CR (Credit)</text>
            <text x="200" y="194" textAnchor="middle" fill="#0B4644" fontSize="13" fontWeight="800">Assets = Capital + Liabilities</text>
          </svg>
        );

      // 43. COMMERCE & AIDS-TO-TRADE
      case "commerce_trade":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <rect x="42" y="42" width="118" height="58" rx="14" fill="#FFFFFF" stroke="#0B4644" strokeWidth="2.5" />
            <text x="101" y="68" textAnchor="middle" fill="#0B4644" fontSize="13" fontWeight="800">Producer</text>
            <text x="101" y="85" textAnchor="middle" fill="#1B9E5A" fontSize="11" fontWeight="700">Goods &amp; Services</text>
            <rect x="240" y="42" width="118" height="58" rx="14" fill="#FFFFFF" stroke="#0B4644" strokeWidth="2.5" />
            <text x="299" y="68" textAnchor="middle" fill="#0B4644" fontSize="13" fontWeight="800">Consumer</text>
            <text x="299" y="85" textAnchor="middle" fill="#B47800" fontSize="11" fontWeight="700">Home &amp; Foreign</text>
            <path d="M164 71 H234" stroke="#1B9E5A" strokeWidth="3" strokeLinecap="round" />
            <polygon points="234,65 244,71 234,77" fill="#1B9E5A" />
            <rect x="74" y="122" width="252" height="50" rx="12" fill="#0B4644" />
            <text x="200" y="144" textAnchor="middle" fill="#FAB008" fontSize="12" fontWeight="800">AIDS TO TRADE</text>
            <text x="200" y="161" textAnchor="middle" fill="#FFFDF8" fontSize="11" fontWeight="600">Banking • Insurance • Transport • Warehousing</text>
          </svg>
        );

      case "commerce_marketing":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <rect x="44" y="34" width="144" height="58" rx="12" fill="#FFFFFF" stroke="#0B4644" strokeWidth="2.5" />
            <text x="116" y="60" textAnchor="middle" fill="#0B4644" fontSize="13" fontWeight="800">PRODUCT</text>
            <text x="116" y="77" textAnchor="middle" fill="#1B9E5A" fontSize="11" fontWeight="700">Quality &amp; Branding</text>
            <rect x="212" y="34" width="144" height="58" rx="12" fill="#FFFFFF" stroke="#0B4644" strokeWidth="2.5" />
            <text x="284" y="60" textAnchor="middle" fill="#0B4644" fontSize="13" fontWeight="800">PRICE</text>
            <text x="284" y="77" textAnchor="middle" fill="#B47800" fontSize="11" fontWeight="700">Value &amp; Margin</text>
            <rect x="44" y="106" width="144" height="58" rx="12" fill="#FFFFFF" stroke="#0B4644" strokeWidth="2.5" />
            <text x="116" y="132" textAnchor="middle" fill="#0B4644" fontSize="13" fontWeight="800">PLACE</text>
            <text x="116" y="149" textAnchor="middle" fill="#1B9E5A" fontSize="11" fontWeight="700">Channels &amp; Reach</text>
            <rect x="212" y="106" width="144" height="58" rx="12" fill="#0B4644" />
            <text x="284" y="132" textAnchor="middle" fill="#FAB008" fontSize="13" fontWeight="800">PROMOTION</text>
            <text x="284" y="149" textAnchor="middle" fill="#FFFDF8" fontSize="11" fontWeight="600">PR &amp; Advertising</text>
            <text x="200" y="192" textAnchor="middle" fill="#0B4644" fontSize="12.5" fontWeight="800">The 4 Ps of Marketing Mix</text>
          </svg>
        );

      case "commerce_finance":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <rect x="44" y="38" width="312" height="120" rx="14" fill="#FFFFFF" stroke="#0B4644" strokeWidth="2.5" />
            <polyline points="68,132 132,102 196,114 260,72 332,56" fill="none" stroke="#1B9E5A" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="332" cy="56" r="5" fill="#FAB008" stroke="#0B4644" strokeWidth="2" />
            <text x="200" y="186" textAnchor="middle" fill="#0B4644" fontSize="12.5" fontWeight="800">Capital • Shares • Stock Exchange • Money</text>
          </svg>
        );

      case "commerce_business":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <rect x="128" y="28" width="144" height="44" rx="12" fill="#0B4644" />
            <text x="200" y="55" textAnchor="middle" fill="#FAB008" fontSize="12.5" fontWeight="800">BUSINESS UNIT</text>
            <line x1="200" y1="72" x2="200" y2="96" stroke="#0B4644" strokeWidth="2.5" />
            <line x1="90" y1="96" x2="310" y2="96" stroke="#0B4644" strokeWidth="2.5" />
            <rect x="34" y="108" width="104" height="52" rx="10" fill="#FFFFFF" stroke="#1B9E5A" strokeWidth="2" />
            <text x="86" y="138" textAnchor="middle" fill="#0B4644" fontSize="11.5" fontWeight="800">Sole / Partner</text>
            <rect x="148" y="108" width="104" height="52" rx="10" fill="#FFFFFF" stroke="#1B9E5A" strokeWidth="2" />
            <text x="200" y="138" textAnchor="middle" fill="#0B4644" fontSize="11.5" fontWeight="800">Limited Co.</text>
            <rect x="262" y="108" width="104" height="52" rx="10" fill="#FFFFFF" stroke="#1B9E5A" strokeWidth="2" />
            <text x="314" y="138" textAnchor="middle" fill="#0B4644" fontSize="11.5" fontWeight="800">Contracts &amp; Law</text>
            <text x="200" y="188" textAnchor="middle" fill="#0B4644" fontSize="12" fontWeight="800">Ownership • Management • Legal Framework</text>
          </svg>
        );

      case "crs_ot":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <rect x="44" y="42" width="312" height="114" rx="14" fill="#FFFFFF" stroke="#0B4644" strokeWidth="2.5" />
            <text x="200" y="72" textAnchor="middle" fill="#1B9E5A" fontSize="12" fontWeight="800">OLD TESTAMENT</text>
            <text x="200" y="100" textAnchor="middle" fill="#0B4644" fontSize="14" fontWeight="800">Creation → Covenant → Kingdom → Exile</text>
            <text x="200" y="128" textAnchor="middle" fill="#B47800" fontSize="11.5" fontWeight="700">Noah • Abraham • Moses • David • Prophets</text>
            <text x="200" y="186" textAnchor="middle" fill="#0B4644" fontSize="12.5" fontWeight="800">Sovereignty, Obedience &amp; Social Justice</text>
          </svg>
        );

      case "crs_gospels":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <rect x="44" y="42" width="312" height="114" rx="14" fill="#0B4644" />
            <text x="200" y="72" textAnchor="middle" fill="#FAB008" fontSize="12" fontWeight="800">THE FOUR GOSPELS</text>
            <text x="200" y="100" textAnchor="middle" fill="#FFFDF8" fontSize="14" fontWeight="800">Ministry • Parables • Miracles • Cross</text>
            <text x="200" y="128" textAnchor="middle" fill="#A8D8B9" fontSize="11.5" fontWeight="700">Matthew • Mark • Luke • John</text>
            <text x="200" y="186" textAnchor="middle" fill="#0B4644" fontSize="12.5" fontWeight="800">Discipleship, Compassion &amp; Resurrection</text>
          </svg>
        );

      case "crs_epistles":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <rect x="44" y="42" width="312" height="114" rx="14" fill="#FFFFFF" stroke="#1B9E5A" strokeWidth="2.5" />
            <text x="200" y="72" textAnchor="middle" fill="#1B9E5A" fontSize="12" fontWeight="800">ACTS &amp; EPISTLES</text>
            <text x="200" y="100" textAnchor="middle" fill="#0B4644" fontSize="14" fontWeight="800">Pentecost → Gentiles → Justification</text>
            <text x="200" y="128" textAnchor="middle" fill="#B47800" fontSize="11.5" fontWeight="700">Faith • Grace • Humility • Forgiveness</text>
            <text x="200" y="186" textAnchor="middle" fill="#0B4644" fontSize="12.5" fontWeight="800">Early Church Mission &amp; Christian Living</text>
          </svg>
        );

      // 44. CRS (CHRISTIAN RELIGIOUS STUDIES)
      case "crs_scripture":
        return (
          <svg viewBox="0 0 400 210" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="210" fill="#FBF8ED" />
            <rect x="46" y="44" width="136" height="96" rx="14" fill="#FFFFFF" stroke="#0B4644" strokeWidth="2.5" />
            <text x="114" y="72" textAnchor="middle" fill="#1B9E5A" fontSize="12" fontWeight="800">OLD TESTAMENT</text>
            <text x="114" y="94" textAnchor="middle" fill="#0B4644" fontSize="12" fontWeight="700">Covenant &amp; Law</text>
            <text x="114" y="114" textAnchor="middle" fill="#0B4644" fontSize="11" opacity="0.75">Prophets &amp; Kings</text>
            <rect x="218" y="44" width="136" height="96" rx="14" fill="#0B4644" />
            <text x="286" y="72" textAnchor="middle" fill="#FAB008" fontSize="12" fontWeight="800">NEW TESTAMENT</text>
            <text x="286" y="94" textAnchor="middle" fill="#FFFDF8" fontSize="12" fontWeight="700">Gospels &amp; Grace</text>
            <text x="286" y="114" textAnchor="middle" fill="#FFFDF8" fontSize="11" opacity="0.85">Acts &amp; Epistles</text>
            <path d="M186 92 H214" stroke="#FAB008" strokeWidth="3" strokeLinecap="round" />
            <text x="200" y="176" textAnchor="middle" fill="#0B4644" fontSize="12.5" fontWeight="800">Faith • Leadership • Moral Responsibility</text>
          </svg>
        );

      // 45. PROJECTILE & LINEAR MOTION (Signature Cliff Launch)
      case "trajectory":
        return (
          <svg viewBox="0 0 400 220" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="220" fill="#F8F5E8" />
            <path d="M55 48C55 41 61 36 68 36C73 36 77 39 79 43C81 41 84 40 87 40C93 40 97 44 97 50H55V48Z" fill="#FFFFFF" opacity="0.8" />
            <path d="M310 44C310 37 316 32 323 32C328 32 332 35 334 39C336 37 339 36 342 36C348 36 352 40 352 46H310V44Z" fill="#FFFFFF" opacity="0.8" />
            <path d="M0 175 Q95 142 185 168 T360 155 L400 165 L400 220 L0 220 Z" fill="#DCE4C8" opacity="0.7" />
            <rect x="0" y="185" width="400" height="35" fill="#B6C99B" />
            <path d="M0 132 L68 132 L62 152 L72 182 L78 220 L0 220 Z" fill="#10493B" />
            <path d="M0 128 L70 128 L68 135 L0 135 Z" fill="#4A8B5B" />
            <line x1="56" y1="126" x2="205" y2="126" stroke="#56645E" strokeWidth="1.2" strokeDasharray="4 4" />
            <line x1="74" y1="186" x2="345" y2="186" stroke="#0B4644" strokeWidth="1.8" />
            <polygon points="348,186 339,181 339,191" fill="#0B4644" />
            <path d="M 56 124 Q 198 12 332 186" fill="none" stroke="#FAB008" strokeWidth="3.2" strokeDasharray="7 5" />
            <line x1="205" y1="62" x2="205" y2="186" stroke="#56645E" strokeWidth="1.5" strokeDasharray="4 4" />
            <line x1="56" y1="124" x2="108" y2="82" stroke="#FAB008" strokeWidth="3.5" />
            <polygon points="116,76 102,79 110,90" fill="#FAB008" />
            <circle cx="56" cy="124" r="7" fill="#0B4644" />
            <circle cx="144" cy="72" r="4.5" fill="#16684A" />
            <circle cx="205" cy="56" r="4.5" fill="#16684A" />
            <circle cx="272" cy="84" r="4.5" fill="#16684A" />
            <text x="86" y="92" fill="#0B4644" fontSize="14" fontWeight="800" fontStyle="italic">v₀</text>
            <text x="94" y="118" fill="#0B4644" fontSize="13" fontWeight="800" fontStyle="italic">θ</text>
            <text x="214" y="124" fill="#0B4644" fontSize="14" fontWeight="800" fontStyle="italic">H_max</text>
            <text x="202" y="204" fill="#0B4644" fontSize="15" fontWeight="800" fontStyle="italic">R</text>
            <text x="366" y="203" fill="#0B4644" fontSize="14" fontWeight="800" fontStyle="italic">x</text>
          </svg>
        );

      // DEFAULT CONCEPT MAP (Clean CrediQ Concept Architecture)
      default:
        return (
          <svg viewBox="0 0 400 200" width="100%" height="auto" style={{ display: "block" }}>
            <rect width="400" height="200" fill="#FBF8ED" />
            <line x1="124" y1="100" x2="276" y2="62" stroke="#16684A" strokeWidth="2.5" />
            <line x1="124" y1="100" x2="276" y2="138" stroke="#16684A" strokeWidth="2.5" />
            <circle cx="116" cy="100" r="36" fill="#0B4644" />
            <text x="116" y="105" textAnchor="middle" fill="#FAB008" fontSize="13" fontWeight="800">Core Law</text>
            <rect x="248" y="42" width="108" height="38" rx="12" fill="#FFFFFF" stroke="#0B4644" strokeWidth="2.2" />
            <text x="302" y="65" textAnchor="middle" fill="#0B4644" fontSize="12.5" fontWeight="800">Definition</text>
            <rect x="248" y="120" width="108" height="38" rx="12" fill="#E6F4EC" stroke="#16684A" strokeWidth="2.2" />
            <text x="302" y="143" textAnchor="middle" fill="#16684A" fontSize="12.5" fontWeight="800">Exam Method</text>
          </svg>
        );
    }
  };

  return <div className="cq-topic-diagram" style={wrapStyle}>{renderSvg()}</div>;
}
