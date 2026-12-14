// ─── CREDIQ STUDY CURRICULUM & TOPIC REPOSITORY ─────────────────────────────
// Grounded in CREDIQ_JAMB_JUPEB_CURRICULUM_RECONCILIATION_V1
// Respects governed academic boundaries:
// - Keeps JUPEB (001-004 course units) and JAMB (UTME syllabus sections) separate.
// - Marks verified HIGH-confidence Shared Foundations and explicit JUPEB extensions.
// - Provides topic identifiers matching the screenshot format (e.g. PHY-001-01 to PHY-001-06).

import { JAMB_SYLLABUS_PACK } from "./jambSyllabusPack.js";

export const JUPEB_STUDY_CURRICULUM = {
  Physics: [
    {
      courseCode: "PHY 001",
      courseTitle: "PHY 001: Mechanics and Properties of Matter",
      topics: [
        {
          id: "PHY-001-01",
          title: "Units, Measurements and Dimensions",
          summary: "Master fundamental and derived physical quantities, dimensional analysis, and error estimation.",
          sharedFoundation: true,
          firstQuestion: "Why can two quantities only be added if they have the same dimensions?",
          keyExplanation: "Every physical measurement is expressed in fundamental dimensions [M], [L], [T]. An equation is dimensionally consistent only when every term reduces to the exact same dimensional form.",
          predictionPrompt: "If force F = ma and work W = Fd, what are the dimensions of work?",
          predictionOptions: ["ML²T⁻²", "MLT⁻²", "ML²T⁻¹"],
          predictionAnswer: 0,
        },
        {
          id: "PHY-001-02",
          title: "Scalars and Vectors",
          summary: "Understand vector representation, resolution into perpendicular components, and vector addition.",
          sharedFoundation: true,
          firstQuestion: "What changes when two forces act at an angle instead of along the same line?",
          keyExplanation: "A vector has both magnitude and direction. Resolving a vector V at angle θ gives independent perpendicular components V cos θ and V sin θ.",
          predictionPrompt: "When the angle between two equal forces increases from 0° to 90°, their resultant magnitude:",
          predictionOptions: ["Decreases", "Stays the same", "Increases"],
          predictionAnswer: 0,
        },
        {
          id: "PHY-001-03",
          title: "Projectile Motion",
          summary: "Understand how horizontal and vertical motion combine to produce a single curved trajectory.",
          sharedFoundation: true,
          hasTrajectoryDiagram: true,
          firstQuestion: "What happens when an object is launched?",
          keyExplanation: "An object launched with an initial speed and angle follows a curved path called a trajectory. Horizontal velocity remains constant while gravity accelerates the vertical motion downward.",
          predictionPrompt: "Watch the launch from the cliff below. At the highest point Hmax of its trajectory, the vertical velocity vy is:",
          predictionOptions: ["Zero (vy = 0)", "Equal to v0", "Maximum downward"],
          predictionAnswer: 0,
        },
        {
          id: "PHY-001-04",
          title: "Circular Motion",
          summary: "Analyse angular velocity, centripetal acceleration, and banked-curve dynamics.",
          sharedFoundation: false,
          firstQuestion: "Why does an object moving at constant speed in a circle still accelerate?",
          keyExplanation: "Velocity is a vector. Even when speed v is constant, the direction of motion changes continuously, requiring an inward centripetal acceleration a = v²/r.",
          predictionPrompt: "If the speed of a particle in circular motion doubles while radius stays constant, centripetal force becomes:",
          predictionOptions: ["4 times as large", "2 times as large", "Half as large"],
          predictionAnswer: 0,
        },
        {
          id: "PHY-001-05",
          title: "Newton's Laws and Linear Momentum",
          summary: "Apply conservation of linear momentum, impulse, and elastic vs. inelastic collisions.",
          sharedFoundation: true,
          firstQuestion: "What stays conserved when two bodies collide in an isolated system?",
          keyExplanation: "By Newton's third law, internal impulses cancel in pairs, so total linear momentum p = Σmv before collision equals total linear momentum after collision.",
          predictionPrompt: "In a perfectly inelastic collision between two moving objects:",
          predictionOptions: ["Momentum is conserved, kinetic energy is not", "Both momentum and kinetic energy are conserved", "Neither is conserved"],
          predictionAnswer: 0,
        },
        {
          id: "PHY-001-06",
          title: "Work, Energy and Power",
          summary: "Connect work done by forces to kinetic energy, potential energy, and mechanical energy conservation.",
          sharedFoundation: true,
          firstQuestion: "How does the work-energy theorem simplify motion problems?",
          keyExplanation: "Net work done on a particle equals its change in kinetic energy: W_net = ½mv² − ½mu².",
          predictionPrompt: "A ball is thrown vertically upward. Neglecting air resistance, as it rises its total mechanical energy:",
          predictionOptions: ["Remains constant", "Increases steadily", "Decreases to zero at the peak"],
          predictionAnswer: 0,
        },
      ],
    },
    {
      courseCode: "PHY 002",
      courseTitle: "PHY 002: Heat, Waves and Optics",
      topics: [
        {
          id: "PHY-002-01",
          title: "Gas Laws and Kinetic Theory",
          summary: "Relate macroscopic gas pressure and temperature to molecular kinetic energy.",
          sharedFoundation: true,
        },
        {
          id: "PHY-002-02",
          title: "Thermodynamic Laws and Processes",
          summary: "First and second laws of thermodynamics, isothermal and adiabatic work.",
          jupebExtension: true,
        },
        {
          id: "PHY-002-03",
          title: "Wave Phenomena and Sound Waves",
          summary: "Progressive and stationary waves, resonance, Doppler effect, and acoustics.",
          sharedFoundation: true,
        },
        {
          id: "PHY-002-04",
          title: "Geometrical Optics and Optical Instruments",
          summary: "Reflection, refraction, thin lenses, mirrors, microscopes, and telescopes.",
          sharedFoundation: true,
        },
      ],
    },
    {
      courseCode: "PHY 003",
      courseTitle: "PHY 003: Electricity and Magnetism",
      topics: [
        {
          id: "PHY-003-01",
          title: "Electrostatics and Capacitance",
          summary: "Coulomb's law, electric fields, capacitor networks, and stored dielectric energy.",
          sharedFoundation: true,
        },
        {
          id: "PHY-003-02",
          title: "Current Electricity and Kirchhoff's Laws",
          summary: "Ohm's law, resistivity, EMF, internal resistance, and potentiometer circuits.",
          sharedFoundation: true,
        },
        {
          id: "PHY-003-03",
          title: "Magnetic Fields and Electromagnetic Induction",
          summary: "Force on current-carrying conductors, Faraday's law, Lenz's law, and AC circuits.",
          sharedFoundation: true,
        },
      ],
    },
    {
      courseCode: "PHY 004",
      courseTitle: "PHY 004: Modern Physics",
      topics: [
        {
          id: "PHY-004-01",
          title: "Atomic Structure and Photoelectric Effect",
          summary: "Wave-particle duality, Einstein's photoelectric equation, and Bohr atomic energy levels.",
          sharedFoundation: false,
        },
        {
          id: "PHY-004-02",
          title: "Radioactivity and Nuclear Reactions",
          summary: "Half-life, decay constant, binding energy, nuclear fission, and fusion.",
          sharedFoundation: false,
        },
        {
          id: "PHY-004-03",
          title: "Semiconductors and Basic Electronics",
          summary: "Intrinsic and extrinsic semiconductors, p-n junction diodes, and transistors.",
          sharedFoundation: true,
        },
      ],
    },
  ],

  Chemistry: [
    {
      courseCode: "CHM 001",
      courseTitle: "CHM 001: General Chemistry",
      topics: [
        {
          id: "CHM-001-01",
          title: "Atomic Structure and Chemical Bonding",
          summary: "Quantum numbers, electron configurations, ionic, covalent, and metallic bonding.",
          sharedFoundation: true,
        },
        {
          id: "CHM-001-02",
          title: "Mole and Chemical Combination",
          summary: "Stoichiometry, empirical and molecular formulas, and solution concentration.",
          sharedFoundation: true,
        },
        {
          id: "CHM-001-03",
          title: "Acid-Base Neutralization and Redox",
          summary: "Arrhenius, Brønsted-Lowry, and Lewis acids/bases, oxidation numbers, and balancing redox equations.",
          sharedFoundation: true,
        },
      ],
    },
    {
      courseCode: "CHM 002",
      courseTitle: "CHM 002: Physical Chemistry",
      topics: [
        {
          id: "CHM-002-01",
          title: "Gas Laws and Kinetic Molecular Theory",
          summary: "Ideal gas equation, Graham's law, real gas deviations, and van der Waals equation.",
          sharedFoundation: true,
        },
        {
          id: "CHM-002-02",
          title: "Thermochemical Cycles and Hess's Law",
          summary: "Exothermic and endothermic enthalpy changes, Born-Haber cycles, and bond energies.",
          jupebExtension: true,
        },
        {
          id: "CHM-002-03",
          title: "Chemical Equilibrium and Electrolysis",
          summary: "Le Châtelier's principle, equilibrium constants Kc/Kp, and Faraday's laws of electrolysis.",
          sharedFoundation: true,
        },
      ],
    },
    {
      courseCode: "CHM 003",
      courseTitle: "CHM 003: Inorganic Chemistry",
      topics: [
        {
          id: "CHM-003-01",
          title: "Periodicity and s/p-Block Elements",
          summary: "Periodic trends in ionization energy, atomic radius, and group chemistry.",
          sharedFoundation: false,
        },
        {
          id: "CHM-003-02",
          title: "Transition Metals and Coordination Chemistry",
          summary: "Ligands, Werner coordination theory, oxidation states, and complex geometry.",
          jupebExtension: true,
        },
      ],
    },
    {
      courseCode: "CHM 004",
      courseTitle: "CHM 004: Organic Chemistry",
      topics: [
        {
          id: "CHM-004-01",
          title: "Homologous Series and Functional Groups",
          summary: "Alkanes, alkenes, alkynes, alkanols, alkanoic acids, and IUPAC nomenclature.",
          sharedFoundation: false,
        },
        {
          id: "CHM-004-02",
          title: "Organic Mechanisms and Stereoisomerism",
          summary: "Nucleophilic/electrophilic mechanisms, optical isomerism, and geometric isomerism.",
          jupebExtension: true,
        },
      ],
    },
  ],

  Biology: [
    {
      courseCode: "BIO 001",
      courseTitle: "BIO 001: General Biology",
      topics: [
        {
          id: "BIO-001-01",
          title: "Plant and Animal Cell Structure",
          summary: "Prokaryotic vs. eukaryotic cells, organelle functions, and microscopy.",
          sharedFoundation: true,
        },
        {
          id: "BIO-001-02",
          title: "Inheritance and Mendelian Genetics",
          summary: "Chromosomes, DNA replication, monohybrid and dihybrid crosses, and variation.",
          sharedFoundation: true,
        },
        {
          id: "BIO-001-03",
          title: "Ecological Relationships and Conservation",
          summary: "Energy flow, food webs, nutrient cycles, and population ecology.",
          sharedFoundation: false,
        },
      ],
    },
    {
      courseCode: "BIO 002",
      courseTitle: "BIO 002: Basic Botany",
      topics: [
        {
          id: "BIO-002-01",
          title: "Plant Morphology, Tissues and Transport",
          summary: "Xylem and phloem transport, transpiration, osmosis, and photosynthesis.",
          jupebExtension: true,
        },
        {
          id: "BIO-002-02",
          title: "Crop Improvement and Plant Growth Regulators",
          summary: "Auxins, gibberellins, plant reproduction, and genetic crop improvement.",
          jupebExtension: true,
        },
      ],
    },
    {
      courseCode: "BIO 003",
      courseTitle: "BIO 003: Microbiology",
      topics: [
        {
          id: "BIO-003-01",
          title: "Microbial Taxonomy and Laboratory Techniques",
          summary: "Bacteria, viruses, fungi, aseptic culture techniques, and staining.",
          sharedFoundation: false,
        },
      ],
    },
    {
      courseCode: "BIO 004",
      courseTitle: "BIO 004: Fundamentals of Zoology",
      topics: [
        {
          id: "BIO-004-01",
          title: "Excretion, Osmoregulation and Homeostasis",
          summary: "Nephron transport, mammalian kidney function, and osmoregulatory mechanisms.",
          sharedFoundation: true,
        },
        {
          id: "BIO-004-02",
          title: "Animal Physiology: Nutrition, Respiration and Circulation",
          summary: "Digestive enzymes, gaseous exchange, mammalian heart, and neuro-endocrine control.",
          sharedFoundation: false,
        },
      ],
    },
  ],

  Mathematics: [
    {
      courseCode: "MAT 001",
      courseTitle: "MAT 001: Advanced Pure Mathematics",
      topics: [
        {
          id: "MAT-001-01",
          title: "Sets, Operations and Venn Diagrams",
          summary: "Set algebra, De Morgan's laws, and two/three-set Venn problem solving.",
          sharedFoundation: true,
        },
        {
          id: "MAT-001-02",
          title: "Indices, Logarithms and Polynomials",
          summary: "Laws of indices, logarithmic equations, factor theorem, and remainder theorem.",
          sharedFoundation: true,
        },
        {
          id: "MAT-001-03",
          title: "Arithmetic and Geometric Progressions",
          summary: "nth term, finite sums, and convergence of infinite geometric series.",
          sharedFoundation: true,
        },
        {
          id: "MAT-001-04",
          title: "Matrices, Determinants and Coordinate Geometry",
          summary: "2×2 and 3×3 determinants, straight-line equations, and conic sections.",
          sharedFoundation: true,
        },
      ],
    },
    {
      courseCode: "MAT 002",
      courseTitle: "MAT 002: Calculus",
      topics: [
        {
          id: "MAT-002-01",
          title: "Differentiation of Algebraic and Trigonometric Functions",
          summary: "Limits, chain/product/quotient rules, tangents, normals, and maxima/minima.",
          sharedFoundation: true,
        },
        {
          id: "MAT-002-02",
          title: "Integration and Area Under a Curve",
          summary: "Definite and indefinite integrals, substitution, integration by parts, and volumes.",
          sharedFoundation: true,
        },
      ],
    },
  ],

  Economics: [
    {
      courseCode: "ECN 001",
      courseTitle: "ECN 001: Principles of Economics I",
      topics: [
        {
          id: "ECN-001-01",
          title: "Scarcity, Choice and Economic Analysis Tools",
          summary: "Opportunity cost, production possibility curves, and mathematical tools in economics.",
          sharedFoundation: true,
        },
        {
          id: "ECN-001-02",
          title: "Demand, Supply and Price System",
          summary: "Market equilibrium, price elasticity, and price controls.",
          sharedFoundation: true,
        },
        {
          id: "ECN-001-03",
          title: "Consumer Behaviour, Production and Market Structures",
          summary: "Utility theory, short/long-run costs, perfect competition, and monopoly.",
          sharedFoundation: true,
        },
      ],
    },
    {
      courseCode: "ECN 002",
      courseTitle: "ECN 002: Principles of Economics II",
      topics: [
        {
          id: "ECN-002-01",
          title: "National Income Accounting and Public Finance",
          summary: "GDP/GNP measurement, circular flow of income, taxation, and fiscal policy.",
          sharedFoundation: true,
        },
      ],
    },
  ],

  Government: [
    {
      courseCode: "GOV 001",
      courseTitle: "GOV 001: Elements of Government",
      topics: [
        {
          id: "GOV-001-01",
          title: "State Structure and Arms of Government",
          summary: "Executive, legislature, judiciary, separation of powers, and checks and balances.",
          sharedFoundation: true,
        },
        {
          id: "GOV-001-02",
          title: "Constitution, Constitutionalism and Citizenship",
          summary: "Types of constitutions, rule of law, and rights and duties of citizens.",
          sharedFoundation: true,
        },
      ],
    },
    {
      courseCode: "GOV 002",
      courseTitle: "GOV 002: Fundamentals of Government",
      topics: [
        {
          id: "GOV-002-01",
          title: "Political Parties, Pressure Groups and Elections",
          summary: "Party systems, suffrage, electoral commissions, and public opinion.",
          sharedFoundation: true,
        },
      ],
    },
  ],

  Accounting: [
    {
      courseCode: "ACC 001",
      courseTitle: "ACC 001: Basic Financial Accounting",
      topics: [
        {
          id: "ACC-001-01",
          title: "Bookkeeping, Double Entry and Trial Balance",
          summary: "Source documents, subsidiary books, ledger accounts, and trial balance.",
          sharedFoundation: true,
        },
        {
          id: "ACC-001-02",
          title: "Bank Reconciliation and Sole-Proprietor Final Accounts",
          summary: "Cash book reconciliation, adjustments, trading, profit & loss, and balance sheet.",
          sharedFoundation: true,
        },
        {
          id: "ACC-001-03",
          title: "Manufacturing, Partnership and Not-for-Profit Accounts",
          summary: "Prime cost, factory overheads, partnership appropriation, and club accounts.",
          sharedFoundation: true,
        },
      ],
    },
  ],

  "Literature in English": [
    {
      courseCode: "LIT 001",
      courseTitle: "LIT 001: Introduction to Drama",
      topics: [
        {
          id: "LIT-001-01",
          title: "Drama Elements and Dramatic Analysis",
          summary: "Tragedy, comedy, plot structure, characterization, dramatic irony, and stage conventions.",
          sharedFoundation: true,
        },
      ],
    },
    {
      courseCode: "LIT 002",
      courseTitle: "LIT 002: Prose Fiction",
      topics: [
        {
          id: "LIT-002-01",
          title: "Prose Fiction Elements and Narrative Technique",
          summary: "Point of view, setting, plot development, theme, and character analysis.",
          sharedFoundation: true,
        },
      ],
    },
  ],
};

