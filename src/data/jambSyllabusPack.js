// ─── CREDIQ JAMB/UTME SYLLABUS IMPLEMENTATION PACK ────────────────────────────
// Source of truth: CrediQ_JAMB_Syllabus_Implementation_Pack.md (12 PDFs + Commerce)
// Maps Subject -> Course Section/Unit -> Main Topic -> Subtopics & Candidate Objectives.

const cleanHeading = (s) =>
  String(s || "").replace(/^([0-9]+(?:[–-][0-9]+)?|[A-Z](?:[–-][A-Z]+)?)\.\s+/, "").trim();

const cleanSub = (s) =>
  String(s || "").replace(/^\([a-z0-9ivx]+\)\s*/i, "").trim();

const makePlainIntro = (objectives, subtopics) => {
  if (Array.isArray(objectives) && objectives.length > 0) {
    const first = objectives[0].charAt(0).toLowerCase() + objectives[0].slice(1);
    return `You'll learn how to ${first.replace(/\.$/, "")}.`;
  }
  const clean = (subtopics || []).slice(0, 2).map(cleanSub).join(" and ");
  return clean ? `Master ${clean.toLowerCase()} with step-by-step examples.` : "";
};

const t = (id, title, subtopics, objectives, extra = {}) => ({
  id,
  title: cleanHeading(title),
  summary: extra.summary || makePlainIntro(objectives, subtopics),
  subtopics,
  objectives,
  ...extra,
});