// ─── JAMB (UTME) CURRICULUM SECTIONS ─────────────────────────────────────────
export const JAMB_STUDY_CURRICULUM = {
  "Use of English": [
    {
      courseCode: "ENG UTME",
      courseTitle: "UTME Use of English: Comprehension, Lexis & Oral Forms",
      topics: [
        {
          id: "ENG-101-01",
          title: "Comprehension and Summary Passages",
          summary: "Identify main ideas, logical inferences, author tone, and contextual word meanings.",
          jambSpecific: true,
        },
        {
          id: "ENG-101-02",
          title: "Lexis and Structure: Concord, Tense and Idioms",
          summary: "Master subject-verb agreement, prepositions, phrasal verbs, idioms, and sentence mechanics.",
          jambSpecific: true,
        },
        {
          id: "ENG-101-03",
          title: "Oral Forms: Vowels, Consonants, Stress and Intonation",
          summary: "Distinguish English vowel/consonant sounds, silent letters, word stress, and emphatic stress.",
          jambSpecific: true,
        },
        {
          id: "ENG-101-04",
          title: "Prescribed Text: Wounds to Wings",
          summary: "Character analysis, 11-chapter plot, themes, and key events in Samuel Adekoya's Wounds to Wings (2027 UTME).",
          jambSpecific: true,
        },
      ],
    },
  ],
  Physics: [
    {
      courseCode: "PHY UTME",
      courseTitle: "UTME Physics: Mechanics, Thermal & Waves",
      topics: [
        {
          id: "PHY-101-01",
          title: "Units, Measurements and Dimensions",
          summary: "Fundamental and derived units, vernier calipers, micrometer screw gauge, and dimensions.",
          sharedFoundation: true,
        },
        {
          id: "PHY-101-02",
          title: "Scalars, Vectors and Equilibrium of Forces",
          summary: "Vector resolution, triangle/parallelogram of forces, moments, and centre of gravity.",
          sharedFoundation: true,
        },
        {
          id: "PHY-101-03",
          title: "Linear and Projectile Motion",
          summary: "Understand how horizontal and vertical motion combine to produce a single curved trajectory.",
          sharedFoundation: true,
          hasTrajectoryDiagram: true,
        },
        {
          id: "PHY-101-04",
          title: "Work, Energy, Power and Simple Machines",
          summary: "Conservation of mechanical energy, mechanical advantage, velocity ratio, and efficiency.",
          sharedFoundation: true,
        },
        {
          id: "PHY-101-05",
          title: "Current Electricity, Capacitance and Electromagnetism",
          summary: "Ohm's law, electric cells, domestic wiring, capacitors, and electromagnetic induction.",
          sharedFoundation: true,
        },
      ],
    },
  ],
  Chemistry: [
    {
      courseCode: "CHM UTME",
      courseTitle: "UTME Chemistry: Physical, Inorganic & Organic",
      topics: [
        {
          id: "CHM-101-01",
          title: "Separation Techniques, Mole and Stoichiometry",
          summary: "Purification of mixtures, laws of chemical combination, and mole calculations.",
          sharedFoundation: true,
        },
        {
          id: "CHM-101-02",
          title: "Atomic Structure, Bonding and Gas Laws",
          summary: "Periodic table, ionic/covalent bonding, Boyle's, Charles's, and ideal gas laws.",
          sharedFoundation: true,
        },
        {
          id: "CHM-101-03",
          title: "Acids, Bases, Salts, Redox and Electrolysis",
          summary: "pH scale, titration, oxidation numbers, and Faraday's laws of electrolysis.",
          sharedFoundation: true,
        },
        {
          id: "CHM-101-04",
          title: "Organic Chemistry: Hydrocarbons to Polymers",
          summary: "Alkanes, alkenes, alkynes, alkanols, carboxylic acids, esters, and macromolecules.",
          sharedFoundation: false,
        },
      ],
    },
  ],
  Biology: [
    {
      courseCode: "BIO UTME",
      courseTitle: "UTME Biology: Variety, Form, Ecology & Heredity",
      topics: [
        {
          id: "BIO-101-01",
          title: "Plant and Animal Cell Structure & Organization",
          summary: "Cell organelles, diffusion, osmosis, and classification of living organisms.",
          sharedFoundation: true,
        },
        {
          id: "BIO-101-02",
          title: "Nutrition, Transport, Respiration and Excretion",
          summary: "Photosynthesis, mammalian digestion, blood circulation, and nephron osmoregulation.",
          sharedFoundation: true,
        },
        {
          id: "BIO-101-03",
          title: "Nigerian Biomes and Ecological Interactions",
          summary: "Local Nigerian ecological zones, food chains, habitats, and conservation.",
          jambSpecific: true,
        },
        {
          id: "BIO-101-04",
          title: "Inheritance, Genes and Variation",
          summary: "Mendelian inheritance, sex-linked traits, blood groups, and evolutionary adaptation.",
          sharedFoundation: true,
        },
      ],
    },
  ],
};

function enrichTopicMetadata(topic, subject, examTrack) {
  const titleLower = (topic.title || "").toLowerCase();
  const subLower = (subject || "").toLowerCase();

  // Assign diagramType automatically based on topic & subject
  let diagramType = topic.diagramType || "trajectory";
  if (
    titleLower.includes("projectile") ||
    titleLower.includes("motion") ||
    titleLower.includes("vector") ||
    titleLower.includes("work") ||
    titleLower.includes("dimension")
  ) {
    diagramType = "trajectory";
  } else if (
    titleLower.includes("electric") ||
    titleLower.includes("circuit") ||
    titleLower.includes("kirchhoff") ||
    titleLower.includes("capacit") ||
    titleLower.includes("magnet") ||
    titleLower.includes("semiconductor")
  ) {
    diagramType = "circuit";
  } else if (
    titleLower.includes("wave") ||
    titleLower.includes("optic") ||
    titleLower.includes("photoelectric") ||
    titleLower.includes("sound")
  ) {
    diagramType = "waves";
  } else if (
    subLower.includes("chemistry") ||
    titleLower.includes("atom") ||
    titleLower.includes("bond") ||
    titleLower.includes("mole") ||
    titleLower.includes("acid") ||
    titleLower.includes("thermochem") ||
    titleLower.includes("organic")
  ) {
    diagramType = "chemistry";
  } else if (
    subLower.includes("biology") ||
    titleLower.includes("cell") ||
    titleLower.includes("inherit") ||
    titleLower.includes("ecolog") ||
    titleLower.includes("plant") ||
    titleLower.includes("excret")
  ) {
    diagramType = "biology";
  } else if (
    subLower.includes("econom") ||
    subLower.includes("account") ||
    subLower.includes("commerce") ||
    subLower.includes("business") ||
    titleLower.includes("demand") ||
    titleLower.includes("income")
  ) {
    diagramType = "economics";
  } else if (
    subLower.includes("math") ||
    titleLower.includes("set") ||
    titleLower.includes("differenti") ||
    titleLower.includes("integrat") ||
    titleLower.includes("matrix") ||
    titleLower.includes("indice")
  ) {
    diagramType = "math";
  } else {
    diagramType = "concept";
  }

  // Expand search keywords so students can search sub-concepts, formulas, or exam terms
  const extraKeywords = [
    topic.id,
    topic.title,
    topic.summary || "",
    subject,
    examTrack,
    diagramType,
  ];
  if (diagramType === "trajectory") {
    extraKeywords.push("kinematics", "velocity", "acceleration", "gravity", "range", "height", "parabola", "newton", "force", "momentum");
  } else if (diagramType === "circuit") {
    extraKeywords.push("ohm", "voltage", "current", "resistance", "coulomb", "faraday", "diode", "capacitor");
  } else if (diagramType === "chemistry") {
    extraKeywords.push("orbital", "periodic", "stoichiometry", "titration", "ph", "electrolysis", "enthalpy", "hess", "alkane", "iupac");
  } else if (diagramType === "biology") {
    extraKeywords.push("organelle", "mitochondria", "nucleus", "osmosis", "dna", "mendel", "genotype", "nephron", "photosynthesis");
  } else if (diagramType === "economics") {
    extraKeywords.push("elasticity", "equilibrium", "price", "scarcity", "opportunity cost", "gdp", "ledger", "trial balance");
  } else if (diagramType === "math") {
    extraKeywords.push("venn", "calculus", "derivative", "integral", "logarithm", "polynomial", "determinant");
  }

  const textbookNotes =
    topic.textbookNotes ||
    (examTrack === "JUPEB"
      ? `In JUPEB A-Level ${subject}, "${topic.title}" requires both rigorous conceptual definition and step-by-step mathematical or structural derivation. ${topic.keyExplanation || topic.summary} Always state the governing law or definition first, define every symbol or technical term clearly, and check boundary conditions—because JUPEB theory examiners award method marks (M1/A1) for each logical step.`
      : `In JAMB UTME ${subject}, "${topic.title}" is tested for rapid conceptual recognition and accuracy under time pressure. ${topic.keyExplanation || topic.summary} Focus on the core relationship between variables, watch out for unit-conversion traps (always convert to SI units before substituting!), and use elimination to rule out dimensionally impossible options immediately.`);

  const simpleIntuition =
    topic.simpleIntuition ||
    `Think of "${topic.title}" in everyday terms: before memorising any textbook jargon, ask yourself what one thing stays anchored and what one thing changes. ${topic.summary} Once you picture that cause-and-effect in real life, every exam question on ${topic.title} is just asking you to measure that exact change from a slightly different angle!`;

  const examTrap =
    topic.examTrap ||
    (examTrack === "JUPEB"
      ? `JUPEB Exam Watch: Examiners frequently dock marks when students jump straight to a final number without stating the governing principle or showing intermediate working in ${topic.title}.`
      : `JAMB Trap Alert: Watch out for distractor options that use non-SI units (like cm instead of m, or minutes instead of seconds) or flip the sign in ${topic.title}.`);

  return {
    ...topic,
    diagramType,
    keywords: extraKeywords.join(" ").toLowerCase(),
    textbookNotes,
    simpleIntuition,
    examTrap,
  };
}