export const JAMB_SYLLABUS_PACK = {
  "Use of English": [
    {
      courseCode: "ENG-A",
      courseTitle: "Section A: Comprehension & Summary",
      topics: [
        t(
          "ENG-A-01",
          "Comprehension Passages & Summary",
          [
            "(a) Description",
            "(b) Narration",
            "(c) Exposition",
            "(d) Argumentation/persuasion",
            "Comprehension of whole or part of each passage",
            "Words, phrases, clauses, figures of speech and idioms in context",
            "Coherence and logical reasoning (deductions, inferences)",
            "Synthesis of ideas from passages",
          ],
          [
            "Identify main points/topic sentences in passages",
            "Determine implied meanings",
            "Identify grammatical functions of words, phrases, clauses and figurative/idiomatic expressions",
            "Deduce or infer writers' intentions including mood, attitude and opinion",
          ],
          { sharedFoundation: true }
        ),
        t(
          "ENG-A-02",
          "Approved Reading Text: Wounds to Wings (2027 UTME)",
          [
            "Author: Samuel Adekoya",
            "Chapters 1–11 plot, themes, and characterization",
            "Narrative techniques and moral resolution",
          ],
          [
            "Demonstrate comprehension of the approved reading text (10 UTME questions)",
            "Identify themes, characters, and plot developments",
          ]
        ),
      ],
    },
    {
      courseCode: "ENG-B",
      courseTitle: "Section B: Lexis and Structure",
      topics: [
        t(
          "ENG-B-01",
          "Synonyms, Antonyms & Contextual Usage",
          [
            "(a) Synonyms",
            "(b) Antonyms",
            "(g) Ordinary usage, figurative usage and idiomatic usage (SBE)",
          ],
          [
            "Identify words and expressions in their ordinary, figurative and idiomatic contexts",
            "Determine similar and opposite meanings of words",
          ]
        ),
        t(
          "ENG-B-02",
          "Grammar, Clause & Sentence Patterns",
          [
            "(c) Clause and sentence patterns",
            "(d) Word classes and their functions",
            "(e) Mood, tense, aspect, number, agreement/concord, degree and question tags",
            "(f) Mechanics (spelling & punctuation)",
          ],
          [
            "Differentiate between correct and incorrect spellings",
            "Identify various grammatical patterns in use",
            "Interpret information conveyed in sentences",
          ],
          { sharedFoundation: true }
        ),
      ],
    },
    {
      courseCode: "ENG-C",
      courseTitle: "Section C: Oral Forms",
      topics: [
        t(
          "ENG-C-01",
          "Vowels, Consonants & Rhymes",
          [
            "(a) Vowels (monophthongs, diphthongs and triphthongs)",
            "(b) Consonants (including clusters)",
            "(c) Rhymes (including homophones)",
          ],
          [
            "Make distinctions among vowel types",
            "Differentiate among consonant types",
          ]
        ),
        t(
          "ENG-C-02",
          "Word Stress & Emphatic Stress",
          [
            "(d) Word stress (monosyllabic and polysyllabic)",
            "(e) Emphatic stress (in connected speech)",
          ],
          [
            "Identify correct pronunciation of individual words and articulation of connected speech",
          ]
        ),
      ],
    },
  ],

  Mathematics: [
    {
      courseCode: "MTH-I",
      courseTitle: "Section I: Number and Numeration",
      topics: [
        t(
          "MTH-I-01",
          "1. Number Bases / Modular Arithmetic",
          ["(a) Operations in bases 2 to 10", "(b) Base conversion including fractional parts", "(c) Modular arithmetic"],
          ["Perform four basic operations (+, -, ×, ÷)", "Convert one base to another", "Perform operations in modulo arithmetic"]
        ),
        t(
          "MTH-I-02",
          "2. Fractions, Decimals, Approximations & Percentages",
          ["(a) Fractions and decimals", "(b) Significant figures", "(c) Decimal places", "(d) Percentage errors", "(e) Simple interest", "(f) Profit and loss percent", "(g) Ratio, proportion and rate", "(h) Shares and VAT"],
          ["Perform basic operations on fractions and decimals", "Express to specified significant figures and decimal places", "Calculate simple interest, profit/loss %, ratio, proportion, rate and percentage error", "Solve problems involving shares and VAT"]
        ),
        t(
          "MTH-I-03",
          "3. Indices, Logarithms and Surds",
          ["(a) Laws of indices", "(b) Equations involving indices", "(c) Standard form", "(d) Laws of logarithm", "(e) Logarithm of positive numbers", "(f) Change of bases", "(g) Relationship between indices and logarithm", "(h) Surds"],
          ["Apply laws of indices", "Establish relationship between indices and logarithms", "Solve equations involving indices", "Solve problems in different bases in logarithms", "Simplify and rationalize surds", "Perform basic operations on surds"],
          { sharedFoundation: true }
        ),
        t(
          "MTH-I-04",
          "4. Sets",
          ["(a) Types of sets", "(b) Algebra of sets", "(c) Venn diagrams and their applications"],
          ["Identify types of sets (empty, universal, complements, subsets, finite, infinite, disjoint)", "Solve problems involving cardinality of sets", "Solve set problems using symbols", "Use Venn diagrams for up to 3 sets"]
        ),
      ],
    },
    {
      courseCode: "MTH-II",
      courseTitle: "Section II: Algebra",
      topics: [
        t(
          "MTH-II-01",
          "1. Polynomials",
          ["(a) Change of subject of formula", "(b) Operations on polynomials", "(c) Factorization (degree ≤ 3)", "(d) Roots of polynomials (degree ≤ 3)", "(e) Factor and remainder theorems", "(f) Simultaneous equations (one linear, one quadratic)", "(g) Graphs of polynomials (degree ≤ 3)"],
          ["Find subject of formula", "Apply factor and remainder theorems", "Multiply/divide polynomials (degree ≤ 3)", "Factorize by regrouping, difference of two squares, perfect squares, cubic expressions", "Solve linear-quadratic simultaneous equations", "Interpret graphs of polynomials (max/min values)"],
          { sharedFoundation: true }
        ),
        t(
          "MTH-II-02",
          "2. Variation",
          ["(a) Direct", "(b) Inverse", "(c) Joint", "(d) Partial", "(e) Percentage increase and decrease"],
          ["Solve problems involving direct, inverse, joint and partial variations", "Solve problems on percentage increase and decrease in variation"]
        ),
        t(
          "MTH-II-03",
          "3. Inequalities",
          ["(a) Analytical and graphical solutions of linear inequalities", "(b) Quadratic inequalities with integral roots only"],
          ["Solve problems on linear and quadratic inequalities", "Interpret graphs of inequalities"]
        ),
        t(
          "MTH-II-04",
          "4. Progression",
          ["(a) nth term of a progression", "(b) Sum of A.P. and G.P."],
          ["Determine nth term of a progression", "Compute sum of A.P. and G.P.", "Compute sum to infinity of a G.P."]
        ),
        t(
          "MTH-II-05",
          "5. Binary Operations",
          ["(a) Closure, commutativity, associativity and distributivity", "(b) Identity and inverse elements"],
          ["Solve problems involving closure, commutativity, associativity and distributivity", "Solve problems involving identity and inverse elements"]
        ),
        t(
          "MTH-II-06",
          "6. Matrices and Determinants",
          ["(a) Algebra of matrices (≤ 3×3)", "(b) Determinants (≤ 3×3)", "(c) Inverses of 2×2 matrices"],
          ["Perform basic operations on matrices", "Calculate determinants", "Compute inverses of 2×2 matrices"],
          { sharedFoundation: true }
        ),
      ],
    },
    {
      courseCode: "MTH-III",
      courseTitle: "Section III: Geometry and Trigonometry",
      topics: [
        t("MTH-III-01", "1. Euclidean Geometry", ["(a) Properties of angles and lines", "(b) Polygons (triangles, quadrilaterals)", "(c) Circles (angle properties, cyclic quadrilaterals, intersecting chords)", "(d) Construction"], ["Identify lines and angles", "Solve problems involving polygons", "Calculate angles using circle theorems", "Identify construction procedures of special angles (30°, 45°, 60°, 75°, 90°)"]),
        t("MTH-III-02", "2. Mensuration", ["(a) Lengths and areas of plane figures", "(b) Arcs and chords", "(c) Perimeters and areas of sectors and segments", "(d) Surface areas and volumes of solids & composite figures", "(e) Earth as a sphere (longitudes and latitudes)"], ["Calculate perimeters and areas of plane/composite figures", "Find arc/chord lengths and sector/segment areas", "Calculate TSA and volumes of cuboids, cylinders, cones, pyramids, prisms, spheres", "Determine distance between two points on Earth's surface"]),
        t("MTH-III-03", "3. Loci", ["Locus in 2D based on geometric principles relating to lines and curves"], ["Identify and interpret loci relating to parallel lines, perpendicular bisectors, angle bisectors and circles"]),
        t("MTH-III-04", "4. Coordinate Geometry", ["(a) Midpoint and gradient", "(b) Distance between two points", "(c) Parallel and perpendicular lines", "(d) Equations of straight lines"], ["Determine midpoint and gradient", "Find distance between two points", "Identify conditions for parallelism and perpendicularity", "Find equation of a line (two-point, point-slope, slope-intercept, general form)"], { sharedFoundation: true }),
        t("MTH-III-05", "5. Trigonometry", ["(a) Trigonometric ratios", "(b) Angles of elevation and depression", "(c) Bearings", "(d) Areas and solutions of triangles", "(e) Graphs of sine and cosine", "(f) Sine and cosine formulae"], ["Calculate sin, cos, tan (-360° ≤ θ ≤ 360°)", "Apply special angles", "Solve elevation/depression and bearing problems", "Apply trigonometric formulae to areas of triangles", "Solve problems involving sine and cosine graphs"]),
      ],
    },
    {
      courseCode: "MTH-IV",
      courseTitle: "Section IV: Calculus",
      topics: [
        t("MTH-IV-01", "1. Differentiation", ["(a) Limit of a function", "(b) Differentiation of explicit algebraic and simple trigonometric functions (sin, cos, tan)"], ["Find the limit of a function", "Differentiate explicit algebraic and simple trigonometric functions"], { sharedFoundation: true }),
        t("MTH-IV-02", "2. Application of Differentiation", ["(a) Rate of change", "(b) Maxima and minima"], ["Solve problems involving rate of change, maxima and minima"]),
        t("MTH-IV-03", "3. Integration", ["(a) Integration of explicit algebraic and simple trigonometric functions", "(b) Area under the curve"], ["Solve integration problems involving algebraic and simple trigonometric functions", "Calculate area under the curve"]),
      ],
    },
    {
      courseCode: "MTH-V",
      courseTitle: "Section V: Statistics",
      topics: [
        t("MTH-V-01", "1. Representation of Data", ["(a) Frequency distribution", "(b) Histogram, bar chart and pie chart"], ["Identify and interpret frequency distribution tables", "Interpret histogram, bar chart and pie chart"]),
        t("MTH-V-02", "2. Measures of Location", ["(a) Mean, mode and median (ungrouped and grouped)", "(b) Cumulative frequency (Ogive)"], ["Calculate mean, mode and median", "Use Ogive to find median, quartiles and percentiles"]),
        t("MTH-V-03", "3. Measures of Dispersion", ["Range, mean deviation, variance and standard deviation"], ["Calculate range, mean deviation, variance and standard deviation of ungrouped and grouped data"]),
        t("MTH-V-04", "4. Permutation and Combination", ["(a) Linear and circular arrangements", "(b) Arrangements involving repeated objects"], ["Solve simple problems involving permutation and combination"]),
        t("MTH-V-05", "5. Probability", ["(a) Experimental probability (coin, dice)", "(b) Addition and multiplication of probabilities (mutually exclusive & independent)"], ["Solve simple problems in probability including addition and multiplication"]),
      ],
    },
  ],

  Physics: [
    {
      courseCode: "PHY-1",
      courseTitle: "Section 1: Mechanics & Properties of Matter",
      topics: [
        t("PHY-01", "1. Measurements and Units", ["(a) Length, area and volume (vernier calipers, micrometer screw gauge)", "(b) Mass", "(c) Time", "(d) Fundamental quantities", "(e) Derived quantities", "(f) Dimensions", "(g) Limitations of experimental measurements (errors, sig figs, standard form)", "(h) Position, distance and displacement"], ["Identify units of length, area, volume, mass, time", "Use measuring instruments", "Determine dimensions and test equation homogeneity", "Estimate simple errors and use standard form"], { sharedFoundation: true }),
        t("PHY-02", "2. Scalars and Vectors", ["(i) Scalar vs vector quantities", "(ii) Examples", "(iii) Relative velocity", "(iv) Resolution of vectors into perpendicular components & graphical methods"], ["Distinguish scalar and vector quantities", "Determine resultant of vectors and relative velocity", "Resolve vectors into perpendicular components"], { sharedFoundation: true }),
        t("PHY-03", "3. Motion", ["(a) Types of motion", "(b) Relative motion", "(c) Causes of motion", "(d) Contact & field forces", "(e) Linear motion & graphs", "(f) Projectiles", "(g) Newton's laws, impulse & momentum", "(h) Motion in a circle", "(i) Simple Harmonic Motion (S.H.M)"], ["Solve linear, gravity, and projectile motion problems", "Interpret distance-time, velocity-time, and force-time graphs", "Apply Newton's laws and conservation of linear momentum", "Compute circular motion and S.H.M parameters"], { sharedFoundation: true, hasTrajectoryDiagram: true }),
        t("PHY-04", "4. Gravitational Field", ["(i) Newton's law of universal gravitation", "(ii) Gravitational potential", "(iii) Conservative vs non-conservative fields", "(iv) Acceleration due to gravity & variation of g", "(v) Mass vs weight & escape velocity", "(vi) Parking orbit and weightlessness"], ["Apply Newton's law of universal gravitation", "Deduce gravitational potential", "Identify causes of variation of g", "Determine escape velocity"]),
        t("PHY-05", "5. Equilibrium of Forces", ["(a) Equilibrium of particles (Lami's theorem, triangle/polygon of forces)", "(b) Principles of moments & couple", "(c) Equilibrium of rigid bodies", "(d) Centre of gravity and stability"], ["Apply conditions for equilibrium of coplanar forces and rigid bodies", "Analyse moments, couples, and stability"]),
        t("PHY-06", "6. Work, Energy, Power & Society", ["(a) Work, energy and power; conservation of energy; force-distance curve", "(b) Energy and society (renewable/non-renewable, environmental impact)", "(c) Dams", "(d) Nuclear energy", "(e) Solar energy"], ["Apply conservation of energy and interpret force-distance curves", "Solve numerical problems in work, energy and power", "Distinguish renewable and non-renewable energy sources"], { sharedFoundation: true }),
        t("PHY-07", "7. Friction", ["Static and dynamic friction", "Coefficient of limiting friction", "Viscosity, terminal velocity and Stoke's law"], ["Differentiate static and dynamic friction", "Determine coefficient of limiting friction", "Apply Stoke's law"]),
        t("PHY-08", "8. Simple Machines", ["Types of machines", "Mechanical advantage, velocity ratio and efficiency"], ["Identify types of simple machines", "Solve problems involving MA, VR and efficiency"]),
        t("PHY-09", "9. Elasticity: Hooke's Law and Young's Modulus", ["Elastic limit, yield point, breaking point, Hooke's law, Young's modulus", "Work done in springs and elastic strings"], ["Interpret force-extension curves", "Apply Hooke's law and Young's modulus", "Determine work done in springs"]),
        t("PHY-10", "10. Pressure", ["(a) Atmospheric pressure (barometer, manometer, altimeter)", "(b) Pressure in liquids (P = ρgh, Pascal's Principle)"], ["Recognize SI units (Pa) and pressure instruments", "Apply P = ρgh and Pascal's principle"]),
        t("PHY-11", "11. Liquids at Rest", ["Density and relative density", "Upthrust, Archimedes' principle and law of floatation (ships, hydrometers)"], ["Distinguish density and relative density", "Determine upthrust and apply Archimedes' principle"]),
      ],
    },
    {
      courseCode: "PHY-2",
      courseTitle: "Section 2: Heat & Thermodynamics",
      topics: [
        t("PHY-12", "12. Temperature and Its Measurement", ["Thermometric properties", "Calibration", "Celsius, Fahrenheit and Kelvin scales", "Types of thermometers"], ["Identify thermometric properties", "Convert between temperature scales"]),
        t("PHY-13", "13. Thermal Expansion", ["(a) Solids: linear, area, volume expansivities", "(b) Liquids: real and apparent expansivities; anomalous expansion of water"], ["Determine expansivities of solids and liquids", "Analyse anomalous expansion of water"]),
        t("PHY-14", "14. Gas Laws", ["Boyle's, Charles', Pressure laws", "Absolute zero", "General & ideal gas equations (PV=nRT)", "Van der Waals gas"], ["Interpret gas laws and solve numerical problems", "Interpret Van der Waals equation"], { sharedFoundation: true }),
        t("PHY-15", "15. Quantity of Heat", ["Heat capacity and specific heat capacity", "Method of mixtures, electrical method, Newton's law of cooling"], ["Differentiate heat capacity and specific heat capacity", "Solve calorimetry problems"]),
        t("PHY-16", "16. Change of State", ["Latent heat of fusion and vaporization", "Melting, evaporation, boiling", "Effect of pressure and impurities"], ["Differentiate latent heat and specific latent heat", "Examine effects of pressure and dissolved substances on boiling/melting points"]),
        t("PHY-17", "17. Vapours", ["Saturated and unsaturated vapours", "SVP and boiling", "Dew point, humidity, relative humidity, hygrometry"], ["Relate SVP to boiling point", "Estimate atmospheric humidity using wet and dry bulb hygrometers"]),
        t("PHY-18", "18. Structure of Matter and Kinetic Theory", ["(a) Molecular nature (Brownian motion, diffusion, surface tension, capillarity)", "(b) Kinetic theory assumptions and gas pressure"], ["Explain Brownian motion, diffusion, surface tension, capillarity", "Interpret gas laws using kinetic theory"]),
        t("PHY-19", "19. Heat Transfer", ["Conduction, convection, radiation", "Thermal conductivity & temperature gradient", "Thermos flask, land/sea breeze, combustion engines"], ["Solve problems on temperature gradient and thermal conductivity", "Relate surface nature to radiation/absorption"]),
      ],
    },
    {
      courseCode: "PHY-3",
      courseTitle: "Section 3: Waves, Sound & Optics",
      topics: [
        t("PHY-20", "20. Waves", ["(a) Production & propagation (V = fλ, progressive wave equation)", "(b) Classification (mechanical/EM, longitudinal/transverse, stationary/progressive)", "(c) Properties (reflection, refraction, diffraction, polarization, interference, beats, Doppler effect)"], ["Use progressive wave equation", "Differentiate wave types and properties", "Explain beats and Doppler effect"]),
        t("PHY-21", "21. Propagation of Sound Waves", ["Material medium", "Speed of sound in solids, liquids, air", "Echoes and reverberation"], ["Compare speed of sound in media", "Solve problems on echoes and reverberation"]),
        t("PHY-22", "22. Characteristics of Sound Waves", ["Noise vs musical notes (pitch, quality, loudness)", "Harmonics and overtones in strings & pipes", "Resonance"], ["Analyse pitch, quality, intensity and loudness", "Determine frequencies in open and closed pipes and vibrating strings"]),
        t("PHY-23", "23. Light Energy", ["(a) Natural/artificial sources; luminous/non-luminous", "(b) Speed, shadows, eclipses, pin-hole camera"], ["Interpret formation of shadows and eclipses", "Solve pin-hole camera problems"]),
        t("PHY-24", "24. Reflection of Light (Plane & Curved)", ["Laws of reflection", "Plane, concave and convex mirrors", "Mirror formula (1/f = 1/u + 1/v) & magnification"], ["Illustrate mirror image formation", "Apply mirror formula and magnification"]),
        t("PHY-25", "25. Refraction of Light & Lenses", ["(a) Snell's law, real/apparent depth, critical angle & TIR", "(b) Glass prism (minimum deviation) & lenses (lens formula, Newton's formula)"], ["Apply Snell's law, TIR, and real/apparent depth", "Use lens formula and minimum deviation formula"]),
        t("PHY-26", "26. Optical Instruments", ["Microscopes, telescopes, projectors, cameras, human eye", "Power of lens, angular magnification, sight defects"], ["Apply principles of optical instruments", "Detect sight defects and their corrections"]),
        t("PHY-27", "27. Dispersion, Colours & EM Spectrum", ["(a) Dispersion by prism, colour mixing, filters, rainbow", "(b) Electromagnetic spectrum (wavelengths, sources, uses)"], ["Identify primary/secondary colours and rainbow formation", "Analyse the electromagnetic spectrum"]),
      ],
    },
    {
      courseCode: "PHY-4",
      courseTitle: "Section 4: Electricity, Magnetism & Modern Physics",
      topics: [
        t("PHY-28", "28. Electrostatics", ["Charges, friction/contact/induction, electroscope", "Coulomb's law, electric field, potential, lightning"], ["Apply Coulomb's law", "Deduce electric field intensity and potential difference"]),
        t("PHY-29", "29. Capacitors", ["Parallel plate capacitors (C = εA/d)", "Series and parallel combinations", "Energy stored in a capacitor"], ["Analyse factors affecting capacitance", "Solve series/parallel capacitor and energy problems"]),
        t("PHY-30", "30. Electric Cells", ["Simple voltaic, Daniell, Leclanché, lead-acid, NiFe, Li-ion", "Arrangement and efficiency of cells"], ["Identify cell defects and corrections", "Solve series/parallel cell problems"]),
        t("PHY-31", "31. Current Electricity", ["EMF, p.d., internal resistance, lost volt", "Ohm's law, resistivity, conductivity, meter bridge, potentiometer, Kirchhoff's laws"], ["Apply Ohm's law and Kirchhoff's laws", "Use meter bridge and potentiometer principles"]),
        t("PHY-32", "32. Electrical Energy and Power", ["Commercial unit (kWh), power transmission", "Heating effect, house wiring, fuses"], ["Calculate electrical energy and power", "Determine fuse ratings"]),
        t("PHY-33", "33. Magnets and Magnetic Fields", ["Soft iron vs steel, magnetization", "Field around straight wire, circular coil, solenoid", "Earth's magnetic field (dip, declination)"], ["Differentiate magnetic properties of iron and steel", "Identify Earth's magnetic elements"]),
        t("PHY-34", "34. Force on Current-Carrying Conductor", ["Force between parallel conductors, F = Bqv sinθ", "D.C. motor, electromagnets, moving coil/iron instruments, shunts & multipliers"], ["Apply Fleming's left-hand rule", "Convert galvanometer to ammeter/voltmeter"]),
        t("PHY-35", "35. Electromagnetic Induction, Inductance & Eddy Current", ["(a) Faraday's & Lenz's laws, AC/DC generators, transformers", "(b) Inductance (E = ½LI²)", "(c) Eddy currents"], ["Interpret Faraday's and Lenz's laws", "Examine transformers, inductors, and eddy current reduction"]),
        t("PHY-36", "36. Simple A.C. Circuits", ["Peak and r.m.s. values", "Reactance (XL, XC), impedance, R-L-C circuits, power factor, resonance (f₀ = 1/(2π√LC))"], ["Calculate reactance, impedance, power factor, and resonant frequency"]),
        t("PHY-37", "37. Conduction Through Liquids & Gases", ["(a) Electrolytes, Faraday's laws of electrolysis", "(b) Discharge through gases"], ["Apply Faraday's laws of electrolysis", "Analyse gas discharge applications"]),
        t("PHY-38", "38. Elementary Modern Physics (Bohr's Theory)", ["Atomic models, energy levels, thermionic & photoelectric emission (Einstein's equation)", "X-rays, radioactivity (α, β, γ, half-life), fusion/fission, ΔE = Δmc², wave-particle duality, uncertainty principle"], ["Apply Einstein's photoelectric equation", "Compare α, β, γ rays and compute half-life", "Determine binding energy and mass defect"]),
        t("PHY-39", "39. Introductory Electronics", ["Metals, semiconductors, insulators (band gap)", "Intrinsic/extrinsic (n-type, p-type)", "Diodes (rectification) and transistors (amplification)"], ["Distinguish n-type and p-type semiconductors", "Relate diodes to rectification and transistors to amplification"]),
      ],
    },
  ],

  Chemistry: [
    {
      courseCode: "CHM-1",
      courseTitle: "Section 1: Physical & General Chemistry",
      topics: [
        t("CHM-01", "1. Separation of Mixtures and Purification", ["Pure vs impure substances, boiling/melting points", "Elements, compounds, mixtures", "Physical vs chemical changes", "Evaporation, distillation, sublimation, filtration, crystallization, chromatography, magnetization, decantation"], ["Distinguish pure/impure substances and elements/compounds/mixtures", "Specify principle involved in each separation method"]),
        t("CHM-02", "2. Chemical Combination", ["Laws of definite, multiple & reciprocal proportions, conservation of matter, Gay-Lussac's & Avogadro's laws", "Mole concept, stoichiometry, relative atomic mass (¹²C = 12)"], ["Perform calculations involving formulae, equations and mole concept", "Deduce chemical laws and stoichiometry"], { sharedFoundation: true }),
        t("CHM-03", "3. Kinetic Theory of Matter and Gas Laws", ["(a) Changes of state & Brownian movement", "(b) Boyle's, Charles', Graham's, Dalton's laws, PV=nRT, vapour density & RMM"], ["Apply kinetic theory to states of matter", "Perform calculations on gas laws and ideal gas equation"], { sharedFoundation: true }),
        t("CHM-04", "4. Atomic Structure and Bonding", ["(a) Subatomic particles, Dalton/Millikan/Rutherford/Moseley/Thomson/Bohr, electron config (Z=1–20), isotopes, s & p orbitals", "(b) Periodic table & periodicity", "(c) Ionic, covalent, hydrogen, metallic, coordinate & van der Waals bonding", "(d) Shapes of molecules (CH4, NH3, H2O, CO2)", "(e) Nuclear chemistry & radioactivity"], ["Deduce protons, neutrons, electrons and electron configurations", "Relate periodicity (IE, ionic radii, EA, EN)", "Differentiate bonding types and molecular shapes", "Balance simple nuclear equations and compute half-life"], { sharedFoundation: true }),
        t("CHM-05", "5. Air", ["Natural gaseous constituents & proportions", "Air as a mixture and uses of noble gases"], ["Deduce reasons for air as a mixture", "Identify separation principles and uses of constituents"]),
        t("CHM-06", "6. Water", ["Composition by volume, solvent properties", "Hard vs soft water (temporary/permanent) & softening", "Town water treatment", "Water of crystallization, efflorescence, deliquescence, hygroscopy"], ["Distinguish hard and soft water and removal methods", "Describe town water treatment and salt-hydrate phenomena"]),
        t("CHM-07", "7. Solubility", ["(a) Unsaturated, saturated, supersaturated solutions & solubility curves", "(b) Solvents for fats/oils/paints", "(c) True solutions, suspensions and colloids"], ["Interpret solubility curves and calculate solute amounts", "Differentiate true solutions, suspensions and colloids"]),
        t("CHM-08", "8. Environmental Pollution", ["Air pollutants (H2S, CO, SO2, NOx, CFCs, dust)", "Water pollution (sewage, oil)", "Soil pollution (biodegradable vs non-biodegradable)"], ["Identify types, sources, effects and control of pollution"]),
        t("CHM-09", "9. Acids, Bases and Salts", ["Properties, indicators, basicity, salt types & preparation", "Conductance of strong/weak acids & bases", "pH and pOH calculations", "Acid-base titrations", "Hydrolysis of salts"], ["Classify acids, bases and salts", "Perform pH, pOH and titration calculations", "Balance salt hydrolysis equations"]),
        t("CHM-10", "10. Oxidation and Reduction (Redox)", ["Oxidation/reduction in terms of O2, H2, electron transfer & oxidation number", "Balancing redox equations", "IUPAC nomenclature & tests for oxidizing/reducing agents"], ["Balance redox equations and compute electron transfer", "Apply oxidation numbers in IUPAC naming"]),
        t("CHM-11", "11. Electrolysis", ["Faraday's laws of electrolysis", "Electrolysis of dilute H2SO4, CuSO4, CuCl2, NaCl (aq/fused)", "Electrochemical series & electrode potentials", "Corrosion and protection"], ["Perform Faraday calculations", "Predict electrode products and calculate electrode potentials", "Identify corrosion prevention methods"]),
        t("CHM-12", "12. Energy Changes", ["Endothermic (+ΔH) and exothermic (-ΔH) reactions", "Entropy (ΔS)", "Spontaneity: ΔG° = ΔH° − TΔS°"], ["Interpret heat change diagrams", "Determine spontaneity using ΔG° = ΔH° − TΔS°"]),
        t("CHM-13", "13. Rates of Chemical Reaction", ["Factors: temperature, concentration/pressure, surface area, catalyst, light", "Reaction rate curves & activation energy (Arrhenius/collision theory)"], ["Examine factors affecting reaction rates", "Interpret rate curves and deduce activation energy"]),
        t("CHM-14", "14. Chemical Equilibria", ["Reversible reactions & dynamic equilibrium", "Le Chatelier's principle and equilibrium constant (e.g. N2O4 ⇌ 2NO2)"], ["Predict effects of temperature, pressure and concentration on equilibrium position"]),
      ],
    },
    {
      courseCode: "CHM-2",
      courseTitle: "Section 2: Inorganic & Organic Chemistry",
      topics: [
        t("CHM-15", "15. Non-metals and Their Compounds", ["(a) Hydrogen", "(b) Halogens (Chlorine, HCl)", "(c) Oxygen & Sulphur (O3, SO2, H2SO4 Contact Process, H2S)", "(d) Nitrogen (NH3 Haber Process, HNO3, nitrogen cycle)", "(e) Carbon (allotropes, CO2, CO, coal, coke)"], ["Predict laboratory and industrial preparation reagents", "Identify specific tests for anions/cations (Cl-, SO4²-, SO3²-, S²-, NH4+, NO3-, CO3²-, HCO3-)"]),
        t("CHM-16", "16. Metals and Their Compounds", ["Alkali metals (NaOH, Na2CO3 Solvay process, NaCl)", "Calcium & cement", "Aluminium (bauxite)", "Tin", "First transition series", "Iron & steel", "Copper", "Alloys (brass, bronze, steel, duralumin, solder)"], ["Relate extraction methods to metal reactivity", "Identify tests for Al³+, Ca²+, Fe²+, Fe³+, Cu²+", "Specify constituents and uses of alloys"]),
        t("CHM-17", "17. Organic Compounds", ["Aliphatic hydrocarbons (alkanes, petroleum/cracking/octane, alkenes, alkynes)", "Aromatic hydrocarbons (benzene)", "Alkanols (fermentation, Lucas test)", "Alkanals & alkanones", "Alkanoic acids & alkanoates (saponification)", "Amines, carbohydrates, proteins (tests), polymers & biotechnology"], ["Derive IUPAC names, empirical/molecular formulae and isomers", "Distinguish hydrocarbon classes and functional groups", "Specify tests for sugars, proteins and terminal alkynes"]),
        t("CHM-18", "18. Chemistry and Industry", ["Types of chemical industries, raw materials", "Fine vs heavy chemicals", "Biotechnology"], ["Classify chemical industries and distinguish fine vs heavy chemicals", "Relate industrial processes to biotechnology"]),
      ],
    },
  ],

  Biology: [
    {
      courseCode: "BIO-A",
      courseTitle: "Section A: Variety of Organisms",
      topics: [
        t("BIO-A-01", "1. Living Organisms", ["Characteristics of living things", "Cell structure and functions of organelles", "Levels of organization (cell, tissue, organ, system, organism)"], ["Compare plant and animal cells", "Trace the five levels of organization"], { sharedFoundation: true }),
        t("BIO-A-02", "2. Evolution & Classification of Organisms", ["Monera, Protista, Fungi", "Plantae (Thallophyta, Bryophyta, Pteridophyta, Spermatophyta)", "Animalia (Invertebrates & Vertebrates)"], ["Trace structural complexity and transition from water to land", "Determine economic importance of insects and animals"]),
        t("BIO-A-03", "3. Structural, Functional & Behavioural Adaptations", ["Adaptive colouration (countershading, warning)", "Social insects (termites)", "Hibernation & aestivation", "Feeding, defense, mate-securing, thermoregulation, water conservation"], ["Account for adaptations in organisms to their environment"]),
      ],
    },
    {
      courseCode: "BIO-B",
      courseTitle: "Section B: Form and Functions",
      topics: [
        t("BIO-B-01", "1. Internal Structure of Plants & Mammals", ["Root, stem, leaf transverse sections & supporting tissues", "Arrangement of mammalian internal organs"], ["Relate plant and mammalian organ structures to their functions"]),
        t("BIO-B-02", "2. Nutrition", ["Autotrophic (photosynthesis, chemosynthesis) & heterotrophic", "Plant mineral requirements (macro/micro)", "Classes of food, food tests, mammalian tooth & alimentary canal, digestive enzymes"], ["Differentiate light/dark reactions of photosynthesis", "Identify nutrient deficiency symptoms", "Compare dental formulae and associate enzymes with substrates"]),
        t("BIO-B-03", "3. Transport", ["Mammalian circulatory system (heart, blood vessels, blood & lymph)", "Plant vascular system (xylem, phloem)", "Diffusion, osmosis, plasmolysis, turgidity, transpiration pull"], ["Compare functions of major blood vessels", "Explain transport mechanisms in plants and animals"]),
        t("BIO-B-04", "4. Respiration", ["Respiratory organs & surfaces (gill, trachea, lungs, stomata, lenticel)", "Aerobic (glycolysis & Krebs cycle) and anaerobic respiration (fermentation)"], ["Describe opening/closing of stomata", "Outline glycolysis and Krebs cycle ATP production"]),
        t("BIO-B-05", "5. Excretion", ["Excretory structures (contractile vacuole, flame cell, nephridium, Malpighian tubule, kidney)", "Kidney osmoregulation, lungs, skin, plant excretory products"], ["Relate kidney structure to excretion and osmoregulation", "Deduce economic importance of plant excretory products"]),
        t("BIO-B-06", "6. Support and Movement", ["Tropic, tactic, nastic & sleep movements (auxins)", "Supporting tissues in plants & animals", "Exoskeleton, endoskeleton, joints"], ["Relate plant responses to stimuli", "Differentiate joint types and skeleton functions"]),
        t("BIO-B-07", "7. Reproduction", ["Asexual (fission, budding, vegetative propagation)", "Sexual in flowering plants (floral parts, pollination, placentation, fruits)", "Mammalian reproduction, fertilization, embryo development, IVF & birth control"], ["Compare asexual and sexual reproduction", "Relate floral parts and mammalian organs to reproduction"]),
        t("BIO-B-08", "8. Growth", ["Meaning of growth", "Germination of seeds (epigeal vs hypogeal) & conditions"], ["Differentiate epigeal and hypogeal germination"]),
        t("BIO-B-09", "9. Co-ordination and Control", ["Nervous system (CNS, PNS, reflex vs voluntary actions)", "Sense organs (skin, nose, tongue, eye, ear)", "Hormonal control (animal endocrine & phytohormones)", "Homeostasis (temperature, salt & water)"], ["Illustrate reflex actions", "Relate endocrine glands and plant hormones to their functions"]),
      ],
    },
    {
      courseCode: "BIO-C",
      courseTitle: "Section C: Ecology",
      topics: [
        t("BIO-C-01", "1. Factors Affecting Distribution of Organisms", ["Abiotic factors & instruments (secchi disc, thermometer, rain gauge)", "Biotic factors"], ["Measure abiotic factors and describe human impact on distribution"]),
        t("BIO-C-02", "2. Symbiotic Interactions, Energy Flow & Nutrient Cycles", ["Symbiosis, parasitism, commensalism, mutualism, predation", "Food chains, food webs, trophic levels", "Carbon, water and nitrogen cycles"], ["Distinguish ecological interactions", "Describe carbon, water and nitrogen cycles"]),
        t("BIO-C-03", "3–4. Natural Habitats & Local (Nigerian) Biomes", ["Aquatic & terrestrial/arboreal habitats", "Nigerian biomes: Tropical rainforest, Guinea & Sudan savanna, Desert, Montane highlands"], ["Associate organisms with habitats", "Locate Nigerian biomes and their characteristics"]),
        t("BIO-C-04", "5. Ecology of Populations", ["Population density, overcrowding", "Intra- & inter-specific competition, niche differentiation", "Primary & secondary ecological succession"], ["Compute population density", "Trace succession to climax stage"]),
        t("BIO-C-05", "6. Soil", ["Sandy, loamy, clayey soils (porosity, capillarity, humus)", "Soil components & fertility conservation"], ["Measure soil properties experimentally", "Apply soil conservation methods"]),
        t("BIO-C-06", "7. Humans and Environment", ["Endemic/transmissible diseases, drug abuse", "Pollution & sanitation, health agencies (WHO, UNICEF)", "Conservation of natural resources, game reserves & National Parks"], ["Relate vectors/causative organisms to disease control", "Identify conservation bodies (NCF, WWF, IUCN, UNEP) and Nigerian parks"]),
      ],
    },
    {
      courseCode: "BIO-D",
      courseTitle: "Section D & E: Heredity, Variation, Biotechnology & Evolution",
      topics: [
        t("BIO-D-01", "1. Variation in Population", ["Morphological (size, colour, fingerprints)", "Physiological (tongue rolling, PTC, blood groups)", "Applications in crime detection, transfusion, paternity"], ["Differentiate continuous and discontinuous variations", "Apply blood groups and fingerprints"]),
        t("BIO-D-02", "2. Heredity & Biotechnology", ["Heritable vs non-heritable characters, DNA structure", "Mendelian genetics, sex determination, sex-linked traits", "GMOs, gene therapy, recombinant DNA, biotechnology in agriculture/medicine/food"], ["Analyse crossbreeding data and sex-linked traits", "Apply heredity to marriage counselling (sickle-cell, Rhesus) and biotechnology"]),
        t("BIO-E-01", "3. Evolution (Section E)", ["Lamarck's theory, Darwin's theory, organic theory", "Evidence of evolution (fossils, comparative anatomy, embryology, genetics/mutation)"], ["Explain Lamarck and Darwin's theories", "State evidence supporting organic evolution"]),
      ],
    },
  ],

  Economics: [
    {
      courseCode: "ECO-1",
      courseTitle: "Section 1: Microeconomics & Consumer/Producer Theory",
      topics: [
        t("ECO-01", "1. Economics as a Science", ["Basic concepts: wants, scarcity, choice, scale of preference, opportunity cost", "What, how, for whom to produce; PPF"], ["Compare basic economic concepts and interpret PPF"]),
        t("ECO-02", "2. Economic Systems", ["Free enterprise, centrally planned, mixed economies", "Contemporary Nigerian reforms (deregulation, banking consolidation, cash policy)"], ["Compare economic systems and apply to Nigerian reforms"]),
        t("ECO-03", "3. Methods and Tools of Economic Analysis", ["Inductive/deductive, positive/normative reasoning", "Tables, charts, graphs, central tendency, dispersion"], ["Use statistical tools to analyse economic data"]),
        t("ECO-04", "4. The Theory of Demand", ["Determinants, schedules/curves, change in demand vs quantity demanded", "Types of demand; Price, income & cross elasticity"], ["Compute and interpret demand elasticities"]),
        t("ECO-05", "5. The Theory of Consumer Behaviour", ["Cardinal/ordinal utility, indifference curve, budget line", "Diminishing marginal utility, consumer equilibrium & surplus"], ["Determine consumer equilibrium using indifference curve and marginal analyses"]),
        t("ECO-06", "6. The Theory of Supply", ["Determinants, schedules/curves, types of supply", "Elasticity of supply"], ["Compute and interpret supply elasticity coefficients"]),
        t("ECO-07", "7. The Theory of Price Determination", ["Equilibrium price/quantity, price legislation (minimum/maximum)", "Linear demand & supply equations"], ["Evaluate price legislation and solve linear demand/supply equations"]),
        t("ECO-08", "8. The Theory of Production", ["TP, AP, MP & law of variable proportion", "Division of labour, economies of scale, returns to scale, isoquant-isocost"], ["Relate TP, AP, MP and determine firm equilibrium"]),
        t("ECO-09", "9. Theory of Costs and Revenue", ["Fixed, variable, total, average & marginal costs; short-run vs long-run", "Accountants' vs Economists' cost; TR, AR, MR"], ["Differentiate cost/revenue concepts and relate MC to supply curve"]),
        t("ECO-10", "10. Market Structures", ["Perfect competition vs Imperfect markets (monopoly, monopolistic competition)", "Short-run/long-run equilibrium & break-even/shut-down"], ["Compare market structures and establish break-even/shut-down conditions"]),
      ],
    },
    {
      courseCode: "ECO-2",
      courseTitle: "Section 2: Macroeconomics, Nigerian Economy & International Trade",
      topics: [
        t("ECO-11", "11. National Income", ["GNP, GDP, NI, NNP, circular flow (2 & 3-sector)", "Consumption, investment, savings, multiplier"], ["Compare national income measurements and calculate multipliers"]),
        t("ECO-12", "12. Money and Inflation", ["Functions of money, Fisher equation", "Inflation & deflation: types, CPI, causes, effects & control"], ["Calculate/interpret CPI and examine inflation/deflation control"]),
        t("ECO-13", "13. Financial Institutions", ["CBN, commercial/merchant/mortgage banks, insurance", "Money & capital markets, money creation, monetary policy"], ["Explain money creation and monetary policy instruments"]),
        t("ECO-14", "14. Public Finance", ["Fiscal policy, taxation principles & incidence", "Public expenditure, budget, public debt, revenue allocation in Nigeria"], ["Analyse tax incidence, budgets, and revenue allocation criteria"]),
        t("ECO-15", "15. Economic Growth and Development", ["Indicators, factors, problems & development planning in Nigeria"], ["Distinguish growth from development and examine planning"]),
        t("ECO-16", "16. Agriculture in Nigeria", ["Types, problems, policies & income instability"], ["Assess agriculture's role and appraise Nigerian agricultural policies"]),
        t("ECO-17", "17. Industry and Industrialization", ["Location & localization of industry, strategies, firm size"], ["Differentiate location vs localization and appraise strategies"]),
        t("ECO-18", "18. Natural Resources and the Nigerian Economy", ["Oil vs non-oil sectors, upstream/downstream, NNPC & OPEC"], ["Examine roles of NNPC and OPEC and environmental effects"]),
        t("ECO-19", "19. Business Organizations", ["Private vs public enterprises, privatization & commercialization"], ["Compare business types and differentiate privatization vs commercialization"]),
        t("ECO-20", "20. Population", ["Population theories, census, over/under/optimum population, policy"], ["Analyse population theories and census limitations"]),
        t("ECO-21", "21. International Trade", ["Absolute & comparative advantage, BOT vs BOP, exchange rates"], ["Differentiate BOT and BOP and examine exchange rate determination"]),
        t("ECO-22", "22. International Economic Organizations", ["ECOWAS, AU, EU, IMF, World Bank, WTO, ADB, UNCTAD"], ["Identify functions and relevance of international economic bodies to Nigeria"]),
        t("ECO-23", "23. Factors of Production & Theories", ["Rewards, marginal productivity theory, liquidity preference, unemployment"], ["Analyse wage/interest/profit determination and unemployment solutions"]),
      ],
    },
  ],

  Government: [
    {
      courseCode: "GOV-I",
      courseTitle: "Part I: Elements of Government",
      topics: [
        t("GOV-I-01", "1. Basic Concepts in Government", ["Power, authority, legitimacy, sovereignty", "Society, state, nation, nation-state", "Political socialization, participation, culture"], ["Identify fundamental concepts in governance and analyse political processes"]),
        t("GOV-I-02", "2. Forms of Government", ["Monarchy, aristocracy, oligarchy, autocracy, republicanism, democracy"], ["Distinguish between different forms of government"]),
        t("GOV-I-03", "3. Arms of Government", ["Legislature, Executive, Judiciary & their relationships"], ["Identify duties of each arm and appreciate how they interrelate"]),
        t("GOV-I-04", "4–5. Structures & Systems of Governance", ["Unitary, Federal, Confederal structures", "Presidential, Parliamentary, Monarchical systems"], ["Compare political structures and systems of governance"]),
        t("GOV-I-05", "6. Political Ideologies", ["Communalism, feudalism, capitalism, socialism, communism, totalitarianism, fascism, nazism"], ["Differentiate major political ideologies and their modes of production"]),
        t("GOV-I-06", "7–9. Constitution, Democratic Principles & Legislation", ["Sources, functions & types of constitution", "Rule of law, separation of powers, checks & balances", "Acts, edicts, bye-laws, delegated legislation, decrees"], ["Compare constitutions, apply democratic principles and analyse law-making"]),
        t("GOV-I-07", "10. Citizenship", ["Acquisition, rights, dual citizenship, renunciation, duties of citizens & state"], ["Differentiate acquisition methods and specify rights/obligations"]),
        t("GOV-I-08", "11–13. Electoral Process, Parties & Pressure Groups", ["Suffrage, elections, electoral systems & commissions", "Political parties, party systems, pressure groups"], ["Analyse electoral systems, party systems and pressure groups"]),
        t("GOV-I-09", "14–15. Public Opinion & The Civil Service", ["Formation, measurement & limitations of public opinion", "Characteristics, functions, structure & control of civil service"], ["Compare methods of assessing public opinion and analyse the civil service"]),
      ],
    },
    {
      courseCode: "GOV-II",
      courseTitle: "Part II: Political Development in Nigeria",
      topics: [
        t("GOV-II-01", "1. Pre-colonial Polities", ["Pre-jihad Hausa/Fulani Emirate, Tiv, Igbo, Yoruba"], ["Compare pre-colonial systems of governance"]),
        t("GOV-II-02", "2. Imperialist Penetration", ["British acquisition, direct vs indirect rule", "French assimilation vs association"], ["Distinguish between British and French colonial practices"]),
        t("GOV-II-03", "3. Process of Decolonization", ["Nationalism, movements & leaders (Macaulay, Azikiwe, Awolowo, Bello, Balewa, etc.)", "External factors (Pan-Africanism, WWII)"], ["Evaluate decolonization and roles of nationalist leaders"]),
        t("GOV-II-04", "4–5. Constitutional Development (1922–1999)", ["Clifford (1922), Richards (1946), Macpherson (1951), Lyttleton (1954), Independence (1960)", "Post-independence: 1963, 1979, 1989, 1999"], ["Compare constitutional developments and assess their workings"]),
        t("GOV-II-05", "6–8. Post-Independence Institutions, Commissions & Party Politics", ["Legislature, Executive, Judiciary, Armed Forces, Police", "Public Commissions (CSC, PCC, Electoral, Boundary)", "First to Fourth Republic party politics"], ["Evaluate operations of government agencies, commissions and republic party politics"]),
        t("GOV-II-06", "9–12. Nigerian Federalism, Public Corporations, Local Govt & Military", ["Creation of states, revenue allocation, Federal Character", "Privatization & commercialization", "1976/1989 Local Govt reforms", "Military intervention, SAP & disengagement"], ["Examine Nigerian federalism, public corporations, local govt reforms and military rule"]),
      ],
    },
    {
      courseCode: "GOV-III",
      courseTitle: "Part III & IV: Foreign Policy & International Organizations",
      topics: [
        t("GOV-III-01", "1–3. Foreign Policy & Nigeria's Foreign Relations", ["Determinants of foreign policy, Technical Aid Corps (TAC), Non-Alignment", "Africa as centre-piece, NEPAD"], ["Explain foreign policy determinants, non-alignment and NEPAD"]),
        t("GOV-III-02", "4. International Organizations", ["UNO, Commonwealth, OAU/AU, ECOWAS, OPEC, APPA"], ["Evaluate origin, objectives, achievements and challenges of international organizations"]),
      ],
    },
  ],

  "Principles of Accounts": [
    {
      courseCode: "ACC-1",
      courseTitle: "Section 1: Book-keeping, Ledgers & Sole Trader Accounts",
      topics: [
        t("ACC-01", "1. Nature and Significance of Book-keeping & Accounting", ["Development & branches (Cost, Management, Forensic, Govt, Tax)", "Users, concepts & conventions, career opportunities"], ["Differentiate book-keeping and accounting and apply accounting conventions"]),
        t("ACC-02", "2. Principles of Double Entry", ["Source documents, books of original entry, accounting equation", "Ledger, trial balance, errors & suspense account"], ["Relate source documents to books of original entry and correct errors via suspense account"]),
        t("ACC-03", "3. Ethics, Professional & Regulatory Bodies", ["Qualities of an accountant", "ICAN, ANAN, FRCN, CAC, IASB"], ["Understand accounting ethics and roles of professional/regulatory bodies"]),
        t("ACC-04", "4. Cash Book", ["Single, double, three-column cash books", "Trade & cash discounts, petty cash & imprest system"], ["Determine cash float and differentiate trade vs cash discounts"]),
        t("ACC-05", "5. Bank Transactions & Reconciliation", ["Instruments & e-banking", "Discrepancies, adjusted cash book, bank reconciliation statement"], ["Identify discrepancies and determine adjusted cash book balance"]),
        t("ACC-06", "6. Final Accounts of a Sole Trader", ["Statement of profit or loss & financial position", "Adjustments: bad/doubtful debts, depreciation (straight-line, reducing balance), accruals & prepayments"], ["Determine cost of sales, gross/net profit and compute adjustments"]),
        t("ACC-07", "7. Stock Valuation", ["FIFO, LIFO and simple average methods", "Advantages and disadvantages"], ["Calculate closing stock and cost of issues using FIFO, LIFO and simple average"]),
        t("ACC-08", "8. Control Accounts", ["Purchases ledger and sales ledger control accounts"], ["Differentiate sales and purchases ledger control accounts"]),
        t("ACC-09", "9. Incomplete Records and Single Entry", ["Statement of affairs, missing figures, conversion to double entry"], ["Determine capital and missing figures from incomplete records"]),
      ],
    },
    {
      courseCode: "ACC-2",
      courseTitle: "Section 2: Specialized, Partnership, Company & Public Sector Accounts",
      topics: [
        t("ACC-10", "10. Manufacturing Accounts", ["Prime cost, overhead cost, production cost & cost apportionment"], ["Calculate prime cost, overhead cost and production cost"]),
        t("ACC-11", "11. Accounts of Not-For-Profit Organizations", ["Receipts & payments, income & expenditure, accumulated fund, subscriptions"], ["Compute subscriptions in arrears/advance, accumulated fund and surplus/deficit"]),
        t("ACC-12", "12. Departmental Accounts", ["Apportionment of income/expenses, departmental P&L, inter-departmental transfers"], ["Compute departmental profit or loss"]),
        t("ACC-13", "13. Branch Accounts", ["Types of branches, pricing methods, branch & head office reconciliation"], ["Calculate branch profit/loss and reconcile branch-head office accounts"]),
        t("ACC-14", "14. Joint Venture Accounts", ["Features, forms and memorandum joint venture accounts"], ["Determine profit or loss of a joint venture"]),
        t("ACC-15", "15. Partnership Accounts", ["Current/capital accounts, appropriation account, goodwill, admission/retirement, dissolution"], ["Determine effects of admission/retirement, revaluation and dissolution"]),
        t("ACC-16", "16. Introduction to Company Accounts", ["Shares & debentures, company final accounts, accounting ratios (current, acid test, stock turnover), capital vs revenue reserves"], ["Compute company final accounts and interpret accounting ratios"]),
        t("ACC-17", "17. Public Sector Accounting", ["Government revenue, capital vs recurrent expenditure, Consolidated Revenue Fund", "Accountant General, Auditor General, TSA, IPSAS, IPPIS"], ["Differentiate public/private accounting and understand TSA, IPSAS and IPPIS"]),
        t("ACC-18", "18. Information Technology in Accounting", ["Manual vs computerized systems, AI/ML, data analytics, blockchain, virtual accounting"], ["Identify digital technologies and benefits/challenges of computerized accounting"]),
      ],
    },
  ],

  "Literature in English": [
    {
      courseCode: "LIT-1",
      courseTitle: "Section 1: Genres, Techniques & Literary Appreciation",
      topics: [
        t("LIT-01", "1. Drama", ["(a) Types: tragedy, comedy, tragicomedy, melodrama, farce, opera", "(b) Dramatic techniques: dialogue, flashback, mime, soliloquy/aside", "(c) Interpretation of prescribed texts (theme, plot, setting)"], ["Identify types of drama and dramatic techniques", "Analyse theme, plot, setting and socio-political context of prescribed plays"]),
        t("LIT-02", "2. Prose", ["(a) Fiction (novel, novella, short story), Non-fiction (biography, autobiography, memoir), Faction", "(b) Narrative techniques: point of view, characterization, language", "(c) Textual analysis"], ["Differentiate prose types and narrative points of view", "Distinguish character types (round, flat, foil, hero, antihero)"]),
        t("LIT-03", "3. Poetry", ["(a) Types: sonnet, ode, lyric, elegy, ballad, panegyric, epic, blank verse, terza rima", "(b) Poetic devices: imagery, sound, diction, persona", "(c) Appreciation"], ["Identify poetic types and devices", "Deduce thematic preoccupation and moral values"]),
        t("LIT-04", "4–5. General Literary Terms & Practical Appreciation", ["Foreshadowing, suspense, satire, stream of consciousness, synecdoche, metonymy", "Unseen passages/extracts from Drama, Prose and Poetry"], ["Identify literary terms across genres", "Interpret unseen passages/extracts"]),
      ],
    },
    {
      courseCode: "LIT-2",
      courseTitle: "Section 2: Prescribed Texts (2027 UTME)",
      topics: [
        t("LIT-05", "Prescribed Drama: The Marriage of Anansewa & Antony and Cleopatra", ["African: Efua Sutherland — The Marriage of Anansewa", "Non-African: William Shakespeare — Antony and Cleopatra"], ["Analyse plot, themes, characters and dramatic techniques in both prescribed plays"]),
        t("LIT-06", "Prescribed Prose: So the Path Does Not Die, Redemption Road & Path of Lucas", ["African: Pede Hollist — So the Path Does Not Die", "African: Elma Shaw — Redemption Road", "Non-African: Susanne Bellefeuille — Path of Lucas: The Journey He Endured"], ["Analyse plot, themes, narrative style and socio-political context of all three novels"]),
        t("LIT-07", "Prescribed African Poetry (6 Poems)", ["Once Upon a Time (Gabriel Okara)", "New Tongue (Elizabeth L. A. Kamara)", "Night (Wole Soyinka)", "Not My Business (Niyi Osundare)", "Hearty Garlands (S. O. H. Afriyie-Vidza)", "The Breast of the Sea (Syl Cheney-Coker)"], ["Analyse poetic devices, persona, mood and themes in all six African poems"]),
        t("LIT-08", "Prescribed Non-African Poetry (4 Poems)", ["She Walks in Beauty (Lord Byron)", "The Nun's Priest's Tale (Shortened) (Geoffrey Chaucer)", "The Telephone Call (Fleur Adcock)", "The Stone (Wilfred Wilson Gibson)"], ["Analyse poetic devices, persona, mood and themes in all four Non-African poems"]),
      ],
    },
  ],

  CRS: [
    {
      courseCode: "CRS-A",
      courseTitle: "Section A: Creation to Division of the Kingdom",
      topics: [
        t("CRS-A-01", "1–2. Sovereignty of God & The Covenant", ["Creation (Gen 1–2)", "Covenants with Noah, Abraham, Israel & The New Covenant (Jer 31, Ezek 36)"], ["Define sovereignty and interpret creation sequence", "Distinguish Old and New Covenants"]),
        t("CRS-A-02", "3–4. Leadership Qualities & Divine Providence", ["Joseph, Moses, Joshua, Judges (Deborah, Gideon, Samson)", "Guidance, protection and provision"], ["Assess God's role in the leadership of Joseph, Moses, Joshua and the Judges"]),
        t("CRS-A-03", "5–6. Parental Responsibility, Obedience & Disobedience", ["Eli, Samuel, David, Asa", "Obedience: Abraham, Three Hebrew Youths, David", "Disobedience: Adam, Manna, Golden Calf, Moses, Saul"], ["Evaluate parental responsibility and rewards/consequences of obedience/disobedience"]),
        t("CRS-A-04", "7–8. David & Decision-Making (Saul, Solomon, Rehoboam)", ["Anointing, submission, sin & repentance of David (Ps 51)", "Saul's medium vs Solomon's wisdom vs Rehoboam's unwise policies"], ["Analyse David's repentance and compare decision-making of Saul, Solomon and Rehoboam"]),
      ],
    },
    {
      courseCode: "CRS-B",
      courseTitle: "Section B: Division of Kingdom to Return from Exile & Prophets",
      topics: [
        t("CRS-B-01", "1–3. Greed, Supremacy of God & Religious Reforms", ["Ahab and Gehazi", "Elijah on Mount Carmel", "Josiah's religious reforms (2 Kgs 22–23)"], ["Analyse consequences of greed and significance of Mount Carmel & Josiah's reforms"]),
        t("CRS-B-02", "4–6. Exile, Faith & Courage, Jonah", ["Fall of Jerusalem, Nehemiah & Ezra", "Daniel, Shadrach, Meshach, Abednego", "Jonah's message to Nineveh"], ["Compare Nehemiah and Ezra's responses", "Analyse faith in Daniel and Ninevites' repentance"]),
        t("CRS-B-03", "7–9. Social Justice, Holiness, Punishment & Hope", ["Amos (social justice) & Hosea (divine love)", "Calls of Isaiah, Ezekiel, Jeremiah", "Punishment and hope of restoration"], ["Identify social ills in Amos and compare prophetic calls"]),
      ],
    },
    {
      courseCode: "CRS-C",
      courseTitle: "Section C: The Four Gospels and Acts of the Apostles",
      topics: [
        t("CRS-C-01", "1–3. Birth, Baptism, Temptation & Discipleship", ["John the Baptist & birth/boyhood of Jesus", "Baptism & temptations", "Call and demands of discipleship"], ["Compare births of John and Jesus", "Examine significance of baptism, temptations and discipleship"]),
        t("CRS-C-02", "4–5. Miracles & Parables of Jesus", ["Nature, resuscitation, healing & exorcism miracles", "Parables of the kingdom, God's love, neighbourly love, wealth & prayer"], ["Classify miracles and interpret parables"]),
        t("CRS-C-03", "6–10. Sermon on the Mount to Triumphal Entry", ["Sermon on the Mount", "Mission of the 12 & 70", "Great Confession, Transfiguration, Triumphal Entry & Cleansing of Temple"], ["Analyse Beatitudes, missions, Peter's confession and Transfiguration"]),
        t("CRS-C-04", "11–15. Passion, Resurrection, Teachings & Love", ["Last Supper, trials (High Priest, Pilate, Herod), crucifixion, resurrection & ascension", "I AM sayings (Bread of Life, Light, Good Shepherd, True Vine)", "God's love & brotherly love"], ["Trace Passion/Resurrection accounts and interpret Jesus' symbols about Himself"]),
        t("CRS-C-05", "16–19. Early Church, Persecution & Mission to Gentiles", ["Communal living (Acts 2–6), Pentecost", "Arrest of Peter/John, martyrdom of Stephen, Saul/Paul's persecution", "Conversion of Saul & Cornelius, Council of Jerusalem"], ["Trace Pentecost, Early Church growth, and Council of Jerusalem decisions"]),
      ],
    },
    {
      courseCode: "CRS-D",
      courseTitle: "Section D: Themes from Selected Epistles",
      topics: [
        t("CRS-D-01", "1–5. Justification, Grace, New Life, Joint Heirs & Humility", ["Justification by faith, Law & Grace", "New life in Christ, joint heirs with Christ, humility"], ["Interpret justification by faith, law vs grace and requirements of humility"]),
        t("CRS-D-02", "6–10. Forgiveness, Spiritual Gifts, Giving, Civic Duty & Labour", ["Philemon & forgiveness", "Spiritual gifts vs talents", "Christian giving, civic responsibility, dignity of labour"], ["Analyse Paul's teaching on forgiveness, spiritual gifts, giving and civic duty"]),
        t("CRS-D-03", "11–16. Second Coming, Impartiality, Prayer, Community, Corruption & Morality", ["Signs & preparation for Second Coming", "Impartiality, effective prayer", "Christian living in community, corruption, sexual immorality"], ["Identify signs of Second Coming, requirements of prayer and ways to curb corruption"]),
      ],
    },
  ],

  Commerce: [
    {
      courseCode: "COM-1",
      courseTitle: "Section 1: Foundations, Trade & Aids-to-Trade",
      topics: [
        t("COM-01", "1. Commerce", ["Meaning and scope", "Characteristics", "Functions"], ["Differentiate between Commerce and other related subjects", "Describe characteristics and identify functions of Commerce"]),
        t("COM-02", "2. Occupation", ["Meaning and importance", "Types: industrial, commercial and services", "Factors determining choice of occupation"], ["State importance, compare types, and identify factors determining choice of occupation"]),
        t("COM-03", "3. Production", ["Factors, characteristics and rewards (land, labour, capital, entrepreneur)", "Division of Labour and Specialization", "Types: primary, secondary, tertiary"], ["Identify factors of production and rewards", "Distinguish Division of Labour vs Specialization and classify production"]),
        t("COM-04", "4. Trade (Home & Foreign)", ["Home Trade: Retail trade (types, functions, trends) & Wholesale trade (types, functions, middleman)", "Foreign Trade: balance of trade/payments, counter trade, export/import/entrepôt, barriers, Customs & Ports Authority"], ["Compare retailers/wholesalers and modern retailing", "Analyse foreign trade issues, documents, barriers and government agencies"]),
        t("COM-05", "5. Purchase and Sale of Goods", ["Procedure & documentation (enquiry, quotation, order, invoice, proforma, indent, bill of lading, certificate of origin)", "Terms of trade (discounts, C.O.D., C.I.F., F.O.B., E.O.E.)", "Terms of payments (cash vs credit)"], ["Examine trade documents and terms of trade", "Distinguish cash vs credit payments and types of credit"]),
        t("COM-06", "6. Aids-to-Trade", ["(a) Advertising", "(b) Banking", "(c) Communication", "(d) Insurance", "(e) Tourism", "(f) Transportation", "(g) Warehousing"], ["Analyse advertising media, bank types/services, communication process/barriers", "Apply insurance principles, evaluate tourism, transport modes and warehouse siting"]),
      ],
    },
    {
      courseCode: "COM-2",
      courseTitle: "Section 2: Business Units, Finance, Management & Environment",
      topics: [
        t("COM-07", "7. Business Units", ["Sole Proprietorship, Partnership, LLC, Public Corporations, Cooperatives", "Registration, mergers, choice, dissolution and liquidation"], ["Identify forms/features, registration, mergers and dissolution vs liquidation"]),
        t("COM-08", "8. Financing Business", ["Sources of finance", "Types of capital (authorized, issued, called-up, paid-up, working capital)", "Computation of capital, profits & turnover", "Bureau de change"], ["Discuss capital types and compute capital, profits and turnover"]),
        t("COM-09", "9. Trade Associations", ["Trade & manufacturers' associations", "Chambers of Commerce"], ["Discuss objectives and functions of trade associations and Chambers of Commerce"]),
        t("COM-10", "10. Money", ["Evolution", "Forms and qualities", "Functions"], ["Discuss origin, forms, qualities and functions of money"]),
        t("COM-11", "11. Stock Exchange", ["Importance, functions, securities (stocks, shares, bonds, debentures)", "Transactions/speculations & Second-Tier Securities Market (SSM)"], ["Identify securities, analyse transactions and appraise SSM regulations"]),
        t("COM-12", "12. Elements of Business Management", ["Functions (planning, organizing, staffing, etc.)", "Principles (span of control, unity of command, delegation)", "Organizational structures, functional areas & business resources"], ["Appraise management functions/principles and identify organizational structures"]),
        t("COM-13", "13. Elements of Marketing", ["Importance, marketing concept, marketing mix (4 Ps)", "Market segmentation, PR & customer service"], ["Assess marketing mix, segmentation and customer service"]),
        t("COM-14", "14. Legal Aspects of Business", ["Simple contract, Agency, Sale of Goods & Hire Purchase Acts, employment", "Patents, trademarks, copyrights", "Consumer protection (CPC, NAFDAC, NDLEA, SON)"], ["Analyse contract validity, intellectual property and regulatory agencies"]),
        t("COM-15", "15. Information and Communication Technology (ICT)", ["Computer types, functions, merits/demerits", "Internet, Intranet, LAN, e-mail", "E-commerce, e-banking, e-business"], ["Discuss computer applications, ICT terms and e-commerce/e-banking trends"]),
        t("COM-16", "16. Business Environment and Social Responsibility", ["Legal, political, economic, social, cultural, technological environments", "Safe products, philanthropy, pollution implications"], ["Discuss business environments, social responsibility and pollution"]),
      ],
    },
  ],

  Agriculture: [
    {
      courseCode: "AGR-A",
      courseTitle: "Section A: General Agriculture",
      topics: [
        t("AGR-A-01", "1–2. Meaning, Scope & Importance of Agriculture", ["Branches & types (subsistence vs commercial)", "Raw materials, employment, rural development"], ["Differentiate branches/types and relate agriculture to economic development"]),
        t("AGR-A-02", "3. Agricultural Ecology", ["Ecological zones of West Africa & products", "Biotic & abiotic factors"], ["Classify products by ecological zone and differentiate biotic/abiotic factors"]),
        t("AGR-A-03", "4. Agricultural Genetics", ["Mendel's laws, cell division, genetic crosses", "Crop & animal improvement (selection, breeding, AI)"], ["Apply Mendel's laws and compare crop/animal improvement methods"]),
        t("AGR-A-04", "5–7. Farm Inputs, History & Roles of Govt/NGOs", ["Planting materials, agrochemicals", "Research institutes (IITA, NCRI, CRIN, NIFOR), ADPs, OFN, Green Revolution", "Land Use Act, subsidies, NGOs"], ["Classify farm inputs and evaluate research institutes, ADPs and government policies"]),
      ],
    },
    {
      courseCode: "AGR-B",
      courseTitle: "Section B: Agronomy",
      topics: [
        t("AGR-B-01", "1–3. Soil Formation, Water, Conservation & Fertility", ["Rocks, weathering, soil profile, pH", "Soil water, erosion/leaching control, irrigation & drainage", "Macro/micro-nutrients, fertilizers, deficiency symptoms"], ["Analyse soil components/pH, water conservation and fertility maintenance"]),
        t("AGR-B-02", "4–8. Land Preparation, Plant Forms, Propagation & Cropping Systems", ["Tillage methods", "Monocot/dicot & storage organs", "Pollination, fertilization, sexual/vegetative propagation, nursery", "Cropping systems, planting patterns & plant density"], ["Compare tillage, propagation methods and compute plant density per hectare"]),
        t("AGR-B-03", "9–11. Crop Husbandry, Pastures & Floriculture", ["10 crop groups (cereals, legumes, tubers, vegetables, fruits, beverages, oils, latex, fibres, sugars)", "Pastures (hay, silage, range management) & ornamental plants"], ["Apply husbandry, processing and storage practices across crop groups"]),
        t("AGR-B-04", "12–15. Weeds, Diseases, Pests & Forest Management", ["Weed dispersal & control", "Fungal, bacterial, viral & nematode diseases", "Biting, boring & sucking insect pests; pesticides", "Silviculture & forest conservation (taungya, alley, afforestation)"], ["Identify weeds, diseases, pest life cycles and forest conservation methods"]),
      ],
    },
    {
      courseCode: "AGR-C",
      courseTitle: "Section C: Animal Production",
      topics: [
        t("AGR-C-01", "1–4. Farm Animals, Anatomy, Physiology & Reproduction", ["Breeds of cattle, sheep, goat, pigs, rabbits, poultry", "Husbandry terms, digestive (ruminant/non-ruminant) & reproductive systems", "Oestrus, gestation, lactation, poultry egg formation"], ["Compare ruminant/non-ruminant systems and trace animal reproduction"]),
        t("AGR-C-02", "5–7. Animal Nutrition, Management & Health", ["Feed nutrients, ration formulation, malnutrition", "Intensive/semi-intensive/extensive management", "Animal diseases & parasites (dipping, spraying, deworming)"], ["Formulate rations and apply disease/parasite prevention"]),
        t("AGR-C-03", "8–9. Fisheries, Wildlife & Bee-keeping (Apiculture)", ["Fish culture systems (extensive, semi-intensive, intensive ponds), harvesting & preservation", "Wildlife management & game reserves", "Apiculture methods & safety"], ["Differentiate fish farming systems, wildlife regulations and bee-keeping"]),
      ],
    },
    {
      courseCode: "AGR-D",
      courseTitle: "Section D & E: Agricultural Economics, Extension & Technology",
      topics: [
        t("AGR-D-01", "1–3. Production Factors, Economic Principles & Labour", ["Land ownership, labour, capital, management", "Demand/supply, production function, diminishing returns", "Labour management & laws"], ["Relate input/output and compute demand/supply elasticities"]),
        t("AGR-D-02", "4–6. Farm Management, Marketing & Extension", ["Farm records, profit/loss, depreciation, agricultural insurance & finance", "Marketing channels & problems", "Extension methods & agencies"], ["Determine gross/net margins, marketing channels and extension methods"]),
        t("AGR-E-01", "1–8. Agricultural Technology (Section E)", ["Farm surveying & farmstead planning", "Simple tools, machinery & mechanization", "Processing & storage, biotechnology, ICT & agricultural research/statistics"], ["Classify surveying/machinery, storage methods, biotechnology and ICT in agriculture"]),
      ],
    },
  ],

  Geography: [
    {
      courseCode: "GEO-I",
      courseTitle: "Section I: Practical Geography",
      topics: [
        t("GEO-I-01", "A–C. Maps, Scale & Topographical Map Interpretation", ["Types of maps, scales, distance/area measurement, gradients, bearings", "Cross profiles, intervisibility, physical & human features"], ["Convert scales, calculate gradients/bearings and draw cross profiles"]),
        t("GEO-I-02", "D–F. Statistical Data, Elementary Surveying & GIS", ["Statistical maps/diagrams", "Chain and prismatic compass surveying", "GIS components, remote sensing, applications & challenges in Nigeria"], ["Interpret statistical diagrams, compare survey methods and explain GIS uses"]),
      ],
    },
    {
      courseCode: "GEO-II",
      courseTitle: "Section II: Physical Geography",
      topics: [
        t("GEO-II-01", "A–C. Earth as a Planet, Earth's Crust, Volcanism & Earthquakes", ["Solar system, rotation/revolution, latitudes/distances, longitudes/time", "Internal/external structure, rocks, tectonic forces, major landforms", "Volcanism & earthquakes"], ["Calculate distance/time from lat/long and analyse rocks, landforms & volcanism"]),
        t("GEO-II-02", "D–E. Denudation Processes & Water Bodies", ["Weathering, erosion, mass movement, deposition", "Oceans, ocean currents, lakes, river landforms"], ["Identify denudation landforms, ocean currents and river stages"]),
        t("GEO-II-03", "F–H. Weather, Climate, Vegetation & Soils", ["Elements/factors of climate, Greek & Koppen classifications, climate change", "Plant communities, vegetation types", "Soil formation, profiles & tropical soil types"], ["Compare Koppen/Greek classifications, explain climate change and classify vegetation/soils"]),
        t("GEO-II-04", "I–L. Environmental Resources, Interaction, Hazards & Conservation", ["Renewable/non-renewable resources, land ecosystem", "Natural & man-induced hazards (erosion, deforestation, desertification, flooding)", "Environmental conservation"], ["Analyse ecosystem balance, hazard control and conservation methods"]),
      ],
    },
    {
      courseCode: "GEO-III",
      courseTitle: "Section III: Human Geography",
      topics: [
        t("GEO-III-01", "A–B. Population & Settlement", ["World population distribution, birth/death rates, migration", "Rural & urban settlements (dispersed, nucleated, linear), urban problems"], ["Analyse population growth/migration and classify settlement patterns"]),
        t("GEO-III-02", "C. Selected Economic Activities", ["Primary, secondary, tertiary, quaternary activities", "Agriculture, manufacturing industries, transport & communication, world trade, tourism"], ["Compare industrial location factors, transport modes, world trade and tourism"]),
      ],
    },
    {
      courseCode: "GEO-IV",
      courseTitle: "Section IV: Regional Geography (Nigeria & ECOWAS)",
      topics: [
        t("GEO-IV-01", "A. Broad Outline of Nigeria", ["Location, states, boundaries, physical setting (relief, climate, drainage, vegetation)", "Population & natural resources"], ["Describe Nigeria's physical setting, population distribution and resources"]),
        t("GEO-IV-02", "B–C. Economic Geography of Nigeria & ECOWAS", ["Nigerian agriculture, manufacturing, transport, trade, tourism", "ECOWAS: objectives, member states, prospects & problems"], ["Compare Nigerian farming/transport systems and evaluate ECOWAS"]),
      ],
    },
  ],
};