export function getCurriculumForSubject(examTrack = "JUPEB", subject = "Physics") {
  const aliasMap = {
    "Literature-in-English": "Literature in English",
    "Christian Religious Studies": "CRS",
    Accounting: "Principles of Accounts",
    "Financial Accounting": "Principles of Accounts",
    "Agricultural Science": "Agriculture",
  };
  const cleanSub = aliasMap[subject] || subject;

  let rawCourses = null;

  if (examTrack === "JAMB") {
    if (JAMB_SYLLABUS_PACK[cleanSub]) {
      rawCourses = JAMB_SYLLABUS_PACK[cleanSub];
    } else if (JAMB_STUDY_CURRICULUM[cleanSub]) {
      rawCourses = JAMB_STUDY_CURRICULUM[cleanSub];
    } else if (JUPEB_STUDY_CURRICULUM[cleanSub]) {
      rawCourses = JUPEB_STUDY_CURRICULUM[cleanSub].map((c, idx) => ({
        ...c,
        courseCode: `${cleanSub.slice(0, 3).toUpperCase()} UTME ${idx + 1}`,
        courseTitle: `${cleanSub}: ${c.courseTitle.split(": ")[1] || c.courseTitle}`,
      }));
    }
  } else {
    if (JUPEB_STUDY_CURRICULUM[cleanSub]) {
      rawCourses = JUPEB_STUDY_CURRICULUM[cleanSub];
    }
  }

  if (!rawCourses) {
    const prefix = cleanSub.slice(0, 3).toUpperCase();
    rawCourses = [
      {
        courseCode: `${prefix} 001`,
        courseTitle: `${prefix} 001: Core Foundations of ${cleanSub}`,
        topics: [
          {
            id: `${prefix}-001-01`,
            title: `Fundamental Principles of ${cleanSub}`,
            summary: `Build a solid foundation in the core concepts and syllabus definitions of ${cleanSub}.`,
            sharedFoundation: false,
          },
          {
            id: `${prefix}-001-02`,
            title: `Key Frameworks and Applications in ${cleanSub}`,
            summary: `Understand how foundational theories apply to standard examination questions.`,
            sharedFoundation: false,
          },
          {
            id: `${prefix}-001-03`,
            title: `Exam Problem Solving in ${cleanSub}`,
            summary: `Practise structured analysis and common examination patterns.`,
            sharedFoundation: false,
          },
        ],
      },
    ];
  }

  return rawCourses.map((course) => ({
    ...course,
    topics: (course.topics || []).map((t) => enrichTopicMetadata(t, cleanSub, examTrack)),
  }));
}
