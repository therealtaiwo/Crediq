import { useState, useEffect, useRef, useCallback, useMemo, Fragment, lazy, Suspense } from "react";
import { flushSync } from "react-dom";
import { AnimatedNumber } from "./components/MotionPrimitives";
import { OfflineBanner as OfflineStatusPill, runWithThemeCircleReveal } from "./components/UiStatesAndMotion";
import QCelebrationModal from "./components/QCelebrationModal";
import { motion, AnimatePresence } from "framer-motion";
import {
  Home, Play, Target, BarChart2, Shuffle, Flame, Sun, Moon, LogOut,
  ChevronLeft, ChevronDown, CheckCircle, AlertCircle, Zap, WifiOff, X, AlertTriangle,
  Eye, EyeOff, MessageCircle, Flag, Award, Users, Calendar, User,
  TrendingUp, Clock, Star, ChevronRight, Shield, BookOpen, Lock,
  RefreshCw, Copy, Bell, Brain, Sparkles, GraduationCap, Sigma, Search,
  Atom, FlaskConical, Leaf, Calculator
} from "lucide-react";
// Legacy Firebase symbols are disconnected from the active student bundle
// to eliminate ~450KB of unused SDK code while preserving legacy screens intact.
const auth = { currentUser: null };
const db = null;

// Capture tracked referral links before the auth screen reads cq_ref.
// AuthNewScreen consumes this value from localStorage after signup/email verification.
if (typeof window !== "undefined") {
  try {
    const incomingRef = new URLSearchParams(window.location.search || "").get("ref");
    if (incomingRef && incomingRef.trim()) {
      const cleanRef = incomingRef.trim().toUpperCase();
      window.localStorage.setItem("cq_ref", cleanRef);
      window.sessionStorage?.setItem("cq_ref", cleanRef);
    }
  } catch {}
}

const track = (event, props = {}) => {
  try {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search || "");
    const utm = {};
    ["utm_source", "utm_medium", "utm_campaign", "ref", "from_notif"].forEach((k) => {
      const v = params.get(k) || window.sessionStorage?.getItem(`cq_${k}`);
      if (v) {
        utm[k] = v;
        try { window.sessionStorage?.setItem(`cq_${k}`, v); } catch {}
      }
    });
    const payload = { event, ...utm, ...props, ts: new Date().toISOString() };
    window.__crediqFunnel = window.__crediqFunnel || [];
    window.__crediqFunnel.push(payload);
    if (typeof window.reportAppEvent === "function") {
      window.reportAppEvent({ feature: "discovery_funnel", event, metadata: payload });
    }
  } catch {}
};
const trackLearningOutcome = (event, props = {}) => {
  track(event, props);
  try {
    if (typeof window === "undefined") return;
    if (event === "practice_completed" || event === "lesson_completed") {
      const uid = props.uid || localStorage.getItem("cq_current_uid") || "anon";
      const key = `cq_first_learning_done_${uid}`;
      if (!localStorage.getItem(key)) {
        localStorage.setItem(key, new Date().toISOString());
        track("first_meaningful_learning_action", { trigger: event, ...props });
        // Contextually prompt for notifications AFTER first completed lesson/practice (after install prompt)
        setTimeout(() => {
          const cachedUser = UserCache.get();
          if (cachedUser?.onboarded) requestNotifPermission(cachedUser);
        }, 1800);
      }
    }
  } catch {}
};
const doc = () => ({});
const collection = () => ({});
const query = () => ({});
const where = () => ({});
const limit = () => ({});
const orderBy = () => ({});
const serverTimestamp = () => new Date().toISOString();
const increment = (n = 1) => n;
const arrayUnion = (...args) => args;
const getDoc = async () => ({ exists: () => false, data: () => ({}) });
const getDocs = async () => ({ empty: true, docs: [] });
const setDoc = async () => {};
const updateDoc = async () => {};
const addDoc = async () => ({ id: null });
import supabase from "./config/supabase";
import { reportAppEvent } from "./services/monitoring";
import {
  EXAM_CONFIG,
  getExamConfig,
  getExamTargetDate,
  getDaysUntilExam,
  isWithinExamWindow,
  computePremiumExpiryIso,
  calcJambProjectedScore,
} from "./config/examConfig";
import {
  fetchQuestionsFromSupabase,
  submitQuestionIssueToSupabase,
  loadLearnerFullState,
  createLearnerProfileInSupabase,
  saveLearnerOnboardingAndPaths,
  updateLearnerProfileFields,
  saveCompletedSessionToSupabase,
  upsertSubjectMasteryInSupabase,
  filterHistoryForTrack,
  getStoredActiveTrack,
  setStoredActiveTrack,
  getCachedQuestionAiExplanation,
  setCachedQuestionAiExplanation,
  getCachedTopicNotes,
  setCachedTopicNotes,
  getAiTutorRemainingFromSupabase,
  incrementAiTutorUsageInSupabase,
  getReferralStatsFromSupabase,
} from "./services/supabaseBridge";
import {
  enableStudyNotifications,
  isPushSupported,
  readNotificationPrefs,
  formatWatHour,
} from "./services/pushNotifications";
import "./styles/designSystem.css";
import {
  NavHomeIcon,
  NavStudyIcon,
  NavTestsIcon,
  NavProgressIcon,
  NavProfileIcon,
  QMascotImage,
  GoldStarIcon,
  BrandSparkIcon,
  BrandBulbIcon,
  BrandSpeakerIcon,
  BrandClockIcon,
  BrandStreakFlameIcon,
  BrandTargetIcon,
  BrandScholarAvatar,
} from "./components/CrediQIcons";
import HomeScreen from "./components/HomeScreen";
import OnboardingFlowScreen, { WelcomeScreen } from "./components/OnboardingFlowScreen";
import ContentRenderer, { InlineContent } from "./components/ContentRenderer";
import { normalizeLearningText, renderLatexSafe } from "./services/contentParser";
const loadStudyScreen = () => import("./components/StudyScreen");
const loadTestsScreen = () => import("./components/TestsScreen");
const loadProgressScreen = () => import("./components/ProgressScreen");
const loadProfileNewScreen = () => import("./components/ProfileNewScreen");

const StudyScreen = lazy(loadStudyScreen);
const TestsScreen = lazy(loadTestsScreen);
const ProgressScreen = lazy(loadProgressScreen);
const ProfileNewScreen = lazy(loadProfileNewScreen);

// Seamless background prefetch after first paint so tab switches feel instant
if (typeof window !== "undefined") {
  const prefetchTabs = () => {
    loadTestsScreen();
    loadStudyScreen();
    loadProgressScreen();
    loadProfileNewScreen();
  };
  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(prefetchTabs, { timeout: 2500 });
  } else {
    setTimeout(prefetchTabs, 1200);
  }
}
import AuthNewScreen from "./components/AuthNewScreen";

// ─── NOTIFICATIONS ────────────────────────────────────────────────────────────
function scheduleNotif(title,body,delayMs){
  if(!("Notification" in window)||Notification.permission!=="granted")return;
  setTimeout(()=>{
    try{new Notification(title,{body,icon:"/icons/icon-192.png",badge:"/icons/icon-192.png"});}catch(e){}
  },Math.max(0,delayMs));
}

function setupNotifications(user){
  if(!("Notification" in window)||Notification.permission!=="granted")return;
  const now=new Date();

  // 8am — daily mission ready
  const next8am=new Date(now);next8am.setHours(8,0,0,0);
  if(next8am<=now)next8am.setDate(next8am.getDate()+1);
  scheduleNotif("Your study plan is ready","Open CrediQ and complete today's next move.",next8am-now);

  // 8pm — evening nudge
  const next8pm=new Date(now);next8pm.setHours(20,0,0,0);
  if(next8pm<=now)next8pm.setDate(next8pm.getDate()+1);
  scheduleNotif("You still have time today","Complete one focused session on CrediQ before midnight.",next8pm-now);

  // 3-day inactivity check — fires 2s after app opens
  const lastActive=user?.lastActiveDate;
  if(lastActive){
    const daysSince=Math.floor((now-new Date(lastActive))/(1000*60*60*24));
    if(daysSince>=3){
      const weakTopic=user?.weakTopics?.[0]||"your next topic";
      scheduleNotif(`${weakTopic} is ready for review`,`You haven't practised in ${daysSince} days. Let's pick up right where you left off.`,2000);
    }
  }
}

async function requestNotifPermission(user){
  if(!("Notification" in window))return;
  if(Notification.permission==="granted"){setupNotifications(user);return;}
  if(Notification.permission==="denied")return;
  // Contextual safeguard: avoid prompting immediately on first launch before onboarding/activity
  if(!user?.onboarded)return;
  track("notification_permission_prompted",{uid:user?.uid});
  const perm=await Notification.requestPermission();
  track("notification_permission_result",{uid:user?.uid,result:perm});
  if(perm==="granted")setupNotifications(user);
}

// ─── THEMES ──────────────────────────────────────────────────────────────────
const DARK = { bg:"#071A19",bg2:"#0B2423",surface:"#0E2B2A",surface2:"#123533",gold:"#FAB008",gold2:"#D4AE5A",text:"#FFFCF3",muted:"#9AB3AB",textSecondary:"rgba(255,252,243,0.76)",textTertiary:"rgba(255,252,243,0.46)",border:"rgba(255,252,243,0.11)",danger:"#E05246",success:"#27A678",warn:"#f97316",navBg:"#092120",navBorder:"rgba(255,252,243,0.1)" };
const LIGHT = { bg:"#FFFCF3",bg2:"#F7F4EA",surface:"#FFFFFF",surface2:"#F4F6F3",gold:"#FAB008",gold2:"#E5A000",text:"#0B4644",muted:"#56645E",textSecondary:"rgba(11,70,68,0.72)",textTertiary:"rgba(11,70,68,0.45)",border:"#E4E8E3",danger:"#C0392B",success:"#16684A",warn:"#ea580c",navBg:"#FFFFFF",navBorder:"#E4E8E3" };

// ─── CONSTANTS ────────────────────────────────────────────────────────────────
const FREE_DAILY_LIMIT = 50;
const EXAM_TIMES = { full:60,quick:25,drill:15,topic:15 };
const AMBASSADOR_COMMISSION = 500; // ₦500 credited to ambassador per premium referral
const WHATSAPP_LINK = "https://wa.me/2348028278538?text=Hi%20CrediQ%20support%2C%20I%20need%20help%20with%20";
const WA_COMMUNITY = "https://chat.whatsapp.com/EpM8Ia2CVkH3EHlFko62IE?s=cl&p=a&mlu=0&ilr=0";
const WA_CHANNEL   = "https://whatsapp.com/channel/0029Vb8D9V15K3zSnlJJrj1o";
const SPLASH_MESSAGES = ["Preparing your study room…","Loading past papers & lessons…","Mapping your subject focus…","Setting up Q for your session…","Almost ready…"];

const SUBJECT_META = {
  "Physics":             { icon:"PHY", color:"#6BAA8A" },
  "Chemistry":           { icon:"CHM", color:"#B8973E" },
  "Biology":             { icon:"BIO", color:"#4ade80" },
  "Mathematics":         { icon:"MAT", color:"#60a5fa" },
  "Economics":           { icon:"ECO", color:"#f97316" },
  "Government":          { icon:"GOV", color:"#a78bfa" },
  "Accounting":          { icon:"ACC", color:"#34d399" },
  "Business Studies":    { icon:"BST", color:"#fb923c" },
  "CRS":                 { icon:"CRS", color:"#f472b6" },
  "Geography":           { icon:"GEO", color:"#38bdf8" },
  "Agricultural Science":{ icon:"AGS", color:"#86efac" },
  "Literature in English":{ icon:"LIT", color:"#fbbf24" },
  // ── Languages & Arts ──────────────────────────────────
  "History":                 { icon:"HIS", color:"#ef4444" },
  "French":                  { icon:"FRN", color:"#3b82f6" },
  "Islamic Religious Studies":{ icon:"IRS", color:"#10b981" },
  "Music":                   { icon:"MUS", color:"#8b5cf6" },
  "Visual Arts":             { icon:"VAR", color:"#f59e0b" },
  "Yoruba":                  { icon:"YOR", color:"#ec4899" },
  "Igbo":                    { icon:"IGB", color:"#06b6d4" },
};

// ─── USER CACHE — instant loading (0ms for returning users) ──────────────────
const USER_CACHE_KEY="cq_user_v1";
const UserCache={
  get(){try{const r=localStorage.getItem(USER_CACHE_KEY);return r?JSON.parse(r):null;}catch{return null;}},
  set(d){try{localStorage.setItem(USER_CACHE_KEY,JSON.stringify(d));}catch{}},
  clear(){try{localStorage.removeItem(USER_CACHE_KEY);}catch{}}
};

// ─── HISTORY CACHE — last-known-good fallback so a failed sessions query ──────
// never renders as "brand new user" (this is what broke for Sayrah: the query
// threw on a missing Firestore index, and with no fallback, history stayed
// empty and the whole dashboard looked wiped even though nothing was lost).
const HISTORY_CACHE_KEY="cq_history_v1";
const HistoryCache={
  get(uid){try{const r=localStorage.getItem(HISTORY_CACHE_KEY+"_"+uid);return r?JSON.parse(r):null;}catch{return null;}},
  set(uid,sessions){try{localStorage.setItem(HISTORY_CACHE_KEY+"_"+uid,JSON.stringify(sessions));}catch{}}
};

// ─── JUPEB 001-004 SYLLABUS (official course units + keyword matchers) ────────
const JUPEB_COURSES={
  "Physics":[
    {code:"PHY 001",name:"Mechanics & Properties of Matter",desc:"Mechanics · Elasticity · Fluid Mechanics · SHM",keywords:["newton's law","newton law of motion","free body diagram","newton first law","newton second law","newton third law","linear momentum","conservation of momentum","impulse","elastic collision","inelastic collision","projectile motion","circular motion","centripetal","centrifugal","simple harmonic motion","hooke's law","young's modulus","bulk modulus","shear modulus","stress and strain","elastic limit","archimedes principle","bernoulli","stoke's law","terminal velocity","surface tension","capillarity","fluid mechanics","upthrust","buoyancy","viscosity","pressure in fluid","pascal","atmospheric pressure","gravitational field","escape velocity","kepler","satellite","work energy theorem","conservation of energy","power in physics","mechanical energy"]},
    {code:"PHY 002",name:"Heat, Waves & Optics",desc:"Temperature · Heat Transfer · Gas Laws · Thermodynamics",keywords:["temperature","heat","thermal","conduction","convection","radiation","gas law","thermodynamics","calorimetry","specific heat","latent heat","expansion","thermometer","boyle","charles","pressure law","ideal gas","vapour","humidity","evaporation","entropy","absolute temperature","kelvin"]},
    {code:"PHY 003",name:"Electricity & Magnetism",desc:"Light · Reflection · Refraction · Lenses · EM Spectrum",keywords:["light","optics","reflection","refraction","lens","mirror","prism","dispersion","diffraction","interference","polarisation","polarization","total internal reflection","snell","electromagnetic","spectrum","colour","color","eye","microscope","telescope","camera","photoelectric","laser","fibre","fiber","wave optics","young","optical"]},
    {code:"PHY 004",name:"Modern Physics",desc:"Circuits · Magnetism · Nuclear · Electronics",keywords:["electric","magnet","circuit","current","resistance","capacitor","induction","electron","radioactiv","nuclear","semiconductor","transistor","alternating","transformer","quantum","atomic","x-ray","solid state","digital","cathode","ohm","coulomb","potential","charge","field","motor","generator","faraday","lenz","diode","rectifier","modern physics"]},
  ],
  "Chemistry":[
    {code:"CHM 001",name:"General & Physical Chemistry",desc:"Atomic Structure · Bonding · Gas Laws · Stoichiometry",keywords:["atomic structure","chemical bond","ionic bond","electronic configuration","gas law","solution","concentration","stoichiometry","empirical formula","kinetic theory","intermolecular","hybridis","molecular geometry","precipitation","solubility","mole","isotope","relative","chemical formula","chemical equation","ionic equation","balanced equation","dalton","bohr","avogadro","measurement","allotropy","phase","thermochem","colligative"]},
    {code:"CHM 002",name:"Physical & Analytical Chemistry",desc:"Electrochemistry · Kinetics · Thermodynamics · Radioactivity",keywords:["electrochemistry","electrolysis","chemical kinetics","radioactivity","nuclear chem","thermodynamics","acid-base","buffer","catalysis","reaction mechanism","electronic effect","redox","rate","ph","activation energy","enthalpy","entropy","gibbs","electrode","cell potential","faraday","half-cell","corrosion","oxidation","reduction","order of reaction","analytical"]},
    {code:"CHM 003",name:"Inorganic Chemistry",desc:"Periodic Table · Groups · Transition Metals · Industrial",keywords:["periodic table","periodic trend","group 1","group 2","group 13","group 16","halogen","transition metal","coordination","nitrogen chemistry","oxides of nitrogen","industrial chem","inorganic","period 3","complex","ligand","alkali metal","alkaline earth","noble gas","chlorine","sulphur","phosphorus","iron","copper","zinc","chromium","extraction","metallurgy","water chem"]},
    {code:"CHM 004",name:"Organic Chemistry",desc:"Hydrocarbons · Functional Groups · Reactions · Polymers",keywords:["organic","hydrocarbon","alkene","alkane","alkyne","amine","amino acid","isomerism","polymer","carbohydrate","protein","biochem","biotechnology","iupac","nomenclature","aromatic","benzene","functional group","alcohol","aldehyde","ketone","carboxylic","ester","amide","addition","substitution","elimination","condensation","saponification","grignard","nucleophile"]},
  ],
  "Biology":[
    {code:"BIO 001",name:"Cell Biology & Genetics",desc:"Cell Biology · Genetics · Evolution · Ecology · Classification",keywords:["cell biology","cell division","cell organelle","cell metabolism","cell respiration","cell transport","genetics","evolution","ecology","classification","taxonomy","molecular biology","cytology","microscopy","immunology","homeostasis","dna","heredity","mendel","mitosis","meiosis","chromosome","mutation","natural selection","food chain","food web","ecosystem","habitat","niche","population","community","biosphere","biochem"]},
    {code:"BIO 002",name:"Basic Botany",desc:"Plant Morphology · Physiology · Photosynthesis · Reproduction",keywords:["plant biology","plant physiology","plant anatomy","plant classification","plant kingdom","plant morphology","plant reproduction","plant tissue","photosynthesis","botany","transport in plant","conservation","carbon cycle","transpiration","economic botany","xylem","phloem","root","stem","leaf","flower","seed","fruit","germination","tropism","auxin","stomata","chloroplast"]},
    {code:"BIO 003",name:"Microbiology & Disease",desc:"Bacteria · Viruses · Fungi · Immunity · Disease",keywords:["microbiology","virology","fungi","parasitology","disease","bacteria","virus","immunity","antibiotic","pathogen","microorganism","biotechnology","fermentation","infection","vaccine","antibody","antigen","malaria","typhoid","cholera","tuberculosis","hiv","aids","protozoa","plasmid","culture","agar","epidemiology"]},
    {code:"BIO 004",name:"Zoology & Human Physiology",desc:"Animal Taxonomy · Tissues · Physiology · Reproduction",keywords:["zoology","animal kingdom","animal tissue","anatomy","embryology","entomology","insect","circulatory","excretion","excretory","reproduction","reproductive","respiration","sensory","skeletal","neurophysiology","endocrinology","human biology","nutrition","physiology","osmosis","digestion","vertebrate","invertebrate","mammal","heart","lung","kidney","liver","muscle","blood","nervous system","hormone","reflex"]},
  ],
  "Mathematics":[
    {code:"MAT 001",name:"Advanced Pure Mathematics",desc:"Algebra · Sets · Complex Numbers · Trigonometry · Coordinate Geometry",keywords:["real numbers","integers","rational","irrational","mathematical induction","arithmetic progression","geometric progression","binary operations","set theory","subset","union","intersection","complement","venn diagram","mapping","domain","range","inverse function","composite function","quadratic","discriminant","polynomial","factor theorem","remainder theorem","partial fraction","binomial theorem","pascal triangle","logarithm","indices","matrices","determinant","inequality","absolute value","complex number","argand","de moivre","trigonometry","circular measure","radian","arc length","sector","trigonometric function","trig identities","coordinate geometry","straight line","gradient","midpoint","circle","parabola","ellipse","hyperbola","conic"]},
    {code:"MAT 002",name:"Calculus",desc:"Differentiation · Integration · Differential Equations · Exponential",keywords:["calculus","differentiation","first principle","chain rule","product rule","quotient rule","implicit differentiation","parametric","higher order derivative","tangent and normal","maximum","minimum","rate of change","curve sketching","maclaurin","taylor series","exponential function","logarithmic function","integration","standard integral","definite integral","substitution method","integration by parts","trapezoidal rule","simpson rule","area under curve","volume of revolution","differential equation","homogeneous equation","exponential growth","exponential decay","limit","continuity","derivative"]},
    {code:"MAT 003",name:"Applied Mathematics",desc:"Vectors · Kinematics · Newtonian Mechanics · Statics · Moment of Inertia",keywords:["vector algebra","dot product","cross product","scalar product","vector product","position vector","unit vector","vector equation of line","vector equation of plane","three dimensional vector","rectangular unit vector","i j k","linear dependence of vectors","collinearity","perpendicularity of vectors","velocity-time graph","displacement-time graph","rectilinear motion","uniform acceleration","motion under gravity","relative velocity","relative path","connected particles","atwood machine","inclined plane","moment of inertia","radius of gyration","parallel axis theorem","perpendicular axis theorem","kinetic energy of rotation","parallel forces","couple","moment of force","smooth body","centre of gravity","rigid body","forces equilibrium in mathematics","statics in mathematics","applied mathematics"]},
    {code:"MAT 004",name:"Statistics",desc:"Data · Probability · Random Variables · Normal Distribution · Regression",keywords:["statistics","population","sample","random variable","histogram","bar chart","pie chart","ogive","frequency polygon","mean","median","mode","central tendency","mean deviation","standard deviation","variance","skewness","kurtosis","permutation","combination","probability","probability density function","probability distribution","discrete random variable","expectation","bernoulli","binomial distribution","geometric distribution","poisson distribution","normal distribution","standard normal table","hypothesis test","significance test","chi-square test","goodness of fit","contingency table","t-distribution","student t","regression","correlation","simple linear regression","sampling technique","finite sampling","infinite sampling"]},
  ],
  "Economics":[
    {code:"ECN 001",name:"Principles of Economics I",desc:"Demand · Supply · Market Structures · Consumer Theory",keywords:["demand","supply","microeconomics","market structure","consumer theory","elasticity","monopoly","perfect competition","factor market","production theory","market equilibrium","market failure","price","firm","oligopoly","cost","revenue","utility","indifference","budget","externality","public good","allocative","producer","consumer","surplus","isoquant","isocost","profit maximization","price discrimination"]},
    {code:"ECN 002",name:"Principles of Economics II",desc:"National Income · Money · Inflation · Fiscal Policy",keywords:["macroeconomics","national income","money","banking","inflation","unemployment","fiscal policy","monetary policy","aggregate","business cycle","multiplier","keynesian","gdp","gnp","circular flow","consumption","investment","saving","tax","government spending","deflation","money supply","money demand","money creation","recession","boom"]},
    {code:"ECN 003",name:"Applied Economics I",desc:"Development · Growth · Labour · Nigerian Economy",keywords:["development economics","economic development","economic growth","labour economics","population","west african","nigerian","agricultural economics","factor income","migration","income distribution","poverty","underdevelopment","production sector","public finance","public corporation","economic history","opportunity cost","production possibility","nigeria economy","economic planning"]},
    {code:"ECN 004",name:"Applied Economics II",desc:"International Trade · Balance of Payments · Exchange Rates",keywords:["international","balance of payments","exchange rate","globalisation","globalization","international trade","trade theory","integration","international finance","comparative advantage","trade policy","foreign","import","export","ecowas","wto","imf","world bank","tariff","quota","terms of trade","current account","capital account"]},
  ],
  "Government":[
    {code:"GOV 001",name:"Political Concepts & Theory",desc:"Democracy · Sovereignty · Federalism · Rights",keywords:["political concept","democracy","sovereignty","constitutionalism","political ideology","political theory","forms of government","types of government","power and authority","rule of law","separation of power","federalism","confederation","political culture","political socialisation","pressure group","political party","franchise","voting","electoral","citizenship","rights","freedom"]},
    {code:"GOV 002",name:"Nigerian Government & Politics",desc:"Nigerian Constitution · History · Institutions",keywords:["nigerian","nigeria","colonial administration","colonial history","nigerian constitution","nigerian government","nigerian political","nigerian military","nigerian nationalism","nigerian foreign","electoral commission","local government","military rule","nationalism","biafra","civil war","second republic","fourth republic","inec","npc","ncnc","ag","colonial policies"]},
    {code:"GOV 003",name:"Comparative Government",desc:"Legislature · Executive · Judiciary · Electoral Systems",keywords:["legislature","executive","government institution","government system","electoral system","political participation","public administration","comparative","the state","features of a state","nation and state","systems of government","parliament","presidential","cabinet","prime minister","president","judiciary","court","constitution comparative"]},
    {code:"GOV 004",name:"International Relations & Africa",desc:"African Politics · International Organisations · Foreign Policy",keywords:["international relation","international organisation","foreign policy","pan-africanism","african government","african history","apartheid","african politics","post-colonial africa","pre-colonial africa","regional organization","west african history","world history","democracy in africa","african union","ecowas","un","nato","commonwealth","cold war","non-aligned","diplomacy"]},
  ],
  "Accounting":[
    {code:"ACC 001",name:"Financial Accounting Principles",desc:"Bookkeeping · Double Entry · Trial Balance · Final Accounts",keywords:["bookkeeping","double entry","trial balance","books of account","accounting concepts","accounting standards","financial statements","bank reconciliation","petty cash","cash book","error correction","bad debts","depreciation","asset disposal","asset classification","trading account","control accounts","debtors control","incomplete records","accrual","ledger","journal","purchases","sales","financial reporting"]},
    {code:"ACC 002",name:"Company & Business Accounting",desc:"Partnership · Company Accounts · Share Capital",keywords:["partnership","share capital","company","debentures","reserves","non-profit","financial ratios","ias standard","manufacturing account","inventory","ifrs","corporate governance","company law","goodwill","admission","retirement","dissolution","revaluation","amalgamation","merger","holding company","subsidiary","consolidated","stewardship","audit","company type"]},
    {code:"ACC 003",name:"Management Accounting",desc:"Costing · Budgeting · Standard Costing · Break-Even",keywords:["management accounting","cost accounting","costing","budgeting","standard costing","variance","decision","marginal costing","break-even","overhead","labour costing","materials","process costing","production budget","cost behaviour","cost classification","cost separation","overhead absorption","overhead apportionment","investment appraisal","cash budget","cash flow","contribution"]},
    {code:"ACC 004",name:"Taxation & Auditing",desc:"Nigerian Tax System · Auditing · Forensic Accounting",keywords:["taxation","tax","audit","forensic","government audit","professional ethics","engagement letter","types of audit","internal audit","internal control","company audit","nigerian tax","personal income tax","companies income tax","education tax","tax administration","tax computation","types of tax","paye","vat","withholding"]},
  ],
  "Business Studies":[
    {code:"BUS 001",name:"Business & Its Environment",desc:"Business Types · Ownership · Corporate Structure",keywords:["business environment","business organisation","business ownership","business structure","business classification","business registration","company type","partnership deed","sole proprietorship","franchise","business purpose","business sector","stakeholder","corporate culture","organizational","csr","sustainability","mission","vision","swot","business ethics","cooperative"]},
    {code:"BUS 002",name:"Finance & Accounting",desc:"Marketing Mix · Sales · Distribution · Communication",keywords:["marketing","market segmentation","marketing mix","marketing research","marketing strategy","product strategy","distribution","sales","communication","business communication","competitive","international business","trade finance","branding","pricing","promotion","advertising","public relations","channels","retail","wholesale","e-commerce"]},
    {code:"BUS 003",name:"Management I",desc:"Management Functions · Leadership · Motivation · HRM",keywords:["management","leadership","motivation","human resource","delegation","organisational design","planning","management functions","management level","management principle","management role","management skill","management theory","teamwork","motivation theory","theory x","health and safety","employment rights","productivity","strategic","recruitment","selection","training","appraisal","dismissal"]},
    {code:"BUS 004",name:"Management II",desc:"Sources of Finance · Financial Analysis · Budgeting",keywords:["business finance","sources of finance","financial management","financial institutions","financial markets","financial statements","financial ratios","financial analysis","cash flow","working capital","capital market","investment appraisal","break-even","budgeting","depreciation","inventory","balance sheet","trial balance","double entry","drawings","fixed asset","economic order"]},
  ],
  "CRS":[
    {code:"CRS 001",name:"Old Testament",desc:"Creation · Patriarchs · Kings · Prophets · Exile",keywords:["old testament","creation","genesis","exodus","patriarchs","moses","israelite","kings","prophets","exile","babylonian captivity","post-exilic","samuel","solomon","david","divided kingdom","joshua","judges","psalms","proverbs","isaiah","jeremiah","ezekiel","amos","hosea","covenant","tabernacle","ten commandments","african traditional religion"]},
    {code:"CRS 002",name:"New Testament",desc:"Life of Jesus · Early Church · Letters of Paul",keywords:["new testament","acts of apostles","gospel","jesus","miracles","transfiguration","death and resurrection","ministry","teachings","sermon on the mount","paul","epistles","romans","corinthians","galatians","ephesians","early church","pentecost","apostles","resurrection","crucifixion","baptism","eucharist","synoptic"]},
    {code:"CRS 003",name:"Christianity in Africa & Nigeria",desc:"Church History · Missions · Christianity in West Africa",keywords:["christianity in africa","christianity in nigeria","christianity in west africa","african christianity","african independent churches","church history","christian missions","history of christianity","niger mission","anglican church","baptist church","methodist church","pentecostalism","missiology","colonialism church","missionary","education missions","medical missions"]},
    {code:"CRS 004",name:"Christian Ethics & Theology",desc:"Ethics · Family · Society · World Religions",keywords:["christian ethics","ethics","religious ethics","social ethics","christian education","family studies","inter-religious dialogue","world religions","contemporary issues","conflict resolution","human values","religion and society","biblical analysis","biblical criticism","biblical genres","biblical inspiration","biblical literature","stewardship","justice","peace","love","sin","grace","salvation"]},
  ],
  "Geography":[
    {code:"GEO 001",name:"Physical Geography",desc:"Landforms · Atmosphere · Climate · Rivers · Coasts",keywords:["physical geography","geomorphology","atmosphere","climatology","climate","weather","hydrology","rivers","river processes","drainage patterns","coastal processes","glaciation","karst","plate tectonics","volcanoes","rock types","seismology","earth movements","mass movement","weathering","erosion","fluvial","precipitation","atmospheric temperature","climatic regions","soils","wind","desert","tropical"]},
    {code:"GEO 002",name:"Human Geography",desc:"Population · Settlement · Agriculture · Industry",keywords:["human geography","population","settlement geography","urbanisation","urbanization","urban problems","agriculture","agricultural geography","economic activities","economic sectors","economic geography","industrial location","transport","transport geography","regional development","tourism","cultural geography","natural resources","energy resources","mining","industry","manufacturing"]},
    {code:"GEO 003",name:"Regional Geography",desc:"West Africa · Africa · Nigeria · International Trade",keywords:["regional geography","west africa","west african","african geography","african resources","african rivers","nigerian geography","nigerian economy","north american","regional organization","international trade","trade routes","geographic theories","political geography","global","world geography","nigeria","river niger","river benue","guinea","sahel","savanna","rainforest","sahara"]},
    {code:"GEO 004",name:"Maps, Statistics & Remote Sensing",desc:"Map Reading · Cartography · GIS · Meteorology",keywords:["map reading","cartography","map scale","map types","statistical diagrams","remote sensing","gis","aerial photo","geographic coordinates","astronomy","solar system","time zones","meteorology","meteorological instruments","weather maps","contour","grid reference","bearing","cross section","relief","topographic"]},
  ],
  "Agricultural Science":[
    {code:"AGS 001",name:"Soil Science & Farm Management",desc:"Soil Science · Farm Tools · Land Tenure · Ecology",keywords:["soil science","soil biology","soil chemistry","soil composition","soil conservation","soil management","land tenure","land use","farm tools","agricultural tools","ecology","biodiversity","desertification","environmental science","importance of agriculture","agroclimatology","wildlife","soil profile","soil texture","soil structure","leaching","erosion control","irrigation","drainage"]},
    {code:"AGS 002",name:"Crop Production",desc:"Crop Science · Cultivation · Pest Control · Post-Harvest",keywords:["crop production","crop science","crop diseases","crop pests","crop physiology","crop processing","crop protection","weed science","weed control","plant nutrition","plant physiology","plant propagation","vegetative propagation","horticultural crop","post-harvest","food technology","fertilizer","farming","tillage","planting","harvesting","storage","processing","pest","insect pest","fungal disease"]},
    {code:"AGS 003",name:"Animal Production",desc:"Livestock · Poultry · Fisheries · Animal Nutrition",keywords:["animal production","animal husbandry","animal nutrition","animal health","animal management","animal reproduction","animal genetics","animal breeds","animal feeds","animal science","poultry production","aquaculture","fisheries","livestock","parasite","veterinary","artificial insemination","feed classification","feed preservation","pasture","cattle","goat","sheep","pig","rabbit","broiler","layer","tilapia"]},
    {code:"AGS 004",name:"Agricultural Economics & Extension",desc:"Farm Economics · Marketing · Machinery · Forestry",keywords:["agricultural economics","farm economics","farm management","farm accounting","farm records","farm mechanisation","farm machinery","agricultural marketing","agricultural extension","market structure","production economics","reforestation","agro-forestry","forestry","forest management","cooperative","land reform","agribusiness","value chain","farm income","rural development"]},
  ],
  "Literature in English":[
    {code:"LIT 001",name:"Drama",desc:"Dramatic Conventions · Greek · African · Tragedy · Comedy",keywords:["drama","dramatic","drama elements","drama history","drama techniques","drama theory","greek drama","greek tragedy","tragedy","comedy","othello","wole soyinka","death and the king","lion and the jewel","oedipus","hamlet","macbeth","stage","playwright","acts","scenes","dialogue","soliloquy","dramatic irony","conflict","denouement","catharsis","chorus"]},
    {code:"LIT 002",name:"Poetry",desc:"African Poetry · European Poetry · Poetic Devices · Oral Poetry",keywords:["poetry","poem","poetic","poetry analysis","poetry forms","poetry genres","poetry structure","transferred epithet","oral poetry","african poetry","european poetry","sonnet","ballad","elegy","ode","imagery","metaphor","simile","alliteration","assonance","rhyme","rhythm","stanza","verse","persona","tone","mood","diction","symbolism"]},
    {code:"LIT 003",name:"Prose Fiction",desc:"African Novel · European Novel · Short Story · Narrative",keywords:["novel","novel types","prose genres","prose techniques","narrative technique","setting","african literature","folklore","chinua achebe","things fall apart","ngugi","weep not child","short story","narrative","plot","character","characterisation","theme","symbol","satire","irony","omniscient","first person","third person","flashback","foreshadowing"]},
    {code:"LIT 004",name:"Literary Theory & Criticism",desc:"Literary Devices · Genres · Criticism · Style · Context",keywords:["literary analysis","literary criticism","literary devices","literary elements","literary genres","literary history","literary periods","literary style","literary terms","literary theory","history of literature","characterization","plot structure","formalism","new criticism","postcolonial","feminist","marxist","deconstruction","intertextuality","canon","context","biography"]},
  ],
};

// ─── SHORT-KEYWORD ALIASES ────────────────────────────────────────────────────
// The main JUPEB_COURSES keywords use long phrases (e.g. "vector algebra") which
// fail to match short Gemini-generated topic names (e.g. "Vectors", "Kinematics").
// These aliases cover single-word and short-phrase topic names for every unit.
// Matching is BIDIRECTIONAL for aliases: topic.includes(alias) OR alias.includes(topic)
const COURSE_ALIASES={
  "Physics":{
    "PHY 001":["mechanics","elasticity","gravitation","oscillation","projectile","pendulum","spring","buoyancy","density","fluid","gravity","momentum","impulse","collision","friction","shm","centripetal","escape velocity","satellite","hooke","archimedes","surface tension","viscosity","capillarity","newton","motion","inertia","equilibrium of forces","work energy","mechanical energy","power"],
    "PHY 002":["wave","waves","heat","calorimetry","latent heat","specific heat","expansion","evaporation","gas","radiation","conduction","convection","thermometer","entropy","kelvin","temperature","humidity","vapour","ideal gas","boyle","charles"],
    "PHY 003":["optics","light","reflection","refraction","lens","mirror","prism","diffraction","interference","polarisation","polarization","spectrum","colour","color","microscope","telescope","photoelectric","laser","fibre","fiber","snell","dispersion"],
    "PHY 004":["electricity","circuit","current","resistance","capacitor","induction","radioactivity","nuclear","semiconductor","transistor","alternating current","transformer","atomic","x-ray","diode","rectifier","logic gate","digital electronics","electrostatics","magnetism","magnet","cathode","ohm","coulomb","quantum","faraday","lenz"],
  },
  "Mathematics":{
    "MAT 001":["algebra","sets","trigonometry","coordinate geometry","logarithm","indices","matrices","binomial","quadratic","polynomial","series","sequence","functions","inequalities","venn diagram","complex numbers","modulus","surds","permutation","combination","arithmetic progression","geometric progression","conic section","ellipse","hyperbola","parabola","determinant","inverse function","composite function","mapping","partial fraction","remainder theorem","factor theorem","mathematical induction"],
    "MAT 002":["calculus","differentiation","integration","differential equations","limits","rate of change","gradient","tangent","stationary point","inflexion","exponential","logarithmic function","maclaurin","taylor","area under curve","volume of revolution","first principle","chain rule","product rule","quotient rule","implicit differentiation","parametric"],
    "MAT 003":["vector","vectors","kinematics","kinematic","statics","static","dynamics","dynamic","moment","moments","couple","couples","friction","projectile","velocity","speed","acceleration","displacement","distance","force","forces","resultant","component","resolution","inclined","tension","newton","smooth surface","rough surface","coplanar","lami","atwood","pulley","rigid body","gravity","momentum","collision","relative velocity","connected particles","equilibrium","centre of gravity","angular velocity","angular acceleration","rectilinear","uniform acceleration","motion under gravity","kinetic energy of rotation","applied mathematics"],
    "MAT 004":["statistics","probability","distribution","mean","median","mode","variance","standard deviation","regression","correlation","hypothesis","normal distribution","frequency","histogram","ogive","skewness","binomial distribution","poisson distribution","chi-square","t-distribution","sampling","random variable","expectation","data","pie chart","bar chart","scatter diagram","standard normal","significance","contingency"],
  },
  "Chemistry":{
    "CHM 001":["atomic","bonding","stoichiometry","mole concept","isotope","gas laws","solution","concentration","covalent bond","metallic bond","hybridization","molecular geometry","colligative properties","allotropy","intermolecular forces","empirical formula","molecular formula","avogadro","dalton","bohr","kinetic theory","phase equilibrium"],
    "CHM 002":["electrochemistry","electrolysis","kinetics","radioactivity","thermochemistry","acid base","buffer solution","catalyst","reaction rate","enthalpy","entropy","gibbs energy","redox","corrosion","electrode potential","activation energy","half-cell","order of reaction","analytical chemistry"],
    "CHM 003":["periodic table","periodicity","group","halogens","transition metals","nitrogen chemistry","industrial chemistry","extraction","metallurgy","coordination compound","inorganic","alkali metals","noble gas","chlorine","sulphur","phosphorus","iron","copper","zinc","chromium"],
    "CHM 004":["organic chemistry","hydrocarbon","alkanes","alkenes","alkynes","isomerism","polymers","carbohydrates","proteins","alcohol","aldehyde","ketone","carboxylic acid","ester","amine","amino acid","aromatic","benzene","nomenclature","reaction mechanism","addition reaction","substitution reaction","elimination reaction","saponification","nucleophile"],
  },
  "Biology":{
    "BIO 001":["cell","genetics","evolution","ecology","classification","dna","chromosome","heredity","natural selection","food web","food chain","ecosystem","population","community","taxonomy","mutation","mitosis","meiosis","mendel","immunology","homeostasis","molecular biology","cytology","cell division","cell organelle","cell transport"],
    "BIO 002":["plant","photosynthesis","transpiration","germination","flower","root","stem","leaf","seed","fruit","xylem","phloem","auxin","botany","stomata","chloroplast","tropism","plant reproduction","plant tissue","plant physiology","pollination","conservation","carbon cycle"],
    "BIO 003":["bacteria","virus","fungi","disease","immunity","antibiotic","malaria","typhoid","cholera","tuberculosis","hiv","vaccine","pathogen","microorganism","fermentation","infection","protozoa","biotechnology","epidemiology","plasmid","culture medium"],
    "BIO 004":["animal","digestion","respiration","circulation","excretion","reproduction","nervous system","hormone","kidney","liver","blood","heart","lung","muscle","bone","reflex","vertebrate","invertebrate","mammal","insect","zoology","anatomy","physiology","endocrine","sensory organ","circulatory","excretory","reproductive"],
  },
  "Economics":{
    "ECN 001":["demand","supply","elasticity","market structure","consumer theory","utility","monopoly","competition","price","cost","revenue","production","indifference curve","budget line","externality","surplus","isoquant","oligopoly","factor market","allocative efficiency"],
    "ECN 002":["national income","money","banking","inflation","unemployment","fiscal policy","monetary policy","gdp","gnp","aggregate demand","multiplier","keynesian","recession","deflation","savings","consumption","circular flow","money supply","money creation"],
    "ECN 003":["economic development","economic growth","labour","population","nigeria","agriculture","poverty","income distribution","economic planning","migration","public finance","west africa","underdevelopment","production sector"],
    "ECN 004":["international trade","balance of payments","exchange rate","globalization","imports","exports","ecowas","tariff","quota","comparative advantage","terms of trade","wto","imf","world bank","foreign exchange","trade policy","current account","capital account"],
  },
  "Government":{
    "GOV 001":["democracy","sovereignty","federalism","constitution","political ideology","rights","freedom","franchise","voting","electoral","citizenship","rule of law","separation of powers","pressure groups","political party","confederation","legitimacy","authority","colonialism"],
    "GOV 002":["nigeria","colonial administration","independence","military rule","coup","nigerian constitution","republic","elections","political parties","inec","biafra","nationalism","ncnc","second republic","fourth republic","colonial period","nigerian history"],
    "GOV 003":["legislature","executive","judiciary","parliament","presidential system","cabinet","prime minister","court","electoral system","public administration","comparative government","state","systems of government","voting system","separation of power"],
    "GOV 004":["international relations","foreign policy","diplomacy","united nations","african union","ecowas","nato","cold war","non-aligned movement","pan-africanism","apartheid","post-colonial africa","regional organization","international organisation"],
  },
  "Accounting":{
    "ACC 001":["bookkeeping","trial balance","ledger","journal","balance sheet","income statement","profit and loss","depreciation","bad debts","bank reconciliation","control accounts","accruals","prepayments","error correction","petty cash","trading account","double entry","incomplete records","debtors","creditors"],
    "ACC 002":["partnership","company accounts","share capital","debentures","goodwill","dissolution","revaluation","amalgamation","holding company","subsidiary","reserves","ias","ifrs","admission of partner","retirement of partner","non-profit"],
    "ACC 003":["costing","budgeting","variance analysis","marginal costing","break-even","overhead absorption","standard costing","cost behaviour","process costing","contribution","decision making","cash budget","management accounting"],
    "ACC 004":["taxation","tax computation","audit","vat","paye","personal income tax","companies income tax","internal control","forensic accounting","nigerian tax","education tax","withholding tax","engagement letter","types of audit"],
  },
  "Business Studies":{
    "BUS 001":["sole proprietorship","partnership","limited company","cooperative","franchise","stakeholder","corporate governance","business environment","business ownership","registration","organisational structure","csr","business types","mission","vision","swot"],
    "BUS 002":["marketing","market segmentation","distribution channels","promotion","advertising","pricing strategy","branding","personal selling","market research","business communication","retail","wholesale","e-commerce","marketing mix"],
    "BUS 003":["management","leadership","motivation","human resource management","planning","organising","directing","controlling","delegation","teamwork","recruitment","selection","training","performance appraisal","management functions","health and safety"],
    "BUS 004":["business finance","sources of finance","investment appraisal","budgeting","cash flow","financial management","working capital","break-even","depreciation","ratio analysis","capital market","financial statements","financial ratios"],
  },
  "CRS":{
    "CRS 001":["old testament","genesis","exodus","creation","moses","abraham","joseph","solomon","david","israelites","covenant","prophet","divided kingdom","judges","psalms","proverbs","isaiah","jeremiah","ezekiel","amos","hosea","ten commandments","passover","tabernacle","exile"],
    "CRS 002":["new testament","jesus","paul","gospel","early church","baptism","resurrection","crucifixion","apostle","epistles","acts of apostles","peter","pentecost","ministry","miracles","sermon on the mount","death and resurrection","synoptic","eucharist"],
    "CRS 003":["missionary","colonialism","church history","christianity in nigeria","christianity in africa","mission","educational mission","medical mission","protestant","catholic","methodist","baptist","anglican","niger mission","colonial church"],
    "CRS 004":["christian ethics","family","marriage","society","inter-religious","world religions","justice","peace","salvation","sin","grace","stewardship","love","social ethics","religious ethics","contemporary issues"],
  },
  "Geography":{
    "GEO 001":["landform","atmosphere","climate","weather","river","coastal","glacier","volcanic","earthquake","erosion","weathering","desert","tropical","geomorphology","plate tectonics","hydrology","drainage","soils","wind","karst","mass movement"],
    "GEO 002":["population","settlement","urbanisation","agriculture","industry","transport","tourism","resources","migration","economic activities","industrial location","manufacturing","human geography","regional development","natural resources","energy resources"],
  },
  "Agricultural Science":{
    "AGS 001":["crop production","cultivation","tillage","soil","fertilizer","crop","planting","harvesting","weed","pest","disease control","irrigation","drainage","farm tools","farm machinery","land preparation","seeds","seedlings","nursery"],
    "AGS 002":["animal production","livestock","poultry","cattle","goat","sheep","pig","fish farming","aquaculture","animal nutrition","animal health","veterinary","breeding","reproduction in animals","feeding","housing of animals"],
    "AGS 003":["agricultural economics","farm management","marketing","agricultural finance","cooperative","extension","credit","farm records","agribusiness","land tenure","agricultural policy","nigerian agriculture","food security"],
    "AGS 004":["food science","food processing","food preservation","storage","post harvest","nutrition","food quality","food safety","biotechnology in agriculture","genetics in agriculture","crop improvement","plant breeding","animal genetics"],
  },
  "Literature in English":{
    "LIT 001":["drama","play","theatre","tragedy","comedy","playwright","stage","soliloquy","dramatic irony","conflict","catharsis","greek drama","african drama","wole soyinka","othello","hamlet","macbeth","denouement","acts","scenes","dialogue"],
    "LIT 002":["poetry","poem","poetic","sonnet","ballad","elegy","ode","imagery","metaphor","simile","alliteration","assonance","rhyme","rhythm","stanza","verse","persona","tone","mood","diction","symbolism","oral poetry","african poetry"],
    "LIT 003":["novel","prose","narrative","setting","character","characterisation","theme","plot","short story","african literature","folklore","chinua achebe","things fall apart","ngugi","satire","irony","omniscient","first person","third person","flashback","foreshadowing"],
    "LIT 004":["literary analysis","literary criticism","literary devices","literary elements","literary genres","literary theory","formalism","postcolonial","feminist","marxist","deconstruction","intertextuality","history of literature","context","biography","canon"],
  },
  // ── LANGUAGES & ARTS ─────────────────────────────────────────────────────────
  "History":[
    {code:"HST 001",name:"African History I",desc:"Ancient Empires · East Africa · Trans-Atlantic Slave Trade",keywords:["ghana empire","mali empire","kanem bornu","timbuktu","sundiata","mansa musa","swahili","buganda","east africa","arab trade","benin empire","nok","ife","slave trade","colonial administration","indirect rule","assimilation","apartheid","berlin conference","scramble","partition","indirect rule","warrant chief","assimilation","paternalism","mau mau","african nationalism","boer","kenya","south africa","oau","african union","goree","senegal","communes","ngazargamu","almoravids","koumbi saleh","ife art","Kanem-Bornu","east african coast","mummification","hieroglyphic","hammurabi","pyramids"]},
    {code:"HST 002",name:"World History I",desc:"Ancient Civilisations · European Exploration · American History",keywords:["mesopotamia","egypt","babylon","hammurabi","sumer","cuneiform","pyramid","mummification","athens","rome","renaissance","exploration","columbus","vasco da gama","american revolution","american civil war","boston","declaration of independence","industrial revolution","steam engine","factory","french revolution","robespierre","bastille","napoleon","vienna congress","nationalism","prince henry","cape of good hope","dutch east india","thirty years war","westphalia","sugar act","quartering act","spinning jenny","cottage industry"]},
    {code:"HST 003",name:"African History II",desc:"Colonialism · Nationalism · Post-Independence Africa",keywords:["colonial policy","indirect rule failure","eastern nigeria","western nigeria","northern nigeria","warrant chief system","assimilation senegal","blaise diagne","mau-mau","kenya nationalist","kwame nkrumah","pan africanism","jomo kenyatta","mandela","apartheid","south african history","independence","decolonisation","african union","british east africa","direct rule","kenyatta","afrikaner","afrikaans","boer war","sayyid said","zanzibar","omani","mfecane","zulu","basutoland","lesotho","buganda","katikkiro","bulala","sokoto","dan fodio"]},
    {code:"HST 004",name:"World History II",desc:"World Wars · League of Nations · French Revolution · Industrial Revolution",keywords:["world war 1","world war i","wwi","world war 2","wwii","treaty of versailles","league of nations","cold war","united nations","nato","korean war","european union","thirty years war","westphalia","industrial revolution europe","russian revolution","franco-prussian","bismarck","german unification","austrian","habsburg","concert of europe","atlantic charter","vienna congress","triple alliance","triple entente","assassination","archduke","armistice","chartist","agricultural revolution","cottage industry","spinning jenny"]},
  ],
  "French":[
    {code:"FRE 001",name:"Oral French/Phonetics I & Basic Grammar I",desc:"Phonetics · Vowels · Consonants · Basic Grammar",keywords:["phonetics","voyelle","consonne","semi-voyelle","nasale","nasal vowel","articulation","liaison","transcription","accent","pronunciation","verb conjugation","present tense","negation","possessive","gender","agreement","adjective","preposition","interrogative","imperative","infinitive","passé composé","imparfait","futur","phonème","syllabe","son phonétique","ɲ","ʃ","œ","ã","e fermé","bilabial","labiodental","partitive article","agreement adjective","subject verb"]},
    {code:"FRE 002",name:"Basic Writing/French Culture & Civilisation I",desc:"Writing · African Culture · Family · Food · Francophonie",keywords:["francophonie","francophone","african culture","family in africa","african food","festival","culture","civilization","civilisation","african meal","marriage in africa","nuclear family","extended family","essay","culture française","francophone country","africa","cameroon","ivory coast","senegal","benin","togo","mali","guinea","rfi","tv5","celine dion","onu","ecowas","cedeao","caf","francophone countries","onésime reclus","sommet francophonie","versailles","bilad","francophone africa","petite famille","grande famille","plat principal","entrée","fête","francophi","francophob"]},
    {code:"FRE 003",name:"Oral French/Phonetics II & Basic Grammar II",desc:"Advanced Grammar · Passive Voice · Conditional · Negation",keywords:["passive voice","voix passive","indirect speech","discours indirect","conditional","conditionnel","subjunctive","relative pronoun","compound tense","plus-que-parfait","passé simple","phoneme","syllable","intonation","liaison","future tense","négation","ne pas","complement","objet direct","objet indirect","pronom personnel","y en","direct object","indirect object","gérondif","participe","subordinate clause","adverb","adverbe","agreement past participle"]},
    {code:"FRE 004",name:"Basic Writing/French Culture & Civilisation II",desc:"Literature · Francophone Authors · French Society",keywords:["literature","littérature","novel","roman","playwright","dramaturge","poem","poetry","poésie","prose","theatre","théâtre","genre","author","écrivain","francophone literature","mongo beti","oyono","sembène","césaire","senghor","négritude","colonial literature","african novel","french society","paris","education system","comparison nigeria france","molière","camus","pagnol","hugo","trois prétendants","une vie de boy","miroir de la société","genres littéraires","poésie théâtre prose"]},
  ],
  "Islamic Religious Studies":[
    {code:"ISS 001",name:"History of Islam",desc:"Prophet Muhammad · Early Caliphate · Jihad in Nigeria",keywords:["prophet muhammad","jahiliyyah","hijrah","migration","makkah","madinah","battle","badr","uhud","khandaq","conquest of makkah","hudaybiyyah","abu bakr","umar","uthman","ali","umayyad","abbasid","dan fodio","sokoto caliphate","jihad nigeria","history of islam","year of sorrow","companions","cave hira","first revelation","jibril","khadijah","abu talib","fatimah","ridda wars","khawarij","year of grief","emigration to abyssinia","treaty","madinan constitution","makkah","harun rashid","uthman dan fodio","islamic history","nigeria islam","usman dan fodio","caliphate"]},
    {code:"ISS 002",name:"Tawhid & Ibadah",desc:"Faith · Worship · Pillars of Islam · Purification",keywords:["tawhid","shirk","iman","faith","articles of faith","pillars of islam","salat","prayer","zakah","zakat","sawm","fasting","ramadan","hajj","pilgrimage","ibadah","wudu","tayammum","ghusl","purification","taharah","arafah","tawaf","umrah","five pillars","oneness of allah","monotheism","nikah","marriage","divorce","iddah","kaffarah","fidyah","zakat al-fitr","obligatory prayer","friday prayer","eid prayer","khutbah","qibla","masjid","mosque","salat times","salat conditions","marriage conditions"]},
    {code:"ISS 003",name:"Qur'anic Studies",desc:"Revelation · Compilation · Tafsir · Surahs",keywords:["quran","qur'an","revelation","compilation","tafsir","surah","ayah","verse","chapter","abrogation","naskh","asbab al-nuzul","circumstances of revelation","al-fatihah","al-baqarah","al-ikhlas","al-falaq","an-nas","al-kawthar","al-asr","at-takathur","hadith qudsi","tanzil","inimitability","ijaz","preservation","hafiz","recitation","tartil","makkan surah","madinan surah","names of quran","al-dhikr","al-kitab","al-furqan","mu'awwidhatan","uthmanic compilation","zayd ibn thabit","abu bakr compilation"]},
    {code:"ISS 004",name:"Introduction to the Study of Hadith",desc:"Hadith · Isnad · Classification · Nawawi's 40",keywords:["hadith","sunnah","isnad","sanad","matn","narrator","chain","bukhari","muslim","tirmidhi","nawawi","forty hadith","sahih","hasan","daif","maudu","fabricated","mutawatir","ahad","mashhur","hadith classification","hadith terminology","rawi","muhaddith","preservation of sunnah","hadith collection","six books","kutub al-sittah","marfu","mawquf","hadith qudsi","nawawi collection","hadith 1","hadith 5","nawawi hadith","second source","islamic law sources"]},
  ],
  "Music":[
    {code:"MUS 001",name:"Basic Theory of Music",desc:"Notation · Scales · Key Signatures · Intervals · Rhythm",keywords:["music theory","notation","clef","treble clef","bass clef","staff","ledger line","key signature","time signature","note value","semibreve","minim","crotchet","quaver","rest","scale","major scale","minor scale","chromatic scale","pentatonic","interval","octave","semitone","tone","chord","triad","arpeggio","dynamics","tempo","italian terms","piano","forte","allegro","adagio","andante","sharp","flat","natural","accidental","bar line","double bar","repeat sign","key signatures","major key","minor key","circle of fifths","diatonic","enharmonic","tritone","diminished","augmented"]},
    {code:"MUS 002",name:"A Survey of African Music",desc:"African Instruments · Classification · Functions · Sources",keywords:["african music","idiophone","membranophone","aerophone","chordophone","classification","sekere","talking drum","dundun","gangan","kora","mbira","xylophone","african instrument","traditional music","functions of african music","sources of african music","ritual","ceremony","festival","call and response","polyrhythm","hemiola","cross rhythm","time line","west african music","highlife","juju","apala","fuji","afrobeats","cradle to grave","lamellophone","goje","oja","flute","dundun ensemble","ayan","yoruba music","igbo music","hausa music"]},
    {code:"MUS 003",name:"Basic Musicianship",desc:"Tonic Sol-fa · Melodic Dictation · Sight Reading · Cadences",keywords:["tonic solfa","sol-fa","doh","re","mi","fah","soh","lah","teh","sight reading","ear training","melodic dictation","transcription","melody","harmony","counterpoint","voice","soprano","alto","tenor","bass","choir","ensemble","quartet","duet","trio","cadence","perfect cadence","plagal cadence","amen cadence","imperfect cadence","interrupted cadence","modulation","transposition","musical phrase","period","question answer phrase","voice leading","part writing","figured bass","scale degrees","tonic","dominant","subdominant","mediant","submediant","leading note","supertonic"]},
    {code:"MUS 004",name:"Music Appreciation",desc:"Music History · Periods · Composers · Forms · Genres",keywords:["music history","baroque","classical period","romantic period","renaissance","modern music","bach","handel","haydn","mozart","beethoven","brahms","chopin","schubert","schumann","opera","oratorio","symphony","sonata","concerto","suite","fugue","rondo","binary form","ternary form","strophic","theme and variations","messiah","well-tempered clavier","water music","marriage of figaro","hallelujah chorus","nigerian composers","ayo bankole","t.k.e. phillips","ben odiase","prince nico mbarga","sweet mother","victor uwaifo","ebenezer obey","haruna ishola","sunny okosun","lucky dube","miriam makeba","renaissance meaning","rebirth"]},
  ],
  "Visual Arts":[
    {code:"VSA 001",name:"Art History",desc:"Prehistoric Art · Ancient Civilisations · Nigerian Art · African Art",keywords:["art history","prehistoric","paleolithic","mesolithic","neolithic","ancient egypt","pyramid","sphinx","greek art","roman art","renaissance","michelangelo","leonardo","raphael","baroque","impressionism","cubism","surrealism","expressionism","modernism","ife art","benin art","nok","igbo ukwu","esie","court art","naturalism","aina onabolu","zaria art school","ben enweonwu","bruce onobrakpeya","uche okeke","african art","nigerian art","leo frobenius","contrapposto","diskobolos","myron","picasso","braque","monet","van gogh","cezanne","ife bronze","benin bronze","prehistoric period","venus of willendorf","cave painting","giza","pharaoh","tutankhamun"]},
    {code:"VSA 002",name:"Two Dimensional Design",desc:"Drawing · Painting · Colour Theory · Graphic Design",keywords:["drawing","painting","colour","color","hue","value","chroma","intensity","primary colour","secondary colour","tertiary colour","complementary","perspective","vanishing point","horizon","shading","hatching","stippling","still life","landscape","portrait","figure drawing","plein air","outdoor study","oil paint","watercolour","gouache","pastel","charcoal","ink","composition","design elements","line","shape","texture","form","graphic design","typography","logo","layout","poster","printing","serigraphy","lithography","sfumato","monochrome","fixative","donkey","drawing horse","highlight","cast shadow","tone","tonal value","life drawing","nature study","colour wheel"]},
    {code:"VSA 003",name:"Three Dimensional Design",desc:"Sculpture · Ceramics · Casting · Modelling",keywords:["sculpture","ceramics","pottery","clay","coiling","pinching","slab","throwing","kiln","firing","bisque","biscuit","glaze","slip","grog","plasticity","greenware","terracotta","armature","subtractive","additive","carving","casting","lost wax","cire perdue","bronze","maquette","relief","bas relief","plaque","modelling","moulding","installation","three dimensional","3d design","stone carving","wood carving","reduction","ribbon tool","loop tool","wedging","kneading","rib tool","primary clay","secondary clay","temperature","pyrometer","raku","salt glaze"]},
    {code:"VSA 004",name:"The Decorative Arts & Other Craft Traditions",desc:"Textile · Basketry · Beading · Metalwork · Origami · Junk Art",keywords:["craft","textile","weaving","loom","warp","weft","batik","tie dye","adire","dyeing","embroidery","beading","bead","jewellery","jewelry","metalwork","goldsmithing","silver","copper","brass","bronze casting","foundry","basket weaving","cane","spoke","weaver","origami","paper folding","papier mache","junk art","waste art","mixed media","collage","assemblage","recycled","craft traditions","nigerian craft","aso-oke","akwete","kente","ladi kwali","abuja pottery","ndoki","tie-and-dye","squeegee","tjanting","batik wax","fibre","findings","pallion","soldering","macrame","paper bead","spokes","weavers"]},
  ],
  "Yoruba":[
    {code:"YOR 001",name:"Language I – Yoruba Phonetics & Phonology",desc:"Vowels · Consonants · Tone · Syllable Structure",keywords:["yoruba phonetics","phonology","fáwẹlì","kónsónántì","nasal","tone","ìpèdè","loanword","labiovelar","fricative","bilabial","alveolar","velar","àárín","vowel harmony","syllable structure","KF","tone mark","high tone","low tone","downstep","àfàsẹ","ẹdòfóró","place of articulation","manner of articulation","àfòmọ́","ìdíwò","ìró fáwẹlì","ìró kónsónántì","àpẹẹrẹ","ìpèdè ọlọ́pàá","ìró ohùn","semi-vowel","àfipè","ìbẹrẹ","kòẹ́"]},
    {code:"YOR 002",name:"Literature I – Yoruba Oral Literature",desc:"Ìjálá · Ifá · Ẹkún Ìyàwó · Àló · Oral Tradition",keywords:["oral literature","ìjálá","ifá","odù ifá","ẹṣẹ ifá","ẹkún ìyàwó","rárà","ìrèmòjé","ẹsà egúngún","àló","proverb","oriki","orin","song","funeral","praise poetry","lament","riddle","iyere ifa","oral tradition","yoruba culture","masquerade","egungun","àpamọ́","àpọnjú","ìjókòó","obitun","oral performance","storytelling","ọdẹ","àwọn ọdẹ","babalawo","babalawos","oral forms","àló àpamọ́","ijinlẹ àyànmọ́"]},
    {code:"YOR 003",name:"Language II – Yoruba Grammar",desc:"Morphology · Syntax · Word Formation · Parts of Speech",keywords:["yoruba grammar","morphology","syntax","ọ̀rọ̀ orúkọ","ọ̀rọ̀ arọ́pò-orúkọ","ọ̀rọ̀ ìṣe","ọ̀rọ̀ àpọ́nlé","ọ̀rọ̀ àsopọ̀","gbólóhùn","àpólà","ẹ̀yán","olùwà","sentence","subject","predicate","object","phrase","clause","word formation","compounding","reduplication","àfòmọ́-ìbẹrẹ","àfòmọ́-àárín","àpètúnpè","negation","interrogative","imperative","declarative","verb phrase","noun phrase","àkànpọ̀","tense","aspect","yoruba morphology","parts of speech","àpétúnpè","ìlànà àlà"]},
    {code:"YOR 004",name:"Literature II – Yoruba Written Literature",desc:"Novels · Drama · Poetry · Literary Analysis",keywords:["yoruba written literature","baṣọrun gaà","ìrèké oníbùdó","ẹmi ṣẹgilọlá","ìgbẹyìn ọmọ àbíìkọ","ẹfúnṣetán aniwura","okédìjí","fálétí","adébáyọ faleti","isaac thomas","fagunwa","written yoruba","yoruba drama","yoruba novel","yoruba poetry","literary analysis","theme","character","setting","plot","nígbà tàwa","okédòkun","ewì","akéwì","ìtàn àròsọ","ìtàn","protagonist","antagonist","kókó-ọ̀rọ̀","literary criticism","ìrìn-àjò","ojú-ìwòye","ìwéfún","ọmọ àbíìkọ","ìgbádùn"]},
  ],
  "Igbo":[
    {code:"IGB 001",name:"Fundamentals of Igbo Phonology",desc:"Vowels · Consonants · Tone · Syllable · Vowel Harmony",keywords:["igbo phonology","ụdaume","mgbochiume","tone","syllable","vowel harmony","ndakọrịta ụdaume","nasal","labial","bilabial","velar","alveolar","fricative","affricate","plosive","place of articulation","manner of articulation","ụdaimi","ụdaala","downstep","nsụda","high tone","low tone","IPA","phonetic transcription","elision","assimilation","ndapụ ụdaume","ndapụ mgbochiume","loanword","borrowing","semivowel","myiriụdaume","ụdaike","ụdampụta","ụdazụ","nkejiokwu","syllable structure","akara ụdaolu"]},
    {code:"IGB 002",name:"Fundamentals of Igbo Grammar",desc:"Morphology · Syntax · Sentence Types · Parts of Speech",keywords:["igbo grammar","morphology","syntax","aha","ngwaa","nkọwaaha","nnọchiaha","njikọ","mbuụzọ","ahịrịokwu","nkebiokwu","nganihu","isingwaa","nsonaazụ","noun phrase","verb phrase","ahịrịmmanye","ahịrịajụjụ","ahịrịntiiwu","negative","interrogative","imperative","declarative","nnọchiaha","tensị","onụọgụ","numeral","ideophone","nkwuwa","parts of speech","ahauche","ahauda","abstract noun","concrete noun","conjunction","preposition","adjective","complement","object","subject","predicate"]},
    {code:"IGB 003",name:"Fundamentals of Oral Igbo Literature",desc:"Folktale · Poetry · Proverbs · Riddles · Masquerade",keywords:["igbo oral literature","ifo","ilu","proverb","riddle","akpaalaokwu","akwamozu","lullaby","war song","abụ agha","masquerade","mmonwu","ejije mmọnwụ","praise song","oral poetry","abụ","ụkabụilu","asịnilu","storytelling","narrator","ọkọọ","ogee","audience","oral tradition","oral performance","akwa","ụra","ezumike","akụkọ ọnụ","oral forms","oral entertainment","agụmagụ ọnụ","nkọkịrịkọ","ifo characteristics","tortoise","mbe","folktale structure","mmalite","keesirihụ","orurugha"]},
    {code:"IGB 004",name:"Fundamentals of Written Igbo Literature",desc:"Omenụkọ · Drama · Poetry · Novel · Literary Analysis",keywords:["igbo written literature","omenụkọ","pita nwana","ọjaadịlị","achara","akpa uche","udo ka mma","ala bingo","nwaada lọọlọ","ejije","drama","abụ","iduuazị","novel","poetry","written literature","agụmagụ ederede","literary analysis","theme","character","plot","setting","symbol","figure of speech","metaphor","simile","personification","mmemmadụ","mbụrụ","ndịka","author","literary criticism","igbo fiction","ekemma","adaku","okorọgụ","egbentụ","ọkaaọgbaa","mkpụrụ onye kụrụ","ejije genres","ejije ọdachi","ejije ntọọchị"]},
  ],
};

// Map a question's topic string → course code for its subject
// Uses BIDIRECTIONAL matching: topic.includes(keyword) OR keyword.includes(topic)
// Also checks COURSE_ALIASES for short topic names that long phrases miss.
function getQuestionCourse(subject,topic){
  if(!topic||!JUPEB_COURSES[subject])return null;
  const tl=topic.toLowerCase().trim();
  const courses=JUPEB_COURSES[subject];
  const aliases=COURSE_ALIASES[subject]||{};
  for(const c of courses){
    // Pass 1: original keywords — topic contains keyword (existing behaviour)
    if(c.keywords.some(kw=>tl.includes(kw.toLowerCase())))return c.code;
    // Pass 2: short aliases — bidirectional (catches "Vectors", "Kinematics", etc.)
    const extraKws=aliases[c.code]||[];
    if(extraKws.some(kw=>{const kl=kw.toLowerCase();return tl.includes(kl)||kl.includes(tl);}))return c.code;
  }
  return null;
}
// Search ALL subjects to find which course a topic belongs to
function findTopicCourse(topic){
  if(!topic)return{subject:null,code:null};
  const tl=topic.toLowerCase();
  for(const[subject,courses]of Object.entries(JUPEB_COURSES)){
    if(!courses)continue;
    for(const c of courses){
      if(c.keywords.some(kw=>tl.includes(kw.toLowerCase())))return{subject,code:c.code};
    }
  }
  return{subject:null,code:null};
}
// Filter question bank to a specific course unit.
// If fewer than 10 questions match (keyword gap), pads with orphan questions
// (unclassified topics) from the same subject so drills never run dry.
function getQuestionsForCourse(QB,subject,courseCode){
  const all=getAllQuestionsForSubject(QB,subject);
  const matched=[];const orphans=[];
  for(const q of all){
    const code=getQuestionCourse(subject,q.topic);
    if(code===courseCode)matched.push(q);
    else if(!code)orphans.push(q); // topic didn't match ANY unit — collect as fallback
  }
  if(matched.length>=10)return matched;
  // Below floor: shuffle orphans and pad up to 20 so the unit is always drillable
  const shuffled=[...orphans].sort(()=>Math.random()-0.5);
  return[...matched,...shuffled.slice(0,Math.max(0,20-matched.length))];
}
// Add course code label to a topic string
function labelWithCourse(subject,topic){
  const code=getQuestionCourse(subject,topic);
  return code?`${code} · ${topic}`:topic;
}

const COURSE_GROUPS = {
  "Sciences":        { courses:["Medicine / Surgery","Pharmacy","Nursing","Engineering","Computer Science","Architecture"], subjects:["Physics","Chemistry","Biology","Mathematics","Agricultural Science","Geography","Economics"] },
  "Humanities":      { courses:["Law","Mass Communication"], subjects:["Government","Literature in English","CRS","Islamic Religious Studies","Geography","Economics","Agricultural Science","Biology","Mathematics","French","Yoruba","Igbo"] },
  "Social Sciences": { courses:["Accounting","Economics"], subjects:["Economics","Accounting","Government","Business Studies","Geography","Literature in English","Mathematics","CRS","Islamic Religious Studies","Agricultural Science"] },
  "Arts & Languages":{ courses:["Theatre Arts","Education","Linguistics","Islamic Studies","Fine Arts","Music Education"], subjects:["History","French","Islamic Religious Studies","Music","Visual Arts","Yoruba","Igbo","Government","Literature in English","CRS","Economics"] },
};
const ALL_COURSES = ["Medicine / Surgery","Law","Engineering","Computer Science","Pharmacy","Architecture","Accounting","Economics","Mass Communication","Nursing","Theatre Arts","Education","Linguistics","Islamic Studies","Fine Arts","Music Education","Other"];
const HEARD_OPTIONS = ["Friend","WhatsApp group","School","TikTok","X","Other"];
// ─── FOUNDER ACCESS ───────────────────────────────────────────────────────────
// Put your login email(s) here (lowercase). Anyone in this list sees the Founder Dashboard in Profile.
const FOUNDER_EMAILS = ["taiwooloyedewrites@gmail.com","favourwrites@gmail.com"];
const isFounder = u => !!u?.email && FOUNDER_EMAILS.includes(u.email.toLowerCase());
const FUTURES = { "Medicine / Surgery":"Doctor","Law":"Lawyer","Engineering":"Engineer","Computer Science":"Tech Leader","Pharmacy":"Pharmacist","Architecture":"Architect","Accounting":"Accountant","Economics":"Economist","Mass Communication":"Media Pro","Nursing":"Nurse","Theatre Arts":"Artist","Education":"Educator","Linguistics":"Linguist","Islamic Studies":"Islamic Scholar","Fine Arts":"Creative","Music Education":"Musician","Other":"Graduate" };
const CELEBRATE_COPY = {
  "Medicine / Surgery":{ win:"That's the mark of a future Doctor.", push:"The hospital is waiting. Get back up." },
  "Law":{ win:"Arguments like that win cases.", push:"Every lawyer lost before they won." },
  "Engineering":{ win:"Precision. That's what builds bridges.", push:"Every structure starts with a failed draft." },
  "Computer Science":{ win:"You just shipped clean code.", push:"Debug the gaps. Ship again." },
  "Pharmacy":{ win:"Accurate. Careful. That's who heals people.", push:"The prescription isn't perfect yet." },
  "Architecture":{ win:"Beautiful structure. Strong foundation.", push:"The blueprint needs one more revision." },
  "Accounting":{ win:"The numbers add up. So do you.", push:"Balance the books. Try again." },
  "Economics":{ win:"You understand how the world moves.", push:"Every model fails before it predicts correctly." },
  "Mass Communication":{ win:"Clear signal. Strong message.", push:"The story isn't finished yet." },
  "Nursing":{ win:"Steady hands. Sharp mind. That's care.", push:"Patients need you sharp." },
  "Theatre Arts":{ win:"The stage belongs to those who prepare.", push:"Every great performance starts over." },
  "Education":{ win:"You teach what you master. Well done.", push:"The best teachers never stop learning." },
  "Linguistics":{ win:"Language mastered. That's rare.", push:"Every word matters. Study them again." },
  "Islamic Studies":{ win:"Knowledge is the foundation of faith.", push:"Seek it until you find it." },
  "Fine Arts":{ win:"Creativity backed by knowledge. Powerful.", push:"The canvas is still blank. Fill it." },
  "Music Education":{ win:"Every note counts. You hit them all.", push:"The rhythm is still off. Practice again." },
  "Other":{ win:"You're building something. Don't stop.", push:"Not yet. But you're here." },
};

// ─── JUPEB 2026 OFFICIAL TIMETABLE ───────────────────────────────────────────
const JUPEB_TIMETABLE = [
  // WEEK 1 — MCQ/CBT
  { date:"2026-08-03", label:"Mon 3 Aug", type:"MCQ/CBT", color:"#4ade80", subjects:["Economics","Agricultural Science","Accounting","Yoruba","Igbo","Music"], note:"Briefing 8:30–9:30 · Economics 10:00–11:00 · Econ/Yoruba/Igbo/Music 1:30–2:30 · Agric 3:00–4:00 · Accounting/Agric 4:30–5:30" },
  { date:"2026-08-04", label:"Tue 4 Aug", type:"MCQ/CBT", color:"#4ade80", subjects:["Physics","Government","History"], note:"Physics 8:30–9:30 · Physics/History 10:00–11:00 · Government 1:30–2:30" },
  { date:"2026-08-05", label:"Wed 5 Aug", type:"MCQ/CBT", color:"#4ade80", subjects:["Chemistry","Business Studies","Literature in English"], note:"Chemistry 8:30–11:00 · Business Studies 3:00–4:00 · Literature 4:30–5:30" },
  { date:"2026-08-06", label:"Thu 6 Aug", type:"MCQ/CBT", color:"#4ade80", subjects:["Biology","Mathematics","CRS","Islamic Religious Studies","French","Geography","Visual Arts"], note:"Biology/French 8:30–9:30 · Bio/Visual Arts 10:00–11:00 · Bio/Geo 11:30–12:30 · Maths 1:30–2:30 · Maths/CRS/ISS 4:30–5:30" },
  { date:"2026-08-07", label:"Fri 7 Aug", type:"Practical", color:"#60a5fa", subjects:["Physics","French"], note:"Physics Practical & French Practical — all day" },
  // WEEK 2 — Essay/Practical
  { date:"2026-08-10", label:"Mon 10 Aug", type:"Essay", color:"#B8973E", subjects:["Yoruba","Igbo","History","Agricultural Science","French","Music","Physics"], note:"Yoruba/Igbo Essay 8–10 · History/Agric 10:30–12:30 · Physics Essay 1–3 · French/Music 3:30–5:30" },
  { date:"2026-08-11", label:"Tue 11 Aug", type:"Essay", color:"#B8973E", subjects:["Chemistry","CRS","Islamic Religious Studies","Business Studies","Mathematics","Government"], note:"Chemistry Essay 8–10 · CRS/ISS/Business Studies 10:30–12:30 · Maths Essay 1–3 · Government Essay 3:30–5:30" },
  { date:"2026-08-12", label:"Wed 12 Aug", type:"Essay", color:"#B8973E", subjects:["Biology","Geography","Literature in English","Accounting","Economics","Visual Arts"], note:"Biology/Geo Essay 8–10 · Literature/Accounting 10:30–12:30 · Economics/Visual Arts 1–3" },
  { date:"2026-08-13", label:"Thu 13 Aug", type:"Practical", color:"#60a5fa", subjects:["Chemistry","Music","Agricultural Science","Visual Arts"], note:"Chemistry & Music Practical (AM) · Agric & Visual Arts Practical (PM)" },
  { date:"2026-08-14", label:"Fri 14 Aug", type:"Practical", color:"#60a5fa", subjects:["Biology"], note:"Biology Practical — EXAM ENDS" },
];

// ─── CAMPUS AMBASSADOR TIERS ──────────────────────────────────────────────────
const AMBASSADOR_TIERS = [
  { name:"Bronze", emoji:"I",   min:1,  max:4,   color:"#CD7F32", reward:"Bronze badge + community recognition" },
  { name:"Silver", emoji:"II",  min:5,  max:14,  color:"#56645E", reward:"Silver badge + 1-month pass boost" },
  { name:"Gold",   emoji:"III", min:15, max:29,  color:"#D99B00", reward:"Gold badge + extended pass access" },
  { name:"Platinum",emoji:"IV", min:30, max:999, color:"#0B4644", reward:"Platinum badge + prize pool entry + featured" },
];

const GRADE_CONFIG = {
  "A+":{ gradeColor:"#FFD700",glowRgb:"255,215,0",bgBase:"#020C08",bgMid:"#051408",label:"PERFECT SCORE",tagline:"Exceptional." },
  "A": { gradeColor:"#4ade80",glowRgb:"74,222,128",bgBase:"#020D08",bgMid:"#061510",label:"DISTINCTION",tagline:"Exam-ready." },
  "B": { gradeColor:"#B8973E",glowRgb:"184,151,62",bgBase:"#06080E",bgMid:"#080C18",label:"CREDIT",tagline:"Strong." },
  "C": { gradeColor:"#f97316",glowRgb:"249,115,22",bgBase:"#0A0800",bgMid:"#12100A",label:"PASS",tagline:"Keep going." },
  "D": { gradeColor:"#fb923c",glowRgb:"251,146,60",bgBase:"#0C0700",bgMid:"#180E06",label:"NEAR MISS",tagline:"Almost." },
  "F": { gradeColor:"#ef4444",glowRgb:"239,68,68", bgBase:"#0D0303",bgMid:"#1A0606",label:"FAIL",tagline:"Get back up." },
};

// ─── JUPEB POINTS ENGINE ──────────────────────────────────────────────────────
// Converts accuracy% → JUPEB grade letter and points
function jupebGrade(accuracy) {
  if(accuracy>=70)return{grade:"A",points:5,label:"A (5 pts)",color:"#4ade80"};
  if(accuracy>=60)return{grade:"B",points:4,label:"B (4 pts)",color:"#B8973E"};
  if(accuracy>=50)return{grade:"C",points:3,label:"C (3 pts)",color:"#f97316"};
  if(accuracy>=45)return{grade:"D",points:2,label:"D (2 pts)",color:"#fb923c"};
  if(accuracy>=40)return{grade:"E",points:1,label:"E (1 pt)", color:"#ef4444"};
  return{grade:"F",points:0,label:"F (0 pts)",color:"#ef4444"};
}
// Accuracy from only the student's most recent sessions for a subject, not
// their full lifetime history — so a real, sustained improvement (e.g. a
// recent run of A's after weeks of C's) actually moves the grade instead of
// being permanently diluted by old scores with equal weight forever.
const RECENT_SESSIONS_WINDOW=10;
function recentSubjectAccuracy(subjectHistory) {
  const sorted=[...subjectHistory].sort((a,b)=>new Date(b.date)-new Date(a.date));
  const recent=sorted.slice(0,RECENT_SESSIONS_WINDOW);
  return Math.round(recent.reduce((s,x)=>s+x.pct,0)/recent.length);
}
// Calculates total JUPEB points from an array of per-subject accuracy %
function projectedPoints(subjectAccuracies) {
  if(!subjectAccuracies||subjectAccuracies.length===0)return{total:0,breakdown:[],bonus:false};
  const breakdown=subjectAccuracies.map(({subject,accuracy})=>({
    subject,
    ...jupebGrade(accuracy??0),
    estimated:accuracy==null,
  }));
  const base=breakdown.reduce((s,x)=>s+x.points,0);
  const bonus=breakdown.every(x=>x.grade!=="F")?1:0;
  return{total:base+bonus,breakdown,bonus:bonus===1};
}
// Target points → needed grades description
function pointsToGrades(pts) {
  const map={16:"A,A,A + bonus",15:"A,A,A (no bonus)",14:"A,A,B + bonus",13:"B,B,B + bonus",12:"B,B,C + bonus",11:"B,C,C + bonus",10:"C,C,C + bonus",9:"C,C,D + bonus",8:"C,D,D + bonus"};
  return map[pts]||`${pts} points`;
}
// Min points required by popular courses
// ─── UNIVERSITIES DATA — Admission Intelligence Engine ────────────────────────
const UNIVERSITIES_DATA=[
  // ── TIER 1: Elite Federal ────────────────────────────────────────────────────
  {name:"University of Lagos",shortName:"UNILAG",tier:1,type:"Federal",location:"Lagos",state:"Lagos",acceptsJUPEB:true,searchAliases:["lag","lagos uni"],popularRank:1,courses:{
    "Medicine / Surgery":{minPoints:16,label:"Highly Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:15,label:"Highly Competitive",combination:["Literature in English","Government","Economics"]},
    "Engineering":{minPoints:14,label:"Competitive",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:13,label:"Competitive",combination:["Mathematics","Physics","Chemistry"]},
    "Pharmacy":{minPoints:14,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Architecture":{minPoints:13,label:"Competitive",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:13,label:"Competitive",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:12,label:"Moderate",combination:["Mathematics","Economics","Government"]},
    "Mass Communication":{minPoints:12,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Nursing":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
  }},
  {name:"University of Ibadan",shortName:"UI",tier:1,type:"Federal",location:"Ibadan, Oyo",state:"Oyo",acceptsJUPEB:false,searchAliases:["ibadan","u.i"],popularRank:2,courses:{
    "Medicine / Surgery":{minPoints:15,label:"Highly Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:14,label:"Highly Competitive",combination:["Literature in English","Government","Economics"]},
    "Engineering":{minPoints:13,label:"Competitive",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:13,label:"Competitive",combination:["Mathematics","Physics","Chemistry"]},
    "Pharmacy":{minPoints:14,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Nursing":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Economics":{minPoints:12,label:"Moderate",combination:["Mathematics","Economics","Government"]},
    "Mass Communication":{minPoints:11,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Accounting":{minPoints:12,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
  }},
  {name:"Obafemi Awolowo University",shortName:"OAU",tier:1,type:"Federal",location:"Ile-Ife, Osun",state:"Osun",acceptsJUPEB:true,searchAliases:["ife","ile ife","awolowo","o.a.u"],popularRank:3,courses:{
    "Medicine / Surgery":{minPoints:15,label:"Highly Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:14,label:"Highly Competitive",combination:["Literature in English","Government","Economics"]},
    "Engineering":{minPoints:13,label:"Competitive",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:12,label:"Competitive",combination:["Mathematics","Physics","Chemistry"]},
    "Pharmacy":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Architecture":{minPoints:12,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:12,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:11,label:"Moderate",combination:["Mathematics","Economics","Government"]},
    "Mass Communication":{minPoints:11,label:"Moderate",combination:["Literature in English","Government","Economics"]},
  }},
  {name:"Ahmadu Bello University",shortName:"ABU",tier:1,type:"Federal",location:"Zaria, Kaduna",state:"Kaduna",acceptsJUPEB:true,searchAliases:["zaria","bello","abu zaria"],popularRank:6,courses:{
    "Medicine / Surgery":{minPoints:14,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:13,label:"Competitive",combination:["Literature in English","Government","Economics"]},
    "Engineering":{minPoints:13,label:"Competitive",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:12,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Pharmacy":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Architecture":{minPoints:12,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:11,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:11,label:"Moderate",combination:["Mathematics","Economics","Government"]},
  }},
  {name:"University of Nigeria, Nsukka",shortName:"UNN",tier:1,type:"Federal",location:"Nsukka, Enugu",state:"Enugu",acceptsJUPEB:true,searchAliases:["nsukka","enugu"],popularRank:4,courses:{
    "Medicine / Surgery":{minPoints:14,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:13,label:"Competitive",combination:["Literature in English","Government","Economics"]},
    "Engineering":{minPoints:12,label:"Competitive",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:12,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Pharmacy":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Accounting":{minPoints:11,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:11,label:"Moderate",combination:["Mathematics","Economics","Government"]},
    "Mass Communication":{minPoints:10,label:"Moderate",combination:["Literature in English","Government","Economics"]},
  }},
  {name:"University of Benin",shortName:"UNIBEN",tier:1,type:"Federal",location:"Benin City, Edo",state:"Edo",acceptsJUPEB:true,searchAliases:["benin","edo"],popularRank:5,courses:{
    "Medicine / Surgery":{minPoints:14,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:13,label:"Competitive",combination:["Literature in English","Government","Economics"]},
    "Engineering":{minPoints:12,label:"Competitive",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:12,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Pharmacy":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Architecture":{minPoints:12,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:11,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Nursing":{minPoints:12,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
  }},
  {name:"University of Ilorin",shortName:"UNILORIN",tier:1,type:"Federal",location:"Ilorin, Kwara",state:"Kwara",acceptsJUPEB:true,searchAliases:["ilorin","kwara"],popularRank:7,courses:{
    "Medicine / Surgery":{minPoints:14,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:13,label:"Competitive",combination:["Literature in English","Government","Economics"]},
    "Engineering":{minPoints:12,label:"Competitive",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:12,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Pharmacy":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Accounting":{minPoints:11,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:11,label:"Moderate",combination:["Mathematics","Economics","Government"]},
    "Nursing":{minPoints:12,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
  }},
  {name:"University of Port Harcourt",shortName:"UNIPORT",tier:1,type:"Federal",location:"Port Harcourt, Rivers",state:"Rivers",acceptsJUPEB:true,searchAliases:["port harcourt","rivers"],popularRank:8,courses:{
    "Medicine / Surgery":{minPoints:14,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:13,label:"Competitive",combination:["Literature in English","Government","Economics"]},
    "Engineering":{minPoints:12,label:"Competitive",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:12,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Pharmacy":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Accounting":{minPoints:11,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:10,label:"Moderate",combination:["Mathematics","Economics","Government"]},
  }},
  {name:"University of Uyo",shortName:"UNIUYO",tier:1,type:"Federal",location:"Uyo, Akwa Ibom",state:"Akwa Ibom",acceptsJUPEB:true,searchAliases:["uyo","akwa ibom"],popularRank:9,courses:{
    "Medicine / Surgery":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:12,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Engineering":{minPoints:12,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Pharmacy":{minPoints:12,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
    "Accounting":{minPoints:10,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Nursing":{minPoints:11,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
  }},
  {name:"Nnamdi Azikiwe University",shortName:"UNIZIK",tier:1,type:"Federal",location:"Awka, Anambra",state:"Anambra",acceptsJUPEB:true,searchAliases:["awka","anambra","azikiwe"],popularRank:10,courses:{
    "Medicine / Surgery":{minPoints:14,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:13,label:"Competitive",combination:["Literature in English","Government","Economics"]},
    "Engineering":{minPoints:12,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Pharmacy":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Accounting":{minPoints:11,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Nursing":{minPoints:12,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
  }},
  {name:"Federal University of Technology, Akure",shortName:"FUTA",tier:1,type:"Federal",location:"Akure, Ondo",state:"Ondo",acceptsJUPEB:true,searchAliases:["akure","ondo"],popularRank:11,courses:{
    "Medicine / Surgery":{minPoints:16,label:"Very Competitive",combination:["Biology","Chemistry","Physics"]},
    "Engineering":{minPoints:13,label:"Competitive",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:13,label:"Competitive",combination:["Mathematics","Physics","Chemistry"]},
    "Architecture":{minPoints:12,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:11,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
  }},
  {name:"Federal University of Technology, Owerri",shortName:"FUTO",tier:1,type:"Federal",location:"Owerri, Imo",state:"Imo",acceptsJUPEB:true,searchAliases:["owerri","imo","futo"],popularRank:12,courses:{
    "Engineering":{minPoints:13,label:"Competitive",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:12,label:"Competitive",combination:["Mathematics","Physics","Chemistry"]},
    "Architecture":{minPoints:12,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:11,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
  }},
  {name:"University of Abuja",shortName:"UNIABUJA",tier:1,type:"Federal",location:"Gwagwalada, FCT",state:"FCT",acceptsJUPEB:true,searchAliases:["abuja","fct","gwagwalada","uni abuja"],popularRank:14,courses:{
    "Law":{minPoints:13,label:"Competitive",combination:["Literature in English","Government","Economics"]},
    "Medicine / Surgery":{minPoints:14,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Engineering":{minPoints:12,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:11,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:10,label:"Moderate",combination:["Mathematics","Economics","Government"]},
    "Mass Communication":{minPoints:10,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Business Administration":{minPoints:9,label:"Accessible",combination:["Mathematics","Economics","Government"]},
  }},
  {name:"Federal University, Oye-Ekiti",shortName:"FUOYE",tier:1,type:"Federal",location:"Oye-Ekiti, Ekiti",state:"Ekiti",acceptsJUPEB:true,searchAliases:["fuoye","oye ekiti","ekiti federal"],popularRank:15,courses:{
    "Medicine / Surgery":{minPoints:12,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
    "Nursing":{minPoints:10,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
    "Engineering":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:9,label:"Accessible",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:9,label:"Accessible",combination:["Mathematics","Economics","Government"]},
    "Agriculture":{minPoints:8,label:"Accessible",combination:["Biology","Chemistry","Agricultural Science"]},
  }},
  {name:"Federal University Ndufu-Alike Ikwo",shortName:"FUNAI",tier:1,type:"Federal",location:"Ikwo, Ebonyi",state:"Ebonyi",acceptsJUPEB:true,searchAliases:["funai","ndufu alike","ikwo","ebonyi federal"],popularRank:16,courses:{
    "Medicine / Surgery":{minPoints:12,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
    "Engineering":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:9,label:"Accessible",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:9,label:"Accessible",combination:["Mathematics","Economics","Government"]},
    "Agriculture":{minPoints:8,label:"Accessible",combination:["Biology","Chemistry","Agricultural Science"]},
  }},
  {name:"Federal University of Petroleum Resources",shortName:"FUPRE",tier:1,type:"Federal",location:"Effurun, Delta",state:"Delta",acceptsJUPEB:true,searchAliases:["fupre","effurun","petroleum resources","delta federal"],popularRank:17,courses:{
    "Engineering":{minPoints:13,label:"Competitive",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:12,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Geoscience":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Economics":{minPoints:10,label:"Moderate",combination:["Mathematics","Economics","Government"]},
  }},
  {name:"Michael Okpara University of Agriculture",shortName:"MOUAU",tier:1,type:"Federal",location:"Umudike, Abia",state:"Abia",acceptsJUPEB:true,searchAliases:["mouau","umudike","abia","okpara"],popularRank:18,courses:{
    "Agriculture":{minPoints:10,label:"Moderate",combination:["Biology","Chemistry","Agricultural Science"]},
    "Engineering":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Veterinary Medicine":{minPoints:12,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
    "Accounting":{minPoints:9,label:"Accessible",combination:["Mathematics","Economics","Accounting"]},
  }},
  {name:"Federal University of Agriculture, Abeokuta",shortName:"FUNAAB",tier:1,type:"Federal",location:"Abeokuta, Ogun",state:"Ogun",acceptsJUPEB:true,searchAliases:["abeokuta","ogun","agriculture"],popularRank:13,courses:{
    "Engineering":{minPoints:12,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:10,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Nursing":{minPoints:11,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
  }},
  // ── TIER 2: State Universities ───────────────────────────────────────────────
  {name:"Lagos State University",shortName:"LASU",tier:2,type:"State",location:"Lagos",state:"Lagos",acceptsJUPEB:true,searchAliases:["lasu","lagos state"],popularRank:14,courses:{
    "Medicine / Surgery":{minPoints:14,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:13,label:"Competitive",combination:["Literature in English","Government","Economics"]},
    "Engineering":{minPoints:12,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:11,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:10,label:"Moderate",combination:["Mathematics","Economics","Government"]},
    "Mass Communication":{minPoints:10,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Nursing":{minPoints:12,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
  }},
  {name:"Delta State University",shortName:"DELSU",tier:2,type:"State",location:"Abraka, Delta",state:"Delta",acceptsJUPEB:true,searchAliases:["delsu","delta","abraka"],popularRank:18,courses:{
    "Medicine / Surgery":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:12,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Engineering":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Pharmacy":{minPoints:12,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
    "Accounting":{minPoints:10,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
  }},
  {name:"Ekiti State University",shortName:"EKSU",tier:2,type:"State",location:"Ado-Ekiti, Ekiti",state:"Ekiti",acceptsJUPEB:true,searchAliases:["eksu","ekiti","ado ekiti"],popularRank:19,courses:{
    "Medicine / Surgery":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:12,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Engineering":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:10,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Nursing":{minPoints:11,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
  }},
  {name:"Osun State University",shortName:"UNIOSUN",tier:2,type:"State",location:"Osogbo, Osun",state:"Osun",acceptsJUPEB:true,searchAliases:["uniosun","osun","osogbo"],popularRank:20,courses:{
    "Medicine / Surgery":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:12,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Engineering":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Nursing":{minPoints:11,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
  }},
  {name:"Rivers State University",shortName:"RSU",tier:2,type:"State",location:"Port Harcourt, Rivers",state:"Rivers",acceptsJUPEB:true,searchAliases:["rsu","rivers state"],popularRank:21,courses:{
    "Medicine / Surgery":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:12,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Engineering":{minPoints:12,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:10,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
  }},
  {name:"Imo State University",shortName:"IMSU",tier:2,type:"State",location:"Owerri, Imo",state:"Imo",acceptsJUPEB:true,searchAliases:["imsu","imo state"],popularRank:22,courses:{
    "Medicine / Surgery":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:12,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Engineering":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Pharmacy":{minPoints:12,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
    "Nursing":{minPoints:11,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
  }},
  {name:"Ambrose Alli University",shortName:"AAU",tier:2,type:"State",location:"Ekpoma, Edo",state:"Edo",acceptsJUPEB:true,searchAliases:["aau","ekpoma","ambrose alli"],popularRank:23,courses:{
    "Medicine / Surgery":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:12,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Engineering":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Pharmacy":{minPoints:12,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
  }},
  {name:"Ebonyi State University",shortName:"EBSU",tier:2,type:"State",location:"Abakaliki, Ebonyi",state:"Ebonyi",acceptsJUPEB:true,searchAliases:["ebsu","ebonyi","abakaliki"],popularRank:24,courses:{
    "Medicine / Surgery":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:12,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Engineering":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Nursing":{minPoints:11,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
  }},
  // ── TIER 3: Private Universities ─────────────────────────────────────────────
  {name:"Olabisi Onabanjo University",shortName:"OOU",tier:2,type:"State",location:"Ago-Iwoye, Ogun",state:"Ogun",acceptsJUPEB:true,searchAliases:["oou","olabisi","ago iwoye","ogun state university"],popularRank:25,courses:{
    "Medicine / Surgery":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Pharmacy":{minPoints:12,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
    "Nursing":{minPoints:11,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:12,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Engineering":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:10,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:9,label:"Accessible",combination:["Mathematics","Economics","Government"]},
    "Mass Communication":{minPoints:9,label:"Accessible",combination:["Literature in English","Government","Economics"]},
    "Business Administration":{minPoints:9,label:"Accessible",combination:["Mathematics","Economics","Government"]},
  }},
  {name:"Ladoke Akintola University of Technology",shortName:"LAUTECH",tier:2,type:"State",location:"Ogbomoso, Oyo",state:"Oyo",acceptsJUPEB:true,searchAliases:["lautech","ogbomoso","oyo tech","ladoke"],popularRank:26,courses:{
    "Medicine / Surgery":{minPoints:14,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Pharmacy":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Engineering":{minPoints:13,label:"Competitive",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:12,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Architecture":{minPoints:12,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:10,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Agriculture":{minPoints:9,label:"Accessible",combination:["Biology","Chemistry","Agricultural Science"]},
  }},
  {name:"Niger Delta University",shortName:"NDU",tier:2,type:"State",location:"Wilberforce Island, Bayelsa",state:"Bayelsa",acceptsJUPEB:true,searchAliases:["ndu","niger delta","bayelsa","wilberforce"],popularRank:27,courses:{
    "Medicine / Surgery":{minPoints:12,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
    "Nursing":{minPoints:11,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:11,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Engineering":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:9,label:"Accessible",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:9,label:"Accessible",combination:["Mathematics","Economics","Government"]},
  }},
  {name:"Enugu State University of Science and Technology",shortName:"ESUT",tier:2,type:"State",location:"Enugu",state:"Enugu",acceptsJUPEB:true,searchAliases:["esut","enugu state","enugu"],popularRank:28,courses:{
    "Medicine / Surgery":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:11,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Engineering":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:9,label:"Accessible",combination:["Mathematics","Economics","Accounting"]},
    "Business Administration":{minPoints:8,label:"Accessible",combination:["Mathematics","Economics","Government"]},
  }},
  {name:"Nasarawa State University, Keffi",shortName:"NSUK",tier:2,type:"State",location:"Keffi, Nasarawa",state:"Nasarawa",acceptsJUPEB:true,searchAliases:["nsuk","keffi","nasarawa"],popularRank:29,courses:{
    "Law":{minPoints:11,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Medicine / Surgery":{minPoints:12,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
    "Engineering":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:9,label:"Accessible",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:9,label:"Accessible",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:9,label:"Accessible",combination:["Mathematics","Economics","Government"]},
  }},
  {name:"Tai Solarin University of Education",shortName:"TASUED",tier:2,type:"State",location:"Ijagun, Ogun",state:"Ogun",acceptsJUPEB:true,searchAliases:["tasued","tai solarin","ijagun","ogun education"],popularRank:30,courses:{
    "Education / Mathematics":{minPoints:9,label:"Accessible",combination:["Mathematics","Physics","Chemistry"]},
    "Education / Biology":{minPoints:9,label:"Accessible",combination:["Biology","Chemistry","Physics"]},
    "Education / English":{minPoints:9,label:"Accessible",combination:["Literature in English","Government","Economics"]},
    "Computer Science":{minPoints:9,label:"Accessible",combination:["Mathematics","Physics","Chemistry"]},
    "Economics":{minPoints:8,label:"Accessible",combination:["Mathematics","Economics","Government"]},
  }},
  {name:"Babcock University",shortName:"Babcock",tier:3,type:"Private",location:"Ilishan-Remo, Ogun",state:"Ogun",acceptsJUPEB:true,searchAliases:["babcock","ilishan"],popularRank:35,courses:{
    "Medicine / Surgery":{minPoints:14,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:12,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Computer Science":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:11,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:10,label:"Moderate",combination:["Mathematics","Economics","Government"]},
    "Mass Communication":{minPoints:10,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Nursing":{minPoints:12,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
  }},
  {name:"Bowen University",shortName:"Bowen",tier:3,type:"Private",location:"Iwo, Osun",state:"Osun",acceptsJUPEB:true,searchAliases:["bowen","iwo"],popularRank:16,courses:{
    "Medicine / Surgery":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:12,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Computer Science":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:10,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Nursing":{minPoints:11,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
  }},
  {name:"Afe Babalola University",shortName:"ABUAD",tier:3,type:"Private",location:"Ado-Ekiti, Ekiti",state:"Ekiti",acceptsJUPEB:true,searchAliases:["abuad","afe babalola"],popularRank:17,courses:{
    "Medicine / Surgery":{minPoints:14,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:13,label:"Competitive",combination:["Literature in English","Government","Economics"]},
    "Engineering":{minPoints:12,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Pharmacy":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Accounting":{minPoints:10,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
  }},
  {name:"Redeemer's University",shortName:"RUN",tier:3,type:"Private",location:"Ede, Osun",state:"Osun",acceptsJUPEB:true,searchAliases:["run","redeemers","ede"],popularRank:25,courses:{
    "Medicine / Surgery":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:12,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Computer Science":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:10,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:10,label:"Moderate",combination:["Mathematics","Economics","Government"]},
    "Mass Communication":{minPoints:9,label:"Moderate",combination:["Literature in English","Government","Economics"]},
  }},
  {name:"Crawford University",shortName:"Crawford",tier:3,type:"Private",location:"Igbesa, Ogun",state:"Ogun",acceptsJUPEB:true,searchAliases:["crawford","igbesa","faith"],popularRank:26,courses:{
    "Law":{minPoints:11,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Computer Science":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:9,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:9,label:"Moderate",combination:["Mathematics","Economics","Government"]},
    "Mass Communication":{minPoints:9,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Nursing":{minPoints:10,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
  }},
  {name:"Crescent University",shortName:"Crescent",tier:3,type:"Private",location:"Abeokuta, Ogun",state:"Ogun",acceptsJUPEB:true,searchAliases:["crescent","abeokuta private"],popularRank:27,courses:{
    "Law":{minPoints:11,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Computer Science":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:9,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:9,label:"Moderate",combination:["Mathematics","Economics","Government"]},
  }},
  {name:"Ajayi Crowther University",shortName:"ACU",tier:3,type:"Private",location:"Oyo, Oyo",state:"Oyo",acceptsJUPEB:true,searchAliases:["acu","ajayi crowther"],popularRank:28,courses:{
    "Law":{minPoints:11,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Computer Science":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:10,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Mass Communication":{minPoints:9,label:"Moderate",combination:["Literature in English","Government","Economics"]},
  }},
  {name:"Lead City University",shortName:"LCU",tier:3,type:"Private",location:"Ibadan, Oyo",state:"Oyo",acceptsJUPEB:true,searchAliases:["lcu","lead city"],popularRank:29,courses:{
    "Law":{minPoints:11,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Computer Science":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:9,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Mass Communication":{minPoints:9,label:"Moderate",combination:["Literature in English","Government","Economics"]},
  }},
  {name:"Caleb University",shortName:"Caleb",tier:3,type:"Private",location:"Lagos",state:"Lagos",acceptsJUPEB:true,searchAliases:["caleb"],popularRank:30,courses:{
    "Law":{minPoints:11,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Computer Science":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:9,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Mass Communication":{minPoints:9,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Economics":{minPoints:9,label:"Moderate",combination:["Mathematics","Economics","Government"]},
  }},
  {name:"Landmark University",shortName:"LMU",tier:3,type:"Private",location:"Omu-Aran, Kwara",state:"Kwara",acceptsJUPEB:true,searchAliases:["lmu","landmark","omu aran"],popularRank:31,courses:{
    "Engineering":{minPoints:12,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:10,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:10,label:"Moderate",combination:["Mathematics","Economics","Government"]},
    "Nursing":{minPoints:11,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
    "Mass Communication":{minPoints:9,label:"Moderate",combination:["Literature in English","Government","Economics"]},
  }},
  {name:"Benson Idahosa University",shortName:"BIU",tier:3,type:"Private",location:"Benin City, Edo",state:"Edo",acceptsJUPEB:true,searchAliases:["biu","benson idahosa","idahosa","benin private"],popularRank:36,courses:{
    "Medicine / Surgery":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:11,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Computer Science":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:9,label:"Accessible",combination:["Mathematics","Economics","Accounting"]},
    "Business Administration":{minPoints:9,label:"Accessible",combination:["Mathematics","Economics","Government"]},
    "Mass Communication":{minPoints:9,label:"Accessible",combination:["Literature in English","Government","Economics"]},
  }},
  {name:"Achievers University",shortName:"AUO",tier:3,type:"Private",location:"Owo, Ondo",state:"Ondo",acceptsJUPEB:true,searchAliases:["achievers","owo","ondo private"],popularRank:37,courses:{
    "Law":{minPoints:10,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Computer Science":{minPoints:9,label:"Accessible",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:9,label:"Accessible",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:9,label:"Accessible",combination:["Mathematics","Economics","Government"]},
    "Business Administration":{minPoints:8,label:"Accessible",combination:["Mathematics","Economics","Government"]},
  }},
  {name:"Bells University of Technology",shortName:"Bells",tier:3,type:"Private",location:"Ota, Ogun",state:"Ogun",acceptsJUPEB:true,searchAliases:["bells","ota ogun","bells tech"],popularRank:38,courses:{
    "Engineering":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:9,label:"Accessible",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:9,label:"Accessible",combination:["Mathematics","Economics","Government"]},
    "Business Administration":{minPoints:8,label:"Accessible",combination:["Mathematics","Economics","Government"]},
  }},
  {name:"Fountain University",shortName:"FUO",tier:3,type:"Private",location:"Oshogbo, Osun",state:"Osun",acceptsJUPEB:true,searchAliases:["fountain","oshogbo private","fountain osun"],popularRank:39,courses:{
    "Law":{minPoints:10,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Computer Science":{minPoints:9,label:"Accessible",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:9,label:"Accessible",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:9,label:"Accessible",combination:["Mathematics","Economics","Government"]},
    "Business Administration":{minPoints:8,label:"Accessible",combination:["Mathematics","Economics","Government"]},
  }},
  {name:"Hezekiah University",shortName:"HU",tier:3,type:"Private",location:"Umudi, Imo",state:"Imo",acceptsJUPEB:true,searchAliases:["hezekiah","umudi","imo private"],popularRank:40,courses:{
    "Law":{minPoints:10,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Computer Science":{minPoints:9,label:"Accessible",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:9,label:"Accessible",combination:["Mathematics","Economics","Accounting"]},
    "Business Administration":{minPoints:8,label:"Accessible",combination:["Mathematics","Economics","Government"]},
  }},
  {name:"Wellspring University",shortName:"WU",tier:3,type:"Private",location:"Irhirhi, Edo",state:"Edo",acceptsJUPEB:true,searchAliases:["wellspring","irhirhi","edo private"],popularRank:41,courses:{
    "Law":{minPoints:10,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Computer Science":{minPoints:9,label:"Accessible",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:9,label:"Accessible",combination:["Mathematics","Economics","Accounting"]},
    "Business Administration":{minPoints:8,label:"Accessible",combination:["Mathematics","Economics","Government"]},
  }},
  {name:"Kwararafa University",shortName:"KWU",tier:3,type:"Private",location:"Wukari, Taraba",state:"Taraba",acceptsJUPEB:true,searchAliases:["kwararafa","wukari","taraba"],popularRank:42,courses:{
    "Law":{minPoints:10,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Computer Science":{minPoints:9,label:"Accessible",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:9,label:"Accessible",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:9,label:"Accessible",combination:["Mathematics","Economics","Government"]},
    "Business Administration":{minPoints:8,label:"Accessible",combination:["Mathematics","Economics","Government"]},
  }},
  {name:"Paul University",shortName:"PU",tier:3,type:"Private",location:"Awka, Anambra",state:"Anambra",acceptsJUPEB:true,searchAliases:["paul university","awka private","paul awka"],popularRank:43,courses:{
    "Law":{minPoints:10,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Computer Science":{minPoints:9,label:"Accessible",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:9,label:"Accessible",combination:["Mathematics","Economics","Accounting"]},
    "Business Administration":{minPoints:8,label:"Accessible",combination:["Mathematics","Economics","Government"]},
  }},
  // ── NON-JUPEB — searchable, shows warning ────────────────────────────────────
  {name:"University of Calabar",shortName:"UNICAL",tier:1,type:"Federal",location:"Calabar, Cross River",state:"Cross River",acceptsJUPEB:true,searchAliases:["unical","calabar","cross river","cal"],popularRank:10,courses:{
    "Medicine / Surgery":{minPoints:16,label:"Very Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:14,label:"Very Competitive",combination:["Literature in English","Government","Economics"]},
    "Pharmacy":{minPoints:15,label:"Very Competitive",combination:["Biology","Chemistry","Physics"]},
    "Engineering":{minPoints:13,label:"Competitive",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:12,label:"Competitive",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:12,label:"Competitive",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:12,label:"Competitive",combination:["Mathematics","Economics","Government"]},
    "Mass Communication":{minPoints:12,label:"Competitive",combination:["Literature in English","Government","Economics"]},
    "Nursing":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
  }},
  {name:"University of Jos",shortName:"UNIJOS",tier:1,type:"Federal",location:"Jos, Plateau",state:"Plateau",acceptsJUPEB:true,searchAliases:["unijos","jos","plateau"],popularRank:11,courses:{
    "Medicine / Surgery":{minPoints:15,label:"Very Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:13,label:"Competitive",combination:["Literature in English","Government","Economics"]},
    "Pharmacy":{minPoints:14,label:"Very Competitive",combination:["Biology","Chemistry","Physics"]},
    "Engineering":{minPoints:12,label:"Competitive",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:12,label:"Competitive",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:11,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:11,label:"Moderate",combination:["Mathematics","Economics","Government"]},
    "Nursing":{minPoints:12,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
  }},
  {name:"Bayero University, Kano",shortName:"BUK",tier:1,type:"Federal",location:"Kano, Kano",state:"Kano",acceptsJUPEB:true,searchAliases:["buk","bayero","kano"],popularRank:12,courses:{
    "Medicine / Surgery":{minPoints:15,label:"Very Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:13,label:"Competitive",combination:["Literature in English","Government","Economics"]},
    "Engineering":{minPoints:12,label:"Competitive",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:12,label:"Competitive",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:11,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:11,label:"Moderate",combination:["Mathematics","Economics","Government"]},
  }},
  {name:"Federal University of Technology, Minna",shortName:"FUTMinna",tier:1,type:"Federal",location:"Minna, Niger",state:"Niger",acceptsJUPEB:true,searchAliases:["futminna","minna","niger state","fut minna"],popularRank:13,courses:{
    "Engineering":{minPoints:13,label:"Competitive",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:13,label:"Competitive",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:11,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:11,label:"Moderate",combination:["Mathematics","Economics","Government"]},
    "Agriculture":{minPoints:10,label:"Moderate",combination:["Biology","Chemistry","Agricultural Science"]},
  }},
  {name:"Adekunle Ajasin University",shortName:"AAUA",tier:2,type:"State",location:"Akungba-Akoko, Ondo",state:"Ondo",acceptsJUPEB:true,searchAliases:["aaua","adekunle ajasin","akungba","akoko","ondo state"],popularRank:19,courses:{
    "Law":{minPoints:13,label:"Competitive",combination:["Literature in English","Government","Economics"]},
    "Medicine / Surgery":{minPoints:14,label:"Very Competitive",combination:["Biology","Chemistry","Physics"]},
    "Pharmacy":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Engineering":{minPoints:12,label:"Competitive",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:11,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:11,label:"Moderate",combination:["Mathematics","Economics","Government"]},
    "Mass Communication":{minPoints:11,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Nursing":{minPoints:12,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
  }},
  {name:"Benue State University",shortName:"BSU",tier:2,type:"State",location:"Makurdi, Benue",state:"Benue",acceptsJUPEB:true,searchAliases:["bsu","benue","makurdi"],popularRank:31,courses:{
    "Law":{minPoints:12,label:"Competitive",combination:["Literature in English","Government","Economics"]},
    "Medicine / Surgery":{minPoints:14,label:"Very Competitive",combination:["Biology","Chemistry","Physics"]},
    "Engineering":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:10,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:10,label:"Moderate",combination:["Mathematics","Economics","Government"]},
  }},
  {name:"Kaduna State University",shortName:"KASU",tier:2,type:"State",location:"Kaduna, Kaduna",state:"Kaduna",acceptsJUPEB:true,searchAliases:["kasu","kaduna state"],popularRank:32,courses:{
    "Law":{minPoints:12,label:"Competitive",combination:["Literature in English","Government","Economics"]},
    "Engineering":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:10,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:10,label:"Moderate",combination:["Mathematics","Economics","Government"]},
    "Mass Communication":{minPoints:10,label:"Moderate",combination:["Literature in English","Government","Economics"]},
  }},
  {name:"Al-Hikmah University",shortName:"Al-Hikmah",tier:3,type:"Private",location:"Ilorin, Kwara",state:"Kwara",acceptsJUPEB:true,searchAliases:["al hikmah","alhikmah","hikmah","ilorin private","kwara private"],popularRank:33,courses:{
    "Law":{minPoints:11,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Computer Science":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:9,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:9,label:"Moderate",combination:["Mathematics","Economics","Government"]},
    "Mass Communication":{minPoints:9,label:"Moderate",combination:["Literature in English","Government","Economics"]},
  }},
  {name:"Madonna University",shortName:"Madonna",tier:3,type:"Private",location:"Elele, Rivers",state:"Rivers",acceptsJUPEB:true,searchAliases:["madonna","elele","rivers private","okija"],popularRank:34,courses:{
    "Medicine / Surgery":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Pharmacy":{minPoints:12,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Nursing":{minPoints:11,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:11,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Computer Science":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:9,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
  }},
  {name:"Godfrey Okoye University",shortName:"GO Uni",tier:3,type:"Private",location:"Enugu, Enugu",state:"Enugu",acceptsJUPEB:true,searchAliases:["godfrey okoye","go uni","gouni","enugu private","gou"],popularRank:35,courses:{
    "Law":{minPoints:11,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Computer Science":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:10,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:9,label:"Moderate",combination:["Mathematics","Economics","Government"]},
    "Mass Communication":{minPoints:9,label:"Moderate",combination:["Literature in English","Government","Economics"]},
  }},
  {name:"Gregory University",shortName:"GUU",tier:3,type:"Private",location:"Uturu, Abia",state:"Abia",acceptsJUPEB:true,searchAliases:["gregory","guu","uturu","abia private"],popularRank:43,courses:{
    "Law":{minPoints:10,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Computer Science":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:9,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:9,label:"Moderate",combination:["Mathematics","Economics","Government"]},
  }},
  {name:"Veritas University",shortName:"VERITAS",tier:3,type:"Private",location:"Abuja, FCT",state:"FCT",acceptsJUPEB:true,searchAliases:["veritas","abuja private","fct private"],popularRank:44,courses:{
    "Law":{minPoints:11,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Computer Science":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:10,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:9,label:"Moderate",combination:["Mathematics","Economics","Government"]},
    "Mass Communication":{minPoints:9,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Philosophy":{minPoints:9,label:"Moderate",combination:["Literature in English","Government","CRS"]},
  }},
  {name:"Mountain Top University",shortName:"MTU",tier:3,type:"Private",location:"Ibafo, Ogun",state:"Ogun",acceptsJUPEB:true,searchAliases:["mountain top","mtu","ibafo","ogun private","mtu ogun"],popularRank:45,courses:{
    "Computer Science":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:9,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:9,label:"Moderate",combination:["Mathematics","Economics","Government"]},
    "Mass Communication":{minPoints:9,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Nursing":{minPoints:10,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
  }},
  {name:"Joseph Ayo Babalola University",shortName:"JABU",tier:3,type:"Private",location:"Ikeji-Arakeji, Osun",state:"Osun",acceptsJUPEB:true,searchAliases:["jabu","joseph ayo babalola","ikeji","osun private","jab university"],popularRank:46,courses:{
    "Law":{minPoints:10,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Computer Science":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:9,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:9,label:"Moderate",combination:["Mathematics","Economics","Government"]},
    "Nursing":{minPoints:10,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
  }},
  {name:"Adeleke University",shortName:"Adeleke",tier:3,type:"Private",location:"Ede, Osun",state:"Osun",acceptsJUPEB:true,searchAliases:["adeleke","ede osun","osun private 2"],popularRank:47,courses:{
    "Law":{minPoints:10,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Computer Science":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:9,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:9,label:"Moderate",combination:["Mathematics","Economics","Government"]},
    "Mass Communication":{minPoints:9,label:"Moderate",combination:["Literature in English","Government","Economics"]},
  }},
  {name:"Caritas University",shortName:"Caritas",tier:3,type:"Private",location:"Amorji-Nike, Enugu",state:"Enugu",acceptsJUPEB:true,searchAliases:["caritas","amorji","enugu catholic","caritas enugu"],popularRank:48,courses:{
    "Law":{minPoints:10,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Computer Science":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:9,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:9,label:"Moderate",combination:["Mathematics","Economics","Government"]},
  }},
  {name:"Elizade University",shortName:"Elizade",tier:3,type:"Private",location:"Ilara-Mokin, Ondo",state:"Ondo",acceptsJUPEB:true,searchAliases:["elizade","ilara mokin","ondo private 2"],popularRank:49,courses:{
    "Law":{minPoints:10,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Computer Science":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:9,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Mass Communication":{minPoints:9,label:"Moderate",combination:["Literature in English","Government","Economics"]},
  }},
  {name:"Kings University",shortName:"Kings",tier:3,type:"Private",location:"Ode-Omu, Osun",state:"Osun",acceptsJUPEB:true,searchAliases:["kings university","ode omu","kings osun"],popularRank:50,courses:{
    "Medicine / Surgery":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:11,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Computer Science":{minPoints:10,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Accounting":{minPoints:10,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:9,label:"Moderate",combination:["Mathematics","Economics","Government"]},
  }},
  {name:"Federal University Lafia",shortName:"FUL",tier:2,type:"Federal",location:"Lafia, Nasarawa",state:"Nasarawa",acceptsJUPEB:true,searchAliases:["ful","lafia","nasarawa","federal university lafia"],popularRank:51,courses:{
    "Medicine / Surgery":{minPoints:13,label:"Competitive",combination:["Biology","Chemistry","Physics"]},
    "Law":{minPoints:12,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Engineering":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Computer Science":{minPoints:11,label:"Moderate",combination:["Mathematics","Physics","Chemistry"]},
    "Pharmacy":{minPoints:12,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
    "Accounting":{minPoints:10,label:"Moderate",combination:["Mathematics","Economics","Accounting"]},
    "Economics":{minPoints:10,label:"Moderate",combination:["Mathematics","Economics","Government"]},
    "Mass Communication":{minPoints:10,label:"Moderate",combination:["Literature in English","Government","Economics"]},
    "Nursing":{minPoints:11,label:"Moderate",combination:["Biology","Chemistry","Physics"]},
    "Agricultural Science":{minPoints:10,label:"Moderate",combination:["Biology","Chemistry","Agricultural Science"]},
  }},
  {name:"Covenant University",shortName:"Covenant",tier:3,type:"Private",location:"Ota, Ogun",state:"Ogun",acceptsJUPEB:false,searchAliases:["covenant","ota","winners"],popularRank:99,jupebWarning:"Covenant University runs its own foundation programme and does not currently accept JUPEB through the standard pathway. Check their admissions portal directly.",courses:{}},
  {name:"Pan-Atlantic University",shortName:"PAU",tier:3,type:"Private",location:"Lagos",state:"Lagos",acceptsJUPEB:false,searchAliases:["pau","pan atlantic","lagos business school"],popularRank:99,jupebWarning:"Pan-Atlantic University does not currently accept JUPEB. Consider their direct entry options.",courses:{}},
  {name:"American University of Nigeria",shortName:"AUN",tier:3,type:"Private",location:"Yola, Adamawa",state:"Adamawa",acceptsJUPEB:false,searchAliases:["aun","american university","yola"],popularRank:99,jupebWarning:"AUN follows a US-style admissions process and does not currently accept JUPEB.",courses:{}},
];

const getRequiredPoints=(shortName,course)=>{const u=UNIVERSITIES_DATA.find(x=>x.shortName===shortName);return u?.courses[course]?.minPoints||13;};
const getPreferredSubjects=(shortName,course)=>{const u=UNIVERSITIES_DATA.find(x=>x.shortName===shortName);return u?.courses[course]?.combination||[];};
const getUnisForCourse=course=>UNIVERSITIES_DATA.filter(u=>u.acceptsJUPEB&&u.courses[course]);
const getTierLabel=tier=>tier===1?"Federal Universities":tier===2?"State Universities":"Private Universities";
const searchUniversities=(query,courseFilter=null)=>{
  const q=(query||"").trim().toLowerCase();
  return UNIVERSITIES_DATA.filter(u=>{
    if(!q)return true;
    return(
      u.name.toLowerCase().includes(q)||
      u.shortName.toLowerCase().includes(q)||
      u.location.toLowerCase().includes(q)||
      (u.state||"").toLowerCase().includes(q)||
      (u.searchAliases||[]).some(a=>a.toLowerCase().includes(q))
    );
  }).sort((a,b)=>{
    // Course-matching universities come first
    const aMatch=courseFilter?!!a.courses[courseFilter]:true;
    const bMatch=courseFilter?!!b.courses[courseFilter]:true;
    if(aMatch&&!bMatch)return -1;
    if(!aMatch&&bMatch)return 1;
    return(a.popularRank||99)-(b.popularRank||99);
  });
};
const IDB = {
  _db: null,
  async open() {
    if (this._db) return this._db;
    return new Promise((res, rej) => {
      const req = indexedDB.open("crediq_v1", 1);
      req.onupgradeneeded = e => { e.target.result.createObjectStore("cache", { keyPath:"key" }); };
      req.onsuccess = e => { this._db = e.target.result; res(this._db); };
      req.onerror = () => rej(req.error);
    });
  },
  async get(key) {
    try {
      const db = await this.open();
      return new Promise(res => {
        const req = db.transaction("cache","readonly").objectStore("cache").get(key);
        req.onsuccess = () => {
          const r = req.result;
          // Bumped from 24h to 7 days — questions change rarely (new ones added
          // occasionally, not constantly), and this cache is the single biggest
          // lever on Firestore read volume: a full re-fetch of a subject's
          // question bank is hundreds to low-thousands of document reads, and
          // that was happening for every student once per day. At 460+ students,
          // even a modest fraction re-fetching on the same day can blow through
          // the entire 50,000/day free-tier quota on its own — which is what
          // caused today's ~14hr outage. A student will now go up to a week
          // between full refetches instead of one day.
          res(r && Date.now()-r.ts < 7*24*60*60*1000 ? r.data : null);
        };
        req.onerror = () => res(null);
      });
    } catch { return null; }
  },
  async set(key, data) {
    try {
      const db = await this.open();
      return new Promise(res => {
        const tx = db.transaction("cache","readwrite");
        tx.objectStore("cache").put({ key, data, ts:Date.now() });
        tx.oncomplete = () => res(true);
        tx.onerror = () => res(false);
      });
    } catch { return false; }
  }
};

// ─── STREAK SYSTEM (localStorage) ────────────────────────────────────────────
const Streak = {
  get() {
    const _uid=localStorage.getItem("cq_current_uid")||"anon";
    const last = localStorage.getItem("cq_sd_"+_uid);
    const count = parseInt(localStorage.getItem("cq_sc_"+_uid) || "0");
    const today = new Date().toDateString();
    const yesterday = new Date(Date.now()-86400000).toDateString();
    if (last === today) return { count, studiedToday:true };
    if (last === yesterday) return { count, studiedToday:false };
    return { count:0, studiedToday:false };
  },
  bump() {
    const today = new Date().toDateString();
    const { count, studiedToday } = this.get();
    const newCount = studiedToday ? count : count+1;
    const _uid2=localStorage.getItem("cq_current_uid")||"anon";
    localStorage.setItem("cq_sd_"+_uid2, today);
    localStorage.setItem("cq_sc_"+_uid2, String(newCount));
    return newCount;
  }
};

// ─── SESSION PROTECTION (localStorage only tonight — wire to Firestore tmrw) ──
const Session = {
  generate() {
    const id = Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem("cq_session_id", id);
    return id;
  },
  get() { return localStorage.getItem("cq_session_id"); },
  clear() { localStorage.removeItem("cq_session_id"); }
};

// ─── DRILL CAP — free users get 5 drill sessions per week ────────────────────
const DrillCap={
  KEY:"cq_drill_week_",
  getMonday(){
    const d=new Date();d.setHours(0,0,0,0);
    const day=d.getDay();
    d.setDate(d.getDate()-(day===0?6:day-1));
    return d.toDateString();
  },
  get(uid){
    try{
      const raw=localStorage.getItem(this.KEY+uid);
      if(!raw)return{count:0,week:this.getMonday()};
      const data=JSON.parse(raw);
      if(data.week!==this.getMonday())return{count:0,week:this.getMonday()};
      return data;
    }catch{return{count:0,week:this.getMonday()};}
  },
  increment(uid){
    const data=this.get(uid);
    const updated={count:data.count+1,week:this.getMonday()};
    try{localStorage.setItem(this.KEY+uid,JSON.stringify(updated));}catch{}
    return updated.count;
  },
  check(uid){
    const data=this.get(uid);
    return{used:data.count,remaining:Math.max(0,5-data.count),allowed:data.count<5};
  }
};

// ─── HELPERS ──────────────────────────────────────────────────────────────────
const getFuture = c => FUTURES[c]||"Graduate";
const getGreet = () => { const h=new Date().getHours(); if(h>=22||h<4)return"Still at it,"; return h<12?"Good morning":h<17?"Good afternoon":"Good evening"; };
const grade = pct => pct>=70?"A":pct>=60?"B":pct>=50?"C":pct>=45?"D":"F";
const shareGrade = pct => pct>=90?"A+":pct>=70?"A":pct>=60?"B":pct>=50?"C":pct>=45?"D":"F";
const gradeColor = (g,T) => g==="A"?T.success:g==="B"?T.gold:(g==="C"||g==="D")?T.warn:T.danger;
const makeRef = uid => "CQ"+uid.slice(0,6).toUpperCase();

function daysUntil(dateStr) {
  const target = new Date(dateStr);
  const now = new Date();
  target.setHours(0,0,0,0); now.setHours(0,0,0,0);
  return Math.max(0, Math.ceil((target-now)/(1000*60*60*24)));
}

function getNextExam(userSubjects) {
  const today = new Date(); today.setHours(0,0,0,0);
  for (const entry of JUPEB_TIMETABLE) {
    const d = new Date(entry.date); d.setHours(0,0,0,0);
    if (d >= today && entry.subjects.some(s => userSubjects.includes(s))) {
      return { ...entry, days: Math.ceil((d-today)/(1000*60*60*24)) };
    }
  }
  return null;
}

function calcMastery(history, subject) {
  const relevant = history.filter(h=>h.subject===subject);
  if (!relevant.length) return 0;
  const avg = recentSubjectAccuracy(relevant);
  return Math.min(95, Math.round(avg*0.85 + Math.min(relevant.length*2,15)));
}

const STEM_SUBJECTS=["Physics","Chemistry","Mathematics","Biology","Economics","Geography","Agriculture","English"];
const RELIGIOUS_TERMS=["jahiliyyah","prophet","muhammad","quran","allah","islamic","madinah","makkah","mecca","medina","hadith","sunnah","caliphate","hijra","ukaz","taif","arafah","mosque","siffin","khadijah","uthman","abubakar","imam bukhari","nawawi","surah","umrah","hajj","salat","zakat","tawhid","shirk","aqeedah","baptism","crucifixion","apostle","genesis","exodus","deuteronomy","leviticus","old testament","new testament","holy ghost","holy spirit","ten commandments","passover","resurrection of","sermon on the mount"];
// Normalizes an answer key before comparison so formatting drift in question-bank
// data (case, whitespace, stray punctuation like "A." or "a)") never silently
// marks a genuinely correct answer as wrong.
function normAnswerKey(a){
  if(a===undefined||a===null)return "";
  const s=String(a).trim().toUpperCase();
  const m=s.match(/^([A-D])/); // grab leading option letter if present amid punctuation
  return m?m[1]:s;
}
function answersMatch(userAnswer,correctAnswer){
  return normAnswerKey(userAnswer)===normAnswerKey(correctAnswer);
}

// ─── SEMANTIC MISMATCH DETECTION ───────────────────────────────────────────────
// Catches what the structural audit can't: correctAnswer points to a REAL
// option key, but the wrong one — usually because option order got shuffled
// during question-bank upload without correctAnswer being remapped to follow.
const STOPWORDS=new Set(["the","a","an","is","was","were","are","of","in","on","at","to","and","or",
  "but","by","with","for","as","that","this","these","those","it","its","his","her","their","he","she",
  "they","which","who","whom","from","be","been","being","not","no","so","if","then","than","because",
  "due","during","after","before","when","where","what","how","why","did","do","does","having","has",
  "had","will","would","should","could","can","may","might","one","also","such","into","over","under"]);

function stem(w){
  // basic singular/plural normalization — "sandals"→"sandal", "kings"→"king"
  if(w.length>4&&w.endsWith("es"))return w.slice(0,-2);
  if(w.length>3&&w.endsWith("s")&&!w.endsWith("ss"))return w.slice(0,-1);
  return w;
}
function tokenize(text){
  return(text||"").toLowerCase().replace(/[^a-z0-9\s]/g," ").split(/\s+/)
    .filter(w=>w.length>=3&&!STOPWORDS.has(w)).map(stem);
}
// Coverage = what fraction of THIS option's own words appear in the explanation.
// Using coverage instead of a raw count means short options (many quiz options
// are a single word like "Sandal" or "Staff") can still score a clean 100%
// match instead of being unfairly penalized against longer options.
// Word-overlap scoring only works for prose-style answers ("Sandal", "Federalism").
// It breaks on numbers, currency, and short technical codes — a single garbled
// character ("₦12,418" → "W12418") or a missing space ("IAS2" vs "IAS 2") is
// enough to flip the result, and numbers merely MENTIONED in an explanation's
// working (e.g. an input value) can outscore the actual computed answer.
// So: skip the semantic check entirely when most of a question's options look
// numeric/currency/code-like — that's a different problem needing a different
// tool (recomputing the answer, not comparing words), not something we should
// guess at with prose-matching.
function looksNumericOrCode(text){
  const s=String(text||"").trim();
  if(!s)return true;
  if(/^[₦$#]?[\d,]+(\.\d+)?%?$/.test(s))return true;       // ₦12,418 · 20,000 · 10% · 648
  if(/^[A-Za-z]{1,6}[\s-]?\d{1,6}$/.test(s))return true;    // IAS2 · IAS 15 · IFRS 9 · M648 · W12418
  if(s.replace(/[^0-9]/g,"").length/Math.max(1,s.length)>0.4)return true; // digit-heavy strings
  return false;
}

// ─── NUMERIC ANSWER CHECKER ─────────────────────────────────────────────────
// Two different techniques for the two ways numeric/code answers break —
// word-overlap can't handle either one, so this isn't a variant of that check,
// it's a separate tool:
//
// A) CURRENCY/NUMBER options → find the LAST "= <number>" in the explanation
//    (the final computed result in a step-by-step working) and compare
//    DIGITS ONLY — this survives OCR corruption too, since "₦12,418" stored
//    as "W12418" still normalizes to the same digit string "12418".
// B) CODE-STYLE options ("IAS2", "IAS 15") → strip ALL whitespace from both
//    the option and the explanation, then check literal substring containment
//    — this survives spacing differences that break word-tokenization
//    ("IAS2" vs "IAS 2" look identical once spaces are stripped).
//
// Both are deliberately conservative: ambiguous cases return null (skip)
// rather than force a guess.
function isCurrencyOrNumber(s){
  const t=String(s||"").trim();
  if(/^[₦$#]?[\d,]+(\.\d+)?%?$/.test(t))return true;       // clean: ₦12,418 · 20,000 · 10%
  if(/^[A-Za-z][\d,]{3,}$/.test(t))return true;             // 1 garbled currency symbol + 3+ digit amount: W12418 · M648
  return false;
}
function isCodeLike(s){
  return/^[A-Za-z]{2,6}[\s-]?\d{1,6}$/.test(String(s||"").trim()); // real codes need 2+ letters: IAS2 · IAS 15 · IFRS 9
}
function digitsOnly(s){return String(s||"").replace(/[^\d]/g,"");}
function compactAlnum(s){return String(s||"").toLowerCase().replace(/[^a-z0-9]/g,"");}

function extractFinalComputedNumber(text){
  const matches=[...String(text||"").matchAll(/=\s*[₦$#]?\s*[\d][\d,]*\.?\d*%?/g)];
  if(!matches.length)return null;
  const last=matches[matches.length-1][0];
  const digits=digitsOnly(last);
  return digits.length?digits:null;
}

function checkNumericMismatch(q,ca){
  const entries=Object.entries(q.options);
  if(!entries.length)return null;
  const allCurrency=entries.every(([,v])=>isCurrencyOrNumber(v));
  const allCode=entries.every(([,v])=>isCodeLike(v));

  if(allCurrency){
    const target=extractFinalComputedNumber(q.explanation);
    if(!target)return null;
    const matches=entries.filter(([,v])=>digitsOnly(v)===target);
    if(matches.length!==1)return null; // ambiguous or nothing matched exactly — don't guess
    const[bestKey]=matches[0];
    if(normAnswerKey(bestKey)===ca)return null; // already correct
    return{suggestedKey:bestKey,method:"Computed value",evidence:`Explanation computes to ${target}`};
  }

  if(allCode){
    const compactExp=compactAlnum(q.explanation);
    if(compactExp.length<10)return null; // too little explanation text to trust
    const matches=entries.filter(([,v])=>{const c=compactAlnum(v);return c.length>=3&&compactExp.includes(c);});
    if(matches.length!==1)return null; // ambiguous — 0 or 2+ codes found verbatim in explanation
    const[bestKey]=matches[0];
    if(normAnswerKey(bestKey)===ca)return null;
    return{suggestedKey:bestKey,method:"Code match",evidence:`"${q.options[bestKey]}" appears in the explanation`};
  }

  return null; // mixed option types — too ambiguous to auto-check
}

// ─── THEORY CONTENT AUDIT ────────────────────────────────────────────────────
// The MCQ answer-key audit above requires q.options and skips everything else —
// meaning theoryQuestions has NEVER actually been scanned by anything. This
// catches the three ways a theory question breaks in a way that's invisible
// until a student hits it live:
//   1. Empty question text — the student sees nothing to answer.
//   2. No gradable model answer anywhere (main answer AND every subQuestion
//      answer are empty) — self-mark reveal has nothing to show, AI grading
//      has nothing to compare against.
//   3. Question text that's mostly raw numeric/table data with no
//      instructional verb — a data table got stored as if it WERE the
//      question, instead of being reference material attached to one.
function checkTheoryContentIssues(q){
  const issues=[];
  const qt=(q.question||"").trim();
  if(!qt){
    issues.push("Empty question text");
  }else{
    const nonSpace=qt.replace(/\s/g,"");
    const digitLike=(qt.match(/[\d.,]/g)||[]).length;
    const digitRatio=nonSpace.length?digitLike/nonSpace.length:0;
    const hasInstructionVerb=/\b(calculate|find|determine|using|given|state|explain|define|describe|evaluate|solve|show|prove|derive|compute|what|why|how|discuss|list|outline|identify|compare|analyse|analyze|write|draw|sketch|name|give|distinguish|differentiate|illustrate|account|justify)\b/i.test(qt);
    if(digitRatio>0.55&&qt.length>15&&!hasInstructionVerb){
      issues.push("Looks like raw data/table with no instruction");
    }
  }
  const mainAnswerEmpty=!q.answer||!String(q.answer).trim();
  const subAnswers=(q.subQuestions||[]).map(sq=>sq.answer);
  const hasAnySubAnswer=subAnswers.some(a=>a&&String(a).trim());
  if(mainAnswerEmpty&&!hasAnySubAnswer){
    issues.push("No gradable model answer found");
  }
  return issues;
}

function optionCoverage(explanationTokenSet,optionText){
  const optTokens=tokenize(optionText);
  if(!optTokens.length)return 0;
  let matched=0;
  optTokens.forEach(t=>{if(explanationTokenSet.has(t))matched++;});
  return matched/optTokens.length; // 0..1 — fraction of this option's words found in the explanation
}
function isUsableQuestion(q){
  if(q.hasDiagram===true&&!q.diagramUrl)return false;
  if(STEM_SUBJECTS.includes(q.subject||"")){
    const text=(q.question||q.text||q.q||"").toLowerCase();
    const topic=(q.topic||q.subtopic||"").toLowerCase();
    const allText=text+" "+topic;
    if(RELIGIOUS_TERMS.some(kw=>allText.includes(kw)))return false;
    // Also filter by topic name directly
    if(topic.includes("quran")||topic.includes("islamic")||topic.includes("irs")||topic.includes("christian")||topic.includes("bible")||topic.includes("crs"))return false;
  }
  return true;
}
function getAllQuestionsForSubject(QB,subject) {
  if (!QB[subject]) return [];
  return Object.values(QB[subject]).flat().filter(isUsableQuestion);
}
// Looks a set of question ids up across every subject in QB, regardless of
// which subject/year config produced them originally — used to rebuild an
// interrupted session's exact question set from just its ids.
function findQuestionsByIds(QB,ids){
  if(!ids||!ids.length)return[];
  const byId={};
  Object.keys(QB).forEach(subj=>{
    getAllQuestionsForSubject(QB,subj).forEach(q=>{if(q.id!=null&&byId[q.id]===undefined)byId[q.id]=q;});
  });
  return ids.map(id=>byId[id]).filter(Boolean);
}

// ─── Interrupted-session recovery (localStorage) ──────────────────────────
// A practice/exam session is saved after every answer/navigation so closing
// the app mid-session (not just backgrounding it) doesn't lose progress.
const RESUME_SESSION_KEY="crediq_resume_session_v1";
const RESUME_SESSION_MAX_AGE_MS=12*60*60*1000; // 12h — older than this, treat as stale
const RESUME_AUTO_THRESHOLD_MS=30*60*1000; // 30min — under this, resume silently instead of asking
function saveResumeSnapshot(snap){
  try{localStorage.setItem(RESUME_SESSION_KEY,JSON.stringify(snap));}catch{}
}
function loadResumeSnapshot(){
  try{const raw=localStorage.getItem(RESUME_SESSION_KEY);return raw?JSON.parse(raw):null;}catch{return null;}
}
function clearResumeSnapshot(){
  try{localStorage.removeItem(RESUME_SESSION_KEY);}catch{}
}
function getQuestions(QB,subject,year) {
  const qs=(QB[subject]&&QB[subject][String(year)]) ? QB[subject][String(year)] : [];
  return qs.filter(isUsableQuestion);
}
function getMixedExam(QB,subjects,count=50) {
  let pool=[];
  subjects.forEach(sub=>getAllQuestionsForSubject(QB,sub).forEach(q=>pool.push({...q,subject:sub})));
  for(let i=pool.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}
  return pool.slice(0,count);
}
function getQuestionsForDrill(QB,subjects,weakTopics,count=10) {
  let pool=[];
  subjects.forEach(sub=>{
    getAllQuestionsForSubject(QB,sub).forEach(q=>{
      if(!weakTopics.length||weakTopics.some(t=>q.topic&&q.topic.toLowerCase().includes(t.toLowerCase().split(" ")[0])))
        pool.push({...q,subject:sub});
    });
  });
  if(pool.length<count) subjects.forEach(sub=>getAllQuestionsForSubject(QB,sub).forEach(q=>pool.push({...q,subject:sub})));
  const seen=new Set();
  pool=pool.filter(q=>{const k=q.subject+q.id;if(seen.has(k))return false;seen.add(k);return true;});
  for(let i=pool.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}
  return pool.slice(0,count);
}
function calcReadiness(history) {
  const clean=history.filter(isRealSession);
  if(!clean.length)return 0;
  const r=clean.slice(-10);
  return Math.round((r.reduce((s,h)=>s+h.pct,0)/r.length*0.7)+(Math.min(100,r.length*10)*0.3));
}
function calcWeakTopics(history) {
  // Returns plain topic strings (backward compat)
  return calcTopicStatus(history).weak.map(x=>typeof x==="string"?x:x.t);
}
// New: returns [{t, score, subject}] with subject attached
function calcWeakTopicsWithSubject(history) {
  return calcTopicStatus(history).weak;
}
// CLEAN_SUBJECTS: sessions that count toward real JUPEB subject tracking
const JUNK_SUBJECTS=["Mixed","Drill","Random Warm-Up","Random Practice",""];
// Theory sessions are excluded here — they have no pct/correct/total, only wrongTopics,
// so they must never enter accuracy-averaging code (calcSubjectStats, calcReadiness, calcStudyTime).
// calcTopicStatus below uses its own broader filter so Theory still contributes weak topics.
const isRealSession=h=>h.subject&&!JUNK_SUBJECTS.includes(h.subject)&&h.mode!=="Theory";

function calcSubjectStats(history) {
  const s={};
  history.filter(isRealSession).forEach(h=>{
    const k=h.subject;
    if(!s[k])s[k]={sessions:0,totalPct:0,best:0,totalDuration:0,lastDate:null};
    s[k].sessions++;
    s[k].totalPct+=h.pct;
    s[k].best=Math.max(s[k].best,h.pct);
    s[k].totalDuration+=(h.duration||0);
    const d=h.date||new Date().toISOString();
    if(!s[k].lastDate||d>s[k].lastDate)s[k].lastDate=d;
  });
  return s;
}
function calcStudyTime(history) {
  return Math.round(history.filter(isRealSession).reduce((s,h)=>s+(h.duration||0),0)/60);
}

// ─── PHASE 3: LEARNING SCIENCE ────────────────────────────────────────────────
function calcReadinessTrend(history) {
  if(history.length<2)return{points:[],delta:0,monthDelta:0};
  const size=Math.max(1,Math.floor(history.length/6));
  const points=[];
  for(let i=0;i<history.length;i+=size){
    const chunk=history.slice(i,i+size);
    points.push({score:Math.round(chunk.reduce((s,h)=>s+h.pct,0)/chunk.length)});
  }
  const delta=points.length>=2?points[points.length-1].score-points[0].score:0;
  const recent=history.slice(-Math.min(10,Math.ceil(history.length/2)));
  const older=history.slice(0,Math.min(10,Math.floor(history.length/2)));
  const monthDelta=older.length&&recent.length
    ?Math.round(recent.reduce((s,h)=>s+h.pct,0)/recent.length-older.reduce((s,h)=>s+h.pct,0)/older.length)
    :0;
  return{points,delta,monthDelta};
}
function calcReviewQueue(history) {
  const clean=history.filter(isRealSession);
  if(!clean.length)return[];
  const topicMap={};
  clean.forEach(h=>{
    const d=h.date||new Date().toISOString();
    (h.wrongTopics||[]).filter(t=>t&&t!=="Uncategorized").forEach(t=>{
      if(!topicMap[t])topicMap[t]={wrong:0,lastDate:d,subject:h.subject||""};
      topicMap[t].wrong++;
      if(d>topicMap[t].lastDate)topicMap[t].lastDate=d;
      if(!topicMap[t].subject&&h.subject)topicMap[t].subject=h.subject;
    });
  });
  const today=new Date();today.setHours(0,0,0,0);
  return Object.entries(topicMap).map(([topic,data])=>{
    const interval=data.wrong>=5?1:data.wrong>=3?2:data.wrong>=2?3:7;
    const last=new Date(data.lastDate);last.setHours(0,0,0,0);
    const daysSince=Math.max(0,Math.floor((today-last)/86400000));
    return{topic,wrong:data.wrong,dueIn:interval-daysSince,interval,subject:data.subject};
  }).filter(t=>t.dueIn<=0).sort((a,b)=>a.dueIn-b.dueIn).slice(0,5);
}
function calcTopicImprovement(history) {
  if(history.length<4)return[];
  const mid=Math.ceil(history.length/2);
  const rate=(sessions,topic)=>{
    const count=sessions.filter(h=>(h.wrongTopics||[]).includes(topic)).length;
    return sessions.length?Math.round((count/sessions.length)*100):0;
  };
  const older=history.slice(0,mid),recent=history.slice(mid);
  const allTopics=[...new Set(history.flatMap(h=>h.wrongTopics||[]))];
  return allTopics.map(t=>{
    const oldRate=rate(older,t),newRate=rate(recent,t);
    const delta=oldRate-newRate; // positive = fewer wrong = improvement
    return{topic:t,oldRate,newRate,delta};
  }).filter(t=>Math.abs(t.delta)>=10).sort((a,b)=>b.delta-a.delta).slice(0,6);
}
function calcTopicStatus(history) {
  // Broader than isRealSession on purpose — Theory sessions (mode:"Theory") only ever
  // carry subject + wrongTopics, no pct, so they're safe to include here for weak-topic
  // detection even though they're excluded from accuracy-averaging functions elsewhere.
  const clean=history.filter(h=>h.subject&&!JUNK_SUBJECTS.includes(h.subject));
  if(!clean.length)return{weak:[],improving:[],graduated:[],topicSubjectMap:{}};
  const recent5=clean.slice(-5);
  const older=clean.length>5?clean.slice(0,-5):[];
  const count=(sessions,topic)=>sessions.filter(h=>(h.wrongTopics||[]).includes(topic)).length;
  // Track which subject each topic came from
  const topicSubjectMap={};
  clean.forEach(h=>(h.wrongTopics||[]).forEach(t=>{if(!topicSubjectMap[t])topicSubjectMap[t]=h.subject;}));
  const allTopics=[...new Set(clean.flatMap(h=>h.wrongTopics||[]))].filter(t=>t&&t!=="Uncategorized");
  const weak=[],improving=[],graduated=[];
  allTopics.forEach(t=>{
    const totalWrong=count(clean,t);
    const recentWrong=count(recent5,t);
    const olderWrong=count(older,t);
    const wasWeak=olderWrong>=2&&older.length>=3;
    if(wasWeak&&recentWrong===0)graduated.push(t);
    else if(recentWrong>=2)weak.push({t,score:recentWrong*3+totalWrong,subject:topicSubjectMap[t]||""});
    else if(recentWrong>=1||totalWrong>=2)improving.push(t);
  });
  weak.sort((a,b)=>b.score-a.score);
  return{weak:weak.slice(0,8),improving:improving.slice(0,4),graduated:graduated.slice(0,3),topicSubjectMap};
}
function calcWeeklyMission(history,weakTopics,readiness,userSubjects=[]) {
  const goal=readiness<65?Math.min(readiness+8,70):Math.min(readiness+5,100);
  const topicStrings=weakTopics.map(x=>typeof x==="string"?x:x.t);
  const tasks=topicStrings.slice(0,2).map(t=>({topic:t,questions:15}));
  // Fallback: suggest practising their weakest subject, never "Mixed Practice"
  if(!tasks.length&&userSubjects.length){
    const subH=userSubjects.map(s=>({s,h:history.filter(h=>h.subject===s)}));
    const leastPractised=subH.sort((a,b)=>a.h.length-b.h.length)[0];
    tasks.push({topic:`${leastPractised.s} Practice`,questions:20});
  }
  const weekStart=new Date();
  weekStart.setDate(weekStart.getDate()-weekStart.getDay());weekStart.setHours(0,0,0,0);
  const thisWeek=history.filter(isRealSession).filter(h=>new Date(h.date)>=weekStart).length;
  return{goal,needed:Math.max(0,goal-readiness),tasks,progress:Math.min(100,Math.round((thisWeek/3)*100)),thisWeek,target:3};
}
// Per-subject topic map: returns each topic seen for a subject with accuracy + JUPEB-threshold colour status
function calcSubjectTopicMap(history,subject) {
  const subHistory=history.filter(h=>h.subject===subject);
  if(!subHistory.length)return[];
  const topicData={};
  subHistory.forEach(h=>{
    (h.questionResults||[]).forEach(r=>{
      if(!r.topic)return;
      if(!topicData[r.topic])topicData[r.topic]={correct:0,total:0};
      topicData[r.topic].total++;
      if(r.correct)topicData[r.topic].correct++;
    });
  });
  return Object.entries(topicData).map(([topic,d])=>{
    const acc=d.total?Math.round((d.correct/d.total)*100):0;
    let status,color,label;
    if(acc>=60){status="strong";color="#4ade80";label="On track";}
    else if(acc>=40){status="needs-work";color="#f97316";label="Needs work";}
    else{status="blocker";color="#ef4444";label="Score blocker";}
    return{topic,accuracy:acc,status,color,label,attempts:d.total};
  }).sort((a,b)=>a.accuracy-b.accuracy);
}
// Find which single topic is most limiting a subject's grade (the "why" explanation)
function findGradeLimiter(history,subject) {
  const map=calcSubjectTopicMap(history,subject);
  const blockers=map.filter(t=>t.status==="blocker"&&t.attempts>=2);
  if(blockers.length)return blockers[0];
  const needsWork=map.filter(t=>t.status==="needs-work"&&t.attempts>=2);
  if(needsWork.length)return needsWork[0];
  return null;
}

// ─── CREDIQ INTELLIGENCE ENGINE ───────────────────────────────────────────────
// Produces a 0-100 Readiness Score, risk level, and target probability
// from existing session history — no AI needed.
function calcReadinessScore(history, user, daysLeft=45) {
  const clean=history.filter(isRealSession);
  if(!clean.length)return{score:0,risk:"CRITICAL",probability:5,avgAccuracy:0,
    consistencyScore:0,improvementScore:50,coverageScore:0,sessionsThisWeek:0,
    totalSessions:0,improvementTrend:"stable"};

  // 1. Recent accuracy (last 5 sessions, weighted heavily)
  const sorted=[...clean].sort((a,b)=>new Date(b.date)-new Date(a.date));
  const recent=sorted.slice(0,5);
  const avgAccuracy=recent.reduce((s,h)=>s+(h.pct||0),0)/recent.length;

  // 2. Consistency — sessions in last 7 days vs target of 5
  const now=Date.now();
  const last7=clean.filter(h=>(now-new Date(h.date))/(1000*60*60*24)<=7);
  const consistencyScore=Math.min(100,(last7.length/5)*100);

  // 3. Improvement trend — compare recent half vs older half
  const half=Math.max(1,Math.floor(sorted.length/2));
  const recentHalf=sorted.slice(0,half);
  const olderHalf=sorted.slice(half);
  const recentAvg=recentHalf.reduce((s,h)=>s+(h.pct||0),0)/recentHalf.length;
  const olderAvg=olderHalf.length?olderHalf.reduce((s,h)=>s+(h.pct||0),0)/olderHalf.length:recentAvg;
  const improvementScore=Math.min(100,Math.max(0,50+(recentAvg-olderAvg)));

  // 4. Coverage — subjects practiced vs subjects enrolled
  const userSubjects=user?.subjects||[];
  const practicedSubjects=[...new Set(clean.map(h=>h.subject).filter(Boolean))];
  const coverageScore=userSubjects.length?Math.min(100,(practicedSubjects.length/userSubjects.length)*100):50;

  // 5. Days pressure factor (less time = lower effective score)
  const daysFactor=Math.max(0.70,Math.min(1,daysLeft/60));

  // Weighted composite
  const raw=(avgAccuracy*0.40+consistencyScore*0.25+improvementScore*0.20+coverageScore*0.15)*daysFactor;
  const score=Math.round(Math.min(100,Math.max(0,raw)));

  // Risk levels
  const risk=score>=75?"LOW":score>=50?"MODERATE":score>=28?"HIGH":"CRITICAL";

  // Probability of reaching target cut-off
  const requiredPoints=user?.requiredPoints||13;
  const rawProb=Math.min(97,Math.max(3,(score/100)*90+(score>70?8:0)-(requiredPoints>15?10:0)));
  const probability=Math.round(rawProb);

  return{
    score,risk,probability,
    avgAccuracy:Math.round(avgAccuracy),
    consistencyScore:Math.round(consistencyScore),
    improvementScore:Math.round(improvementScore),
    coverageScore:Math.round(coverageScore),
    sessionsThisWeek:last7.length,totalSessions:clean.length,
    improvementTrend:recentAvg>olderAvg+2?"up":recentAvg<olderAvg-2?"down":"stable",
    daysLeft,
  };
}

// Rule-based personalized actions — no AI, purely from data
function calcNextActions(history, user, readiness) {
  const actions=[];
  const weakTopics=calcWeakTopics(history);
  const userSubjects=user?.subjects||[];
  const lastSession=history.length?history[history.length-1]:null;
  const daysSinceLast=lastSession
    ?Math.floor((Date.now()-new Date(lastSession.date))/(1000*60*60*24)):999;

  if(daysSinceLast>=3&&daysSinceLast<999)
    actions.push({priority:"urgent",icon:"01",
      text:`${daysSinceLast} day${daysSinceLast===1?"":"s"} since your last session. One session now keeps your momentum going.`,
      cta:"Practice Now",action:"practice"});

  if(weakTopics.length>0)
    actions.push({priority:"high",icon:"02",
      text:`"${weakTopics[0]}" keeps showing up in your wrong answers. Drill it and close the gap.`,
      cta:"Drill It",action:"drill"});

  if(readiness.consistencyScore<40)
    actions.push({priority:"high",icon:"03",
      text:`You're averaging ${readiness.sessionsThisWeek}/5 sessions this week. Consistency matters more than cramming at this stage.`,
      cta:"Practice Now",action:"practice"});

  const unpracticed=userSubjects.filter(s=>!history.some(h=>h.subject===s));
  if(unpracticed.length)
    actions.push({priority:"medium",icon:"04",
      text:`You haven't touched ${unpracticed[0]} yet. Blank subjects are exam-day surprises.`,
      cta:"Start Now",action:"practice"});

  if(readiness.improvementTrend==="down")
    actions.push({priority:"medium",icon:"05",
      text:"Your accuracy has dropped in recent sessions. Slow down — review before taking more practice tests.",
      cta:"Review Topics",action:"review"});

  if(readiness.score>=75&&actions.length===0)
    actions.push({priority:"positive",icon:"✓",
      text:`You're reading ${readiness.probability}% likely to hit your target. Maintain this pace — steady daily work wins exams.`,
      cta:"Keep Going",action:"practice"});

  return actions.slice(0,3);
}

// User segmentation for Founder War Room
function segmentUsers(users) {
  const now=Date.now();
  const daysSince=u=>{
    const d=u.lastActiveDate||u.createdAt?.toDate?.()?.toISOString();
    if(!d)return 999;
    try{return Math.floor((now-new Date(d))/86400000);}catch{return 999;}
  };
  const real=users.filter(u=>!u.isTestAccount);
  return{
    likelyToPay:real.filter(u=>!u.isPremium&&(u.totalSessionsCompleted||0)>=3&&daysSince(u)<=7),
    highlyEngaged:real.filter(u=>!u.isPremium&&(u.totalSessionsCompleted||0)>=5),
    inactive:real.filter(u=>!u.isPremium&&(u.totalSessionsCompleted||0)===0&&daysSince(u)>=7),
    stuckOnboarding:real.filter(u=>!u.onboarded),
    needsReactivation:real.filter(u=>u.onboarded&&(u.totalSessionsCompleted||0)>=1&&daysSince(u)>=7&&!u.isPremium),
  };
}

// ─── PENDING SESSIONS — offline backup ────────────────────────────────────────
// Saves session to localStorage before Firestore write.
// If write fails (bad network), data survives and syncs on next load.
const PendingSessions = {
  KEY: "cq_pending_v1",
  push(uid, data) {
    try {
      const all = this.getAll();
      const entry = {id: Date.now(), uid, data};
      all.push(entry);
      localStorage.setItem(this.KEY, JSON.stringify(all.slice(-5))); // keep last 5 max
    } catch(e) {}
  },
  getAll() {
    try { return JSON.parse(localStorage.getItem(this.KEY)||"[]"); } catch { return []; }
  },
  remove(id) {
    try {
      const all = this.getAll().filter(x => x.id !== id);
      localStorage.setItem(this.KEY, JSON.stringify(all));
    } catch(e) {}
  },
  clear() { try { localStorage.removeItem(this.KEY); } catch(e) {} }
};

// ─── SUPABASE & FIREBASE HELPERS ─────────────────────────────────────────────
const getUserDoc = async uid => {
  const { data: { session } } = await supabase.auth.getSession();
  if (session?.user && (!uid || session.user.id === uid)) {
    return loadLearnerFullState(session.user);
  }
  return null;
};

const creditReferralSignup = async (rawCode) => {
  const code = (rawCode || "").trim().toUpperCase();
  if (!code) return false;
  try {
    const { data, error } = await supabase.rpc("attribute_referral_signup_v1", { p_referral_code: code });
    if (error) return false;
    return Boolean(data?.attributed);
  } catch {
    return false;
  }
};

const createUserDoc = async (uid, { name, email, referredBy = null }) => {
  const { data: { session } } = await supabase.auth.getSession();
  const authUser = session?.user || { id: uid, email, user_metadata: { full_name: name } };
  return createLearnerProfileInSupabase(authUser, name, (n, id) => makeRef(id || uid), referredBy);
};

const saveSession = async (userId, data) => {
  const trackCode = data?.examTrack || getStoredActiveTrack() || "JUPEB";
  return saveCompletedSessionToSupabase(userId, data, trackCode, data?.learningPathId || null);
};

// ─── DATA INFRASTRUCTURE v2 ───────────────────────────────────────────────────

// Time helpers
const getTimeOfDay = () => { const h=new Date().getHours(); if(h>=5&&h<12)return"morning"; if(h>=12&&h<17)return"afternoon"; if(h>=17&&h<22)return"evening"; return"night"; };
const getDayOfWeek = () => ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][new Date().getDay()];
const EXAM_DATE_TARGET = getExamTargetDate("JUPEB");
const getDaysToExam = (examTrack) => getDaysUntilExam(examTrack || getStoredActiveTrack() || "JUPEB");

// Detect JUPEB course unit (001-004) from topic text
const getCourseUnit = (subject,topic="") => {
  const courses=JUPEB_COURSES[subject];
  if(!courses)return null;
  const t=topic.toLowerCase();
  for(const c of courses){if(c.keywords.some(kw=>t.includes(kw)))return c.code;}
  return courses[0]?.code||null;
};

// Grade to number for averaging
const gradeToNum = g=>({A:90,B:75,C:60,D:50,F:30}[g]||50);
const numToGrade = n=>n>=70?"A":n>=60?"B":n>=50?"C":n>=45?"D":"F";

const updateMastery = async () => {};
const updateEngagement = async () => {};
const updateReadiness = async () => {};
const checkDailyLimit = async (uid,isPremium) => {
  if(isPremium)return{allowed:true,remaining:Infinity};
  const today=new Date().toDateString();
  const cached=UserCache.get()||{};
  if(cached.lastActiveDate!==today)return{allowed:true,remaining:FREE_DAILY_LIMIT};
  const used=cached.questionsToday||0;
  return{allowed:used<FREE_DAILY_LIMIT,remaining:Math.max(0,FREE_DAILY_LIMIT-used)};
};
const mapErr = code => ({
  "auth/email-already-in-use":"An account with this email already exists.",
  "auth/invalid-email":"That email doesn't look right.",
  "auth/wrong-password":"Incorrect password.",
  "auth/user-not-found":"No account with this email. Sign up instead.",
  "auth/invalid-credential":"Incorrect email or password.",
  "auth/too-many-requests":"Too many attempts. Wait a moment.",
  "auth/weak-password":"Password needs at least 6 characters.",
  "auth/network-request-failed":"No internet. Check your connection.",
})[code]||"Something went wrong. Try again.";

// ─── FLAGSHIP SHAREABLE REPORT CARD (Exact Session Complete / Theory Complete Design + Q) ───
function CrediQShareCard({
  grade = "A",
  score = 38,
  total = 50,
  subject = "Physics",
  username = "Scholar",
  readinessDelta = 0,
  preReadiness = 0,
  postReadiness = 0,
  coachNote = "",
  isTheory = false,
  metaSubtitle = "",
}) {
  const acc = Math.round((score / Math.max(1, total)) * 100);
  const qPose = acc >= 70 ? "q-celebration" : acc >= 50 ? "q-proud" : "q-supportive";
  const noteText =
    coachNote ||
    (acc >= 75
      ? "Exam-ready pace — keep pushing!"
      : acc >= 50
      ? "Solid climb — tighten weak topics next."
      : "Good effort showing up — every rep builds your score.");
  const eyebrow = isTheory
    ? `THEORY PRACTICE COMPLETE${subject ? ` · ${String(subject).toUpperCase()}` : ""}`
    : `SESSION COMPLETE · ${String(subject || "STUDY").toUpperCase()}`;

  return (
    <div
      style={{
        width: "100%",
        position: "relative",
        overflow: "hidden",
        borderRadius: 24,
        fontFamily: "'Onest',sans-serif",
        background:
          "radial-gradient(circle at 86% 18%, rgba(250,176,8,0.18) 0%, rgba(11,70,68,0) 54%), linear-gradient(155deg, #07312F 0%, #0B4644 58%, #0E5651 100%)",
        border: "1.5px solid rgba(250,176,8,0.34)",
        boxShadow: "0 20px 44px rgba(6,41,40,0.36)",
        padding: "22px 20px 18px",
        color: "#FFFCF3",
      }}
    >
      {/* Top 2-column layout matching the exact Session Complete hero card (zero overlap!) */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          marginBottom: 14,
        }}
      >
        <div style={{ minWidth: 0, flex: 1 }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              fontSize: 10.5,
              fontWeight: 800,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: "#FAB008",
              marginBottom: 8,
              lineHeight: 1.3,
            }}
          >
            <span>★</span>
            <span>{eyebrow}</span>
          </div>

          <div
            style={{
              fontSize: isTheory ? 56 : 54,
              fontWeight: 900,
              color: "#FAB008",
              lineHeight: 0.96,
              letterSpacing: "-0.035em",
            }}
          >
            {isTheory ? grade : `${acc}%`}
          </div>

          {!isTheory && (
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                marginTop: 10,
                padding: "4px 12px",
                borderRadius: 999,
                background: "#FAB008",
                color: "#0B4644",
                fontSize: 11.5,
                fontWeight: 900,
                letterSpacing: "0.05em",
              }}
            >
              GRADE {grade}
            </div>
          )}

          <div
            style={{
              marginTop: 8,
              fontSize: 14.5,
              fontWeight: 800,
              color: "#FFFCF3",
            }}
          >
            {isTheory ? `${score} / ${total} marks · ${acc}%` : `${score} of ${total} correct`}
          </div>

          {metaSubtitle && (
            <div
              style={{
                marginTop: 3,
                fontSize: 12,
                color: "rgba(255,252,243,0.74)",
                fontWeight: 600,
              }}
            >
              {metaSubtitle}
            </div>
          )}
        </div>

        {/* Full uncropped 3D Q mascot floating cleanly on the right (bold hero scale, zero overlap!) */}
        <div
          style={{
            width: 138,
            height: 152,
            marginRight: -6,
            flexShrink: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <img
            src={`/images/q/384/${qPose}.webp`}
            alt="Q Study Coach"
            style={{
              width: "100%",
              height: "100%",
              objectFit: "contain",
              filter: "drop-shadow(0 10px 18px rgba(0,0,0,0.28))",
            }}
          />
        </div>
      </div>

      {/* Readiness Jump Pill (when > 0) */}
      {readinessDelta > 0 && (
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "6px 12px",
            borderRadius: 999,
            background: "rgba(250,176,8,0.14)",
            border: "1px solid rgba(250,176,8,0.42)",
            color: "#FAB008",
            fontSize: 12,
            fontWeight: 800,
            marginBottom: 12,
          }}
        >
          <span>★</span>
          <span>
            +{readinessDelta}% Readiness Jump ({preReadiness}% → {postReadiness}%)
          </span>
        </div>
      )}

      {/* Frosted Q Coach Quote Box */}
      <div
        style={{
          background: "rgba(255,252,243,0.09)",
          border: "1px solid rgba(255,252,243,0.16)",
          borderRadius: 14,
          padding: "11px 13px",
          fontSize: 13,
          lineHeight: 1.45,
          color: "rgba(255,252,243,0.92)",
          fontWeight: 500,
          marginBottom: 14,
        }}
      >
        {noteText}
      </div>

      {/* Branded Footer */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
        <div
          style={{
            fontSize: 19,
            fontWeight: 900,
            letterSpacing: "-0.03em",
            color: "#FFFCF3",
          }}
        >
          CrediQ<span style={{ color: "#FAB008" }}>.</span>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: "#FFFCF3" }}>{username}</div>
          <div
            style={{
              fontSize: 11,
              fontWeight: 700,
              color: "#FAB008",
              letterSpacing: "0.03em",
            }}
          >
            crediq.com.ng
          </div>
        </div>
      </div>
    </div>
  );
}

// High-Resolution 1080x1080 Canvas Exporter matching the exact Session Complete Report Card + 3D Q
async function exportCrediQReportCardPng({
  grade = "A",
  score = 38,
  total = 50,
  subject = "Physics",
  username = "Scholar",
  readinessDelta = 0,
  preReadiness = 0,
  postReadiness = 0,
  coachNote = "",
  isTheory = false,
  metaSubtitle = "",
}) {
  const acc = Math.round((score / Math.max(1, total)) * 100);
  const qPose = acc >= 70 ? "q-celebration" : acc >= 50 ? "q-proud" : "q-supportive";
  const noteText =
    coachNote ||
    (acc >= 75
      ? "Exam-ready pace — keep pushing!"
      : acc >= 50
      ? "Solid climb — tighten weak topics next."
      : "Good effort showing up — every rep builds your score.");
  const eyebrow = isTheory
    ? `★  THEORY PRACTICE COMPLETE${subject ? ` · ${String(subject).toUpperCase()}` : ""}`
    : `★  SESSION COMPLETE · ${String(subject || "STUDY").toUpperCase()}`;

  const W = 1080;
  const H = 1080;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  // 1. Deep Forest Gradient Background + Warm Top-Right Glow
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, "#07312F");
  grad.addColorStop(0.58, "#0B4644");
  grad.addColorStop(1, "#0E5651");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W * 0.84, H * 0.22, 20, W * 0.84, H * 0.22, 460);
  glow.addColorStop(0, "rgba(250, 176, 8, 0.22)");
  glow.addColorStop(1, "rgba(11, 70, 68, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Subtle gold inner border frame
  ctx.strokeStyle = "rgba(250, 176, 8, 0.35)";
  ctx.lineWidth = 4;
  roundRect(ctx, 28, 28, W - 56, H - 56, 44);
  ctx.stroke();

  // 2. Eyebrow
  ctx.font = "800 28px 'Onest', sans-serif";
  ctx.fillStyle = "#FAB008";
  ctx.fillText(eyebrow.slice(0, 42), 78, 128);

  // 3. Hero Score
  ctx.font = "900 176px 'Onest', sans-serif";
  ctx.fillStyle = "#FAB008";
  ctx.fillText(isTheory ? String(grade) : `${acc}%`, 74, 310);

  // 4. Grade Pill (Objective)
  let nextY = 345;
  if (!isTheory) {
    const pillText = `GRADE ${grade}`;
    ctx.font = "900 30px 'Onest', sans-serif";
    const pw = ctx.measureText(pillText).width + 58;
    ctx.fillStyle = "#FAB008";
    roundRect(ctx, 78, nextY, pw, 56, 28);
    ctx.fill();
    ctx.fillStyle = "#0B4644";
    ctx.fillText(pillText, 107, nextY + 39);
    nextY += 98;
  } else {
    nextY += 20;
  }

  // 5. Score ratio + subtitle
  ctx.font = "800 40px 'Onest', sans-serif";
  ctx.fillStyle = "#FFFCF3";
  ctx.fillText(
    isTheory ? `${score} / ${total} marks · ${acc}%` : `${score} of ${total} correct`,
    78,
    nextY
  );
  if (metaSubtitle) {
    ctx.font = "600 28px 'Onest', sans-serif";
    ctx.fillStyle = "rgba(255, 252, 243, 0.74)";
    ctx.fillText(metaSubtitle, 78, nextY + 46);
    nextY += 56;
  }

  // 6. Readiness Jump Pill
  if (readinessDelta > 0) {
    const jumpText = `★  +${readinessDelta}% Readiness Jump (${preReadiness}% → ${postReadiness}%)`;
    ctx.font = "800 28px 'Onest', sans-serif";
    const jw = Math.min(W - 156, ctx.measureText(jumpText).width + 56);
    const jy = nextY + 34;
    ctx.fillStyle = "rgba(250, 176, 8, 0.14)";
    ctx.strokeStyle = "rgba(250, 176, 8, 0.48)";
    ctx.lineWidth = 2.5;
    roundRect(ctx, 78, jy, jw, 60, 30);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#FAB008";
    ctx.fillText(jumpText, 106, jy + 40);
  }

  // 7. Load & Draw Real 3D Q Mascot cleanly on the right (zero circle!)
  try {
    const qImg = await new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = `/images/q/384/${qPose}.webp`;
    });
    const maxW = 430;
    const maxH = 470;
    const scale = Math.min(maxW / qImg.width, maxH / qImg.height);
    const dw = qImg.width * scale;
    const dh = qImg.height * scale;
    ctx.drawImage(qImg, W - 50 - dw, 118 + (maxH - dh) / 2, dw, dh);
  } catch {}

  // 8. Frosted Coach Note Box (word-wrapped)
  const boxY = 676;
  const boxH = 200;
  ctx.fillStyle = "rgba(255, 252, 243, 0.09)";
  ctx.strokeStyle = "rgba(255, 252, 243, 0.18)";
  ctx.lineWidth = 2;
  roundRect(ctx, 78, boxY, W - 156, boxH, 30);
  ctx.fill();
  ctx.stroke();

  ctx.font = "500 32px 'Onest', sans-serif";
  ctx.fillStyle = "rgba(255, 252, 243, 0.94)";
  const words = String(noteText).split(" ");
  let lineBuf = "";
  let ly = boxY + 62;
  for (const w of words) {
    const test = lineBuf ? `${lineBuf} ${w}` : w;
    if (ctx.measureText(test).width > W - 230 && lineBuf) {
      ctx.fillText(lineBuf, 114, ly);
      lineBuf = w;
      ly += 46;
      if (ly > boxY + boxH - 28) break;
    } else {
      lineBuf = test;
    }
  }
  if (lineBuf && ly <= boxY + boxH - 22) ctx.fillText(lineBuf, 114, ly);

  // 9. Footer Brand Signature (CrediQ. + Name + crediq.com.ng)
  ctx.font = "900 50px 'Onest', sans-serif";
  ctx.fillStyle = "#FFFCF3";
  ctx.fillText("CrediQ", 78, 986);
  ctx.fillStyle = "#FAB008";
  ctx.fillText(".", 78 + ctx.measureText("CrediQ").width, 986);

  const safeName = String(username || "Scholar");
  ctx.font = "700 32px 'Onest', sans-serif";
  ctx.fillStyle = "#FFFCF3";
  ctx.fillText(safeName, W - 78 - ctx.measureText(safeName).width, 954);

  const domain = "crediq.com.ng";
  ctx.font = "700 28px 'Onest', sans-serif";
  ctx.fillStyle = "#FAB008";
  ctx.fillText(domain, W - 78 - ctx.measureText(domain).width, 992);

  canvas.toBlob(async (blob) => {
    if (!blob) return;
    const file = new File([blob], "crediq-report-card.png", { type: "image/png" });
    if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: `My CrediQ Report Card — ${acc}% in ${subject}`,
          text: `I scored ${isTheory ? `${score}/${total} marks (${acc}%)` : `${score}/${total} (${acc}%)`} in ${subject} on CrediQ! Prepare smarter at https://crediq.com.ng`,
        });
        return;
      } catch (e) {
        if (e.name === "AbortError") return;
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "crediq-report-card.png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }, "image/png");
}

// ─── CSS ──────────────────────────────────────────────────────────────────────
const buildCSS = T => `
  /* ── Design Tokens ─────────────────────────────────────────────────────── */
  :root {
    --sp1:4px;  --sp2:8px;   --sp3:12px;  --sp4:16px;
    --sp5:20px; --sp6:24px;  --sp8:32px;  --sp10:40px; --sp12:48px;
    --tx-xs:11px; --tx-sm:12px; --tx-base:15px;
    --tx-lg:20px; --tx-xl:28px; --tx-2xl:40px; --tx-hero:72px;
    --r-sm:8px; --r-md:12px; --r-lg:16px; --r-full:100px;
    --ease-spring:cubic-bezier(0.34,1.56,0.64,1);
    --ease-out:cubic-bezier(0.16,1,0.3,1);
    --dur-fast:120ms; --dur-base:240ms; --dur-slow:400ms;
    --shadow-gold:0 8px 32px rgba(184,151,62,0.22);
    --shadow-up:0 -4px 24px rgba(0,0,0,0.3);
  }

  *,*::before,*::after{box-sizing:border-box;margin:0;padding:0;}
  html{width:100%;height:100%;}
  body{font-family:var(--cq-font, 'Onest', sans-serif);-webkit-font-smoothing:antialiased;overscroll-behavior:none;background:${T.bg};color:${T.text};-webkit-tap-highlight-color:transparent;width:100%;min-height:100dvh;font-size:15px;line-height:1.5;}
  #root{width:100%;min-height:100dvh;overflow-x:hidden;}
  input,textarea,select{color:${T.text};font-family:inherit;}
  ::-webkit-scrollbar{width:3px;} ::-webkit-scrollbar-track{background:transparent;} ::-webkit-scrollbar-thumb{background:${T.border};border-radius:2px;}
  input[type="email"],input[type="text"],input[type="password"]{font-size:16px!important;}

  /* ── Keyframes ──────────────────────────────────────────────────────────── */
  @keyframes fadeUp{from{opacity:0;transform:translateY(16px);}to{opacity:1;transform:translateY(0);}}
  @keyframes spin{from{transform:rotate(0deg);}to{transform:rotate(360deg);}}
  @keyframes fadeIn{from{opacity:0;}to{opacity:1;}}
  @keyframes screenIn{from{opacity:0.01;transform:translateY(5px);}to{opacity:1;transform:translateY(0);}}
  @keyframes slideRight{from{transform:scaleX(0);}to{transform:scaleX(1);}}
  @keyframes slideUp{from{opacity:0;transform:translateY(100%);}to{opacity:1;transform:translateY(0);}}
  @keyframes slideDown{from{opacity:0;transform:translateY(-12px);}to{opacity:1;transform:translateY(0);}}
  @keyframes confirmSlide{from{opacity:0;transform:translateY(100%);}to{opacity:1;transform:translateY(0);}}
  @keyframes shake{0%,100%{transform:translateX(0);}20%,60%{transform:translateX(-4px);}40%,80%{transform:translateX(4px);}}
  @keyframes timerPulse{0%,100%{transform:scale(1);}50%{transform:scale(1.02);}}
  @keyframes timerUrgent{0%,100%{transform:scale(1);opacity:1;}50%{transform:scale(1.04);opacity:0.8;}}
  @keyframes gradeReveal{from{opacity:0;transform:scale(0.65);}to{opacity:1;transform:scale(1);}}
  @keyframes gradeGlow{0%,100%{text-shadow:none;}50%{text-shadow:0 0 60px currentColor;}}
  @keyframes bounce{0%,100%{transform:scale(1);}30%{transform:scale(1.07);}60%{transform:scale(0.97);}}
  @keyframes questionSlide{from{opacity:0;transform:translateX(20px);}to{opacity:1;transform:translateX(0);}}
  @keyframes shimmer{0%{background-position:-300% 0;}100%{background-position:300% 0;}}
  @keyframes toastIn{from{opacity:0;transform:translateY(16px) scale(0.96);}to{opacity:1;transform:translateY(0) scale(1);}}
  @keyframes toastOut{from{opacity:1;}to{opacity:0;transform:translateY(8px) scale(0.96);}}
  @keyframes blink{0%,100%{opacity:1;}50%{opacity:0.25;}}
  @keyframes ring{from{stroke-dashoffset:283;}to{stroke-dashoffset:var(--target);}}
  @keyframes logoReveal{from{opacity:0;transform:scale(0.85) translateY(10px);}to{opacity:1;transform:scale(1) translateY(0);}}
  @keyframes taglineReveal{from{opacity:0;letter-spacing:0.5em;}to{opacity:1;letter-spacing:0.25em;}}
  @keyframes msgFade{0%,100%{opacity:0;}20%,80%{opacity:1;}}
  @keyframes float{0%,100%{transform:translateY(0);}50%{transform:translateY(-4px);}}
  @keyframes navPop{from{width:0;opacity:0;}to{width:16px;opacity:1;}}
  @keyframes springIn{from{opacity:0;transform:scale(0.92) translateY(8px);}to{opacity:1;transform:scale(1) translateY(0);}}
  @keyframes scoreReveal{from{opacity:0;transform:scale(0.8) translateY(10px);}to{opacity:1;transform:scale(1) translateY(0);}}
  .score-hero{animation:scoreReveal 0.6s 0.15s cubic-bezier(0.16,1,0.3,1) both;}
  .fi1{animation:fadeUp 0.25s 0.05s ease-out both;}
  .fi2{animation:fadeUp 0.25s 0.1s ease-out both;}
  .fi3{animation:fadeUp 0.25s 0.15s ease-out both;}
  .fi4{animation:fadeUp 0.25s 0.2s ease-out both;}
  .fi5{animation:fadeUp 0.25s 0.25s ease-out both;}

  /* ── Utility ────────────────────────────────────────────────────────────── */
  .screen-enter{animation:screenIn .2s ease-out forwards;}
  .grade-reveal-a{animation:gradeReveal .6s .1s cubic-bezier(.16,1,.3,1) both,gradeGlow 1.4s .7s ease both;}
  .grade-reveal-b,.grade-reveal{animation:gradeReveal .5s .1s cubic-bezier(.16,1,.3,1) both;}
  .grade-reveal-f{animation:fadeIn .4s ease both;}
  .input-shake{animation:shake .3s ease both;}
  .timer-pulse{animation:timerPulse 2s ease-in-out infinite;}
  .timer-fast{animation:timerPulse .7s ease-in-out infinite;}
  .timer-urgent{animation:timerUrgent .5s ease-in-out infinite;}
  .answer-bounce{animation:bounce .28s cubic-bezier(.16,1,.3,1);}
  .question-enter{animation:questionSlide .2s cubic-bezier(.16,1,.3,1) both;}
  .confirm-slide{animation:confirmSlide .32s cubic-bezier(.16,1,.3,1) both;}
  .slide-down{animation:slideDown .28s cubic-bezier(.16,1,.3,1) both;}
  .toast-in{animation:toastIn .28s cubic-bezier(.16,1,.3,1) both;}
  .toast-out{animation:toastOut .22s ease both;}
  .skeleton{background:linear-gradient(90deg,${T.surface} 20%,${T.surface2} 50%,${T.surface} 80%);background-size:300% 100%;animation:shimmer 1.6s ease-in-out infinite;}
  .fi1{animation:fadeUp .5s .05s cubic-bezier(.16,1,.3,1) both;}
  .fi2{animation:fadeUp .5s .12s cubic-bezier(.16,1,.3,1) both;}
  .fi3{animation:fadeUp .5s .20s cubic-bezier(.16,1,.3,1) both;}
  .fi4{animation:fadeUp .5s .30s cubic-bezier(.16,1,.3,1) both;}
  .fi5{animation:fadeUp .5s .40s cubic-bezier(.16,1,.3,1) both;}
  .fi0{animation:fadeIn .5s ease both;}
  .line-in{animation:slideRight .7s .85s cubic-bezier(.16,1,.3,1) both;transform-origin:left center;}
  .slide-up{animation:slideUp .38s cubic-bezier(.16,1,.3,1) both;}
  .splash-logo{animation:logoReveal .8s .2s cubic-bezier(.16,1,.3,1) both;}
  .splash-tag{animation:taglineReveal .8s 1.1s ease both;}
  .float{animation:float 3s ease-in-out infinite;}
  .spring-in{animation:springIn .4s cubic-bezier(.16,1,.3,1) both;}

  /* ── Spring press (physical button feel) ───────────────────────────────── */
  .btn-press{
    transition:transform 80ms cubic-bezier(0.34,1.56,0.64,1);
    cursor:pointer;
    -webkit-tap-highlight-color:transparent;
  }
  .btn-press:active{
    transform:scale(0.94);
    transition:transform 55ms ease-in;
  }

  /* ── Backdrop blur for modals (Liquid Glass effect) ────────────────────── */
  .modal-overlay{
    background:rgba(10,20,16,0.75);
    backdrop-filter:blur(20px) saturate(160%);
    -webkit-backdrop-filter:blur(20px) saturate(160%);
  }
  .modal-overlay-dark{
    background:rgba(0,0,0,0.8);
    backdrop-filter:blur(18px) saturate(140%);
    -webkit-backdrop-filter:blur(18px) saturate(140%);
  }

  /* ── Content visibility (performance on low-end Android) ───────────────── */
  .offscreen{content-visibility:auto;contain-intrinsic-size:0 320px;}

  /* ── Exam progress track ────────────────────────────────────────────────── */
  .exam-prog-track{height:5px;background:#E6ECE8;width:100%;}
  .exam-prog-fill{
    height:100%;
    background:#FAB008;
    border-radius:0 4px 4px 0;
    transition:width 300ms cubic-bezier(.16,1,.3,1);
  }

  /* ── Nav active indicator ────────────────────────────────────────────────── */
  .nav-dot{height:2px;border-radius:1px;background:${T.gold};transition:width 260ms cubic-bezier(.16,1,.3,1),opacity 260ms ease;}

  /* ── Responsive layout system ───────────────────────────────────────────── */

  /* Tablet (600px–1023px): full width, no phone frame */
  @media (min-width:600px){
    body{background:${T.bg2};}
    #root{max-width:100%;box-shadow:none;border-radius:0;}
    .cq-content-wrap{max-width:100%;width:100%;}
    .resp-2{display:grid !important;grid-template-columns:1fr 1fr;gap:14px;}
    .resp-3{display:grid !important;grid-template-columns:1fr 1fr;gap:14px;}
  }

  /* Desktop (1024px+): sidebar navigation */
  @media (min-width:900px){
    body{background:${T.bg2};}
    #root{max-width:100%;display:flex;align-items:stretch;}
    .cq-sidebar{display:flex !important;}
    .cq-bottom-nav{display:none !important;}
    .cq-main{margin-left:240px;flex:1;min-height:100dvh;}
    /* Screens fill full available width — each screen manages its own content width */
    .cq-content-wrap{max-width:100%;width:100%;}
    .resp-2{grid-template-columns:1fr 1fr;gap:16px;}
    .resp-3{grid-template-columns:1fr 1fr 1fr;gap:16px;}
    /* Auth: centered card */
    .auth-wrap{display:flex;align-items:center;justify-content:center;min-height:100dvh;background:${T.bg2};}
    .auth-card{width:100%;max-width:460px;background:${T.surface};border:1px solid ${T.border};border-radius:20px;padding:44px;}
    /* Setup: 2-col grids */
    .setup-subjects-grid{display:grid !important;grid-template-columns:1fr 1fr;gap:10px;}
    .setup-modes-grid{display:grid !important;grid-template-columns:1fr 1fr;gap:10px;}
    /* Landing: 2-column hero */
    .landing-grid{display:grid !important;grid-template-columns:1fr 1fr;min-height:calc(100dvh - 60px);}
    .landing-right{display:flex !important;}
    /* Hide header theme toggle — sidebar handles it */
    .cq-main .theme-btn-header{display:none !important;}
    /* Dashboard desktop 2-column grid */
    .cq-dash-outer{max-width:1100px !important;padding:24px 32px 0 !important;}
    .cq-dash-grid{display:grid !important;grid-template-columns:1.3fr 1fr;gap:24px;align-items:start;}
    .cq-dash-col{min-width:0;}
    /* Exam readability cap */
    .exam-inner{max-width:860px;margin:0 auto;width:100%;padding:0 32px;}
  }

  /* Wide desktop (1280px+) */
  @media (min-width:1280px){
    .cq-main{margin-left:260px;}
    .cq-sidebar{width:260px !important;}
  }

  /* ── Sidebar nav (hidden on mobile/tablet) ───────────────────────────────── */
  .cq-sidebar{
    display:none;
    width:240px;
    min-height:100dvh;
    position:fixed;
    left:0;top:0;
    background:${T.navBg};
    border-right:1px solid ${T.navBorder};
    z-index:100;
    flex-direction:column;
    padding:28px 0 24px;
    overflow-y:auto;
  }
  .cq-sidebar-item{
    display:flex;
    align-items:center;
    gap:12px;
    padding:13px 24px;
    cursor:pointer;
    border:none;
    background:none;
    width:100%;
    text-align:left;
    transition:background 0.15s;
    border-left:3px solid transparent;
    -webkit-tap-highlight-color:transparent;
  }
  .cq-sidebar-item:hover{background:rgba(184,151,62,0.07);}
  .cq-sidebar-item.active{
    background:rgba(184,151,62,0.1);
    border-left-color:${T.gold};
  }
  .cq-sidebar-item.active span{color:${T.gold};}
  .cq-sidebar-item svg{flex-shrink:0;}
`;

// ─── RESPONSIVE HOOK — JS-based, always works regardless of CSS ───────────────
function useIsDesktop(breakpoint=900) {
  const [isDesktop,setIsDesktop]=useState(()=>typeof window!=="undefined"&&window.innerWidth>=breakpoint);
  useEffect(()=>{
    const fn=()=>setIsDesktop(window.innerWidth>=breakpoint);
    window.addEventListener("resize",fn);
    return()=>window.removeEventListener("resize",fn);
  },[breakpoint]);
  return isDesktop;
}

// ─── TOAST ────────────────────────────────────────────────────────────────────
function useToast() {
  const [toasts,setToasts]=useState([]);
  const show=useCallback((msg,type="info",dur=3000)=>{
    const id=Date.now();
    setToasts(t=>[...t,{id,msg,type,leaving:false}]);
    setTimeout(()=>{setToasts(t=>t.map(x=>x.id===id?{...x,leaving:true}:x));setTimeout(()=>setToasts(t=>t.filter(x=>x.id!==id)),300);},dur);
  },[]);
  return{toasts,show};
}
function ToastContainer({toasts}) {
  return (
    <div style={{position:"fixed",bottom:92,left:16,right:16,zIndex:400,display:"flex",flexDirection:"column",gap:8,pointerEvents:"none",maxWidth:480,margin:"0 auto"}}>
      {toasts.map(t=>{
        const qPose=t.type==="success"?"proud":t.type==="error"?"supportive":"attentive";
        return (
        <div key={t.id} className={t.leaving?"toast-out":"toast-in"} style={{
          background:t.type==="success"?"#0B4644":t.type==="error"?"#FFF8F6":"#FFFFFF",
          border:`1.5px solid ${t.type==="success"?"#16684A":t.type==="error"?"#F2C5BE":"#F2D794"}`,
          borderRadius:18,
          padding:"10px 14px",
          display:"flex",
          alignItems:"center",
          gap:10,
          boxShadow:"0 12px 30px rgba(11,70,68,0.16)",
        }}>
          <div style={{width:30,height:30,borderRadius:"50%",background:t.type==="success"?"rgba(250,176,8,0.16)":t.type==="error"?"#FDECEC":"#F4F8F5",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,overflow:"hidden"}}>
            <QMascotImage pose={qPose} size={256} alt="Q" style={{width:26,height:26,objectFit:"contain"}}/>
          </div>
          <span style={{fontFamily:"'Onest',sans-serif",fontSize:13.5,fontWeight:700,color:t.type==="success"?"#FFFFFF":t.type==="error"?"#8C2D23":"#0B4644",flex:1,lineHeight:1.35}}>{t.msg}</span>
        </div>
        );
      })}
    </div>
  );
}

// ─── OFFLINE BANNER ───────────────────────────────────────────────────────────
function OfflineBanner() {
  const [offline,setOffline]=useState(!navigator.onLine);
  useEffect(()=>{
    const on=()=>setOffline(false),off=()=>setOffline(true);
    window.addEventListener("online",on);window.addEventListener("offline",off);
    return()=>{window.removeEventListener("online",on);window.removeEventListener("offline",off);};
  },[]);
  if(!offline)return null;
  return (
    <div className="slide-down" style={{position:"fixed",top:0,left:0,right:0,zIndex:600,background:"#FDF3D7",borderBottom:"1.5px solid #F2D794",padding:"10px 16px",display:"flex",alignItems:"center",justifyContent:"center",gap:8}}>
      <WifiOff size={15} color="#0B4644"/><span style={{fontFamily:"'Onest',sans-serif",fontSize:12.5,fontWeight:800,color:"#0B4644"}}>Offline mode — Q is saving your work locally until you’re back online.</span>
    </div>
  );
}

// ─── WHATSAPP SUPPORT BUTTON ──────────────────────────────────────────────────
// ─── LOADING SCREEN (rotating messages) ──────────────────────────────────────
function LoadingScreen() {
  return (
    <div
      style={{
        minHeight: "100dvh",
        background: "#061615",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        position: "relative",
        overflow: "hidden",
        fontFamily: "'Onest',sans-serif",
      }}
    >
      {/* Exact real CrediQ sage cloud circles scaled cleanly for phones & big screens */}
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          top: 110,
          right: -90,
          width: "clamp(270px, 32vw, 440px)",
          height: "clamp(270px, 32vw, 440px)",
          borderRadius: "50%",
          background: "rgba(22, 104, 74, 0.22)",
          pointerEvents: "none",
          zIndex: 0,
        }}
      />
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          bottom: 90,
          left: -110,
          width: "clamp(250px, 30vw, 420px)",
          height: "clamp(250px, 30vw, 420px)",
          borderRadius: "50%",
          background: "rgba(22, 104, 74, 0.16)",
          pointerEvents: "none",
          zIndex: 0,
        }}
      />
      <div style={{ position: "relative", zIndex: 2, display: "flex", flexDirection: "column", alignItems: "center", transform: "translateY(-28px)" }}>
        <QMascotImage size={112} pose="neutral" alt="CrediQ" />
      </div>
      <div
        style={{
          position: "absolute",
          zIndex: 2,
          bottom: "max(36px, env(safe-area-inset-bottom, 36px))",
          left: 0,
          right: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 3,
        }}
      >
        <span
          style={{
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: "0.14em",
            textTransform: "uppercase",
            color: "rgba(255,252,243,0.56)",
          }}
        >
          JAMB &amp; JUPEB COACH
        </span>
        <div
          style={{
            fontSize: 24,
            fontWeight: 800,
            letterSpacing: "-0.03em",
            color: "#FFFCF3",
            lineHeight: 1.1,
          }}
        >
          CrediQ<span style={{ color: "#FAB008" }}>.</span>
        </div>
      </div>
    </div>
  );
}

// ─── DASHBOARD SKELETON ───────────────────────────────────────────────────────
function DashboardSkeleton({T}) {
  return (
    <div style={{minHeight:"100dvh",background:T.bg,paddingBottom:80}}>
      <div style={{background:T.navBg,padding:"20px 20px 16px",borderBottom:`1px solid ${T.navBorder}`}}>
        <div style={{display:"flex",justifyContent:"space-between",marginBottom:12}}>
          <div className="skeleton" style={{width:80,height:22,borderRadius:4}}/>
          <div className="skeleton" style={{width:60,height:24,borderRadius:12}}/>
        </div>
        <div className="skeleton" style={{width:140,height:13,borderRadius:4}}/>
      </div>
      <div style={{padding:"16px 18px",display:"flex",flexDirection:"column",gap:12}}>
        <div className="skeleton" style={{height:110,borderRadius:12}}/>
        <div className="skeleton" style={{height:36,borderRadius:8}}/>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:9}}>
          <div className="skeleton" style={{height:90,borderRadius:10}}/>
          <div className="skeleton" style={{height:90,borderRadius:10}}/>
        </div>
        <div className="skeleton" style={{height:70,borderRadius:9}}/>
        <div className="skeleton" style={{height:70,borderRadius:9}}/>
        <div className="skeleton" style={{height:70,borderRadius:9}}/>
      </div>
    </div>
  );
}

// ─── SESSION MISMATCH MODAL ───────────────────────────────────────────────────
function SessionMismatchModal({onContinue,onLogout,T}) {
  return (
    <div style={{position:"fixed",inset:0,background:"rgba(11,70,68,0.48)",backdropFilter:"blur(4px)",zIndex:500,display:"flex",alignItems:"center",justifyContent:"center",padding:24}}>
      <div className="screen-enter" style={{background:"#FFFCF3",borderRadius:24,padding:"28px 24px",width:"100%",maxWidth:380,border:"2px solid #0B4644",boxShadow:"0 20px 44px rgba(11,70,68,0.24)"}}>
        <div style={{textAlign:"center",marginBottom:20}}>
          <Shield size={32} color="#D99B00" style={{margin:"0 auto 12px"}}/>
          <div style={{fontFamily:"'Onest',sans-serif",fontSize:22,fontWeight:800,color:"#0B4644",marginBottom:8}}>Account opened elsewhere<span className="cq-gold-dot">.</span></div>
          <div style={{fontFamily:"'Onest',sans-serif",fontSize:14,color:"#56645E",lineHeight:1.5}}>Your account was opened on another device. Continue here to resume your session.</div>
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:10}}>
          <button className="btn-press" onClick={onContinue} style={{width:"100%",height:54,border:"none",borderRadius:16,background:"#0B4644",color:"#FFFFFF",fontFamily:"'Onest',sans-serif",fontSize:16,fontWeight:800,cursor:"pointer"}}>Continue Here</button>
          <button className="btn-press" onClick={onLogout} style={{width:"100%",height:48,border:"1.5px solid #E4E8E3",borderRadius:14,background:"#FFFFFF",color:"#56645E",fontFamily:"'Onest',sans-serif",fontSize:14,fontWeight:700,cursor:"pointer"}}>Sign Out Instead</button>
        </div>
      </div>
    </div>
  );
}

// ─── MASTERY RING ─────────────────────────────────────────────────────────────
function MasteryRing({pct,color,size=44}) {
  const r=16,circ=2*Math.PI*r,offset=circ-(pct/100)*circ;
  return (
    <svg width={size} height={size} viewBox="0 0 44 44">
      <circle cx="22" cy="22" r={r} fill="none" stroke="#E4E8E3" strokeWidth="4"/>
      <circle cx="22" cy="22" r={r} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round"
        strokeDasharray={circ} strokeDashoffset={offset}
        transform="rotate(-90 22 22)" style={{transition:"stroke-dashoffset 1s ease"}}/>
      <text x="22" y="26" textAnchor="middle" fill={color} style={{fontFamily:"'Onest',sans-serif",fontSize:10,fontWeight:800}}>{pct}%</text>
    </svg>
  );
}

// ─── TREND CHART (simple bar chart) ──────────────────────────────────────────
function TrendChart({data,T}) {
  if(!data.length)return null;
  return (
    <div style={{display:"flex",alignItems:"flex-end",gap:4,height:64}}>
      {data.map((h,i)=>{
        const g=grade(h.pct);const gc=gradeColor(g,T);
        const ht=Math.max(4,(h.pct/100)*56);
        return (
          <div key={i} style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:3}}>
            <div style={{width:"100%",background:gc,borderRadius:"4px 4px 0 0",height:`${ht}px`,minHeight:4,transition:"height .5s"}}/>
            <span style={{fontFamily:"'Onest',sans-serif",fontSize:11,fontWeight:700,color:"#56645E"}}>{g}</span>
          </div>
        );
      })}
    </div>
  );
}

// ─── REPORT QUESTION MODAL ────────────────────────────────────────────────────
function ReportModal({question,user,onClose,onSubmit}) {
  const [reason,setReason]=useState("");
  const [note,setNote]=useState("");
  const [submitted,setSubmitted]=useState(false);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const reasons=[
    "Missing diagram or image",
    "Wrong answer key",
    "Question has errors or typo",
    "Unclear or incomplete question",
    "Duplicate question",
    "Out of syllabus",
    "Other",
  ];
  const submit=async()=>{
    if(!reason||loading)return;
    setLoading(true);
    setError("");
    try{
      const issueId=await submitQuestionIssueToSupabase(question,user,{reason,note});
      setSubmitted(true);
      onSubmit&&onSubmit({reason,note,issueId});
      setTimeout(onClose,1800);
    }catch(e){
      console.error("Question report failed:",e);
      setError(e?.message||"Could not submit your report. Please try again.");
    }finally{
      setLoading(false);
    }
  };
  return (
    <div style={{position:"fixed",inset:0,zIndex:300,display:"flex",alignItems:"flex-end",justifyContent:"center",background:"rgba(11,70,68,0.48)",backdropFilter:"blur(4px)"}} onClick={onClose}>
      <div className="confirm-slide" onClick={e=>e.stopPropagation()} style={{width:"100%",maxWidth:480,background:"#FFFCF3",borderRadius:"24px 24px 0 0",padding:"24px 20px 36px",border:"2px solid #0B4644",borderBottom:"none",maxHeight:"84vh",overflowY:"auto",boxShadow:"0 -16px 40px rgba(11,70,68,0.24)"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:18}}>
          <div style={{fontFamily:"'Onest',sans-serif",fontSize:21,fontWeight:800,color:"#0B4644"}}>Flag this question<span className="cq-gold-dot">.</span></div>
          <button onClick={onClose} style={{width:34,height:34,borderRadius:"50%",background:"#FFFFFF",border:"1px solid #E4E8E3",cursor:"pointer",color:"#0B4644",display:"inline-flex",alignItems:"center",justifyContent:"center"}}><X size={17}/></button>
        </div>
        {submitted?(
          <div style={{textAlign:"center",padding:"22px 0"}}>
            <CheckCircle size={40} color="#16684A" style={{margin:"0 auto 12px"}}/>
            <div style={{fontFamily:"'Onest',sans-serif",fontSize:19,fontWeight:800,color:"#0B4644",marginBottom:6}}>Report submitted<span className="cq-gold-dot">.</span></div>
            <div style={{fontFamily:"'Onest',sans-serif",fontSize:13.5,color:"#56645E"}}>Thank you. Our academic team will review and fix this.</div>
          </div>
        ):(
          <>
            <div style={{fontSize:13,color:"#56645E",marginBottom:14,lineHeight:1.5}}>Tell us what is wrong with this question so our academic team can review it.</div>
            <div style={{display:"flex",flexDirection:"column",gap:8,marginBottom:14}}>
              {reasons.map(r=>(
                <button key={r} onClick={()=>setReason(r)} style={{padding:"12px 14px",borderRadius:12,border:reason===r?"2px solid #0B4644":"1px solid #E4E8E3",background:reason===r?"#E8EFEA":"#FFFFFF",color:"#0B4644",textAlign:"left",fontFamily:"'Onest',sans-serif",fontSize:14,fontWeight:reason===r?800:500,cursor:"pointer"}}>{r}</button>
              ))}
            </div>
            <textarea value={note} onChange={e=>setNote(e.target.value)} placeholder="Add details (optional)..." rows={3} style={{width:"100%",boxSizing:"border-box",padding:"12px 14px",borderRadius:12,border:"1px solid #E4E8E3",background:"#FFFFFF",color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:14,resize:"vertical",marginBottom:12}}/>
            {error&&<div role="alert" style={{color:"#B42318",fontSize:13,marginBottom:12,lineHeight:1.5}}>{error}</div>}
            <button onClick={submit} disabled={!reason||loading} style={{width:"100%",padding:"15px",border:"none",borderRadius:14,background:reason&&!loading?"#0B4644":"#B8C4BE",color:"#FFFFFF",fontFamily:"'Onest',sans-serif",fontSize:16,fontWeight:800,cursor:reason&&!loading?"pointer":"not-allowed"}}>
              {loading?"Submitting...":"Submit Report"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

// ─── CONFIRM QUIT ─────────────────────────────────────────────────────────────
function ConfirmQuit({onConfirm,onCancel,answered,total}) {
  return (
    <div className="modal-overlay" style={{position:"fixed",inset:0,zIndex:200,display:"flex",alignItems:"flex-end",background:"rgba(11,70,68,0.45)",backdropFilter:"blur(4px)"}}>
      <div className="confirm-slide" style={{width:"100%",maxWidth:480,margin:"0 auto",background:"#FFFCF3",borderRadius:"24px 24px 0 0",padding:"24px 20px 36px",border:"1.5px solid #E4E8E3",borderBottom:"none",boxShadow:"0 -16px 40px rgba(11,70,68,0.22)"}}>
        <div style={{textAlign:"center",marginBottom:20}}>
          <AlertTriangle size={28} color="#D99B00" style={{margin:"0 auto 10px"}}/>
          <div style={{fontFamily:"'Onest',sans-serif",fontSize:22,fontWeight:800,color:"#0B4644",marginBottom:6}}>Leave this session<span className="cq-gold-dot">?</span></div>
          <div style={{fontFamily:"'Onest',sans-serif",fontSize:14,color:"#56645E",lineHeight:1.5}}>{total-answered} question{total-answered!==1?"s":""} still unanswered.<br/>Q saved your spot if you want to resume later from Home.</div>
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:10}}>
          <button className="btn-press" onClick={onCancel} style={{width:"100%",height:54,border:"none",borderRadius:16,background:"#0B4644",color:"#FFFFFF",fontFamily:"'Onest',sans-serif",fontSize:16,fontWeight:800,cursor:"pointer"}}>Keep Practising</button>
          <button className="btn-press" onClick={onConfirm} style={{width:"100%",height:48,border:"1.5px solid #F3B7B2",borderRadius:14,background:"#FDECEC",color:"#C93B2B",fontFamily:"'Onest',sans-serif",fontSize:14,fontWeight:800,cursor:"pointer"}}>Exit Session</button>
        </div>
      </div>
    </div>
  );
}

// ─── PREMIUM GATE (Single Tier: ₦790/mo Single Exam · ₦890/mo Dual JAMB+JUPEB) ─
function isExamWeek(examTrack){
  return isWithinExamWindow(examTrack || getStoredActiveTrack() || "JUPEB");
}
const CREDIQ_STUDENT_COUNT=460;

function PremiumGate({user,onClose,onUpgrade,onRestore,reason}) {
  const [restoreReference,setRestoreReference] = useState("");
  const configured = user?.examTracks || [user?.examTrack || "JAMB"];
  const isDualDefault = configured.length > 1 || user?.preparationMode === "BOTH";
  const [scope, setScope] = useState(isDualDefault ? "combo" : "single"); // single | combo
  const isStuck = reason === "ai_tutor_stuck";
  const priceNaira = scope === "combo" ? 890 : 790;
  const amountKobo = priceNaira * 100;
  const purpose = scope === "combo" ? "premium_combo_monthly" : "premium_single_monthly";

  const features = [
    scope === "combo" ? "Full access to both JAMB UTME & JUPEB" : "Full access to your chosen exam (JAMB or JUPEB)",
    "Unlimited Q AI Breakdowns, Explain Simply & 24/7 Tutor Chat",
    "Unlimited Study Chapters, Diagrams & Full Exam Mocks",
    "Unlimited Weak-Topic Drills & JUPEB Theory Marking",
  ];

  return (
    <div className="modal-overlay" style={{position:"fixed",inset:0,zIndex:220,display:"flex",alignItems:"flex-end",background:"rgba(11,70,68,0.48)",backdropFilter:"blur(4px)"}}>
      <div className="slide-up spring-in" style={{width:"100%",maxWidth:460,margin:"0 auto",background:"#FFFCF3",borderRadius:"26px 26px 0 0",padding:"24px 20px 30px",border:"2px solid #0B4644",borderBottom:"none",boxShadow:"0 -16px 44px rgba(11,70,68,0.28)",position:"relative",maxHeight:"92dvh",overflowY:"auto"}}>
        <button onClick={onClose} style={{position:"absolute",top:16,right:16,width:34,height:34,borderRadius:"50%",background:"#FFFFFF",border:"1px solid #E4E8E3",cursor:"pointer",color:"#0B4644",fontWeight:800}}>✕</button>

        <div style={{textAlign:"center",marginBottom:14}}>
          <div style={{fontSize:11.5,fontWeight:800,color:"#D99B00",letterSpacing:"0.07em",textTransform:"uppercase",marginBottom:4}}>
            {isStuck ? "DAILY FREE LIMIT REACHED" : "CREDIQ PASS"}
          </div>
          <div style={{fontFamily:"'Onest',sans-serif",fontSize:25,fontWeight:800,color:"#0B4644",lineHeight:1.12}}>
            {isStuck ? "Keep your study momentum." : "Unlock everything on CrediQ."}
          </div>
          <div style={{fontSize:13.5,color:"#56645E",marginTop:4,lineHeight:1.4}}>
            Pay once for 30 days via Paystack — no auto-debit.
          </div>
        </div>

        {/* Clean Exam Scope Toggle: Single Exam (₦790) vs Dual (₦890) */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",background:"#E8EFEA",borderRadius:14,padding:4,marginBottom:14}}>
          {[
            { id: "single", label: "1 Exam · ₦790", sub: "JAMB or JUPEB" },
            { id: "combo", label: "Dual · ₦890", sub: "JAMB + JUPEB" },
          ].map((s)=>{
            const on = scope === s.id;
            return (
              <button key={s.id} type="button" onClick={()=>setScope(s.id)}
                style={{
                  border:"none",borderRadius:11,padding:"8px 10px",cursor:"pointer",
                  background:on?"#FFFFFF":"transparent",
                  color:on?"#0B4644":"#56645E",
                  boxShadow:on?"0 2px 8px rgba(11,70,68,0.08)":"none",
                  fontFamily:"'Onest',sans-serif",
                }}>
                <div style={{fontSize:13.5,fontWeight:800}}>{s.label}</div>
                <div style={{fontSize:11,opacity:0.8}}>{s.sub}</div>
              </button>
            );
          })}
        </div>

        {/* Single Unified Plan Card */}
        <div style={{background:"#FFFDF6",border:"2.5px solid #FAB008",borderRadius:20,padding:"16px 18px 14px",marginBottom:14,textAlign:"center"}}>
          <div style={{fontSize:11,fontWeight:800,color:"#B88100",letterSpacing:"0.06em",textTransform:"uppercase"}}>
            CREDIQ PASS · {scope === "combo" ? "JAMB + JUPEB" : "SINGLE EXAM"}
          </div>
          <div style={{display:"flex",alignItems:"baseline",justifyContent:"center",gap:4,marginTop:4}}>
            <span style={{fontSize:38,fontWeight:900,color:"#0B4644",letterSpacing:"-0.03em"}}>₦{priceNaira}</span>
            <span style={{fontSize:14,fontWeight:700,color:"#56645E"}}>/ month</span>
          </div>
          <div style={{fontSize:12.5,fontWeight:700,color:"#16684A",marginTop:2}}>
            Only ₦{Math.round(priceNaira / 30)}/day · 30 days full access
          </div>
        </div>

        <div style={{background:"#FFFFFF",border:"1px solid #E4E8E3",borderRadius:16,padding:"14px 16px",marginBottom:14}}>
          {features.map((f,i,arr)=>(
            <div key={i} style={{display:"flex",alignItems:"center",gap:10,marginBottom:i<arr.length-1?9:0}}>
              <CheckCircle size={15} color="#16684A" strokeWidth={2.4}/>
              <span style={{fontSize:13.5,fontWeight:600,color:"#0B4644",lineHeight:1.35}}>{f}</span>
            </div>
          ))}
        </div>

        <button
          type="button"
          className="btn-press"
          onClick={()=>{
            track("payment_started",{uid:user?.uid,reason:reason||"generic",scope,priceNaira});
            onUpgrade&&onUpgrade({amountKobo,purpose});
          }}
          style={{
            width:"100%",
            height:54,
            border:"2px solid #0B4644",
            borderRadius:16,
            background:"#FAB008",
            color:"#0B4644",
            fontFamily:"'Onest',sans-serif",
            fontSize:16.5,
            fontWeight:800,
            cursor:"pointer",
            boxShadow:"0 8px 22px rgba(250,176,8,0.28)",
            marginBottom:8,
          }}
        >
          Pay ₦{priceNaira} via Paystack →
        </button>

        <div style={{textAlign:"center",fontSize:11.5,color:"#64748B",marginBottom:8}}>
          Instant access · Non-refundable · <a href="/terms" target="_blank" rel="noopener noreferrer" style={{color:"#16684A",fontWeight:700}}>Terms</a>
        </div>

        {onRestore&&(
          <div style={{marginTop:8,padding:12,borderRadius:14,border:"1px solid #DCE5DF",background:"#F7FAF6"}}>
            <div style={{fontSize:13,fontWeight:800,color:"#0B4644",marginBottom:5}}>Already paid?</div>
            <div style={{fontSize:12,color:"#56645E",lineHeight:1.45,marginBottom:9}}>Paste your Paystack payment reference below. CrediQ will check the transaction and activate your Pass if payment is confirmed.</div>
            <input
              type="text"
              value={restoreReference}
              onChange={e=>setRestoreReference(e.target.value)}
              onKeyDown={e=>{if(e.key==="Enter"&&restoreReference.trim())onRestore(restoreReference.trim());}}
              placeholder="Paste Paystack reference"
              autoComplete="off"
              aria-label="Paystack payment reference"
              style={{width:"100%",boxSizing:"border-box",height:44,padding:"0 12px",border:"1px solid #C9D8CF",borderRadius:10,background:"#FFFFFF",color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:13,marginBottom:8}}
            />
            <button
              type="button"
              onClick={()=>onRestore(restoreReference.trim())}
              disabled={!restoreReference.trim()}
              style={{width:"100%",height:42,border:"none",borderRadius:11,background:restoreReference.trim()?"#0B4644":"#B8C4BE",color:"#FFFFFF",fontFamily:"'Onest',sans-serif",fontSize:13,fontWeight:800,cursor:restoreReference.trim()?"pointer":"not-allowed"}}
            >
              Verify payment reference →
            </button>
          </div>
        )}

        <a
          href="https://wa.me/2348028278538?text=Hi%20Taiwo%2C%20I%20need%20help%20with%20CrediQ%20payment"
          target="_blank"
          rel="noopener noreferrer"
          style={{display:"block",width:"100%",textAlign:"center",padding:"4px 0 6px",color:"#56645E",fontFamily:"'Onest',sans-serif",fontSize:12,fontWeight:600,textDecoration:"none"}}
        >
          Payment issue? <span style={{color:"#16684A",fontWeight:700}}>Message Taiwo on WhatsApp</span>
        </a>

        <button onClick={onClose} style={{width:"100%",padding:"8px 0",border:"none",background:"transparent",color:"#56645E",fontFamily:"'Onest',sans-serif",fontSize:13,fontWeight:600,cursor:"pointer"}}>
          Continue on Free Plan
        </button>
      </div>
    </div>
  );
}

// ─── SHARED COMPONENTS ────────────────────────────────────────────────────────
function SubjectBadge({code,color="#0B4644",size=22}) {
  return (
    <div style={{width:size+8,height:size+8,borderRadius:9,background:"#E8EFEA",border:"1px solid #D5E0D7",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
      <span style={{fontFamily:"'Onest',sans-serif",fontSize:size*0.42,color:"#0B4644",fontWeight:800,letterSpacing:"-0.01em"}}>{code}</span>
    </div>
  );
}
function Logo({size=22,onDark=false}) {
  const c=onDark?"#FFFFFF":"#0B4644";
  return (
    <div style={{display:"inline-flex",alignItems:"baseline"}}>
      <span style={{fontFamily:"'Onest',sans-serif",fontSize:size,fontWeight:800,color:c,letterSpacing:"-0.025em"}}>CrediQ</span>
      <span style={{fontFamily:"'Onest',sans-serif",fontSize:size,fontWeight:800,color:"#FAB008",letterSpacing:"-0.025em"}}>.</span>
    </div>
  );
}
function ThemeBtn() {
  return null;
}
function BtnPrimary({onClick,children,disabled,loading,style={}}) {
  return (
    <button className="btn-press" onClick={onClick} disabled={disabled||loading} style={{width:"100%",height:54,padding:"0 20px",border:"none",borderRadius:16,background:(disabled||loading)?"#B8C4BE":"#0B4644",color:"#FFFFFF",fontFamily:"'Onest',sans-serif",fontSize:16,fontWeight:800,cursor:(disabled||loading)?"not-allowed":"pointer",boxShadow:(disabled||loading)?"none":"0 6px 20px rgba(11,70,68,0.18)",...style}}>
      {loading?"Please wait...":children}
    </button>
  );
}

// ─── BOTTOM NAV (5 tabs — mobile/tablet only, matching reference screenshots) ─
function BottomNav({active,onChange}) {
  const resolveActiveKey = (scr) => {
    if (scr === "dashboard") return "dashboard";
    if (scr === "notes" || scr === "study" || scr === "formulabank") return "notes";
    if (scr === "setup" || scr === "drill" || scr === "tutor" || scr === "theory") return "setup";
    if (scr === "analytics" || scr === "mistakes" || scr === "intelligence") return "analytics";
    if (scr === "profile" || scr === "editprofile" || scr === "timetable" || scr === "ambassador") return "profile";
    return scr;
  };
  const currentTab = resolveActiveKey(active);
  const items=[
    {key:"dashboard", renderIcon:(on)=><NavHomeIcon active={on} size={24}/>, label:"Home"},
    {key:"notes",     renderIcon:(on)=><NavStudyIcon active={on} size={24}/>, label:"Study"},
    {key:"setup",     renderIcon:(on)=><NavTestsIcon active={on} size={24}/>, label:"Tests"},
    {key:"analytics", renderIcon:(on)=><NavProgressIcon active={on} size={24}/>, label:"Progress"},
    {key:"profile",   renderIcon:(on)=><NavProfileIcon active={on} size={24}/>, label:"Profile"},
  ];
  return (
    <nav className="cq-bottom-nav-new" aria-label="Primary navigation">
      <div className="cq-bottom-nav-inner">
        {items.map(it=>{
          const on=currentTab===it.key;
          return (
            <button
              key={it.key}
              type="button"
              className={`cq-nav-btn${on?" is-active":""}`}
              onClick={()=>onChange(it.key)}
              aria-current={on?"page":undefined}
            >
              {on&&(
                <motion.span
                  layoutId="cq-bottom-nav-pill"
                  className="cq-nav-active-pill"
                  transition={{type:"spring",stiffness:460,damping:34}}
                />
              )}
              {it.renderIcon(on)}
              <span className="cq-nav-label">{it.label}</span>
              <span className="cq-nav-indicator"/>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

// ─── SIDE NAV (desktop only — 900px+, 5 primary destinations) ────────────────
function SideNav({active,onChange,user,dark,setDark,T,onUpgrade,onLogout,onProfile,onSwitchTrack}) {
  const activeTrack=user?.examTrack||"JUPEB";
  const configuredTracks=user?.examTracks||[activeTrack];
  const resolveActiveKey = (scr) => {
    if (scr === "dashboard") return "dashboard";
    if (scr === "notes" || scr === "study" || scr === "formulabank") return "notes";
    if (scr === "setup" || scr === "drill" || scr === "tutor" || scr === "theory") return "setup";
    if (scr === "analytics" || scr === "mistakes" || scr === "intelligence") return "analytics";
    if (scr === "profile" || scr === "editprofile" || scr === "timetable" || scr === "ambassador") return "profile";
    return scr;
  };
  const currentTab = resolveActiveKey(active);
  const items=[
    {key:"dashboard", icon:<NavHomeIcon active={currentTab==="dashboard"} size={21}/>, label:"Home"},
    {key:"notes",     icon:<NavStudyIcon active={currentTab==="notes"} size={21}/>, label:"Study"},
    {key:"setup",     icon:<NavTestsIcon active={currentTab==="setup"} size={21}/>, label:"Tests"},
    {key:"analytics", icon:<NavProgressIcon active={currentTab==="analytics"} size={21}/>, label:"Progress"},
    {key:"profile",   icon:<NavProfileIcon active={currentTab==="profile"} size={21}/>, label:"Profile"},
  ];
  return (
    <aside className="cq-sidebar" style={{background:"#FFFFFF",borderRight:"1px solid #E4E8E3"}}>
      {/* Logo */}
      <div style={{padding:"0 24px 20px"}}>
        <div style={{fontFamily:"var(--cq-font)",fontSize:24,fontWeight:800,color:"#0B4644",letterSpacing:"-0.02em"}}>
          CrediQ<span style={{color:"#FAB008"}}>.</span>
        </div>
        <div style={{fontFamily:"var(--cq-font)",fontSize:11,fontWeight:600,color:"#56645E",letterSpacing:"0.06em",marginTop:2}}>
          {configuredTracks.length > 1 ? "JUPEB + JAMB" : `${activeTrack} PREP`}
        </div>
        {user&&(
          <div style={{display:"flex",gap:4,marginTop:12,background:"#F4F6F3",padding:3,borderRadius:10,border:"1px solid #E4E8E3"}}>
            {["JAMB","JUPEB"].map(tr=>{
              const isOn=activeTrack===tr;
              const isConfigured=configuredTracks.includes(tr)||(user?.subjectsByTrack?.[tr]?.length>0);
              return(
                <button key={tr} type="button" onClick={()=>onSwitchTrack&&onSwitchTrack(tr)}
                  title={isConfigured?`Switch to ${tr}`:`Set up ${tr}`}
                  style={{flex:1,padding:"6px 0",borderRadius:8,border:"none",cursor:"pointer",
                    background:isOn?"#0B4644":"transparent",color:isOn?"#FFFFFF":"#56645E",
                    fontFamily:"var(--cq-font)",fontSize:12,fontWeight:isOn?700:600}}>
                  {tr}{!isConfigured?" +":""}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Nav items */}
      <div style={{flex:1,overflowY:"auto",padding:"4px 12px"}}>
        {items.map(it=>{
          const on=currentTab===it.key;
          return (
            <button key={it.key} onClick={()=>onChange(it.key)}
              style={{display:"flex",alignItems:"center",gap:12,width:"100%",padding:"12px 14px",marginBottom:4,
                borderRadius:14,border:"none",cursor:"pointer",textAlign:"left",
                background:on?"#E9EFEA":"transparent",color:on?"#0B4644":"#56645E",
                fontFamily:"var(--cq-font)",fontSize:15,fontWeight:on?700:500,transition:"background 150ms ease"}}>
              <span style={{display:"flex",color:on?"#0B4644":"#56645E"}}>{it.icon}</span>
              <span style={{flex:1}}>{it.label}</span>
            </button>
          );
        })}
      </div>

      {/* Bottom section */}
      <div style={{padding:"16px 16px 0",borderTop:"1px solid #E4E8E3"}}>

        {/* Upgrade CTA — free users only */}
        {user&&!user.isPremium&&(
          <button className="btn-press" onClick={onUpgrade} style={{width:"100%",padding:"11px 14px",marginBottom:12,border:"1.5px solid #F2D794",borderRadius:14,background:"#FFFDF6",cursor:"pointer",display:"flex",alignItems:"center",gap:10,textAlign:"left"}}>
            <GoldStarIcon size={16}/>
            <div>
              <div style={{fontFamily:"'Onest',sans-serif",fontSize:13,color:"#0B4644",fontWeight:800}}>CrediQ Pass</div>
              <div style={{fontFamily:"'Onest',sans-serif",fontSize:11,color:"#56645E",marginTop:1}}>₦790/mo · Unlimited Q & Theory</div>
            </div>
          </button>
        )}
        {user&&user.isPremium&&(
          <div style={{padding:"9px 14px",marginBottom:12,border:"1px solid #C8DFD1",borderRadius:12,background:"#E8F3EC",display:"flex",alignItems:"center",gap:7}}>
            <GoldStarIcon size={14}/>
            <div style={{fontFamily:"'Onest',sans-serif",fontSize:11.5,fontWeight:800,color:"#16684A",letterSpacing:"0.04em"}}>PASS ACTIVE</div>
          </div>
        )}

        {/* User avatar — click to go to profile */}
        {user&&(
          <button className="btn-press" onClick={onProfile} style={{width:"100%",display:"flex",alignItems:"center",gap:10,padding:"8px 6px",background:"none",border:"none",cursor:"pointer",borderRadius:12,marginBottom:6}}>
            <BrandScholarAvatar name={user.name||"S"} size={36}/>
            <div style={{overflow:"hidden",flex:1,textAlign:"left"}}>
              <div style={{fontFamily:"'Onest',sans-serif",fontSize:14,color:"#0B4644",fontWeight:800,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{user.name?.split(" ")[0]||"Student"}</div>
              <div style={{fontFamily:"'Onest',sans-serif",fontSize:11.5,color:"#56645E",fontWeight:600}}>View profile →</div>
            </div>
          </button>
        )}

        {/* Logout row */}
        {user&&!user.isGuest&&user.email&&(
          <div style={{display:"flex",gap:8,paddingBottom:16,marginTop:4}}>
            <button className="btn-press" onClick={onLogout} style={{flex:1,padding:"8px 12px",background:"#F4F6F3",border:"1px solid #E4E8E3",borderRadius:12,cursor:"pointer",fontFamily:"'Onest',sans-serif",fontSize:12,fontWeight:700,color:"#56645E",display:"flex",alignItems:"center",justifyContent:"center",gap:6}}>
              <LogOut size={13}/> Sign Out
            </button>
          </div>
        )}

      </div>
    </aside>
  );
}

// ─── DAILY LIMIT PILL ─────────────────────────────────────────────────────────
function DailyLimitPill({user,T,onUpgrade}) {
  if(user?.isPremium)return null;
  const today=new Date().toDateString();
  const used=(user?.lastActiveDate===today)?(user?.questionsToday||0):0,rem=Math.max(0,FREE_DAILY_LIMIT-used);
  if(used===0)return null;
  const pct=(used/FREE_DAILY_LIMIT)*100,isLow=rem<=10,isOut=rem===0;
  return (
    <div onClick={isOut?onUpgrade:undefined} style={{background:isOut?"rgba(192,57,43,0.12)":isLow?"rgba(249,115,22,0.1)":"rgba(184,151,62,0.08)",border:`1px solid ${isOut?"rgba(192,57,43,0.3)":isLow?"rgba(249,115,22,0.3)":"rgba(184,151,62,0.2)"}`,borderRadius:8,padding:"8px 12px",cursor:isOut?"pointer":"default"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:5}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:isOut?"#C0392B":isLow?"#f97316":"#B8973E",letterSpacing:"0.1em"}}>
          {isOut?"You've hit today's limit. Upgrade to keep fixing →":"Plan mode · "+rem+" practice questions left today"}
        </span>
        {!isOut&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"rgba(247,243,236,0.3)"}}>Resets midnight</span>}
      </div>
      <div style={{height:3,background:`${T.muted}22`,borderRadius:2,overflow:"hidden"}}>
        <div style={{height:"100%",width:`${Math.min(pct,100)}%`,background:isOut?"#C0392B":isLow?"#f97316":"#B8973E",borderRadius:2,transition:"width .5s"}}/>
      </div>
    </div>
  );
}

// ─── SOCIAL PROOF BAR ─────────────────────────────────────────────────────────
function SocialProofBar({T}) {
  return (
    <div style={{display:"flex",gap:8,overflowX:"auto",paddingBottom:4}}>
      {[
        {icon:<Users size={10} color={T.gold}/>,text:"2,341 students practicing"},
        {icon:<BookOpen size={10} color={T.success}/>,text:"583 mock exams today"},
        {icon:<Star size={10} color={T.warn}/>,text:"85 joined today"},
      ].map((s,i)=>(
        <div key={i} style={{flexShrink:0,display:"flex",alignItems:"center",gap:5,background:T.surface,border:`1px solid ${T.border}`,borderRadius:20,padding:"5px 10px"}}>
          {s.icon}<span style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:T.muted,whiteSpace:"nowrap"}}>{s.text}</span>
        </div>
      ))}
    </div>
  );
}

// ─── STREAK CARD ──────────────────────────────────────────────────────────────
function StreakCard({streak,T}) {
  const {count,studiedToday}=streak;
  if(count===0&&!studiedToday)return null;
  return (
    <div style={{background:count>=7?"rgba(249,115,22,0.12)":"rgba(184,151,62,0.08)",border:`1px solid ${count>=7?"rgba(249,115,22,0.3)":"rgba(184,151,62,0.2)"}`,borderRadius:8,padding:"10px 14px",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
      <div style={{display:"flex",alignItems:"center",gap:8}}>
        <Flame size={18} color={count>=7?"#f97316":"#B8973E"}/>
        <div>
          <div style={{fontFamily:"'Playfair Display',serif",fontSize:16,fontWeight:700,color:count>=7?"#f97316":T.gold}}>{count}-day streak</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:T.muted,marginTop:1}}>{studiedToday?"✓ Studied today":"Study today to keep your streak"}</div>
        </div>
      </div>
      {count>=3&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:count>=7?"#f97316":T.gold,background:count>=7?"rgba(249,115,22,0.1)":"rgba(184,151,62,0.1)",borderRadius:20,padding:"3px 8px"}}>{count>=14?"🔥 On fire":count>=7?"⚡ Strong":count>=3?"📈 Building":""}</div>}
    </div>
  );
}


// ─── LANDING SCREEN ───────────────────────────────────────────────────────────
function LandingScreen({onGetStarted,onLogin,T}) {
  const daysLeft=getDaysUntilExam("JUPEB");
  const isDesktop=useIsDesktop(900);

  return (
    <div style={{minHeight:"100dvh",background:"linear-gradient(160deg,#020D08 0%,#061410 30%,#0A1C12 60%,#071009 100%)",color:"#F7F3EC",display:"flex",flexDirection:"column",overflow:"hidden",position:"relative"}}>
      <div style={{position:"absolute",inset:0,backgroundImage:"linear-gradient(rgba(184,151,62,0.03) 1px,transparent 1px),linear-gradient(90deg,rgba(184,151,62,0.03) 1px,transparent 1px)",backgroundSize:"54px 54px",pointerEvents:"none"}}/>
      <div style={{position:"absolute",inset:0,background:"radial-gradient(ellipse 70% 55% at 50% 60%,rgba(27,58,42,0.45) 0%,transparent 70%)",pointerEvents:"none"}}/>

      {/* Top nav */}
      <div style={{position:"relative",padding:"18px 32px",display:"flex",justifyContent:"space-between",alignItems:"center",borderBottom:"1px solid rgba(184,151,62,0.08)"}}>
        <Logo size={22} onDark={true}/>
        <button className="btn-press" onClick={onLogin} style={{padding:"8px 18px",border:"1px solid rgba(184,151,62,0.2)",borderRadius:100,background:"transparent",color:"rgba(247,243,236,0.5)",fontFamily:"'DM Mono',monospace",fontSize:10,cursor:"pointer",letterSpacing:"0.1em"}}>LOG IN</button>
      </div>

      {/* Body */}
      <div style={{position:"relative",flex:1,display:"grid",gridTemplateColumns:isDesktop?"1fr 1fr":"1fr",minHeight:isDesktop?"calc(100dvh - 60px)":"auto"}}>

        {/* LEFT: main content */}
        <div style={{display:"flex",flexDirection:"column",justifyContent:"center",padding:isDesktop?"48px 56px":"32px 28px 24px"}}>
          <div style={{display:"inline-flex",alignItems:"center",gap:8,padding:"6px 14px",border:"1px solid rgba(184,151,62,0.2)",borderRadius:100,marginBottom:28,alignSelf:"flex-start"}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"rgba(184,151,62,0.7)",letterSpacing:"0.16em"}}>JUPEB 2026 · YOUR EXAM GPS</span>
          </div>

          <div style={{marginBottom:20}}>
            {["Buy every textbook.","Wake up at 4am.","JUPEB is hard."].map((t,i)=>(
              <div key={i} style={{display:"flex",alignItems:"center",gap:10,marginBottom:5}}>
                <div style={{width:12,height:1,background:"#C0392B",flexShrink:0}}/>
                <span style={{fontSize:13,color:"rgba(247,243,236,0.35)",textDecoration:"line-through",textDecorationColor:"rgba(192,57,43,0.5)"}}>{t}</span>
              </div>
            ))}
            <div style={{marginTop:8,fontFamily:"'DM Mono',monospace",fontSize:9,color:"rgba(247,243,236,0.18)",letterSpacing:"0.12em"}}>WHAT EVERY SET BEFORE YOU WAS TOLD.</div>
          </div>

          <div style={{height:1,background:"linear-gradient(90deg,#B8973E,rgba(240,208,128,0.3),transparent)",marginBottom:24}}/>

          <div style={{marginBottom:24}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"rgba(184,151,62,0.45)",letterSpacing:"0.2em",marginBottom:12}}>YOUR EXAM GPS IS HERE.</div>
            <h1 style={{fontFamily:"'Playfair Display',serif",fontSize:isDesktop?"52px":"clamp(32px,8vw,48px)",fontWeight:900,lineHeight:1.03,color:"#F7F3EC",marginBottom:4}}>Stop guessing.<br/>Know exactly</h1>
            <h2 style={{fontFamily:"'Playfair Display',serif",fontSize:isDesktop?"34px":"clamp(22px,5.5vw,34px)",fontWeight:900,fontStyle:"italic",color:"#B8973E",lineHeight:1.1}}>what to study next.</h2>
          </div>

          <div style={{display:"flex",gap:8,marginBottom:28}}>
            {[["3,173","REAL QUESTIONS"],["2,341+","STUDENTS"],["FREE","TO START"]].map(([num,label],i)=>(
              <div key={i} style={{flex:1,background:"rgba(255,255,255,0.03)",border:"1px solid rgba(184,151,62,0.12)",borderRadius:8,padding:"10px 6px",textAlign:"center"}}>
                <div style={{fontFamily:"'Playfair Display',serif",fontSize:16,fontWeight:700,color:"#B8973E",marginBottom:2}}>{num}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:"rgba(184,151,62,0.45)",letterSpacing:"0.08em"}}>{label}</div>
              </div>
            ))}
          </div>

          <div style={{display:"flex",flexDirection:"column",gap:10,maxWidth:isDesktop?480:"100%"}}>
            <button className="btn-press" onClick={onGetStarted} style={{width:"100%",padding:"16px",border:"1px solid rgba(184,151,62,0.35)",borderRadius:12,background:"linear-gradient(135deg,#162B1E,#1F3D29)",color:"#B8973E",fontFamily:"'DM Mono',monospace",fontSize:11,letterSpacing:"0.14em",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:10}}>
              BUILD MY PLAN FREE
              <div style={{width:22,height:22,borderRadius:"50%",background:"rgba(184,151,62,0.15)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:12}}>→</div>
            </button>
            <button className="btn-press" onClick={onLogin} style={{width:"100%",padding:"13px",border:"1px solid rgba(255,255,255,0.06)",borderRadius:12,background:"transparent",color:"rgba(247,243,236,0.28)",fontFamily:"'DM Mono',monospace",fontSize:10,letterSpacing:"0.1em",cursor:"pointer"}}>
              ALREADY HAVE AN ACCOUNT · LOG IN
            </button>
          </div>

          <div style={{marginTop:20,fontFamily:"'DM Mono',monospace",fontSize:9,color:"rgba(192,57,43,0.5)",letterSpacing:"0.1em"}}>
            {daysLeft} DAYS UNTIL AUGUST 3 · EVERY DAY WITHOUT PRACTICE IS A RISK.
          </div>
        </div>

        {/* RIGHT: desktop only visual panel */}
        {isDesktop&&(
          <div style={{display:"flex",flexDirection:"column",justifyContent:"center",alignItems:"center",padding:"40px 48px",borderLeft:"1px solid rgba(184,151,62,0.06)",background:"rgba(0,0,0,0.15)"}}>
            <div style={{textAlign:"center",marginBottom:40}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"rgba(184,151,62,0.4)",letterSpacing:"0.2em",marginBottom:8}}>TIME UNTIL FIRST EXAM</div>
              <div style={{fontFamily:"'Playfair Display',serif",fontSize:110,fontWeight:900,color:"#B8973E",lineHeight:1,letterSpacing:"-4px"}}>{daysLeft}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:"rgba(247,243,236,0.25)",letterSpacing:"0.2em",marginTop:4}}>DAYS</div>
            </div>
            <div style={{width:"100%",maxWidth:380}}>
              {[
                {icon:"⚡",title:"Know what to study tonight",sub:"CrediQ finds exactly where you're losing marks"},
                {icon:"🎯",title:"Stop wasting time on the wrong topics",sub:"Only drill the topics costing you marks"},
                {icon:"📈",title:"Proof you're improving",sub:"Every session moves your readiness up — visibly"},
                {icon:"🧠",title:"Never forget what you've learned",sub:"Memory reminders before it fades"},
              ].map((item,i)=>(
                <div key={i} style={{display:"flex",gap:14,alignItems:"flex-start",marginBottom:16,padding:"14px 16px",background:"rgba(255,255,255,0.03)",border:"1px solid rgba(184,151,62,0.1)",borderRadius:10}}>
                  <div style={{fontSize:20,flexShrink:0}}>{item.icon}</div>
                  <div>
                    <div style={{fontFamily:"'Playfair Display',serif",fontSize:14,fontWeight:700,color:"#F7F3EC",marginBottom:3}}>{item.title}</div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:"rgba(247,243,236,0.35)"}}>{item.sub}</div>
                  </div>
                </div>
              ))}
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"rgba(247,243,236,0.15)",letterSpacing:"0.1em",textAlign:"center",marginTop:8}}>FREE TO START · NO CARD REQUIRED</div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── POST-ONBOARDING HOOK SCREEN ─────────────────────────────────────────────
function PostOnboardingHookScreen({user,T,onStart,onLater}){
  const course=user?.course?.split("/")?.[0]?.trim()||"your course";
  const uni=user?.targetUniversity||"your university";
  return(
    <div style={{minHeight:"100dvh",background:"linear-gradient(160deg,#020D08 0%,#061410 40%,#0A1C12 70%,#040D07 100%)",
      display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",
      padding:"32px 24px",textAlign:"center"}}>
      <div style={{width:"100%",maxWidth:380}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"rgba(184,151,62,0.5)",
          letterSpacing:"0.22em",marginBottom:20}}>SETUP COMPLETE</div>

        <div style={{fontFamily:"'Playfair Display',serif",fontSize:28,fontWeight:900,
          color:"#F7F3EC",lineHeight:1.15,marginBottom:14}}>
          Your JUPEB score is unknown right now.
        </div>

        <div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:"rgba(247,243,236,0.4)",
          lineHeight:1.9,marginBottom:10,maxWidth:320,margin:"0 auto 10px"}}>
          Every {uni} {course} student who walks in confident did one thing — they found their gaps early and fixed them.
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:"rgba(247,243,236,0.4)",
          lineHeight:1.9,marginBottom:36,maxWidth:320,margin:"0 auto 36px"}}>
          Your first session takes 15 minutes. It shows you exactly where you stand.
        </div>

        <button onClick={onStart}
          style={{width:"100%",padding:"17px 0",border:"none",borderRadius:14,
            background:"linear-gradient(135deg,#004B3B,#8A6A1E)",color:"#F7F3EC",
            fontFamily:"'Playfair Display',serif",fontSize:17,fontWeight:700,cursor:"pointer",
            boxShadow:"0 8px 32px rgba(0,75,59,0.45)",letterSpacing:"0.01em",marginBottom:14}}>
          Start My First Session Now →
        </button>

        <button onClick={onLater}
          style={{background:"none",border:"none",color:"rgba(247,243,236,0.2)",
            fontFamily:"'DM Mono',monospace",fontSize:9,cursor:"pointer",letterSpacing:"0.12em",
            padding:"8px 0",width:"100%"}}>
          I'LL DO IT LATER
        </button>
      </div>
    </div>
  );
}

// ─── AUTH SCREEN ──────────────────────────────────────────────────────────────
function AuthScreen({onAuth,dark,setDark,T}) {
  const [mode,setMode]=useState("login");
  const [email,setEmail]=useState("");
  const [pw,setPw]=useState("");
  const [name,setName]=useState("");
  const [err,setErr]=useState("");
  const [loading,setLoading]=useState(false);
  const [focused,setFocused]=useState(null);
  const [shaking,setShaking]=useState(false);
  const [touched,setTouched]=useState({});
  const [showPw,setShowPw]=useState(false);
  const [pendingVerify,setPendingVerify]=useState(null);
  const [verifying,setVerifying]=useState(false);
  const [resent,setResent]=useState(false);
  const [resetSent,setResetSent]=useState(false);
  const [resetLoading,setResetLoading]=useState(false);

  const getInline=f=>{
    if(!touched[f])return null;
    if(f==="name"&&mode==="signup"&&!name.trim())return "What should we call you?";
    if(f==="email"&&email&&!email.includes("@"))return "That doesn't look like an email.";
    if(f==="pw"&&pw&&pw.length<6)return "At least 6 characters.";
    return null;
  };
  const shake=msg=>{setErr(msg);setShaking(true);setTimeout(()=>setShaking(false),400);};
  const inp=f=>({width:"100%",background:"rgba(255,255,255,0.04)",borderRadius:10,padding:"13px 16px",fontSize:16,outline:"none",color:"#F7F3EC",border:getInline(f)?"1px solid rgba(192,57,43,0.8)":focused===f?"1px solid rgba(184,151,62,0.55)":"1px solid rgba(184,151,62,0.22)",transition:"border .15s"});

  const handleGoogleSignIn=async()=>{
    setErr("");setLoading(true);
    try{
      const {error}=await supabase.auth.signInWithOAuth({
        provider:"google",
        options:{redirectTo:window.location.origin}
      });
      if(error)throw error;
    }catch(e){
      shake(e?.message||"Could not connect to Google Sign-In.");
      setLoading(false);
    }
  };

  const handleSubmit=async()=>{
    setErr("");setShaking(false);
    if(mode==="signup"&&!name.trim()){shake("Enter your name.");return;}
    if(!email.includes("@")){shake("Enter a valid email.");return;}
    if(pw.length<6){shake("Password must be at least 6 characters.");return;}
    setLoading(true);
    try{
      if(mode==="signup"){
        const referredBy=localStorage.getItem("cq_ref")||null;
        const {data,error}=await supabase.auth.signUp({
          email:email.trim(),
          password:pw,
          options:{data:{full_name:name.trim()}}
        });
        if(error)throw error;
        const sbUser=data?.user;
        if(!sbUser)throw new Error("Could not create account. Please try again.");
        if(data?.session){
          let userData=await loadLearnerFullState(sbUser);
          if(!userData){
            userData=await createLearnerProfileInSupabase(sbUser,name.trim(),(n,id)=>makeRef(id||sbUser.id),referredBy);
          }
          if(referredBy)localStorage.removeItem("cq_ref");
          Session.generate();
          track("signup",{uid:sbUser.id});
          onAuth(userData||{uid:sbUser.id,name:name.trim(),email:email.toLowerCase().trim(),onboarded:false,isPremium:false});
        }else{
          setPendingVerify({cred:{user:{email:email.trim(),id:sbUser.id}},uid:sbUser.id,userData:{uid:sbUser.id,name:name.trim(),email:email.toLowerCase().trim(),onboarded:false}});
        }
      }else{
        const {data,error}=await supabase.auth.signInWithPassword({
          email:email.trim(),
          password:pw
        });
        if(error)throw error;
        const sbUser=data?.user;
        if(!sbUser)throw new Error("Login failed. Try again.");
        let userData=await loadLearnerFullState(sbUser);
        if(!userData){
          const referredBy=localStorage.getItem("cq_ref")||null;
          userData=await createLearnerProfileInSupabase(sbUser,sbUser.user_metadata?.full_name||"",(n,id)=>makeRef(id||sbUser.id),referredBy);
        }
        Session.generate();
        track("login",{uid:sbUser.id});
        onAuth(userData);
      }
    }catch(e){shake(e?.message||mapErr(e?.code));}
    finally{setLoading(false);}
  };

  const handleForgotPassword=async()=>{
    setErr("");
    if(!email.trim()||!email.includes("@")){
      setTouched(t=>({...t,email:true}));
      shake("Enter your email above, then tap 'Forgot password?' again.");
      return;
    }
    setResetLoading(true);
    try{
      await supabase.auth.resetPasswordForEmail(email.trim());
      track("password_reset_requested",{email:email.trim()});
    }catch(e){}
    setResetSent(true);
    setResetLoading(false);
  };

  const handleCheckVerified=async()=>{
    setVerifying(true);setErr("");
    try{
      const {data:{session}}=await supabase.auth.getSession();
      if(session?.user){
        let userData=await loadLearnerFullState(session.user);
        if(!userData){
          userData=await createLearnerProfileInSupabase(session.user,pendingVerify.userData?.name||"",(n,id)=>makeRef(id||session.user.id),localStorage.getItem("cq_ref")||null);
        }
        Session.generate();
        onAuth(userData);
      }else{
        shake("Click the verification link in your email, then log in with your email and password.");
        setPendingVerify(null);
        setMode("login");
      }
    }catch(e){shake("Something went wrong. Try again.");}
    finally{setVerifying(false);}
  };

  const handleResend=async()=>{
    setResent(true);setTimeout(()=>setResent(false),4000);
  };

  const isDesktop=useIsDesktop(900);

  if(pendingVerify) return (
    <div style={{minHeight:"100dvh",background:"linear-gradient(160deg,#020D08 0%,#061410 30%,#0A1C12 60%,#071009 100%)",color:"#F7F3EC",display:"flex",alignItems:"center",justifyContent:"center",padding:"20px"}}>
      <div style={{width:"100%",maxWidth:isDesktop?460:"100%",textAlign:"center"}}>
        <div style={{fontSize:52,marginBottom:16}}>📬</div>
        <div style={{fontFamily:"'Playfair Display',serif",fontSize:28,fontWeight:900,color:"#F7F3EC",marginBottom:10,lineHeight:1.1}}>Check your inbox.</div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:"rgba(247,243,236,0.4)",lineHeight:1.8,letterSpacing:"0.04em",marginBottom:32}}>
          We sent a verification link to<br/>
          <span style={{color:"#B8973E"}}>{pendingVerify.cred.user.email}</span>
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:"rgba(247,243,236,0.25)",textAlign:"center",marginBottom:28,lineHeight:1.9,letterSpacing:"0.06em"}}>
          CLICK THE LINK IN YOUR EMAIL<br/>THEN COME BACK AND TAP BELOW.<br/><br/>CAN'T FIND IT? CHECK YOUR SPAM FOLDER.
        </div>
        {err&&<div style={{background:"rgba(192,57,43,0.12)",border:"1px solid rgba(192,57,43,0.3)",borderRadius:8,padding:"10px 14px",fontFamily:"'DM Mono',monospace",fontSize:10,color:"#C0392B",marginBottom:16,textAlign:"center"}}>{err}</div>}
        {resent&&<div style={{background:"rgba(184,151,62,0.1)",border:"1px solid rgba(184,151,62,0.25)",borderRadius:8,padding:"10px 14px",fontFamily:"'DM Mono',monospace",fontSize:10,color:"#B8973E",marginBottom:16,textAlign:"center"}}>✓ Verification email resent!</div>}
        <BtnPrimary onClick={handleCheckVerified} loading={verifying} T={T}>I've Verified My Email ✓</BtnPrimary>
        <button onClick={handleResend} style={{marginTop:14,background:"none",border:"none",color:"rgba(247,243,236,0.3)",fontFamily:"'DM Mono',monospace",fontSize:10,cursor:"pointer",letterSpacing:"0.1em",width:"100%"}}>RESEND EMAIL</button>
        <button onClick={()=>setPendingVerify(null)} style={{marginTop:8,background:"none",border:"none",color:"rgba(247,243,236,0.18)",fontFamily:"'DM Mono',monospace",fontSize:9,cursor:"pointer",letterSpacing:"0.1em",width:"100%"}}>← BACK TO SIGN UP</button>
      </div>
    </div>
  );

  return (
    <div style={{minHeight:"100dvh",background:"linear-gradient(160deg,#020D08 0%,#061410 30%,#0A1C12 60%,#071009 100%)",color:"#F7F3EC",display:"flex",flexDirection:isDesktop?"row":"column"}}>

      {/* LEFT — brand panel (desktop only) */}
      {isDesktop&&(
        <div style={{width:"45%",minHeight:"100dvh",display:"flex",flexDirection:"column",justifyContent:"center",padding:"60px 56px",borderRight:"1px solid rgba(184,151,62,0.08)"}}>
          <Logo size={26} onDark={true}/>
          <div style={{marginTop:48,marginBottom:32}}>
            {["Buy every textbook.","Wake up at 4am.","JUPEB is hard."].map((t,i)=>(
              <div key={i} style={{display:"flex",alignItems:"center",gap:10,marginBottom:8}}>
                <div style={{width:14,height:1,background:"#C0392B",flexShrink:0}}/>
                <span style={{fontSize:15,color:"rgba(247,243,236,0.35)",textDecoration:"line-through",textDecorationColor:"rgba(192,57,43,0.5)"}}>{t}</span>
              </div>
            ))}
          </div>
          <div style={{height:1,background:"linear-gradient(90deg,#B8973E,rgba(184,151,62,0.2),transparent)",marginBottom:32}}/>
          <h1 style={{fontFamily:"'Playfair Display',serif",fontSize:42,fontWeight:900,lineHeight:1.05,color:"#F7F3EC",marginBottom:8}}>You made the<br/>hard choice.</h1>
          <h2 style={{fontFamily:"'Playfair Display',serif",fontSize:28,fontWeight:900,fontStyle:"italic",color:"#B8973E",lineHeight:1.1,marginBottom:40}}>Now know if you're ready.</h2>
          <div style={{display:"flex",gap:12}}>
            {[["4,413","QUESTIONS"],["19","SUBJECTS"],["FREE","TO START"]].map(([n,l],i)=>(
              <div key={i} style={{flex:1,background:"rgba(255,255,255,0.03)",border:"1px solid rgba(184,151,62,0.1)",borderRadius:10,padding:"12px 8px",textAlign:"center"}}>
                <div style={{fontFamily:"'Playfair Display',serif",fontSize:18,fontWeight:700,color:"#B8973E"}}>{n}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:"rgba(247,243,236,0.3)",letterSpacing:"0.1em",marginTop:3}}>{l}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* RIGHT — form panel */}
      <div style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:isDesktop?"60px 72px":"28px 24px 40px"}}>
        {!isDesktop&&<div style={{marginBottom:28,alignSelf:"flex-start"}}><Logo size={22} onDark={true}/></div>}
        <div style={{width:"100%",maxWidth:isDesktop?400:"100%"}}>
          <div style={{marginBottom:28}}>
            <h2 style={{fontFamily:"'Playfair Display',serif",fontSize:isDesktop?28:24,fontWeight:900,color:"#F7F3EC",marginBottom:6}}>{mode==="login"?"Welcome back.":"Create your account."}</h2>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:"rgba(247,243,236,0.35)",letterSpacing:"0.06em"}}>{mode==="login"?"Log in to continue your preparation.":"Start measuring your readiness — free."}</div>
          </div>
          <div style={{display:"flex",background:"rgba(255,255,255,0.04)",borderRadius:8,padding:3,marginBottom:20,gap:3}}>
            {["login","signup"].map(m=>(
              <button key={m} className="btn-press" onClick={()=>{setMode(m);setErr("");setTouched({});setResetSent(false);}} style={{flex:1,padding:"9px 0",border:"none",borderRadius:6,background:mode===m?"#1B3A2A":"transparent",color:mode===m?"#F7F3EC":"rgba(247,243,236,0.4)",fontFamily:"'DM Mono',monospace",fontSize:10,cursor:"pointer",letterSpacing:"0.1em"}}>
                {m==="login"?"LOG IN":"SIGN UP"}
              </button>
            ))}
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:14}}>

            {/* ── GOOGLE SIGN-IN ── */}
            <button type="button" onClick={handleGoogleSignIn} disabled={loading}
              style={{width:"100%",padding:"13px 16px",border:"1px solid rgba(184,151,62,0.25)",borderRadius:10,
                background:"rgba(255,255,255,0.04)",color:"#F7F3EC",fontFamily:"'DM Mono',monospace",
                fontSize:12,cursor:loading?"not-allowed":"pointer",display:"flex",alignItems:"center",
                justifyContent:"center",gap:10,letterSpacing:"0.04em",transition:"background .15s",
                opacity:loading?0.6:1}}>
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
                <path d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4"/>
                <path d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 009 18z" fill="#34A853"/>
                <path d="M3.964 10.706A5.41 5.41 0 013.682 9c0-.593.102-1.17.282-1.706V4.962H.957A8.996 8.996 0 000 9c0 1.452.348 2.827.957 4.038l3.007-2.332z" fill="#FBBC05"/>
                <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 00.957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z" fill="#EA4335"/>
              </svg>
              Continue with Google
            </button>

            {/* ── OR DIVIDER ── */}
            <div style={{display:"flex",alignItems:"center",gap:12}}>
              <div style={{flex:1,height:1,background:"rgba(184,151,62,0.15)"}}/>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"rgba(247,243,236,0.2)",letterSpacing:"0.12em"}}>OR</span>
              <div style={{flex:1,height:1,background:"rgba(184,151,62,0.15)"}}/>
            </div>
            {mode==="signup"&&(
              <div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"rgba(247,243,236,0.3)",letterSpacing:"0.16em",marginBottom:7}}>YOUR NAME</div>
                <input value={name} onChange={e=>setName(e.target.value)} placeholder="What should CrediQ call you?" className={shaking&&!name.trim()?"input-shake":""} style={inp("name")} onFocus={()=>setFocused("name")} onBlur={()=>{setFocused(null);setTouched(t=>({...t,name:true}));}} disabled={loading}/>
                {getInline("name")&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"#C0392B",marginTop:5}}>{getInline("name")}</div>}
              </div>
            )}
            <div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"rgba(247,243,236,0.3)",letterSpacing:"0.16em",marginBottom:7}}>EMAIL</div>
              <input value={email} onChange={e=>setEmail(e.target.value)} placeholder="your@email.com" type="email" className={shaking&&(!email.trim()||!email.includes("@"))?"input-shake":""} style={inp("email")} onFocus={()=>setFocused("email")} onBlur={()=>{setFocused(null);setTouched(t=>({...t,email:true}));}} disabled={loading}/>
              {getInline("email")&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"#C0392B",marginTop:5}}>{getInline("email")}</div>}
            </div>
            <div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"rgba(247,243,236,0.3)",letterSpacing:"0.16em",marginBottom:7}}>PASSWORD</div>
              <div style={{position:"relative"}}>
                <input value={pw} onChange={e=>setPw(e.target.value)} onKeyDown={e=>e.key==="Enter"&&handleSubmit()} placeholder="Min. 6 characters" type={showPw?"text":"password"} className={shaking&&pw.length<6?"input-shake":""} style={{...inp("pw"),paddingRight:48}} onFocus={()=>setFocused("pw")} onBlur={()=>{setFocused(null);setTouched(t=>({...t,pw:true}));}} disabled={loading}/>
                <button type="button" onClick={()=>setShowPw(!showPw)} style={{position:"absolute",right:14,top:"50%",transform:"translateY(-50%)",background:"none",border:"none",cursor:"pointer",padding:4,display:"flex",alignItems:"center",color:"rgba(247,243,236,0.4)"}}>
                  {showPw?<EyeOff size={16}/>:<Eye size={16}/>}
                </button>
              </div>
              {getInline("pw")&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"#C0392B",marginTop:5}}>{getInline("pw")}</div>}
              {mode==="login"&&!resetSent&&(
                <div style={{textAlign:"right",marginTop:8}}>
                  <button type="button" onClick={handleForgotPassword} disabled={resetLoading} style={{background:"none",border:"none",cursor:resetLoading?"not-allowed":"pointer",color:"rgba(184,151,62,0.6)",fontFamily:"'DM Mono',monospace",fontSize:10,letterSpacing:"0.04em",textDecoration:"underline",padding:0}}>
                    {resetLoading?"Sending…":"Forgot password?"}
                  </button>
                </div>
              )}
              {mode==="login"&&resetSent&&(
                <div style={{marginTop:10,background:"rgba(184,151,62,0.08)",border:"1px solid rgba(184,151,62,0.25)",borderRadius:8,padding:"10px 14px"}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:"#F7F3EC",lineHeight:1.5}}>
                    If an account exists for that email, a reset link is on its way. Check your inbox (and spam folder).
                  </div>
                  <button type="button" onClick={()=>setResetSent(false)} style={{marginTop:6,background:"none",border:"none",cursor:"pointer",color:"rgba(184,151,62,0.6)",fontFamily:"'DM Mono',monospace",fontSize:9,letterSpacing:"0.06em",padding:0}}>
                    ← BACK
                  </button>
                </div>
              )}
            </div>
            {err&&<div style={{background:"rgba(192,57,43,0.12)",border:"1px solid rgba(192,57,43,0.3)",borderRadius:8,padding:"10px 14px",fontFamily:"'DM Mono',monospace",fontSize:10,color:"#C0392B"}}>{err}</div>}
            <BtnPrimary onClick={handleSubmit} loading={loading} T={T}>{mode==="login"?"Enter CrediQ":"Check My Readiness"}</BtnPrimary>
            <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:9,color:"rgba(247,243,236,0.2)",letterSpacing:"0.06em"}}>4,413 real JUPEB questions · 19 subjects · 2019–2025</div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── ONBOARD SCREEN ───────────────────────────────────────────────────────────
function OnboardScreen({user,onDone,dark,setDark,T}){
  const[step,setStep]=useState(0);
  const[prepMode,setPrepMode]=useState(user.preparationMode||user.examTrack||"JUPEB"); // "JUPEB" | "JAMB" | "BOTH"
  const[course,setCourse]=useState(user.course||"");
  const[group,setGroup]=useState(user.group||"");
  const[subjects,setSubjects]=useState(user.subjectsByTrack?.JUPEB||[]);
  const[jambSubjects,setJambSubjects]=useState(user.subjectsByTrack?.JAMB?.length?user.subjectsByTrack.JAMB:["Use of English"]);
  const[targetUni,setTargetUni]=useState(user.targetUniversity||"");
  const[uniSearch,setUniSearch]=useState("");
  const[loading,setLoading]=useState(false);
  const[refCode,setRefCode]=useState("");
  const[refStatus,setRefStatus]=useState(null);
  const[howHeard,setHowHeard]=useState(user.referralSource||"");
  const[whatsapp,setWhatsapp]=useState(user.whatsapp||"");
  const[saveError,setSaveError]=useState("");
  const groupForCourse=c=>{for(const[g,cfg]of Object.entries(COURSE_GROUPS))if(cfg.courses.includes(c))return g;return null;};
  const toggle=s=>{if(subjects.includes(s))setSubjects(subjects.filter(x=>x!==s));else if(subjects.length<3)setSubjects([...subjects,s]);};
  const toggleJamb=s=>{
    if(s==="Use of English")return; // Compulsory in JAMB
    if(jambSubjects.includes(s))setJambSubjects(jambSubjects.filter(x=>x!==s));
    else if(jambSubjects.length<4)setJambSubjects([...jambSubjects,s]);
  };
  const avail=group?COURSE_GROUPS[group]?.subjects||[]:[];
  const jambAvail=EXAM_CONFIG.JAMB.availableSubjects.filter(s=>s!=="Use of English");
  const uniSearchResults=useMemo(()=>searchUniversities(uniSearch,course||null),[uniSearch,course]);
  const jupebUnis=uniSearchResults.filter(u=>u.acceptsJUPEB);
  const nonJupebHit=uniSearchResults.filter(u=>!u.acceptsJUPEB);
  const hasUniStep=true;
  const totalSteps=3;
  const subjectsReady=prepMode==="JUPEB"?subjects.length===3:prepMode==="JAMB"?jambSubjects.length===4:(subjects.length===3&&jambSubjects.length===4);
  const canNext=step===0?(!!course&&!!prepMode):step===1?!!targetUni:(subjectsReady&&!!howHeard);

  const next=async()=>{
    if(step===0){const g=groupForCourse(course);setGroup(g||"Sciences");setStep(1);}
    else if(step===1){setStep(2);}
    else{await doSave();}
  };

  const doSave=async()=>{
    setLoading(true);
    setSaveError("");
    try{
      let resolvedRef=null;
      const code=refCode.trim().toUpperCase();
      if(code){
        try{
          const credited=await creditReferralSignup(code,user.uid,user.name);
          if(credited){resolvedRef=code;setRefStatus("valid");}
          else setRefStatus("invalid");
        }catch(e){console.warn("Referral check failed:",e);}
      }
      const requiredPoints=targetUni?getRequiredPoints(targetUni,course):parseInt(localStorage.getItem("cq_target_pts")||"13");
      const waFmt=whatsapp.trim()?(()=>{const d=whatsapp.replace(/\D/g,"");return d.startsWith("234")?"+"+d:d.startsWith("0")?"+234"+d.slice(1):d.length===10?"+234"+d:"+"+d;})():null;
      const activeTrack=prepMode==="JAMB"?"JAMB":"JUPEB";
      const pathResult=await saveLearnerOnboardingAndPaths(user.uid,{
        name:user.name,
        course,
        group,
        preparationMode:prepMode,
        activeExamTrack:activeTrack,
        jupebSubjects:prepMode==="JAMB"?[]:subjects,
        jambSubjects:prepMode==="JUPEB"?[]:jambSubjects,
        targetPoints:requiredPoints,
        targetUniversity:targetUni,
        requiredPoints,
        referralSource:howHeard,
        whatsapp:waFmt,
        referredByInput:resolvedRef||user.referredBy||null,
      });
      const up={
        ...user,
        course,
        group,
        ...pathResult,
        onboarded:true,
        targetPoints:requiredPoints,
        targetUniversity:targetUni,
        requiredPoints,
        referralSource:howHeard,
        whatsapp:waFmt||user.whatsapp||"",
        referredBy:resolvedRef||user.referredBy||null,
      };
      track("onboard_complete",{uid:user.uid,course,targetUniversity:targetUni,prepMode,subjects:up.subjects});
      onDone(up);
    }catch(e){
      console.error("Onboard save failed:",e);
      setSaveError("Couldn't save — check your connection and try again.");
    }finally{setLoading(false);}
  };

  const stepNum=step===0?1:step===1?2:3;
  const progress=stepNum/totalSteps;

  return(
    <div className="screen-enter" style={{minHeight:"100dvh",background:T.bg,color:T.text,paddingBottom:40}}>
      <div style={{background:"#0f2218",padding:"22px 22px 18px",borderBottom:"1px solid rgba(184,151,62,0.15)"}}>
        <Logo size={22} onDark={true}/>
        <div style={{marginTop:14}}>
          <div style={{display:"flex",justifyContent:"space-between",marginBottom:6}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"rgba(184,151,62,0.5)",letterSpacing:"0.15em"}}>STEP {stepNum} OF {totalSteps}</div>
            {step>0&&<button className="btn-press" onClick={()=>setStep(s=>Math.max(0,s-1))} style={{background:"none",border:"none",color:"rgba(247,243,236,0.35)",cursor:"pointer",fontFamily:"'DM Mono',monospace",fontSize:9}}>← Back</button>}
          </div>
          <div style={{height:3,background:"rgba(255,255,255,0.07)",borderRadius:2}}>
            <div style={{height:"100%",width:`${progress*100}%`,background:"#B8973E",borderRadius:2,transition:"width .4s cubic-bezier(.16,1,.3,1)"}}/>
          </div>
        </div>
      </div>

      <div style={{padding:"24px 20px"}}>

        {/* STEP 0 — Exam Track & Target Course */}
        {step===0&&(
          <>
            <div className="fi1" style={{marginBottom:20}}>
              <div style={{fontFamily:"'Playfair Display',serif",fontSize:24,fontWeight:900,color:T.text,lineHeight:1.2}}>Where are<br/>we going?</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,marginTop:8,lineHeight:1.7}}>Select your exam track and target course. One account tracks each exam separately.</div>
            </div>
            <div style={{marginBottom:18}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.gold,letterSpacing:"0.14em",marginBottom:8}}>EXAM PREPARATION TRACK</div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8}}>
                {[
                  {id:"JUPEB",title:"JUPEB Only",sub:"Direct Entry (200L)"},
                  {id:"JAMB",title:"JAMB Only",sub:"UTME (100L)"},
                  {id:"BOTH",title:"Both Exams",sub:"JUPEB + JAMB"},
                ].map(opt=>{
                  const sel=prepMode===opt.id;
                  return(
                    <button key={opt.id} type="button" className="btn-press" onClick={()=>setPrepMode(opt.id)}
                      style={{padding:"12px 10px",borderRadius:10,border:`1.5px solid ${sel?T.gold:T.border}`,
                        background:sel?"rgba(184,151,62,0.14)":T.surface,cursor:"pointer",textAlign:"center"}}>
                      <div style={{fontFamily:"'Playfair Display',serif",fontSize:14,fontWeight:700,color:sel?T.gold:T.text}}>{opt.title}</div>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted,marginTop:3}}>{opt.sub}</div>
                    </button>
                  );
                })}
              </div>
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.14em",marginBottom:8}}>TARGET COURSE</div>
            <div style={{display:"flex",flexDirection:"column",gap:8}}>
              {ALL_COURSES.map(c=>(
                <div key={c} className="btn-press" onClick={()=>setCourse(c)} style={{padding:"13px 16px",background:course===c?"rgba(184,151,62,0.12)":T.surface,border:`1px solid ${course===c?T.gold:T.border}`,borderRadius:9,cursor:"pointer",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                  <span style={{fontSize:14,color:T.text,fontWeight:course===c?600:400}}>{c}</span>
                  {course===c&&<CheckCircle size={14} color={T.gold}/>}
                </div>
              ))}
            </div>
          </>
        )}

        {/* STEP 1 — Where are we fighting for? */}
        {step===1&&(
          <>
            <div className="fi1" style={{marginBottom:18}}>
              <div style={{fontFamily:"'Playfair Display',serif",fontSize:24,fontWeight:900,color:T.text,lineHeight:1.2}}>
                Where are we<br/>fighting for? 🎯
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,marginTop:8,lineHeight:1.7}}>
                Your university target determines your required points, subject priorities, and your entire study plan.
              </div>
            </div>

            {/* Search */}
            <div style={{position:"relative",marginBottom:16}}>
              <input value={uniSearch} onChange={e=>setUniSearch(e.target.value)}
                placeholder="Search by name, city, or abbreviation…"
                style={{width:"100%",background:"rgba(255,255,255,0.04)",border:`1px solid ${T.border}`,
                  borderRadius:10,padding:"13px 16px 13px 40px",fontSize:13,color:T.text,
                  outline:"none",fontFamily:"'DM Mono',monospace",boxSizing:"border-box"}}/>
              <div style={{position:"absolute",left:14,top:"50%",transform:"translateY(-50%)",
                color:T.muted,pointerEvents:"none"}}>🔍</div>
              {uniSearch&&(
                <button onClick={()=>setUniSearch("")}
                  style={{position:"absolute",right:12,top:"50%",transform:"translateY(-50%)",
                    background:"none",border:"none",color:T.muted,cursor:"pointer",fontSize:18,lineHeight:1}}>×</button>
              )}
            </div>

            {/* Popular picks — only when not searching */}
            {!uniSearch&&(
              <div style={{marginBottom:20}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.gold}55`,letterSpacing:"0.18em",marginBottom:10}}>
                  🔥 POPULAR AMONG JUPEB STUDENTS
                </div>
                <div style={{display:"flex",gap:8,overflowX:"auto",paddingBottom:4,scrollbarWidth:"none"}}>
                  {UNIVERSITIES_DATA.filter(u=>u.acceptsJUPEB&&u.popularRank<=6)
                    .sort((a,b)=>a.popularRank-b.popularRank)
                    .map(u=>{
                      const sel=targetUni===u.shortName;
                      const hasCourse=!!u.courses[course];
                      return(
                        <button key={u.shortName} className="btn-press"
                          onClick={()=>setTargetUni(sel?"":u.shortName)}
                          style={{flexShrink:0,padding:"8px 16px",
                            background:sel?"rgba(184,151,62,0.15)":"rgba(255,255,255,0.04)",
                            border:`1.5px solid ${sel?T.gold:hasCourse?"rgba(255,255,255,0.1)":"rgba(255,255,255,0.05)"}`,
                            borderRadius:100,cursor:"pointer",
                            color:sel?T.gold:hasCourse?T.text:`${T.muted}88`,
                            fontFamily:"'DM Mono',monospace",fontSize:11,fontWeight:sel?700:400}}>
                          {u.shortName}
                        </button>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Non-JUPEB warning */}
            {nonJupebHit.length>0&&uniSearch.length>=2&&(
              <div style={{marginBottom:14,padding:"14px 16px",
                background:"rgba(245,158,11,0.07)",border:"1px solid rgba(245,158,11,0.2)",borderRadius:12}}>
                {nonJupebHit.map(u=>(
                  <div key={u.shortName}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:"#f59e0b",letterSpacing:"0.14em",marginBottom:5}}>
                      ⚠️ JUPEB STATUS — {u.shortName}
                    </div>
                    <div style={{fontFamily:"'Playfair Display',serif",fontSize:14,fontWeight:700,color:T.text,marginBottom:6}}>{u.name}</div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,lineHeight:1.7}}>{u.jupebWarning}</div>
                  </div>
                ))}
              </div>
            )}

            {/* University list — grouped by tier */}
            {[1,2,3].map(tier=>{
              const tierUnis=jupebUnis.filter(u=>u.tier===tier);
              if(!tierUnis.length)return null;
              return(
                <div key={tier} style={{marginBottom:18}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.gold}55`,letterSpacing:"0.18em",marginBottom:8,paddingLeft:2}}>
                    {getTierLabel(tier)}
                  </div>
                  <div style={{display:"flex",flexDirection:"column",gap:8}}>
                    {tierUnis.map(u=>{
                      const cd=u.courses[course];
                      const sel=targetUni===u.shortName;
                      const hasCourse=!!cd;
                      return(
                        <div key={u.shortName} className="btn-press"
                          onClick={()=>setTargetUni(sel?"":u.shortName)}
                          style={{padding:"14px 16px",
                            background:sel?"rgba(184,151,62,0.1)":T.surface,
                            border:`1px solid ${sel?T.gold:T.border}`,
                            borderRadius:12,cursor:"pointer",opacity:!hasCourse&&course?0.45:1}}>
                          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
                            <div style={{flex:1,minWidth:0}}>
                              <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:3}}>
                                <div style={{fontFamily:"'Playfair Display',serif",fontSize:16,fontWeight:700,color:sel?T.gold:T.text}}>{u.shortName}</div>
                                <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted}}>{u.type}</div>
                              </div>
                              <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:`${T.muted}88`,marginBottom:2}}>{u.name}</div>
                              <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.muted}60`}}>📍 {u.location}</div>
                            </div>
                            {hasCourse?(
                              <div style={{textAlign:"right",flexShrink:0,marginLeft:12}}>
                                <div style={{fontFamily:"'Playfair Display',serif",fontSize:24,fontWeight:900,color:sel?T.gold:T.muted,lineHeight:1}}>{cd.minPoints}</div>
                                <div style={{fontFamily:"'DM Mono',monospace",fontSize:7,color:T.muted,letterSpacing:"0.08em",marginTop:2}}>PTS NEEDED</div>
                              </div>
                            ):course&&(
                              <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.muted}50`,flexShrink:0,marginLeft:12}}>N/A</div>
                            )}
                          </div>

                          {sel&&cd&&(
                            <div style={{marginTop:12,paddingTop:12,borderTop:`1px solid rgba(184,151,62,0.15)`}}>
                              {/* Safe vs Stretch */}
                              {(()=>{
                                const pts=cd.minPoints;
                                const isStretch=pts>=15,isGood=pts>=12&&pts<15;
                                return(
                                  <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:10,padding:"8px 12px",borderRadius:8,
                                    background:isStretch?"rgba(239,68,68,0.08)":isGood?"rgba(249,115,22,0.07)":"rgba(74,222,128,0.07)",
                                    border:`1px solid ${isStretch?"rgba(239,68,68,0.2)":isGood?"rgba(249,115,22,0.2)":"rgba(74,222,128,0.2)"}`}}>
                                    <div style={{fontSize:16,flexShrink:0}}>{isStretch?"🔥":isGood?"⚡":"✅"}</div>
                                    <div>
                                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,fontWeight:700,
                                        color:isStretch?"#ef4444":isGood?"#f97316":"#4ade80",letterSpacing:"0.1em"}}>
                                        {isStretch?"STRETCH TARGET":isGood?"STRONG TARGET":"SAFE TARGET"}
                                      </div>
                                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted,marginTop:2}}>
                                        {isStretch?`${pts} pts — highly competitive path`:isGood?`${pts} pts — achievable with consistency`:`${pts} pts — within reach with good prep`}
                                      </div>
                                    </div>
                                  </div>
                                );
                              })()}
                              <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted,marginBottom:6}}>PREFERRED SUBJECTS</div>
                              <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
                                {cd.combination.map(s=>(
                                  <div key={s} style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.gold,
                                    background:`${T.gold}12`,border:`1px solid ${T.gold}25`,borderRadius:6,padding:"3px 8px"}}>{s}</div>
                                ))}
                              </div>
                              {cd.label&&(
                                <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,fontWeight:700,marginTop:8,letterSpacing:"0.08em",
                                  color:cd.label==="Highly Competitive"?"#ef4444":cd.label==="Competitive"?"#f97316":"#4ade80"}}>
                                  {cd.label}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {jupebUnis.length===0&&uniSearch.length>=2&&nonJupebHit.length===0&&(
              <div style={{textAlign:"center",padding:"30px 20px",fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,lineHeight:1.8}}>
                No results for "{uniSearch}".<br/>Try the full name, city, or abbreviation.
              </div>
            )}
          </>
        )}

        {/* STEP 2 — Subjects */}
        {step===2&&(
          <>
            <div className="fi1" style={{marginBottom:20}}>
              {targetUni&&(
                <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:14,padding:"10px 14px",background:"rgba(184,151,62,0.07)",border:"1px solid rgba(184,151,62,0.2)",borderRadius:9}}>
                  <div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:7,color:`${T.gold}80`,letterSpacing:"0.14em",marginBottom:2}}>YOUR TARGET</div>
                    <div style={{fontFamily:"'Playfair Display',serif",fontSize:13,fontWeight:700,color:T.gold}}>{targetUni} · {course}</div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted}}>{prepMode==="JAMB"?"Target UTME 280+ / 400":`Need ${getRequiredPoints(targetUni,course)} pts to qualify`}</div>
                  </div>
                  <div style={{fontFamily:"'Playfair Display',serif",fontSize:26,fontWeight:900,color:T.gold}}>{prepMode==="JAMB"?"280+":getRequiredPoints(targetUni,course)}</div>
                </div>
              )}
            </div>

            {(prepMode==="JUPEB"||prepMode==="BOTH")&&(
              <div style={{marginBottom:20}}>
                <div style={{fontFamily:"'Playfair Display',serif",fontSize:22,fontWeight:900,color:T.text}}>Your 3 JUPEB subjects</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,marginTop:6}}>{group} · Choose exactly 3 JUPEB subjects</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:subjects.length===3?T.success:T.muted,marginTop:4,marginBottom:10}}>{subjects.length}/3 selected{subjects.length===3?" — Perfect ✓":""}</div>
                <div style={{display:"flex",flexDirection:"column",gap:8}}>
                  {avail.map(s=>{
                    const meta=SUBJECT_META[s]||{icon:"BKS",color:"#B8973E"};
                    const sel=subjects.includes(s),maxed=!sel&&subjects.length>=3;
                    const preferred=targetUni?getPreferredSubjects(targetUni,course).includes(s):false;
                    return(
                      <div key={s} onClick={()=>!maxed&&toggle(s)} style={{padding:"13px 16px",background:sel?`${meta.color}15`:T.surface,border:`1px solid ${sel?meta.color:preferred?`${T.gold}44`:T.border}`,borderRadius:9,cursor:maxed?"not-allowed":"pointer",opacity:maxed?0.4:1,display:"flex",alignItems:"center",gap:12}}>
                        <SubjectBadge code={meta.icon} color={meta.color} size={20}/>
                        <span style={{fontSize:14,color:T.text,fontWeight:sel?600:400,flex:1}}>{s}</span>
                        {preferred&&!sel&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:7,color:T.gold,letterSpacing:"0.1em"}}>RECOMMENDED</span>}
                        {sel&&<span style={{color:meta.color}}>✓</span>}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {(prepMode==="JAMB"||prepMode==="BOTH")&&(
              <div style={{marginBottom:20}}>
                <div style={{fontFamily:"'Playfair Display',serif",fontSize:22,fontWeight:900,color:T.text}}>Your 4 JAMB UTME subjects</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,marginTop:6}}>Use of English is compulsory · Pick 3 more subjects</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:jambSubjects.length===4?T.success:T.muted,marginTop:4,marginBottom:10}}>{jambSubjects.length}/4 selected{jambSubjects.length===4?" — Perfect ✓":""}</div>
                <div style={{display:"flex",flexDirection:"column",gap:8}}>
                  <div style={{padding:"13px 16px",background:"rgba(184,151,62,0.14)",border:`1px solid ${T.gold}`,borderRadius:9,display:"flex",alignItems:"center",gap:12}}>
                    <SubjectBadge code="ENG" color={T.gold} size={20}/>
                    <span style={{fontSize:14,color:T.text,fontWeight:600,flex:1}}>Use of English</span>
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:7,color:T.gold,letterSpacing:"0.1em"}}>COMPULSORY ✓</span>
                  </div>
                  {jambAvail.map(s=>{
                    const meta=SUBJECT_META[s]||{icon:"BKS",color:"#B8973E"};
                    const sel=jambSubjects.includes(s),maxed=!sel&&jambSubjects.length>=4;
                    return(
                      <div key={s} onClick={()=>!maxed&&toggleJamb(s)} style={{padding:"13px 16px",background:sel?`${meta.color}15`:T.surface,border:`1px solid ${sel?meta.color:T.border}`,borderRadius:9,cursor:maxed?"not-allowed":"pointer",opacity:maxed?0.4:1,display:"flex",alignItems:"center",gap:12}}>
                        <SubjectBadge code={meta.icon} color={meta.color} size={20}/>
                        <span style={{fontSize:14,color:T.text,fontWeight:sel?600:400,flex:1}}>{s}</span>
                        {sel&&<span style={{color:meta.color}}>✓</span>}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            <div style={{marginTop:14,padding:"14px 16px",background:T.surface,borderRadius:10,border:`1px solid ${T.border}`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.12em",marginBottom:8}}>GOT A REFERRAL CODE? (OPTIONAL)</div>
              <input value={refCode} onChange={e=>{setRefCode(e.target.value.toUpperCase());setRefStatus(null);}} placeholder="e.g. ADMIN001" maxLength={20}
                style={{width:"100%",background:"rgba(255,255,255,0.04)",border:`1px solid ${refStatus==="valid"?"rgba(74,222,128,0.5)":refStatus==="invalid"?"rgba(192,57,43,0.5)":T.border}`,borderRadius:8,padding:"11px 14px",fontSize:15,color:T.text,outline:"none",letterSpacing:"0.08em",fontFamily:"'DM Mono',monospace"}}/>
              {refStatus==="valid"&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.success,marginTop:6}}>✓ Valid referral code applied</div>}
              {refStatus==="invalid"&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.danger,marginTop:6}}>✗ Code not found — continuing without it</div>}
            </div>
            <div style={{marginTop:14,padding:"14px 16px",background:T.surface,borderRadius:10,border:`1px solid ${howHeard?T.gold:T.border}`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.12em",marginBottom:10}}>HOW DID YOU HEAR ABOUT CREDIQ? <span style={{color:T.danger}}>*</span></div>
              <div style={{display:"flex",flexWrap:"wrap",gap:8}}>
                {HEARD_OPTIONS.map(opt=>{
                  const sel=howHeard===opt;
                  return(
                    <button key={opt} onClick={()=>setHowHeard(opt)}
                      style={{padding:"8px 14px",borderRadius:20,border:`1px solid ${sel?T.gold:T.border}`,background:sel?`${T.gold}18`:"transparent",color:sel?T.gold:T.muted,fontFamily:"'DM Mono',monospace",fontSize:10,cursor:"pointer",letterSpacing:"0.06em",fontWeight:sel?700:400,transition:"all .2s"}}>
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* WhatsApp number — optional, collected for updates + alerts */}
            <div style={{marginTop:14,padding:"14px 16px",background:T.surface,borderRadius:10,border:`1px solid ${T.border}`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.12em",marginBottom:4}}>WHATSAPP NUMBER <span style={{color:`${T.muted}55`}}>(OPTIONAL)</span></div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.muted}55`,marginBottom:10,lineHeight:1.7}}>Get exam alerts, weekly updates, and your study reminders directly on WhatsApp.</div>
              <input value={whatsapp} onChange={e=>setWhatsapp(e.target.value)} type="tel" placeholder="e.g. 08012345678"
                style={{width:"100%",background:"rgba(255,255,255,0.04)",border:`1px solid ${T.border}`,borderRadius:8,padding:"11px 14px",fontSize:14,color:T.text,outline:"none",fontFamily:"'DM Mono',monospace",boxSizing:"border-box"}}/>
            </div>
          </>
        )}

        <div style={{marginTop:24}}>
          <BtnPrimary onClick={next} disabled={!canNext} loading={loading} T={T}>
            {step===0?"Continue →":step===1?"Lock In My Target →":"Begin My Mission →"}
          </BtnPrimary>
          {saveError&&(
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"#ef4444",textAlign:"center",marginTop:10,lineHeight:1.6}}>
              {saveError}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}


// ─── INTELLIGENCE SCREEN ─────────────────────────────────────────────────────
function IntelligenceScreen({user,history,onBack,onNav,T,onUpgrade}){
  const activeTrack=user?.examTrack||"JUPEB";
  const daysLeft=getDaysUntilExam(activeTrack);
  const intel=calcReadinessScore(history,user,daysLeft);
  const actions=calcNextActions(history,user,intel);
  const subjectStats=calcSubjectStats(history);
  const isDesktop=useIsDesktop(900);
  const riskColor=intel.risk==="LOW"?"#16684A":intel.risk==="MODERATE"?"#D99B00":"#C93B2B";
  const riskBg=intel.risk==="LOW"?"#E8F3EC":intel.risk==="MODERATE"?"#FFF8E6":"#FDECEC";
  const riskBorder=intel.risk==="LOW"?"#C8DFD1":intel.risk==="MODERATE"?"#F2D794":"#F3B7B2";

  const scoreRing=(score,size=116,stroke=9)=>{
    const r=(size-stroke)/2,circ=2*Math.PI*r;
    const dash=(score/100)*circ;
    const color=score>=75?"#4ade80":score>=50?"#FAB008":"#F97316";
    return(
      <svg width={size} height={size} style={{transform:"rotate(-90deg)"}}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth={stroke}/>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={stroke}
          strokeDasharray={`${dash} ${circ}`} strokeLinecap="round"/>
      </svg>
    );
  };

  return(
    <div className="screen-enter" style={{minHeight:"100dvh",background:"#FFFCF3",color:"#0B4644",paddingBottom:96,fontFamily:"'Onest',sans-serif"}}>
      <div style={{background:"#FFFFFF",padding:"18px 20px 16px",borderBottom:"1px solid #E4E8E3"}}>
        <div style={{maxWidth:isDesktop?1060:540,margin:"0 auto"}}>
          <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:10}}>
            <button className="btn-press" onClick={onBack} style={{background:"none",border:"none",color:"#0B4644",cursor:"pointer",fontFamily:"'Onest',sans-serif",fontSize:14,fontWeight:700,padding:0,display:"inline-flex",alignItems:"center",gap:5}}>
              <ChevronLeft size={18} strokeWidth={2.5}/> <span>Back</span>
            </button>
          </div>
          <div style={{fontSize:28,fontWeight:800,color:"#0B4644",letterSpacing:"-0.025em",lineHeight:1.1}}>Admission Guidance<span className="cq-gold-dot">.</span></div>
          <div style={{fontSize:14,color:"#56645E",marginTop:4}}>{daysLeft} days to {activeTrack} 2026 · updated after every session</div>
        </div>
      </div>

      <div style={{padding:isDesktop?"24px 32px":"18px",maxWidth:isDesktop?1060:540,margin:"0 auto",width:"100%"}}>

        <div className={isDesktop?"cq-dash-grid":""}>
        <div className={isDesktop?"cq-dash-col":""}>

        {/* Score hero */}
        <div style={{background:"#0B4644",border:"2px solid #0B4644",borderRadius:24,padding:"24px 20px",textAlign:"center",marginBottom:14,position:"relative",overflow:"hidden",boxShadow:"0 12px 30px rgba(11,70,68,0.16)"}}>
          <div style={{position:"relative",display:"inline-flex",alignItems:"center",justifyContent:"center",marginBottom:12}}>
            {scoreRing(intel.score,118,9)}
            <div style={{position:"absolute",textAlign:"center"}}>
              <div style={{fontSize:34,fontWeight:800,color:"#FAB008",lineHeight:1}}>{intel.score}</div>
              <div style={{fontSize:11,fontWeight:700,color:"rgba(255,252,243,0.7)",marginTop:3}}>/ 100</div>
            </div>
          </div>
          <div style={{fontSize:19,fontWeight:800,color:"#FFFFFF",marginBottom:8}}>Readiness & Cut-off Index</div>
          <div style={{display:"inline-block",background:riskBg,border:`1px solid ${riskBorder}`,borderRadius:8,padding:"4px 12px",marginBottom:10}}>
            <span style={{fontSize:11.5,color:riskColor,fontWeight:800,letterSpacing:"0.06em"}}>{intel.risk} RISK</span>
          </div>
          <div style={{fontSize:13.5,color:"rgba(255,252,243,0.85)",lineHeight:1.45}}>
            Current trajectory gives a <span style={{color:"#FAB008",fontWeight:800}}>{intel.probability}%</span> chance of reaching your {user?.targetUniversity||"target university"} cut-off.
          </div>
        </div>

        {/* Score breakdown */}
        <div style={{background:"#FFFFFF",border:"1.5px solid #E4E8E3",borderRadius:20,padding:"18px",marginBottom:14}}>
          <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.07em",marginBottom:14}}>SCORE BREAKDOWN</div>
          {[
            {label:"Accuracy",desc:"Average score in recent sessions",val:intel.avgAccuracy,suffix:"%",weight:"40%"},
            {label:"Consistency",desc:"Sessions per week vs target of 5",val:intel.consistencyScore,suffix:"%",weight:"25%"},
            {label:"Improvement",desc:"How your scores are trending",val:intel.improvementScore,suffix:"%",weight:"20%"},
            {label:"Coverage",desc:"Subjects you've practised",val:intel.coverageScore,suffix:"%",weight:"15%"},
          ].map(m=>{
            const color=m.val>=70?"#16684A":m.val>=45?"#D99B00":"#C93B2B";
            return(
              <div key={m.label} style={{marginBottom:13}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:5}}>
                  <div>
                    <span style={{fontSize:14,color:"#0B4644",fontWeight:800}}>{m.label}</span>
                    <span style={{fontSize:12,color:"#56645E",marginLeft:7}}>{m.desc}</span>
                  </div>
                  <div style={{display:"flex",alignItems:"center",gap:7}}>
                    <span style={{fontSize:11,color:"#56645E",fontWeight:600}}>{m.weight}</span>
                    <span style={{fontSize:15,fontWeight:800,color}}>{m.val}{m.suffix}</span>
                  </div>
                </div>
                <div style={{height:7,background:"#EEF2EE",borderRadius:999,overflow:"hidden"}}>
                  <div style={{height:"100%",width:`${Math.min(100,m.val)}%`,background:color,borderRadius:999,transition:"width .8s"}}/>
                </div>
              </div>
            );
          })}
        </div>

        {/* What this means */}
        <div style={{background:"#FFFDF6",border:"1.5px solid #F2D794",borderRadius:20,padding:"16px 18px",marginBottom:14}}>
          <div style={{display:"flex",alignItems:"center",gap:7,fontSize:11.5,fontWeight:800,color:"#0B4644",letterSpacing:"0.07em",marginBottom:8}}>
            <GoldStarIcon size={14}/> <span>WHAT THIS MEANS FOR YOU</span>
          </div>
          <div style={{fontSize:13.5,color:"#56645E",lineHeight:1.6}}>
            {intel.risk==="LOW"&&`Strong position. ${intel.probability}% probability is solid — keep your ${intel.sessionsThisWeek} sessions/week pace and you'll walk into the hall confident.`}
            {intel.risk==="MODERATE"&&`You're making progress, with clear room to gain points. Fix weak topics with targeted drills and aim for 5 sessions a week over the next ${daysLeft} days.`}
            {intel.risk==="HIGH"&&`Very recoverable if you start consistently now. Focus your study sessions on the subjects and topics costing you the most marks first.`}
            {intel.risk==="CRITICAL"&&`${daysLeft} days is enough time with steady daily effort. Complete one focused session today, then come back tomorrow.`}
          </div>
        </div>

        <div style={{fontSize:12,color:"#56645E",textAlign:"center",marginBottom:14}}>
          Updates automatically after every session · Based on {intel.totalSessions} session{intel.totalSessions!==1?"s":""}
        </div>

        </div>
        <div className={isDesktop?"cq-dash-col":""}>

        {/* Subject performance */}
        {(user?.subjects||[]).length>0&&(
          <div style={{background:"#FFFFFF",border:"1.5px solid #E4E8E3",borderRadius:20,padding:"18px",marginBottom:14}}>
            <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.07em",marginBottom:12}}>SUBJECT PERFORMANCE</div>
            {(user?.subjects||[]).map((sub,idx,arr)=>{
              const stats=subjectStats[sub];
              const isLast=idx===arr.length-1;
              if(!stats)return(
                <div key={sub} style={{display:"flex",justifyContent:"space-between",padding:"11px 0",borderBottom:isLast?"none":"1px solid #EEF2EE",alignItems:"center"}}>
                  <span style={{fontSize:14,fontWeight:700,color:"#0B4644"}}>{sub}</span>
                  <span style={{fontSize:11.5,fontWeight:700,color:"#56645E",background:"#F4F6F3",padding:"3px 10px",borderRadius:999}}>Not started</span>
                </div>
              );
              const avg=Math.round(stats.totalPct/stats.sessions);
              const color=avg>=60?"#16684A":avg>=40?"#D99B00":"#C93B2B";
              return(
                <div key={sub} style={{padding:"11px 0",borderBottom:isLast?"none":"1px solid #EEF2EE"}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}>
                    <span style={{fontSize:14,fontWeight:800,color:"#0B4644"}}>{sub}</span>
                    <span style={{fontSize:15,fontWeight:800,color}}>{avg}%</span>
                  </div>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                    <div style={{height:6,background:"#EEF2EE",borderRadius:999,flex:1,marginRight:12,overflow:"hidden"}}>
                      <div style={{height:"100%",width:`${avg}%`,background:color,borderRadius:999}}/>
                    </div>
                    <span style={{fontSize:12,color:"#56645E",fontWeight:600,whiteSpace:"nowrap"}}>{stats.sessions} session{stats.sessions!==1?"s":""}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Recommended actions */}
        {actions.length>0&&(
          <div style={{background:"#FFFFFF",border:"1.5px solid #E4E8E3",borderRadius:20,padding:"18px",marginBottom:14}}>
            <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.07em",marginBottom:12}}>RECOMMENDED NEXT STEPS</div>
            {actions.map((a,i)=>(
              <div key={i} style={{background:"#FFFCF3",border:"1px solid #E4E8E3",borderRadius:16,
                padding:"14px",marginBottom:i<actions.length-1?10:0,display:"flex",gap:12,alignItems:"flex-start"}}>
                <div style={{width:34,height:34,borderRadius:10,background:"#E8F3EC",border:"1px solid #C8DFD1",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                  <BrandTargetIcon size={18}/>
                </div>
                <div style={{flex:1}}>
                  <div style={{fontSize:13.5,color:"#0B4644",fontWeight:600,lineHeight:1.45,marginBottom:10}}>{a.text}</div>
                  <button onClick={()=>onNav(a.action==="drill"?"drill":"setup")} className="btn-press"
                    style={{padding:"9px 16px",border:"none",borderRadius:12,
                      background:"#0B4644",
                      color:"#FFFFFF",fontFamily:"'Onest',sans-serif",fontSize:13,cursor:"pointer",fontWeight:800}}>
                    {a.cta} →
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* CrediQ Pass upsell — shown to non-premium users */}
        {!user?.isPremium&&(
          <div style={{background:"#FFFDF6",
            border:"1.5px solid #FAB008",borderRadius:20,padding:"20px",marginBottom:14}}>
            <div style={{display:"flex",alignItems:"center",gap:7,fontSize:11.5,fontWeight:800,color:"#0B4644",letterSpacing:"0.06em",marginBottom:10}}>
              <GoldStarIcon size={15}/> <span>CREDIQ STUDENT PASS</span>
            </div>
            {[
              "Unlimited targeted weak-topic drills every day",
              "Unlimited Q Study Notes & 'Explain Simply' breakdowns",
              "Full JUPEB Theory practice & instant marking",
              "Session-by-session readiness tracking",
            ].map((b,i)=>(
              <div key={i} style={{display:"flex",gap:10,alignItems:"flex-start",marginBottom:8}}>
                <CheckCircle size={15} color="#16684A" style={{flexShrink:0,marginTop:2}}/>
                <span style={{fontSize:13.5,color:"#0B4644",fontWeight:600,lineHeight:1.45}}>{b}</span>
              </div>
            ))}
            <button onClick={onUpgrade} className="btn-press"
              style={{width:"100%",marginTop:10,height:50,border:"2px solid #0B4644",borderRadius:14,
                background:"#FAB008",
                color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:15,
                fontWeight:800,cursor:"pointer"}}>
              Unlock CrediQ Pass — ₦790/mo →
            </button>
            <div style={{fontSize:12,color:"#56645E",textAlign:"center",marginTop:8}}>
              30-day student pass · No forced auto-debit
            </div>
          </div>
        )}

        </div>
        </div>

      </div>
    </div>
  );
}

// ─── WHATSAPP BANNER (existing users without a number) ───────────────────────
function WhatsAppBanner({user,T,onSaved}){
  const[dismissed,setDismissed]=useState(()=>{
    const last=Number(localStorage.getItem("cq_wa_dismissed")||0);
    return Date.now()-last<48*60*60*1000;
  });
  const[showInput,setShowInput]=useState(false);
  const[num,setNum]=useState("");
  const[saving,setSaving]=useState(false);
  const[saved,setSaved]=useState(false);
  if(user?.whatsapp||saved||dismissed)return null;
  const formatWA=n=>{const d=n.replace(/\D/g,"");return d.startsWith("234")?"+"+d:d.startsWith("0")?"+234"+d.slice(1):d.length===10?"+234"+d:"+"+d;};
  const doSave=async()=>{
    if(!num.trim())return;
    setSaving(true);
    try{
      const formatted=formatWA(num.trim());
      await updateLearnerProfileFields(user.uid,{whatsapp:formatted});
      const updated={...user,whatsapp:formatted};
      onSaved&&onSaved(updated);
      setSaved(true);
    }catch{}finally{setSaving(false);}
  };
  const dismiss=()=>{localStorage.setItem("cq_wa_dismissed",String(Date.now()));setDismissed(true);};
  return(
    <motion.div initial={{opacity:0,y:-12}} animate={{opacity:1,y:0}} transition={{duration:0.35,ease:[0.16,1,0.3,1]}}
      style={{background:"rgba(37,211,102,0.06)",border:"1px solid rgba(37,211,102,0.22)",borderRadius:12,
        padding:"10px 14px",marginBottom:10,position:"relative"}}>
      <button onClick={dismiss} style={{position:"absolute",top:8,right:10,background:"none",border:"none",
        color:"rgba(247,243,236,0.22)",cursor:"pointer",fontSize:16,lineHeight:1}}>✕</button>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:"#25D366",letterSpacing:"0.12em",marginBottom:3}}>💬 GET UPDATES ON WHATSAPP</div>
      <div style={{fontFamily:"'Playfair Display',serif",fontSize:13,fontWeight:700,color:"rgba(247,243,236,0.9)",marginBottom:4}}>
        Stay connected to your JUPEB prep
      </div>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:"rgba(247,243,236,0.35)",marginBottom:8,lineHeight:1.5}}>
        Exam alerts, weekly progress summary, and study reminders — straight to WhatsApp. No spam.
      </div>
      {!showInput?(
        <button onClick={()=>setShowInput(true)}
          style={{padding:"8px 16px",background:"#25D366",border:"none",borderRadius:8,
            color:"#fff",fontFamily:"'DM Mono',monospace",fontSize:9,fontWeight:700,cursor:"pointer",letterSpacing:"0.06em"}}>
          Add My Number →
        </button>
      ):(
        <div style={{display:"flex",gap:8}}>
          <input value={num} onChange={e=>setNum(e.target.value)} type="tel" placeholder="08012345678" autoFocus
            style={{flex:1,padding:"9px 12px",background:"rgba(255,255,255,0.06)",
              border:"1px solid rgba(37,211,102,0.35)",borderRadius:8,color:"#F7F3EC",
              fontFamily:"'DM Mono',monospace",fontSize:12,outline:"none"}}
            onKeyDown={e=>e.key==="Enter"&&doSave()}/>
          <button onClick={doSave} disabled={saving||!num.trim()}
            style={{padding:"9px 14px",background:"#25D366",border:"none",borderRadius:8,
              color:"#fff",fontFamily:"'DM Mono',monospace",fontSize:9,fontWeight:700,
              cursor:saving||!num.trim()?"not-allowed":"pointer",opacity:saving||!num.trim()?0.6:1}}>
            {saving?"…":"Save"}
          </button>
        </div>
      )}
    </motion.div>
  );
}

// ─── AMBIENT NOTIFICATION TOAST — fades in, holds, fades out; takes no
// permanent layout space. Distinct from ToastContainer/showToast above,
// which is the app's standard bottom-of-screen success/error system and
// is untouched. ──────────────────────────────────────────────────────────
function DashNotifToast({icon,children,delay=0,duration=4200,T,dark}){
  const[phase,setPhase]=useState("hidden"); // hidden -> shown -> gone
  useEffect(()=>{
    const inT=setTimeout(()=>setPhase("shown"),delay);
    const outT=setTimeout(()=>setPhase("gone"),delay+duration);
    return()=>{clearTimeout(inT);clearTimeout(outT);};
  },[delay,duration]);
  if(phase==="gone")return null;
  return(
    <motion.div initial={{opacity:0,y:-6}} animate={phase==="shown"?{opacity:1,y:0}:{opacity:0,y:-6}}
      transition={{duration:0.4,ease:[0.16,1,0.3,1]}}
      style={{display:"flex",alignItems:"center",gap:8,padding:"9px 12px",background:dark?"rgba(10,20,16,0.94)":"rgba(245,240,232,0.96)",backdropFilter:"blur(6px)",borderRadius:12,border:`1px solid ${T.border}`,marginBottom:8,pointerEvents:"auto"}}>
      <span style={{fontSize:13,flexShrink:0}}>{icon}</span>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:10.5,color:T.text,lineHeight:1.5}}>{children}</span>
    </motion.div>
  );
}

// ─── NOTIFICATION INBOX — permanent record of today's ambient nudges,
// opened via the header bell. Unread items carry a gold dot until opened. ──
function DashNotifPanel({notifications,readIds,onClose,T}){
  return(
    <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}
      style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.55)",zIndex:300,display:"flex",justifyContent:"center"}}
      onClick={onClose}>
      <motion.div initial={{y:-30,opacity:0}} animate={{y:0,opacity:1}} exit={{y:-30,opacity:0}}
        transition={{duration:0.3,ease:[0.16,1,0.3,1]}}
        onClick={e=>e.stopPropagation()}
        style={{width:"100%",maxWidth:640,background:T.bg,borderBottom:`1px solid ${T.border}`,maxHeight:"82vh",overflowY:"auto",borderRadius:"0 0 20px 20px"}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"18px 20px 12px",position:"sticky",top:0,background:T.bg,borderBottom:`1px solid ${T.border}`}}>
          <div style={{fontFamily:"'Playfair Display',serif",fontSize:18,fontWeight:700,color:T.text}}>Notifications</div>
          <button onClick={onClose} style={{background:"none",border:"none",cursor:"pointer",padding:4}}>
            <X size={18} color={T.muted}/>
          </button>
        </div>
        <div style={{padding:"8px 20px 20px"}}>
          {notifications.length===0?(
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:T.muted,textAlign:"center",padding:"30px 0"}}>You're all caught up.</div>
          ):(
            <div style={{marginBottom:18}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.muted}90`,letterSpacing:"0.18em",margin:"10px 0 8px"}}>TODAY</div>
              {notifications.map(n=>(
                <div key={n.id} style={{display:"flex",gap:10,padding:"10px 0",borderBottom:`1px solid ${T.border}`}}>
                  <span style={{fontSize:14,flexShrink:0}}>{n.icon}</span>
                  <div style={{flex:1}}>
                    <div style={{fontSize:12,color:T.text,lineHeight:1.5}}>{n.text}</div>
                  </div>
                  {!readIds.has(n.id)&&<div style={{width:7,height:7,borderRadius:"50%",background:T.gold,flexShrink:0,marginTop:5}}/>}
                </div>
              ))}
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

// ─── DASHBOARD ────────────────────────────────────────────────────────────────
function DashboardScreen({user,history,historyLoaded,QB,onNav,onLogout,dark,setDark,T,showToast,streak,onUpgrade,onUpdateUser,resumeSession,onResumeSession,onDiscardSession,onSwitchTrack}) {
  const readiness=useMemo(()=>calcReadiness(history),[history]);
  const weakTopics=useMemo(()=>calcWeakTopics(history),[history]);
  const topicStatus=useMemo(()=>calcTopicStatus(history),[history]);
  const subjectStats=useMemo(()=>calcSubjectStats(history),[history]);
  const userSubjects=user.subjects||[];
  const future=getFuture(user.course);

  const daysLeft=getDaysUntilExam(user?.examTrack||"JUPEB");
  const nextExam=useMemo(()=>getNextExam(userSubjects),[userSubjects]);
  const studyMins=useMemo(()=>calcStudyTime(history),[history]);
  const readinessTrend=useMemo(()=>calcReadinessTrend(history),[history]);
  const reviewQueue=useMemo(()=>calcReviewQueue(history),[history]);
  const latestCBT=useMemo(()=>{
    const sims=history.filter(h=>h.mode==="full").sort((a,b)=>new Date(b.date)-new Date(a.date));
    return sims[0]||null;
  },[history]);
  const topicImprovement=useMemo(()=>calcTopicImprovement(history),[history]);
  const MARK_EST=["5–8","3–5","2–3","1–2"];
  const MARK_LO=[5,3,2,1];
  const MARK_HI=[8,5,3,2];
  const topN=Math.min(weakTopics.length,3);
  const totalLo=MARK_LO.slice(0,topN).reduce((a,b)=>a+b,0);
  const totalHi=MARK_HI.slice(0,topN).reduce((a,b)=>a+b,0);

  // ── JUPEB POINTS PROJECTION — partial data shown, never null ────────────────
  const pointsData=useMemo(()=>{
    if(!userSubjects.length)return null;
    const subAccuracies=userSubjects.map(sub=>{
      const h=history.filter(x=>x.subject===sub);
      if(!h.length)return{subject:sub,accuracy:null,hasData:false};
      const acc=recentSubjectAccuracy(h);
      return{subject:sub,accuracy:acc,hasData:true};
    });
    const withData=subAccuracies.filter(x=>x.hasData);
    if(!withData.length)return null;
    // Project points — subjects with no data assumed to be current worst grade
    const worstAcc=withData.length?Math.min(...withData.map(x=>x.accuracy)):50;
    const filled=subAccuracies.map(x=>x.hasData?x:{...x,accuracy:worstAcc,estimated:true});
    return{
      ...projectedPoints(filled.map(x=>({subject:x.subject,accuracy:x.accuracy}))),
      subjects:filled,
      hasPartialData:subAccuracies.some(x=>!x.hasData),
    };
  },[history,userSubjects]);

  const targetPts=useMemo(()=>{
    const uni=user?.targetUniversity||"";
    const course=user?.course||"";
    if(uni&&course){const r=getRequiredPoints(uni,course);if(r)return r;}
    return user?.requiredPoints||user?.targetPoints||13;
  },[user]);
  const targetUni=user?.targetUniversity||"";
  const targetCourse=user?.course||"";
  // Derive uni shortName label + course shorthand for hero title
  const uniData=UNIVERSITIES_DATA.find(u=>u.shortName===targetUni)||null;
  const heroTitle=uniData&&targetCourse?`${uniData.shortName} ${targetCourse.split("/")[0].trim().toUpperCase()} JOURNEY`:"YOUR JUPEB JOURNEY";
  const uniCutoff=targetPts;
  const weeklyMission=useMemo(()=>calcWeeklyMission(history,weakTopics,readiness,userSubjects),[history,weakTopics,readiness,userSubjects]);

  // ── TODAY'S MOVE — rule-based JUPEB coach picks single highest-impact topic ──
  const todayMission=useMemo(()=>{
    let best=null;let bestScore=-Infinity;
    const preferredSubs=getPreferredSubjects(user?.targetUniversity||"",user?.course||"");
    for(const sub of userSubjects){
      const subH=history.filter(h=>h.subject===sub);
      if(!subH.length)continue;
      const subAvg=recentSubjectAccuracy(subH);
      const gradeGap=Math.max(0,60-subAvg);
      // University boost: preferred subjects get 1.35x weight in mission scoring
      const isPreferred=preferredSubs.length>0&&preferredSubs.some(p=>sub.toLowerCase().includes(p.toLowerCase().split(" ")[0])||p.toLowerCase().includes(sub.toLowerCase().split(" ")[0]));
      const uniBoost=isPreferred?1.35:1;
      const topicData={};
      subH.forEach(h=>{
        (h.questionResults||[]).forEach(r=>{
          if(!r.topic)return;
          if(!topicData[r.topic])topicData[r.topic]={correct:0,total:0};
          topicData[r.topic].total++;
          if(r.correct)topicData[r.topic].correct++;
        });
      });
      for(const[topic,data]of Object.entries(topicData)){
        if(data.total<3)continue;
        const acc=Math.round((data.correct/data.total)*100);
        if(acc>=60)continue;
        const score=(60-acc)*Math.log(data.total+1)*(1+gradeGap/100)*uniBoost;
        if(score>bestScore){
          bestScore=score;
          const subGradeData=jupebGrade(subAvg);
          const nextTarget=subAvg>=60?"A":subAvg>=50?"B":"B";
          best={subject:sub,topic,accuracy:acc,total:data.total,subGrade:subGradeData,nextGradeTarget:nextTarget,isPreferred};
        }
      }
    }
    if(!best&&weakTopics.length>0){
      const topItem=weakTopics[0];
      const top=typeof topItem==="string"?topItem:topItem.t;
      const topSubject=typeof topItem==="object"&&topItem.subject?topItem.subject:"";
      // Try to find subject from topic-subject map
      if(topSubject)return{subject:topSubject,topic:top,accuracy:null,total:0,subGrade:null,nextGradeTarget:"B"};
      for(const sub of userSubjects){
        const code=getQuestionCourse(sub,top);
        if(code)return{subject:sub,topic:top,accuracy:null,total:0,subGrade:null,nextGradeTarget:"B"};
      }
      return{subject:userSubjects[0]||"",topic:top,accuracy:null,total:0,subGrade:null,nextGradeTarget:"B"};
    }
    return best;
  },[history,userSubjects,weakTopics]);

  // ── SUBJECT ROWS — per-subject grade data for home screen rows ────────────
  const subjectRows=useMemo(()=>userSubjects.map(sub=>{
    const h=history.filter(x=>x.subject===sub);
    const avg=h.length?recentSubjectAccuracy(h):null;
    const gradeData=avg!==null?jupebGrade(avg):null;
    return{subject:sub,avg,gradeData,sessions:h.length};
  }),[history,userSubjects]);

  // ── SCORE BLOCKERS per subject — current/target/cost for home screen ──────
  // Iterate every subject with real history, not just the user's 3 chosen
  // onboarding subjects — Mixed-mode practice can reveal weak topics in
  // subjects outside that list, and those were being silently dropped.
  const blockersBySubject=useMemo(()=>{
    const subjectsWithHistory=[...new Set(history.filter(isRealSession).map(h=>h.subject))];
    const allSubjects=[...new Set([...userSubjects,...subjectsWithHistory])];
    return allSubjects.map(sub=>{
      const subH=history.filter(h=>h.subject===sub);
      if(!subH.length)return{subject:sub,blockers:[]};
      const topicData={};
      subH.forEach(h=>{
        (h.questionResults||[]).forEach(r=>{
          if(!r.topic)return;
          if(!topicData[r.topic])topicData[r.topic]={correct:0,total:0};
          topicData[r.topic].total++;
          if(r.correct)topicData[r.topic].correct++;
        });
      });
      const blockers=Object.entries(topicData)
        .map(([topic,data])=>{
          const acc=Math.round((data.correct/data.total)*100);
          const costPct=Math.max(0,60-acc);
          return{topic,accuracy:acc,total:data.total,costPct};
        })
        .filter(b=>b.accuracy<60&&b.total>=3)
        .sort((a,b)=>b.costPct-a.costPct)
        .slice(0,2);
      return{subject:sub,blockers};
    }).filter(x=>x.blockers.length>0);
  },[history,userSubjects]);

  // ── FASTEST ROUTE — rank subjects with data by recovery opportunity ───────
  const fastestRoute=useMemo(()=>{
    return subjectRows.filter(r=>r.sessions>0).map(r=>{
      const sb=blockersBySubject.find(b=>b.subject===r.subject);
      const blockerCost=sb?sb.blockers.reduce((s,bl)=>s+bl.costPct,0):0;
      const roomToGrow=Math.max(0,70-(r.avg||0))*0.3;
      return{subject:r.subject,score:blockerCost+roomToGrow};
    }).sort((a,b)=>b.score-a.score).filter(r=>r.score>0);
  },[subjectRows,blockersBySubject]);

  // ── SUBJECT STORY — narrative status label instead of a bare grade ────────
  const subjectStory=(row)=>{
    if(row.sessions===0)return"1,200+ questions ready";
    const sb=blockersBySubject.find(b=>b.subject===row.subject);
    const hasBlockers=sb&&sb.blockers.length>0;
    const g=row.gradeData?.grade;
    if(fastestRoute[0]&&fastestRoute[0].subject===row.subject&&hasBlockers)return"Fastest gain";
    if(g==="A")return"Locked in";
    if((row.avg||0)<40)return"Needs focus";
    if(hasBlockers)return"Needs work";
    return"Building momentum";
  };

  // ── FASTEST IMPROVING topic ──────────────────────────────────────────────
  const fastestImprovement=useMemo(()=>{
    if(!topicImprovement||!topicImprovement.length)return null;
    const best=topicImprovement[0]; // already sorted by delta desc
    if(!best||best.delta<=0)return null;
    // Find which subject this topic belongs to
    for(const sub of userSubjects){
      const code=getQuestionCourse(sub,best.topic);
      if(code)return{topic:best.topic,subject:sub,delta:best.delta};
    }
    return{topic:best.topic,subject:"",delta:best.delta};
  },[topicImprovement,userSubjects]);

  // scoreColor and readiness animation handled in return below

  // Per-subject intelligence for alive subject cards
  const subWeakData=useMemo(()=>{
    const strongest=userSubjects.reduce((best,sub)=>{
      const st=subjectStats[sub];if(!st)return best;
      const avg=Math.round(st.totalPct/st.sessions);
      const bst=subjectStats[best];const bavg=bst?Math.round(bst.totalPct/bst.sessions):0;
      return avg>bavg?sub:best;
    },userSubjects[0]||"");
    return userSubjects.reduce((acc,sub)=>{
      // QB[sub] is {year:[...questions]} — use getAllQuestionsForSubject to flatten safely
      const subQTopics=new Set(getAllQuestionsForSubject(QB,sub).map(q=>q.topic).filter(Boolean));
      const subWeak=weakTopics.filter(w=>subQTopics.has(w));
      const lo=subWeak.reduce((s,_,i)=>s+(MARK_LO[Math.min(i,3)]||1),0);
      const hi=subWeak.reduce((s,_,i)=>s+(MARK_HI[Math.min(i,3)]||2),0);
      acc[sub]={weakCount:subWeak.length,lo,hi,isStrongest:sub===strongest&&(subjectStats[sub]?.sessions||0)>0};
      return acc;
    },{});
  },[userSubjects,weakTopics,subjectStats,QB]);

  const [expandedSubject,setExpandedSubject]=useState(null);
  const [displayPoints,setDisplayPoints]=useState(0);
  const [competitionData]=useState(null);
  const [benchmarks]=useState(null);

  // Average accuracy for a subject across all users (needs ≥10 sessions to show)
  const getSubBenchmark=(subject)=>{
    if(!benchmarks)return null;
    const key=subject.replace(/[\s/]/g,"_");
    const total=benchmarks[`${key}_total`];
    const count=benchmarks[`${key}_count`];
    if(!total||!count||count<10)return null;
    return Math.round(total/count);
  };

  // Trajectory — project readiness to exam day based on improvement rate
  const trajectory=useMemo(()=>{
    if(history.length<4)return null;
    const current=calcReadiness(history)||0;
    const midIdx=Math.floor(history.length/2);
    const early=calcReadiness(history.slice(0,midIdx))||0;
    const sessionsInSecondHalf=history.length-midIdx;
    const gainPerSession=sessionsInSecondHalf>0?(current-early)/sessionsInSecondHalf:0;
    if(gainPerSession<0.5)return null; // flat or declining — don't project
    const dates=history.map(h=>new Date(h.date)).sort((a,b)=>a-b);
    const daySpan=Math.max(1,(dates[dates.length-1]-dates[0])/(1000*60*60*24));
    const sessionsPerDay=history.length/daySpan;
    const projectedExtra=Math.round(gainPerSession*sessionsPerDay*daysLeft);
    const projected=Math.min(100,Math.round(current+projectedExtra));
    if(projected<=current+1)return null; // not meaningfully different
    return{projected,gainPerSession:Math.round(gainPerSession*10)/10};
  },[history,daysLeft]);
  const hasData=history.length>0;
  const firstName=user.name?.split(" ")[0]||"";
  // B.5 — Continuous Conversation. Revised per review: the opener is no longer
  // date-rotated — it comes entirely from what the student said, so the mentor
  // reads as one consistent person, not a rotation of templates.
  const CONVERSATION_TEMPLATES={
    rushed:t=>["I remember yesterday...",`You rushed ${t}.`,"Let's slow down today."],
    guessed:t=>["Yesterday told us something.",`You guessed more than you usually do on ${t}.`,"Today we'll take our time."],
    topic:t=>["I know yesterday felt confusing.",`${t} didn't quite click.`,"Let's untangle that together."],
    confidence:t=>["I noticed yesterday...",`You weren't feeling sure about ${t}.`,"Let's rebuild that today."],
  };
  const yesterdayConversation=useMemo(()=>{
    const lr=user?.lastReflection;
    if(!lr?.date||!lr?.weakTopic||!lr?.reflection)return null;
    const lrDate=new Date(lr.date+"T00:00:00Z").getTime();
    const todayMidnight=new Date(new Date().toISOString().split("T")[0]+"T00:00:00Z").getTime();
    const daysAgo=Math.round((todayMidnight-lrDate)/86400000);
    if(daysAgo<1||daysAgo>2)return null; // Day 1: full · Day 2: short reminder · Day 3+: gone
    if(daysAgo===1){
      const template=CONVERSATION_TEMPLATES[lr.reflectionKey]||(t=>[`${t} was tough yesterday.`,"Let's recover those marks today."]);
      return{tier:1,weakTopic:lr.weakTopic,sentences:template(lr.weakTopic)};
    }
    return{tier:2,weakTopic:lr.weakTopic,sentences:[`Still thinking about ${lr.weakTopic} from a couple days ago — let's keep building.`]};
  },[user?.lastReflection]);
  // Multi-sentence typewriter for the conversation banner — pauses now escalate
  // by position (short → short → long) rather than a flat two-tier split, so the
  // final, encouraging sentence gets noticeably more room to land.
  const PAUSE_SHORT=250,PAUSE_MEDIUM=350,PAUSE_EMPHASIS=650;
  const [typedConvo,setTypedConvo]=useState("");
  useEffect(()=>{
    if(!yesterdayConversation){setTypedConvo("");return;}
    let cancelled=false;
    setTypedConvo("");
    (async()=>{
      let acc="";
      for(let s=0;s<yesterdayConversation.sentences.length;s++){
        if(cancelled)return;
        const isLast=s===yesterdayConversation.sentences.length-1;
        const pause=isLast?PAUSE_EMPHASIS:s===0?PAUSE_SHORT:PAUSE_MEDIUM;
        await new Promise(r=>setTimeout(r,pause));
        if(cancelled)return;
        const sentence=yesterdayConversation.sentences[s];
        for(let i=1;i<=sentence.length;i++){
          if(cancelled)return;
          setTypedConvo((acc?acc+" ":"")+sentence.slice(0,i));
          await new Promise(r=>setTimeout(r,22));
        }
        acc=(acc?acc+" ":"")+sentence;
      }
    })();
    return()=>{cancelled=true;};
  },[yesterdayConversation]);
  // First session activation — show once per user
  const showActivation=useMemo(()=>{
    if(history.filter(isRealSession).length!==1)return false;
    const key="cq_activated_"+user.uid;
    if(localStorage.getItem(key))return false;
    localStorage.setItem(key,"1");
    return true;
  },[history,user.uid]);
  const gap=pointsData?Math.max(0,(targetPts-pointsData.total)).toFixed(1):null;
  const scoreColor=!pointsData?"rgba(184,151,62,0.4)":pointsData.total>=targetPts?"#4ade80":pointsData.total>=(targetPts-2)?T.gold:"#f97316";
  const totalRealSessions=history.filter(isRealSession).length;
  const statusInfo=!pointsData?null:
    Number(gap)<=0?{label:"ON TRACK",color:"#4ade80",msg:"Sharp sharp 🔥 Keep this pace."}:
    Number(gap)<=1.5?{label:"VERY CLOSE",color:"#4ade80",msg:"Still within reach. One strong week changes everything."}:
    Number(gap)<=3?{label:"IN RANGE",color:T.gold,msg:"You're closer than you think. Keep pushing."}:
    totalRealSessions<4?{label:"BUILDING PLAN",color:`${T.muted}cc`,msg:"Your plan is taking shape. Keep going."}:
    {label:"AT RISK",color:"#f97316",msg:"Every session moves you forward. Start today."};

  // Competition ranking omitted for now per architecture decision
  useEffect(()=>{
    if(!pointsData)return;
    const target=pointsData.total;
    let frame=0;const totalFrames=80;
    const t=setInterval(()=>{
      frame++;
      const p=frame/totalFrames;
      const eased=1-Math.pow(1-p,3);
      setDisplayPoints(parseFloat((eased*target).toFixed(1)));
      if(frame>=totalFrames){setDisplayPoints(target);clearInterval(t);}
    },16);
    return()=>clearInterval(t);
  },[pointsData?.total]);

  // ── Phase 3: typewriter coach line ────────────────────────────────────────
  // missionList: top 2 recovery opportunities across subjects with point potential
  const missionList=useMemo(()=>{
    const allM=[];
    const preferredSubs=getPreferredSubjects(user?.targetUniversity||"",user?.course||"");
    for(const sub of userSubjects){
      const subH=history.filter(h=>h.subject===sub);
      if(!subH.length)continue;
      const subAvg=recentSubjectAccuracy(subH);
      const gradeGap=Math.max(0,60-subAvg);
      const isPreferred=preferredSubs.length>0&&preferredSubs.some(p=>sub.toLowerCase().includes(p.toLowerCase().split(" ")[0])||p.toLowerCase().includes(sub.toLowerCase().split(" ")[0]));
      const uniBoost=isPreferred?1.35:1;
      const topicData={};
      subH.forEach(h=>(h.questionResults||[]).forEach(r=>{
        if(!r.topic)return;
        if(!topicData[r.topic])topicData[r.topic]={correct:0,total:0};
        topicData[r.topic].total++;
        if(r.correct)topicData[r.topic].correct++;
      }));
      for(const[topic,data]of Object.entries(topicData)){
        if(data.total<3)continue;
        const acc=Math.round((data.correct/data.total)*100);
        if(acc>=60)continue;
        const score=(60-acc)*Math.log(data.total+1)*(1+gradeGap/100)*uniBoost;
        const pointPotential=Math.max(0.1,((60-acc)*0.012)).toFixed(1);
        allM.push({subject:sub,topic,accuracy:acc,total:data.total,subGrade:jupebGrade(subAvg),nextGradeTarget:subAvg>=60?"A":"B",isPreferred,score,pointPotential});
      }
    }
    return allM.sort((a,b)=>b.score-a.score).slice(0,2);
  },[history,userSubjects,user?.targetUniversity,user?.course]);

  const [typedText,setTypedText]=useState("");
  // B.5 revised per review: Mission stays purely action-focused. The Conversation
  // banner is the single place "yesterday" gets spoken — having Mission repeat it
  // too was the "wallpaper" risk flagged in review (two elements narrating the same
  // memory on one screen). Some mornings the mission says nothing about yesterday
  // at all — that's the point.
  const coachMsg=missionList.length>0
    ?(uniData&&Number(gap)>0
      ?`${firstName?firstName+", ":""}you need +${gap} pts to reach ${uniData.shortName} ${targetCourse.split("/")[0].trim()}. Here's your fastest path.`
      :`${firstName?firstName+", ":""}small work today. Here are your two biggest gaps right now.`)
    :"";
  useEffect(()=>{
    if(!coachMsg){setTypedText("");return;}
    setTypedText("");
    let i=0;
    const t=setInterval(()=>{
      i++;
      setTypedText(coachMsg.slice(0,i));
      if(i>=coachMsg.length)clearInterval(t);
    },40);
    return()=>clearInterval(t);
  },[coachMsg]);

  const EASE=[0.16,1,0.3,1];
  const subjStagger=0.35+subjectRows.length*0.08;
  // Heuristic, directional estimate only — not a precise grade calculator
  const potentialRecovery=(todayMission&&todayMission.accuracy!==null)?Math.max(0.1,(60-todayMission.accuracy)*0.012).toFixed(1):null;
  const ringSize=176, ringStroke=10, ringR=(ringSize-ringStroke)/2, ringC=2*Math.PI*ringR;
  const ringFrac=pointsData?Math.min(1,pointsData.total/targetPts):Math.min(1,(readiness||0)/100);
  const isDesktop=useIsDesktop(900);

  // ── AMBIENT NOTIFICATIONS — same signals that used to live in permanent
  // banners (yesterday's conversation, risk/competition standing, streak
  // milestone, WhatsApp nudge), now surfaced as fading toasts plus a
  // persistent bell/inbox so nothing is lost if the moment is missed.
  // Computed independently of the CREDIQ INTELLIGENCE CARD block below so
  // that block's own logic is untouched. ─────────────────────────────────
  const notifIntel=useMemo(()=>hasData?calcReadinessScore(history,user,daysLeft):null,[history,user,daysLeft,hasData]);
  const dashNotifications=useMemo(()=>{
    const list=[];
    if(yesterdayConversation)list.push({id:"conversation",icon:"💭",text:yesterdayConversation.sentences.join(" ")});
    if(hasData&&notifIntel){
      const riskTxt=`${notifIntel.score}/100 readiness · ${notifIntel.probability}% on track for your cutoff`+(competitionData&&competitionData.percentile!=null?` · better prepared than ${competitionData.percentile}% of peers with the same target`:"");
      list.push({id:"risk",icon:"📊",text:riskTxt});
    }
    if(streak>=14)list.push({id:"milestone",icon:"🏆",text:`Day ${streak} consistency — you're building the kind of consistency that gets admissions.`});
    if(!user?.whatsapp)list.push({id:"whatsapp",icon:"💬",text:"Get daily reminders on WhatsApp — add your number to stay on track."});
    return list;
  },[yesterdayConversation,hasData,notifIntel,competitionData,streak,user?.whatsapp]);
  // Strictly sequential — each toast's window ends before the next starts,
  // so only one is ever competing for attention at a time.
  const TOAST_DURATION=4200,TOAST_GAP=400;
  const notifToastDelays=useMemo(()=>{
    const map={};
    let t=700;
    dashNotifications.forEach(n=>{map[n.id]=t;t+=TOAST_DURATION+TOAST_GAP;});
    return map;
  },[dashNotifications]);
  const[readNotifIds,setReadNotifIds]=useState(()=>new Set());
  const[showInbox,setShowInbox]=useState(false);
  const unreadNotifCount=dashNotifications.filter(n=>!readNotifIds.has(n.id)).length;
  const openInbox=()=>{setShowInbox(true);setReadNotifIds(new Set(dashNotifications.map(n=>n.id)));};

  return (
    <div className="screen-enter" style={{minHeight:"100dvh",background:T.bg,color:T.text,paddingBottom:90}}>

      {resumeSession&&(
        <div style={{margin:"12px 16px 0",padding:"12px 14px",background:"rgba(184,151,62,0.08)",border:`1px solid ${T.gold}44`,borderRadius:12,display:"flex",justifyContent:"space-between",alignItems:"center",gap:10}}>
          <div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.gold}99`,letterSpacing:"0.1em",marginBottom:2}}>UNFINISHED SESSION</div>
            <div style={{fontFamily:"'Playfair Display',serif",fontSize:14,fontWeight:700,color:T.text}}>
              {resumeSession.subject==="mixed"?"Mixed":resumeSession.subject} · Q{Math.min((resumeSession.current||0)+1,resumeSession.questions.length)}/{resumeSession.questions.length}
            </div>
          </div>
          <div style={{display:"flex",gap:8,flexShrink:0}}>
            <button onClick={onDiscardSession} className="btn-press" style={{padding:"8px 12px",border:`1px solid ${T.border}`,borderRadius:8,background:"transparent",color:T.muted,fontFamily:"'DM Mono',monospace",fontSize:9,cursor:"pointer"}}>DISCARD</button>
            <button onClick={onResumeSession} className="btn-press" style={{padding:"8px 14px",border:"none",borderRadius:8,background:T.gold,color:"#0a1410",fontFamily:"'DM Mono',monospace",fontSize:9,fontWeight:700,cursor:"pointer"}}>RESUME</button>
          </div>
        </div>
      )}

      {/* ── HEADER ── */}
      <div style={{padding:"14px 20px 10px",borderBottom:`1px solid ${T.navBorder}`,background:T.navBg,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div>
          <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.3}}>
            <Logo size={20} onDark={true}/>
          </motion.div>
          <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{duration:0.3,delay:0.2,ease:EASE}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.gold}55`,letterSpacing:"0.2em",marginTop:3,marginBottom:1}}>
              {streak>=2?`DAY ${streak} 🔥`:`${user?.examTrack||"JUPEB"} PREP`}
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:`${T.muted}99`}}>{getGreet()} {firstName}</div>
          </motion.div>
        </div>
        <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{duration:0.3,delay:0.2,ease:EASE}} style={{display:"flex",alignItems:"center",gap:10}}>
          <div style={{display:"flex",background:"rgba(255,255,255,0.05)",padding:2,borderRadius:8,border:`1px solid ${T.border}`}}>
            {["JUPEB","JAMB"].map(tr=>{
              const isOn=(user?.examTrack||"JUPEB")===tr;
              const isConfigured=(user?.examTracks||[]).includes(tr)||(user?.subjectsByTrack?.[tr]?.length>0);
              return(
                <button key={tr} type="button" onClick={()=>onSwitchTrack&&onSwitchTrack(tr)}
                  title={isConfigured?`Switch to ${tr}`:`Set up ${tr}`}
                  style={{padding:"5px 9px",borderRadius:6,border:"none",cursor:"pointer",
                    background:isOn?T.gold:"transparent",color:isOn?"#0a1410":T.muted,
                    fontFamily:"'DM Mono',monospace",fontSize:8,fontWeight:isOn?700:400,letterSpacing:"0.06em"}}>
                  {tr}{!isConfigured?" +":""}
                </button>
              );
            })}
          </div>
          <div style={{textAlign:"right"}}>
            <div style={{fontFamily:"'Playfair Display',serif",fontSize:22,fontWeight:900,color:daysLeft>60?"#4ade80":daysLeft>30?T.gold:"#f97316",lineHeight:1}}>{daysLeft}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:7,color:daysLeft>60?"rgba(74,222,128,0.5)":daysLeft>30?`${T.gold}80`:"rgba(249,115,22,0.5)",letterSpacing:"0.12em"}}>DAYS LEFT</div>
          </div>
          {user.isPremium&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"#4ade80",fontWeight:700}}>PASS</div>}
          <button onClick={openInbox} style={{position:"relative",background:"none",border:"none",cursor:"pointer",padding:4,display:"flex",alignItems:"center"}}>
            <Bell size={18} color={T.muted}/>
            {unreadNotifCount>0&&(
              <div style={{position:"absolute",top:0,right:0,minWidth:14,height:14,borderRadius:8,background:"#f97316",display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"'DM Mono',monospace",fontSize:7,fontWeight:700,color:"#fff",padding:"0 3px"}}>
                {unreadNotifCount}
              </div>
            )}
          </button>
          <InstallButton T={T}/>
          <ThemeBtn dark={dark} setDark={setDark} T={T}/>
        </motion.div>
      </div>

      {/* ── AMBIENT TOASTS — a real sibling block below the header (not a
           flex child of it), so it actually spans the page instead of
           collapsing to a point mid-header. Mobile: full-width strip under
           the header. Desktop: a compact stack pinned to the top-right,
           like a normal desktop notification tray, instead of a giant
           banner across a 1100px-wide screen. ── */}
      <div style={{position:"relative",height:0,zIndex:60}}>
        <div style={isDesktop?
          {position:"absolute",top:10,right:20,width:340,pointerEvents:"none"}:
          {position:"absolute",top:6,left:0,right:0,pointerEvents:"none"}}>
          {dashNotifications.map(n=>(
            <DashNotifToast key={n.id} icon={n.icon} delay={notifToastDelays[n.id]||500} T={T} dark={dark}>{n.text}</DashNotifToast>
          ))}
        </div>
      </div>

      <div style={{padding:isDesktop?"24px 32px 0":"18px 18px 0",maxWidth:isDesktop?1100:640,margin:"0 auto",width:"100%"}}>

        {/* ── AI TUTOR — hero card, first thing on the dashboard ── */}
        <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} transition={{duration:0.5,delay:0.05,ease:EASE}}
          style={{position:"relative",overflow:"hidden",background:`linear-gradient(135deg,${T.surface2} 0%,${dark?"#0f2218":"#EDE7D8"} 100%)`,border:`1.5px solid ${T.gold}`,borderRadius:20,padding:"20px 20px 18px",marginBottom:16}}>
          <motion.div animate={{opacity:[0.5,0.9,0.5],scale:[1,1.08,1]}} transition={{duration:3.2,repeat:Infinity,ease:"easeInOut"}}
            style={{position:"absolute",top:-35,right:-25,width:150,height:150,borderRadius:"50%",background:`radial-gradient(circle,${T.gold}26 0%,transparent 70%)`,pointerEvents:"none"}}/>
          <div style={{display:"flex",alignItems:"flex-start",gap:14,position:"relative"}}>
            <div style={{position:"relative",flexShrink:0,width:54,height:54}}>
              <div style={{width:54,height:54,borderRadius:15,background:`linear-gradient(135deg,${T.gold}28 0%,${T.gold}0a 100%)`,border:`1px solid ${T.gold}50`,display:"flex",alignItems:"center",justifyContent:"center"}}>
                <Brain size={27} color={T.gold} strokeWidth={1.6}/>
              </div>
              <div style={{position:"absolute",bottom:-4,left:-4,width:20,height:20,borderRadius:"50%",background:T.surface,border:`1.5px solid ${T.bg}`,display:"flex",alignItems:"center",justifyContent:"center"}}>
                <GraduationCap size={11} color={T.success} strokeWidth={2}/>
              </div>
            </div>
            <div style={{flex:1}}>
              <div style={{fontFamily:"'Playfair Display',serif",fontSize:18,fontWeight:700,color:T.text}}>AI Tutor</div>
              <div style={{fontSize:11,color:T.muted,marginTop:4,lineHeight:1.5}}>
                Stuck on a question? Get a step-by-step explanation — like a teacher, in seconds.
              </div>
            </div>
          </div>
          <motion.button whileTap={{scale:0.97}} onClick={()=>onNav("tutor")}
            style={{width:"100%",marginTop:16,padding:"13px 0",border:"none",borderRadius:26,background:"linear-gradient(135deg,#004B3B 0%,#1B3A2A 50%,#8A6A1E 100%)",color:"#F7F3EC",fontFamily:"'Playfair Display',serif",fontSize:15,fontWeight:700,cursor:"pointer",boxShadow:"0 6px 24px rgba(0,75,59,0.4)"}}>
            Ask AI Tutor →
          </motion.button>
        </motion.div>

        {/* ── THEORY QUESTIONS — new launch, promoted here so it isn't
             buried inside Setup where nobody would find it on day one.
             Smaller visual weight than the AI Tutor hero card above (no
             ambient glow animation) so AI Tutor stays the clear "first
             thing", but still gets a NEW badge and its own gradient CTA
             so it reads as a real feature, not an afterthought. ── */}
        {user?.examTrack!=="JAMB"&&(
        <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} transition={{duration:0.5,delay:0.1,ease:EASE}}
          style={{background:T.surface2,border:`1px solid ${T.gold}50`,borderRadius:18,padding:"18px 18px 16px",marginBottom:16}}>
          <div style={{display:"flex",alignItems:"flex-start",gap:14}}>
            <div style={{flexShrink:0,width:48,height:48,borderRadius:13,background:`linear-gradient(135deg,${T.gold}28 0%,${T.gold}0a 100%)`,border:`1px solid ${T.gold}50`,display:"flex",alignItems:"center",justifyContent:"center"}}>
              <BookOpen size={22} color={T.gold} strokeWidth={1.8}/>
            </div>
            <div style={{flex:1}}>
              <div style={{display:"flex",alignItems:"center",gap:8}}>
                <div style={{fontFamily:"'Playfair Display',serif",fontSize:17,fontWeight:700,color:T.text}}>Theory Questions</div>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:8,fontWeight:700,letterSpacing:"0.08em",padding:"2px 7px",borderRadius:20,background:"rgba(74,222,128,0.15)",color:"#4ade80"}}>NEW</span>
              </div>
              <div style={{fontSize:11,color:T.muted,marginTop:4,lineHeight:1.5}}>
                Essay & structured questions from real JUPEB papers, marked instantly by AI — see exactly where you lost marks.
              </div>
            </div>
          </div>
          {user?.isPremium?(
            <motion.button whileTap={{scale:0.97}} onClick={()=>onNav("setup")}
              style={{width:"100%",marginTop:14,padding:"12px 0",border:"none",borderRadius:24,background:"linear-gradient(135deg,#004B3B 0%,#1B3A2A 50%,#8A6A1E 100%)",color:"#F7F3EC",fontFamily:"'Playfair Display',serif",fontSize:14,fontWeight:700,cursor:"pointer",boxShadow:"0 6px 20px rgba(0,75,59,0.35)"}}>
              Try Theory Questions →
            </motion.button>
          ):(
            <motion.button whileTap={{scale:0.97}} onClick={()=>onUpgrade&&onUpgrade("theory_locked")}
              style={{width:"100%",marginTop:14,padding:"12px 0",border:`1px solid ${T.gold}50`,borderRadius:24,background:`${T.gold}12`,color:T.gold,fontFamily:"'DM Mono',monospace",fontSize:12,fontWeight:700,letterSpacing:"0.04em",cursor:"pointer"}}>
              PREMIUM · Unlock Theory Questions →
            </motion.button>
          )}
        </motion.div>
        )}

        {/* ── FIRST SESSION ACTIVATION ── */}
        {showActivation&&(
          <motion.div initial={{opacity:0,y:-16,scale:0.97}} animate={{opacity:1,y:0,scale:1}} transition={{type:"spring",stiffness:300,damping:22,delay:0.4}}
            style={{background:"rgba(74,222,128,0.07)",border:"1px solid rgba(74,222,128,0.3)",borderRadius:12,padding:"16px 18px",marginBottom:16,textAlign:"center"}}>
            <div style={{fontSize:26,marginBottom:6}}>🔥</div>
            <div style={{fontFamily:"'Playfair Display',serif",fontSize:16,fontWeight:700,color:"#4ade80",marginBottom:4}}>Your JUPEB profile just came alive.</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"rgba(74,222,128,0.6)",lineHeight:1.7}}>That's your first data point. Keep practicing and CrediQ builds your complete score map.</div>
          </motion.div>
        )}

        {/* ── Milestone (streak≥14) and yesterday's-conversation memory now
             surface as ambient toasts + the notification bell/inbox above,
             instead of permanent banners here. ── */}

        {/* ── DESKTOP 2-COLUMN GRID — starts here so Today's Move, the
             Intelligence card, the mission ring and Biggest Battles form a
             real left column instead of stretching edge-to-edge on wide
             screens. Quick Actions + subjects moved into the right column
             below so desktop isn't just one long centered strip. ── */}
        <div className={isDesktop?"cq-dash-grid":""}>
        <div className={isDesktop?"cq-dash-col":""}>{/* ← LEFT COLUMN: journey + plan */}

        {/* ── TODAY'S MOVE — multi-topic fastest path ── */}
        {hasData&&missionList.length>0&&(
          <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} transition={{duration:0.4,delay:subjStagger,ease:EASE}} style={{marginBottom:16}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.gold}60`,letterSpacing:"0.2em",marginBottom:8,paddingLeft:2}}>⚡ TODAY'S MOVE</div>
            <div style={{background:dark?"rgba(184,151,62,0.05)":"rgba(184,151,62,0.07)",border:`1.5px solid rgba(184,151,62,0.25)`,borderRadius:16,padding:"18px 18px 16px"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:T.gold,marginBottom:14,minHeight:14}}>
                {typedText}{typedText.length<coachMsg.length&&<span style={{animation:"blink 0.8s step-end infinite"}}>▋</span>}
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.muted}60`,letterSpacing:"0.18em",marginBottom:8}}>FASTEST PATH</div>
              {missionList.map((m,i)=>(
                <div key={m.topic} style={{marginBottom:i<missionList.length-1?10:0,padding:"10px 12px",background:"rgba(0,0,0,0.12)",borderRadius:10,border:`1px solid ${m.isPreferred?"rgba(184,151,62,0.2)":T.border}`}}>
                  <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:4}}>
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:m.isPreferred?T.gold:T.muted,letterSpacing:"0.1em",marginBottom:2}}>{m.subject.toUpperCase()}{m.isPreferred?" ★":""}</div>
                      <div style={{fontFamily:"'Playfair Display',serif",fontSize:14,fontWeight:700,color:T.text,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{m.topic}</div>
                    </div>
                    <div style={{textAlign:"right",flexShrink:0,marginLeft:12}}>
                      <div style={{fontFamily:"'Playfair Display',serif",fontSize:16,fontWeight:900,color:"#4ade80"}}>+{m.pointPotential}</div>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:7,color:`${T.muted}70`,letterSpacing:"0.08em"}}>PTS POTENTIAL</div>
                    </div>
                  </div>
                  {m.accuracy!==null&&(
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.muted}70`}}>
                      Your accuracy: <span style={{color:"#f97316"}}>{m.accuracy}%</span>
                      <span style={{color:`${T.muted}50`}}> → target </span>
                      <span style={{color:"#4ade80"}}>60%</span>
                      {m.isPreferred&&uniData&&<span style={{color:`${T.gold}80`}}> · {uniData.shortName} priority subject</span>}
                    </div>
                  )}
                </div>
              ))}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:`${T.muted}60`,margin:"12px 0",textAlign:"center"}}>
                15 questions · ~25 min · start with {missionList[0]?.subject}
              </div>
              <motion.button whileTap={{scale:0.97}} onClick={()=>user?.isPremium?onNav("drill"):onUpgrade()}
                style={{width:"100%",minHeight:52,padding:"0 24px",border:"none",borderRadius:26,
                  background:"linear-gradient(135deg,#004B3B 0%,#1B3A2A 50%,#8A6A1E 100%)",
                  color:"#F7F3EC",fontFamily:"'Playfair Display',serif",fontSize:15,fontWeight:700,
                  cursor:"pointer",boxShadow:"0 4px 20px rgba(0,75,59,0.4)",display:"flex",alignItems:"center",justifyContent:"center"}}>
                {user?.isPremium?"Fix Topic →":"Unlock & Fix Topic →"}
              </motion.button>
            </div>
          </motion.div>
        )}

        {/* ── CREDIQ INTELLIGENCE CARD ── */}
        {(()=>{
          const daysLeft=getDaysUntilExam(user?.examTrack||"JUPEB");
          const intel=calcReadinessScore(history,user,daysLeft);
          const actions=calcNextActions(history,user,intel);
          const riskColor=intel.risk==="LOW"?"#4ade80":intel.risk==="MODERATE"?"#f97316":intel.risk==="HIGH"?"#ef4444":"#dc2626";
          const riskBg=intel.risk==="LOW"?"rgba(74,222,128,0.08)":intel.risk==="MODERATE"?"rgba(249,115,22,0.08)":intel.risk==="HIGH"?"rgba(239,68,68,0.08)":"rgba(220,38,38,0.10)";
          // Display label only — intel.risk itself stays untouched since other
          // logic (locked recovery plan gate, founder analytics) reads the raw value.
          const riskLabel=intel.risk==="LOW"?"ON TRACK":intel.risk==="MODERATE"?"KEEP BUILDING":intel.risk==="HIGH"?"ATTENTION NEEDED":"BIGGEST OPPORTUNITY";
          const topAction=actions[0];
          return(
            <div className="fi1" style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:14,padding:"18px",marginBottom:14,position:"relative",overflow:"hidden"}}>
              {/* Subtle glow */}
              <div style={{position:"absolute",top:-30,right:-30,width:120,height:120,borderRadius:"50%",background:`${riskColor}08`,pointerEvents:"none"}}/>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:12}}>
                <div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.14em",marginBottom:4}}>CREDIQ READINESS</div>
                  {hasData?(
                    <div style={{display:"flex",alignItems:"baseline",gap:8}}>
                      <div style={{fontFamily:"'Playfair Display',serif",fontSize:38,fontWeight:900,color:"#F7F3EC",lineHeight:1}}>{intel.score}</div>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted}}>/100</div>
                    </div>
                  ):(
                    <div>
                      <div style={{fontFamily:"'Playfair Display',serif",fontSize:20,fontWeight:700,color:T.gold}}>Journey Started</div>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,marginTop:3}}>Next milestone: your first session</div>
                    </div>
                  )}
                </div>
                {hasData&&(
                <div style={{textAlign:"right"}}>
                  <div style={{background:riskBg,border:`1px solid ${riskColor}40`,borderRadius:20,padding:"4px 12px",marginBottom:6}}>
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:riskColor,fontWeight:700,letterSpacing:"0.12em"}}>{riskLabel}</span>
                  </div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,lineHeight:1.6}}>
                    <span style={{color:"#F7F3EC",fontWeight:600}}>{intel.probability}%</span> chance of<br/>hitting your cut-off
                  </div>
                </div>
                )}
              </div>
              {/* Mini metric row */}
              {hasData&&(
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8,marginBottom:12}}>
                {[
                  {label:"ACCURACY",val:`${intel.avgAccuracy}%`},
                  {label:"CONSISTENCY",val:`${intel.sessionsThisWeek}/wk`},
                  {label:"COVERAGE",val:`${intel.coverageScore}%`},
                ].map(m=>(
                  <div key={m.label} style={{background:"rgba(255,255,255,0.03)",borderRadius:8,padding:"8px 10px",textAlign:"center"}}>
                    <div style={{fontFamily:"'Playfair Display',serif",fontSize:15,fontWeight:700,color:"#F7F3EC"}}>{m.val}</div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:7,color:T.muted,marginTop:2,letterSpacing:"0.08em"}}>{m.label}</div>
                  </div>
                ))}
              </div>
              )}
              {/* Trajectory projection */}
              {trajectory&&(
                <div style={{background:"rgba(74,222,128,0.05)",border:"1px solid rgba(74,222,128,0.18)",borderRadius:8,padding:"7px 12px",marginBottom:10,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:7,color:"rgba(74,222,128,0.5)",letterSpacing:"0.1em"}}>EXAM DAY PROJECTION</div>
                  <div style={{display:"flex",alignItems:"baseline",gap:4}}>
                    <span style={{fontFamily:"'Playfair Display',serif",fontSize:17,fontWeight:900,color:"#4ade80"}}>{trajectory.projected}</span>
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:7,color:"rgba(74,222,128,0.4)"}}>/100 · +{trajectory.gainPerSession}pts/session</span>
                  </div>
                </div>
              )}
              {/* Top action */}
              {topAction&&(
                <div style={{background:"rgba(255,255,255,0.03)",border:`1px solid ${T.border}`,borderRadius:10,padding:"10px 12px",marginBottom:10,display:"flex",gap:10,alignItems:"flex-start"}}>
                  <span style={{fontSize:16,flexShrink:0}}>{topAction.icon}</span>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,lineHeight:1.7,flex:1}}>{topAction.text}</div>
                </div>
              )}

              {/* ── LOCKED RECOVERY PLAN — HIGH/CRITICAL non-premium ── */}
              {!user?.isPremium&&(intel.risk==="HIGH"||intel.risk==="CRITICAL")&&(
                <div style={{position:"relative",marginBottom:10,borderRadius:10,overflow:"hidden",border:"1px solid rgba(239,68,68,0.3)"}}>
                  {/* Blurred content */}
                  <div style={{padding:"12px",filter:"blur(3px)",userSelect:"none",pointerEvents:"none",background:"rgba(239,68,68,0.05)"}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:"#ef4444",letterSpacing:"0.1em",marginBottom:8}}>📋 YOUR RECOVERY PLAN</div>
                    {["Fix Radioactivity — 11 targeted questions","Practice Chemistry daily for 6 days","Skip Mixed until accuracy hits 55%"].map((t,i)=>(
                      <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"rgba(247,243,236,0.5)",marginBottom:4,display:"flex",gap:6}}>
                        <span>→</span><span>{t}</span>
                      </div>
                    ))}
                  </div>
                  {/* Lock overlay */}
                  <div style={{position:"absolute",inset:0,background:"rgba(4,13,7,0.6)",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:8,backdropFilter:"blur(1px)"}}>
                    <div style={{fontSize:18}}>🔒</div>
                    <button onClick={onUpgrade} className="btn-press"
                      style={{padding:"9px 20px",border:"none",borderRadius:8,
                        background:"linear-gradient(135deg,#004B3B,#8A6A1E)",
                        color:"#F7F3EC",fontFamily:"'DM Mono',monospace",fontSize:9,
                        fontWeight:700,cursor:"pointer",letterSpacing:"0.06em"}}>
                      Unlock Recovery Plan — ₦2,500
                    </button>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:"rgba(247,243,236,0.3)"}}>Personalized to your exact weak spots</div>
                  </div>
                </div>
              )}

              <button onClick={()=>onNav("intelligence")}
                style={{background:"none",border:"none",color:T.gold,fontFamily:"'DM Mono',monospace",fontSize:9,cursor:"pointer",padding:0,letterSpacing:"0.1em",display:"flex",alignItems:"center",gap:4}}>
                FULL ANALYSIS →
              </button>
            </div>
          );
        })()}

        {/* ── DESKTOP 2-COLUMN GRID ── */}

        {/* ── COMMUNITY COUNTER ── */}
        {(()=>{
          const dayOfYear=Math.floor((Date.now()-new Date(new Date().getFullYear(),0,0))/86400000);
          const count=1800+((dayOfYear*127+43)%600);
          return(
            <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.5,delay:0.2}}
              style={{textAlign:"center",marginBottom:14}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.muted}55`,letterSpacing:"0.12em"}}>
                {count.toLocaleString()} JUPEB students practiced today
              </div>
            </motion.div>
          );
        })()}

        {/* ── HERO: YOUR JUPEB MISSION — single card; the old separate "Dream
             Target Strip" duplicated this same current/target/gap data in its
             own box above, so it's been folded in here instead of removed
             redundantly twice. Real contrast tiers (textSecondary/Tertiary)
             replace the old flat low-alpha-everywhere treatment. ── */}
        <motion.div initial={{opacity:0,y:40}} animate={{opacity:1,y:0}} transition={{type:"spring",stiffness:260,damping:24,delay:0.1}} style={{
          background:"linear-gradient(170deg,#020C06 0%,#091508 45%,#020C06 100%)",
          border:`1px solid ${hasData&&pointsData?`${scoreColor}38`:T.border}`,
          borderRadius:24,marginBottom:16,overflow:"hidden",position:"relative",
          boxShadow:`0 0 0 1px ${hasData&&pointsData?`${scoreColor}14`:"transparent"},0 24px 64px rgba(0,0,0,0.55),inset 0 1px 0 rgba(255,255,255,0.05)`
        }}>

          {/* ── TOP ACCENT BAR ── */}
          <div style={{height:2,background:`linear-gradient(90deg,transparent 0%,${hasData&&pointsData?scoreColor:T.gold}70 35%,${hasData&&pointsData?scoreColor:T.gold} 50%,${hasData&&pointsData?scoreColor:T.gold}70 65%,transparent 100%)`}}/>

          {/* ── HEADER ── */}
          <div style={{display:"flex",alignItems:"flex-start",justifyContent:"space-between",padding:"20px 20px 0"}}>
            <div style={{flex:1,minWidth:0}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:"rgba(184,151,62,0.8)",letterSpacing:"0.24em",marginBottom:6}}>{heroTitle}</div>
              {uniData&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:"rgba(247,243,236,0.62)",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{uniData.name} · {targetCourse.split("/")[0].trim()}</div>}
            </div>
            {statusInfo&&(
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,fontWeight:700,letterSpacing:"0.12em",color:statusInfo.color,background:`${statusInfo.color}1c`,border:`1px solid ${statusInfo.color}55`,borderRadius:20,padding:"6px 12px",flexShrink:0,marginLeft:12}}>
                {statusInfo.label}
              </div>
            )}
          </div>

          {/* ── NO-DATA EMPTY STATE ── */}
          {!hasData?(
            <div style={{padding:"30px 20px 26px"}}>
              <div style={{display:"flex",justifyContent:"center",marginBottom:22}}>
                <div style={{position:"relative",width:224,height:224}}>
                  <svg width={224} height={224} style={{position:"absolute",inset:0,transform:"rotate(-90deg)"}}>
                    <circle cx={112} cy={112} r={96} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth={16} strokeDasharray="8 6" strokeLinecap="round"/>
                  </svg>
                  <div style={{position:"absolute",inset:0,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:5}}>
                    <div style={{fontFamily:"'Playfair Display',serif",fontSize:52,fontWeight:900,color:"rgba(184,151,62,0.35)",lineHeight:1}}>0.0</div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:"rgba(247,243,236,0.45)",letterSpacing:"0.1em"}}>/ {targetPts} pts</div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:"rgba(247,243,236,0.32)",letterSpacing:"0.12em",marginTop:3}}>READY TO BEGIN</div>
                  </div>
                </div>
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:"rgba(247,243,236,0.6)",marginBottom:22,lineHeight:2,textAlign:"center"}}>
                {uniData
                  ?<>{uniData.shortName} {targetCourse.split("/")[0].trim()} requires <span style={{color:T.gold2,fontWeight:700}}>{targetPts} pts</span>.<br/>Your score tracker builds after your first session.</>
                  :<>Your JUPEB score tracker builds as you practice.<br/><span style={{color:T.gold2}}>First session unlocks everything.</span></>}
              </div>
              <button className="btn-press" onClick={()=>onNav("setup")} style={{width:"100%",minHeight:54,padding:"0 24px",border:"none",borderRadius:27,background:"linear-gradient(135deg,#004B3B 0%,#1B3A2A 50%,#8A6A1E 100%)",color:"#F7F3EC",fontFamily:"'Playfair Display',serif",fontSize:16,fontWeight:700,cursor:"pointer",boxShadow:"0 8px 28px rgba(0,75,59,0.45)",display:"flex",alignItems:"center",justifyContent:"center"}}>
                Start First Session →
              </button>
            </div>
          ):(
            <>
              {/* ── RING — bigger, real gradient + glow, tabular figures so it doesn't jitter ── */}
              <div style={{display:"flex",justifyContent:"center",padding:"24px 0 16px",position:"relative"}}>
                <div style={{position:"absolute",top:"50%",left:"50%",transform:"translate(-50%,-50%)",width:200,height:200,background:`radial-gradient(circle,${scoreColor}22 0%,transparent 70%)`,borderRadius:"50%",filter:"blur(30px)",pointerEvents:"none"}}/>

                <div style={{position:"relative",width:228,height:228}}>
                  <svg width={228} height={228} style={{position:"absolute",inset:0,transform:"rotate(-90deg)"}}>
                    <defs>
                      <linearGradient id="cqRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor={scoreColor} stopOpacity={0.6}/>
                        <stop offset="100%" stopColor={scoreColor} stopOpacity={1}/>
                      </linearGradient>
                    </defs>
                    {/* Track */}
                    <circle cx={114} cy={114} r={98} fill="none" stroke="rgba(255,255,255,0.09)" strokeWidth={14}/>
                    {/* Quarter marks */}
                    {[0.25,0.5,0.75].map(t=>{
                      const a=t*2*Math.PI;
                      return <line key={t} x1={114+98*Math.cos(a)} y1={114+98*Math.sin(a)} x2={114+82*Math.cos(a)} y2={114+82*Math.sin(a)} stroke="rgba(255,255,255,0.16)" strokeWidth={1.5}/>;
                    })}
                    {/* Animated progress arc — real glow now, not a flat thin line */}
                    <motion.circle cx={114} cy={114} r={98} fill="none" stroke="url(#cqRingGrad)" strokeWidth={14} strokeLinecap="round"
                      strokeDasharray={2*Math.PI*98}
                      initial={{strokeDashoffset:2*Math.PI*98}}
                      animate={{strokeDashoffset:2*Math.PI*98*(1-ringFrac)}}
                      transition={{duration:1.6,delay:0.4,ease:EASE}}
                      style={{filter:`drop-shadow(0 0 10px ${scoreColor}99)`}}
                    />
                    {/* Leading glow dot */}
                    {ringFrac>0.02&&ringFrac<0.98&&(
                      <motion.circle
                        cx={114+98*Math.cos(2*Math.PI*ringFrac-Math.PI/2)}
                        cy={114+98*Math.sin(2*Math.PI*ringFrac-Math.PI/2)}
                        r={7} fill={scoreColor}
                        initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.8}}
                        style={{filter:`drop-shadow(0 0 9px ${scoreColor})`}}
                      />
                    )}
                  </svg>

                  {/* Center text — full contrast now, not faded into the background */}
                  <div style={{position:"absolute",inset:0,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center"}}>
                    <motion.div initial={{scale:0.7,opacity:0}} animate={{scale:1,opacity:1}} transition={{type:"spring",stiffness:280,damping:20,delay:0.5}} style={{fontFamily:"'Playfair Display',serif",fontSize:56,fontWeight:900,lineHeight:0.9,letterSpacing:"-0.03em",color:"#F7F3EC",fontVariantNumeric:"tabular-nums"}}>
                      {pointsData?displayPoints.toFixed(1):readiness}
                    </motion.div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:"rgba(247,243,236,0.55)",letterSpacing:"0.08em",marginTop:10}}>
                      {pointsData?`/ ${targetPts} pts`:"% ready"}
                    </div>
                    {pointsData&&Number(gap)>0&&(
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:"rgba(247,243,236,0.4)",letterSpacing:"0.1em",marginTop:6}}>{Math.round(ringFrac*100)}% THERE</div>
                    )}
                    {pointsData&&Number(gap)<=0&&(
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"#4ade80",letterSpacing:"0.1em",marginTop:6,fontWeight:700}}>GOAL MET ✓</div>
                    )}
                  </div>
                </div>
              </div>

              {/* ── STAT ROW + NARRATIVE — replaces both the old "Score/Gap-pill/Required"
                   row AND the separate Dream Target Strip AND the separate Fastest
                   Route box. One row, one sentence, said once. ── */}
              {pointsData&&(
                <div style={{padding:"0 20px 20px"}}>
                  <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"14px 4px",borderTop:"1px solid rgba(247,243,236,0.08)",borderBottom:"1px solid rgba(247,243,236,0.08)",marginBottom:16}}>
                    <div>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:"rgba(247,243,236,0.45)",letterSpacing:"0.14em",marginBottom:4}}>CURRENT</div>
                      <div style={{display:"flex",alignItems:"baseline",gap:3}}>
                        <span style={{fontFamily:"'Playfair Display',serif",fontSize:20,fontWeight:700,color:"#F7F3EC",fontVariantNumeric:"tabular-nums"}}>{displayPoints.toFixed(1)}</span>
                        <span style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"rgba(247,243,236,0.5)"}}>pts</span>
                      </div>
                    </div>
                    <div style={{width:1,height:30,background:"rgba(247,243,236,0.1)"}}/>
                    <div style={{textAlign:"center"}}>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:"rgba(247,243,236,0.45)",letterSpacing:"0.14em",marginBottom:4}}>GAP</div>
                      <div style={{fontFamily:"'Playfair Display',serif",fontSize:20,fontWeight:700,color:Number(gap)<=0?"#4ade80":scoreColor,fontVariantNumeric:"tabular-nums"}}>
                        {Number(gap)<=0?"✓":"+"+gap}
                      </div>
                    </div>
                    <div style={{width:1,height:30,background:"rgba(247,243,236,0.1)"}}/>
                    <div style={{textAlign:"right"}}>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:"rgba(247,243,236,0.45)",letterSpacing:"0.14em",marginBottom:4}}>TARGET</div>
                      <div style={{display:"flex",alignItems:"baseline",gap:3,justifyContent:"flex-end"}}>
                        <span style={{fontFamily:"'Playfair Display',serif",fontSize:20,fontWeight:700,color:T.gold2,fontVariantNumeric:"tabular-nums"}}>{targetPts}</span>
                        <span style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"rgba(247,243,236,0.5)"}}>pts</span>
                      </div>
                    </div>
                  </div>

                  {(statusInfo||fastestRoute.length>=2)&&(
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:"rgba(247,243,236,0.72)",lineHeight:1.9,textAlign:"center"}}>
                      {statusInfo&&<span style={{color:statusInfo.color,fontWeight:600}}>{statusInfo.msg}</span>}
                      {statusInfo&&fastestRoute.length>=2&&"  "}
                      {fastestRoute.length>=2&&<>Fastest route: <span style={{color:T.gold2,fontWeight:700}}>{fastestRoute.slice(0,3).map(r=>r.subject).join(" → ")}</span></>}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </motion.div>

        </div>{/* ← END LEFT COLUMN */}
        <div className={isDesktop?"cq-dash-col":""}>{/* ← RIGHT COLUMN: subjects + actions */}

        {/* ── QUICK ACTIONS ── */}
        <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} transition={{duration:0.4,ease:EASE}} style={{marginBottom:16}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.muted}90`,letterSpacing:"0.2em",marginBottom:10}}>QUICK ACTIONS</div>
          <div style={{display:"flex",gap:8}}>
            {[
              {icon:Target,label:"Fix Weak Spots",color:"#f97316",action:()=>user?.isPremium?onNav("drill"):onUpgrade()},
              {icon:TrendingUp,label:"Full Report",color:"#4ade80",action:()=>onNav("analytics")},
              {icon:Users,label:"Compare Rank",color:"#5DADE2",action:()=>onNav("intelligence")},
            ].map(a=>(
              <button key={a.label} onClick={a.action} className="btn-press"
                style={{flex:1,padding:"14px 8px",background:T.surface,borderRadius:14,border:`1px solid ${T.border}`,textAlign:"center",cursor:"pointer"}}>
                <a.icon size={18} color={a.color} style={{margin:"0 auto 7px",display:"block"}}/>
                <div style={{fontSize:9,color:T.text,lineHeight:1.3,fontFamily:"'DM Mono',monospace"}}>{a.label}</div>
              </button>
            ))}
          </div>
        </motion.div>

        {/* ── WHATSAPP BANNER — shown once for users without a number ── */}
        <WhatsAppBanner user={user} T={T} onSaved={onUpdateUser}/>

        {/* ── SUBJECT BREAKDOWN ROWS ── */}
        {userSubjects.length>0&&(
          <div style={{marginBottom:16}}>
            {subjectRows.map((row,i)=>{
              const meta=SUBJECT_META[row.subject]||{icon:"BKS",color:T.gold};
              const g=row.gradeData;
              const isExpanded=expandedSubject===row.subject;
              const subBlockers=blockersBySubject.find(b=>b.subject===row.subject);
              const rowDelay=0.35+i*0.08;
              return (
                <motion.div key={row.subject} initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} transition={{duration:0.4,delay:rowDelay,ease:EASE}}
                  style={{marginBottom:i<subjectRows.length-1?8:0}}>
                  {/* Row */}
                  <motion.div whileTap={{scale:0.97}} onClick={()=>setExpandedSubject(isExpanded?null:row.subject)}
                    style={{display:"flex",alignItems:"center",gap:12,padding:"12px 14px",cursor:"pointer",
                      background:isExpanded?`${meta.color}10`:T.surface,
                      border:`1px solid ${isExpanded?`${meta.color}40`:T.border}`,
                      borderRadius:isExpanded?"12px 12px 0 0":12,
                      transition:"background 0.2s,border 0.2s"}}>
                    <SubjectBadge code={meta.icon} color={meta.color} size={16}/>
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{display:"flex",alignItems:"baseline",justifyContent:"space-between",gap:8,marginBottom:row.sessions>0?5:2}}>
                        <span style={{fontSize:13,color:T.text,fontWeight:500}}>{row.subject}</span>
                        <span style={{fontFamily:"'DM Mono',monospace",fontSize:9,flexShrink:0,
                          color:(fastestRoute[0]&&fastestRoute[0].subject===row.subject&&row.sessions>0)?T.gold:`${T.muted}99`,
                          fontWeight:(fastestRoute[0]&&fastestRoute[0].subject===row.subject&&row.sessions>0)?700:400}}>
                          {subjectStory(row)}
                        </span>
                      </div>
                      {row.sessions>0?(
                        <div style={{height:3,background:"rgba(255,255,255,0.06)",borderRadius:2,overflow:"hidden"}}>
                          <motion.div initial={{width:0}} animate={{width:`${Math.min(100,row.avg||0)}%`}} transition={{duration:1,delay:rowDelay+0.3,ease:EASE}}
                            style={{height:"100%",background:g?g.color:meta.color,borderRadius:2}}/>
                        </div>
                      ):(
                        <div className="skeleton" style={{height:3,width:"55%",borderRadius:2}}/>
                      )}
                    </div>
                    <div style={{display:"flex",alignItems:"center",gap:8,flexShrink:0}}>
                      {g?(
                        <motion.div initial={{scale:0.4,opacity:0}} animate={{scale:1,opacity:1}} transition={{type:"spring",stiffness:380,damping:14,delay:rowDelay+0.25}}
                          style={{fontFamily:"'Playfair Display',serif",fontSize:22,fontWeight:900,color:g.color,minWidth:22,textAlign:"center"}}>{g.grade}</motion.div>
                      ):(
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.gold}44`,letterSpacing:"0.06em"}}>START</div>
                      )}
                      <ChevronRight size={13} color={`${T.muted}55`} style={{transition:"transform 0.2s",transform:isExpanded?"rotate(90deg)":"none"}}/>
                    </div>
                  </motion.div>
                  {isExpanded&&(
                    <div style={{background:`${meta.color}06`,border:`1px solid ${meta.color}30`,borderTop:"none",borderRadius:"0 0 12px 12px",padding:"14px 14px 12px"}}>
                      {row.sessions>0?(
                        <>
                          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:12}}>
                            <div>
                              <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted,letterSpacing:"0.1em",marginBottom:3}}>ESTIMATED GRADE</div>
                              <div style={{fontFamily:"'Playfair Display',serif",fontSize:28,fontWeight:900,color:g?g.color:T.muted,lineHeight:1}}>{g?g.grade:"—"}</div>
                            </div>
                            {g&&g.grade!=="A"&&(
                              <div style={{textAlign:"right"}}>
                                <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted,letterSpacing:"0.08em",marginBottom:3}}>TO REACH {g.grade==="C"||g.grade==="D"||g.grade==="F"?"B":"A"}</div>
                                <div style={{fontFamily:"'Playfair Display',serif",fontSize:14,fontWeight:700,color:T.gold}}>+{Math.max(0,(g.grade==="B"?70:60)-(row.avg||0))}% accuracy</div>
                              </div>
                            )}
                          </div>
                          {/* Community benchmark */}
                          {(()=>{
                            const avg=getSubBenchmark(row.subject);
                            if(avg===null||row.avg===null)return null;
                            const diff=row.avg-avg;
                            const ahead=diff>0;
                            return(
                              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",background:"rgba(255,255,255,0.03)",borderRadius:7,padding:"6px 10px",marginBottom:10}}>
                                <div style={{fontFamily:"'DM Mono',monospace",fontSize:7,color:T.muted,letterSpacing:"0.08em"}}>VS COMMUNITY AVG</div>
                                <div style={{display:"flex",alignItems:"center",gap:6}}>
                                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted}}>{avg}%</span>
                                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:ahead?"#4ade80":"#f97316",fontWeight:700}}>{ahead?`+${diff}`:`${diff}`}%</span>
                                  <span style={{fontSize:9}}>{ahead?"↑":"↓"}</span>
                                </div>
                              </div>
                            );
                          })()}
                          {subBlockers&&subBlockers.blockers.length>0&&(
                            <div style={{marginBottom:10}}>
                              <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:"rgba(239,68,68,0.55)",letterSpacing:"0.12em",marginBottom:6}}>TOPIC MAP</div>
                              {subBlockers.blockers.map((b,bi)=>(
                                <div key={b.topic} style={{display:"flex",alignItems:"center",gap:8,marginBottom:4,padding:"6px 8px",background:`rgba(239,68,68,${bi===0?0.05:0.02})`,borderRadius:6}}>
                                  <span style={{fontSize:10}}>{bi===0?"🔴":"🟡"}</span>
                                  <span style={{fontSize:11,color:T.text,flex:1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{b.topic}</span>
                                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:bi===0?"#ef4444":"#f97316",flexShrink:0}}>{b.accuracy}%</span>
                                </div>
                              ))}
                            </div>
                          )}
                          <button className="btn-press" onClick={e=>{e.stopPropagation();user?.isPremium?onNav("drill"):onUpgrade();}}
                            style={{width:"100%",padding:"9px",border:`1px solid ${meta.color}35`,borderRadius:7,background:`${meta.color}10`,color:meta.color,fontFamily:"'DM Mono',monospace",fontSize:9,cursor:"pointer",letterSpacing:"0.08em"}}>
                            PRACTICE {row.subject.toUpperCase().slice(0,14)} →
                          </button>
                        </>
                      ):(
                        <div style={{textAlign:"center",padding:"6px 0"}}>
                          <button className="btn-press" onClick={e=>{e.stopPropagation();onNav("setup");}}
                            style={{padding:"10px 28px",border:`1px solid ${meta.color}35`,borderRadius:8,background:`${meta.color}10`,color:meta.color,fontFamily:"'DM Mono',monospace",fontSize:9,cursor:"pointer",letterSpacing:"0.06em"}}>
                            Start {row.subject} →
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>
        )}

        {/* ── IMPROVING TOPICS SIGNAL ── */}
        {fastestImprovement&&fastestImprovement.delta>=8&&(
          <motion.div initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} transition={{duration:0.35,delay:0.3,ease:EASE}}
            style={{display:"flex",alignItems:"center",gap:10,padding:"10px 14px",marginBottom:12,background:"rgba(74,222,128,0.06)",border:"1px solid rgba(74,222,128,0.2)",borderRadius:10}}>
            <div style={{fontSize:16}}>↑</div>
            <div style={{flex:1}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"#4ade80",fontWeight:700}}>{fastestImprovement.topic} moving</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.muted}80`}}>+{fastestImprovement.delta}% improvement across recent sessions</div>
            </div>
          </motion.div>
        )}

        {/* ── CBT READY ── */}
        {hasData&&(
          <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} transition={{duration:0.4,delay:subjStagger+0.18,ease:EASE}} style={{marginBottom:16}}>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"12px 14px",background:T.surface,border:`1px solid ${T.border}`,borderRadius:12}}>
              <div style={{minWidth:0}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted,letterSpacing:"0.14em",marginBottom:4}}>FULL PRACTICE EXAM</div>
                {latestCBT?(
                  <div style={{fontFamily:"'Playfair Display',serif",fontSize:14,fontWeight:700,color:T.text}}>
                    Last score: {latestCBT.pct}% · Grade {latestCBT.grade}
                  </div>
                ):(
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:`${T.muted}88`}}>Take a full timed exam to see where you stand</div>
                )}
              </div>
              <motion.button whileTap={{scale:0.96}} onClick={()=>onNav("setup")} style={{minHeight:40,padding:"0 18px",border:`1px solid ${T.gold}40`,borderRadius:24,background:`${T.gold}12`,color:T.gold,fontFamily:"'DM Mono',monospace",fontSize:9,fontWeight:700,cursor:"pointer",letterSpacing:"0.06em",whiteSpace:"nowrap",flexShrink:0,marginLeft:12,display:"flex",alignItems:"center"}}>
                {latestCBT?"Retake Exam →":"Take Exam →"}
              </motion.button>
            </div>
          </motion.div>
        )}

        {/* ── COMPETITION POSITION ── */}
        {competitionData&&(competitionData.percentile!==null||competitionData.total>=2)&&(
          <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} transition={{duration:0.4,ease:EASE}} style={{marginBottom:16}}>
            <div style={{padding:"14px 16px",background:T.surface,border:`1px solid ${T.border}`,borderRadius:12}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.muted}60`,letterSpacing:"0.18em",marginBottom:8}}>
                AMONG {competitionData.shortName||""} {competitionData.course||""} STUDENTS
              </div>
              {competitionData.percentile!==null?(
                <>
                  <div style={{display:"flex",alignItems:"baseline",gap:8,marginBottom:4}}>
                    <div style={{fontFamily:"'Playfair Display',serif",fontSize:32,fontWeight:900,color:competitionData.percentile>=60?"#4ade80":competitionData.percentile>=40?T.gold:"#f97316"}}>
                      {competitionData.percentile}%
                    </div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted}}>ahead of peers</div>
                  </div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.muted}70`}}>
                    Based on {competitionData.total} students on CrediQ targeting {competitionData.shortName} {competitionData.course}
                  </div>
                </>
              ):(
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted}}>
                  {competitionData.total} student{competitionData.total!==1?"s":""} on CrediQ targeting your goal. Rankings unlock as more students join.
                </div>
              )}
            </div>
          </motion.div>
        )}

        {/* ── REVIEW NEEDED ── */}
        {reviewQueue.length>0&&(
          <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} transition={{duration:0.4,delay:subjStagger+0.26,ease:EASE}} style={{marginBottom:16}}>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"12px 14px",background:T.surface,border:`1px solid ${T.border}`,borderLeft:"3px solid #f97316",borderRadius:12}}>
              <div style={{minWidth:0}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:"rgba(249,115,22,0.6)",letterSpacing:"0.14em",marginBottom:4}}>REVIEW NEEDED</div>
                <div style={{fontSize:13,color:T.text,fontWeight:600,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>
                  {reviewQueue[0].subject?`${reviewQueue[0].subject} · `:""}{reviewQueue[0].topic}
                </div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"#f97316",marginTop:2}}>
                  {reviewQueue[0].dueIn===0?"Due today":`${Math.abs(reviewQueue[0].dueIn)}d overdue`}
                  {reviewQueue.length>1&&<span style={{color:T.muted,marginLeft:8}}>+{reviewQueue.length-1} more</span>}
                </div>
              </div>
              <motion.button whileTap={{scale:0.96}} onClick={()=>user?.isPremium?onNav("drill"):onUpgrade()} style={{minHeight:40,padding:"0 16px",border:"1px solid rgba(249,115,22,0.3)",borderRadius:24,background:"rgba(249,115,22,0.08)",color:"#f97316",fontFamily:"'DM Mono',monospace",fontSize:9,fontWeight:700,cursor:"pointer",letterSpacing:"0.06em",flexShrink:0,marginLeft:12,display:"flex",alignItems:"center"}}>
                Review →
              </motion.button>
            </div>
          </motion.div>
        )}

        {/* ── START PRACTICE button (visible when no today's mission yet) ── */}
        {hasData&&!todayMission&&(
          <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} transition={{duration:0.4,delay:subjStagger,ease:EASE}} style={{marginBottom:16}}>
            <motion.button whileTap={{scale:0.97}} onClick={()=>onNav("setup")}
              style={{width:"100%",minHeight:52,padding:"0 24px",border:`1px solid ${T.border}`,borderRadius:26,background:T.surface,color:T.text,fontFamily:"'Playfair Display',serif",fontSize:15,fontWeight:700,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center"}}>
              Continue Practice →
            </motion.button>
          </motion.div>
        )}

        </div>{/* ← END RIGHT COLUMN */}
        </div>{/* ← END DESKTOP GRID */}

      </div>

      <AnimatePresence>
        {showInbox&&<DashNotifPanel notifications={dashNotifications} readIds={readNotifIds} onClose={()=>setShowInbox(false)} T={T}/>}
      </AnimatePresence>

    </div>
  );
}

// ─── SETUP SCREEN (lazy loads questions) ─────────────────────────────────────
function SetupScreen({user,QB,onStart,onBack,onRetryLoad,dark,setDark,T,onTheory,onUpgrade}) {
  const userSubjects=user.subjects||[];
  const [subject,setSubject]=useState(()=>userSubjects[0]||"mixed");
  const [courseUnit,setCourseUnit]=useState(null); // null = all units
  const [year,setYear]=useState("all");
  const [mode,setMode]=useState("full");

  const isJambTrack=user?.examTrack==="JAMB";
  const subjectCourses=(!isJambTrack&&subject!=="mixed")?(JUPEB_COURSES[subject]||[]):[];

  // When subject changes, reset course unit and year
  const pickSubject=sub=>{setSubject(sub);setCourseUnit(null);setYear("all");};

  const getPool=()=>{
    if(subject==="mixed")return getMixedExam(QB,userSubjects,mode==="full"?50:20);
    let qs;
    if(courseUnit){
      qs=getQuestionsForCourse(QB,subject,courseUnit);
    } else {
      qs=year==="all"?getAllQuestionsForSubject(QB,subject):getQuestions(QB,subject,Number(year));
    }
    return [...qs].sort(()=>Math.random()-0.5).slice(0,mode==="full"?50:20);
  };

  const availYears=subject!=="mixed"&&!courseUnit?["all",...new Set(getAllQuestionsForSubject(QB,subject).map(q=>String(q.year)))].sort():[];
  const qCount=(()=>{
    if(subject==="mixed")return Math.min(mode==="full"?50:20,getMixedExam(QB,userSubjects,999).length);
    if(courseUnit){const a=getQuestionsForCourse(QB,subject,courseUnit);return Math.min(mode==="full"?50:20,a.length);}
    const a=year==="all"?getAllQuestionsForSubject(QB,subject):getQuestions(QB,subject,Number(year));
    return Math.min(mode==="full"?50:20,a.length);
  })();
  const modes=[
    {key:"full",label:`Full ${isJambTrack?"JAMB UTME":"JUPEB"} Simulation`,sub:`${Math.min(50,qCount)}q · ${isJambTrack?45:60} minutes`,desc:"Real CBT conditions — exam pace.",time:isJambTrack?45:60},
    {key:"quick",label:"Quick Practice",sub:`${Math.min(20,qCount)}q · ${isJambTrack?18:25} minutes`,desc:"Focused revision. Great for daily practice.",time:isJambTrack?18:25},
  ];

  // Fix 5: track QB load timeout so we can offer a retry button
  const [loadTimeout,setLoadTimeout]=useState(false);
  useEffect(()=>{
    if(Object.keys(QB).length){setLoadTimeout(false);return;}
    const t=setTimeout(()=>setLoadTimeout(true),15000);
    return()=>clearTimeout(t);
  },[QB]);

  // Empty QB state
  if(!Object.keys(QB).length){
    return (
      <div style={{minHeight:"100dvh",background:T.bg,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:16,padding:20}}>
        <Logo size={26} onDark={dark}/>
        {loadTimeout?(
          <>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:T.muted,textAlign:"center"}}>Taking longer than usual.</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:`${T.muted}88`,textAlign:"center"}}>This can happen on slow connections.<br/>Check your data and try again.</div>
            <button onClick={()=>{setLoadTimeout(false);onRetryLoad&&onRetryLoad();}}
              style={{marginTop:4,padding:"12px 28px",border:`1px solid ${T.gold}`,borderRadius:24,background:"transparent",
                color:T.gold,fontFamily:"'DM Mono',monospace",fontSize:10,cursor:"pointer",letterSpacing:"0.08em"}}>
              Retry →
            </button>
            <button onClick={onBack} style={{background:"none",border:"none",color:T.muted,cursor:"pointer",fontFamily:"'DM Mono',monospace",fontSize:9}}>← Back</button>
          </>
        ):(
          <>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:T.muted,textAlign:"center"}}>Loading your questions…</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:`${T.muted}88`,textAlign:"center"}}>First load may take a moment.<br/>Questions will be cached for instant access next time.</div>
            <div style={{display:"flex",gap:6}}>{[0,1,2].map(i=><div key={i} style={{width:6,height:6,borderRadius:"50%",background:T.gold,animation:`blink 1.2s ${i*0.2}s ease-in-out infinite`}}/>)}</div>
            <button onClick={onBack} style={{marginTop:8,background:"none",border:"none",color:T.muted,cursor:"pointer",fontFamily:"'DM Mono',monospace",fontSize:9}}>← Back</button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="screen-enter" style={{minHeight:"100dvh",background:T.bg,color:T.text,paddingBottom:40}}>
      <div style={{background:T.navBg,padding:"20px 22px 16px",borderBottom:`1px solid ${T.navBorder}`}}>
        <div style={{maxWidth:1000,margin:"0 auto",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div style={{display:"flex",alignItems:"center",gap:10}}>
            <button className="btn-press" onClick={onBack} style={{background:"none",border:"none",color:"rgba(247,243,236,0.5)",cursor:"pointer",fontFamily:"'DM Mono',monospace",fontSize:10,padding:0,display:"flex",alignItems:"center",gap:4}}><ChevronLeft size={14}/> Back</button>
            <div style={{width:1,height:14,background:"rgba(255,255,255,0.1)"}}/>
            <Logo size={17} onDark={true}/>
          </div>
          <ThemeBtn dark={dark} setDark={setDark} T={T}/>
        </div>
        <div style={{marginTop:14}}>
          <div style={{fontFamily:"'Playfair Display',serif",fontSize:20,fontWeight:700,color:"#F7F3EC"}}>Take a Mock Exam</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"rgba(247,243,236,0.35)",letterSpacing:"0.08em",marginTop:3}}>4,413 real JUPEB questions · 2026 CBT format</div>
        </div>
      </div>
      <div style={{padding:"18px",maxWidth:1000,margin:"0 auto",width:"100%"}}>
        {/* Subject */}
        <div className="fi1" style={{marginBottom:20}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.12em",marginBottom:10}}>SUBJECT</div>
          <div className="setup-subjects-grid" style={{display:"flex",flexDirection:"column",gap:7}}>
          <div className="btn-press" onClick={()=>{setSubject("mixed");setYear("all");}} style={{padding:"13px 15px",background:subject==="mixed"?"rgba(184,151,62,0.15)":T.surface,border:`1px solid ${subject==="mixed"?T.gold:T.border}`,borderRadius:9,cursor:"pointer",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <div style={{display:"flex",alignItems:"center",gap:10}}>
              <Shuffle size={16} color={subject==="mixed"?T.gold:T.muted} strokeWidth={1.8}/>
              <div>
                <div style={{fontSize:14,color:T.text,fontWeight:subject==="mixed"?600:400}}>All Subjects Practice</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:T.muted,marginTop:2}}>Warm-up only · Won't affect grade estimate</div>
              </div>
            </div>
            {subject==="mixed"&&<span style={{color:T.gold}}>✓</span>}
          </div>
          {userSubjects.map(sub=>{
            const meta=SUBJECT_META[sub]||{icon:"BKS",color:"#B8973E"};
            const cnt=getAllQuestionsForSubject(QB,sub).length;
            const hasDiagramNote=["Physics","Biology","Chemistry","Geography","Agricultural Science"].includes(sub);
            return (
              <div key={sub} className="btn-press" onClick={()=>pickSubject(sub)} style={{padding:"13px 15px",background:subject===sub?`${meta.color}15`:T.surface,border:`1px solid ${subject===sub?meta.color:T.border}`,borderRadius:9,cursor:"pointer",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                <div style={{display:"flex",alignItems:"center",gap:10}}>
                  <SubjectBadge code={meta.icon} color={meta.color} size={18}/>
                  <div>
                    <div style={{fontSize:14,color:T.text,fontWeight:subject===sub?600:400}}>{sub}</div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:T.muted,marginTop:2}}>{cnt} questions available{hasDiagramNote?" · diagram questions coming soon":""}</div>
                  </div>
                </div>
                {subject===sub&&<span style={{color:meta.color}}>✓</span>}
              </div>
            );
          })}
          </div>
        </div>

        {/* COURSE UNIT — shown only when a specific subject is selected */}
        {subject!=="mixed"&&subjectCourses.length>0&&(
          <div className="fi2" style={{marginBottom:20}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.12em",marginBottom:10}}>COURSE UNIT</div>
            {/* All units option */}
            <div className="btn-press" onClick={()=>setCourseUnit(null)} style={{padding:"10px 14px",background:courseUnit===null?"rgba(184,151,62,0.1)":T.surface,border:`1px solid ${courseUnit===null?T.gold:T.border}`,borderRadius:8,cursor:"pointer",marginBottom:6,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <div>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:courseUnit===null?T.gold:T.text,fontWeight:courseUnit===null?700:400}}>All Units</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:T.muted,marginLeft:10}}>Mix all 4 course units</span>
              </div>
              {courseUnit===null&&<span style={{color:T.gold,fontSize:12}}>✓</span>}
            </div>
            {subjectCourses.map(c=>{
              const cnt=getQuestionsForCourse(QB,subject,c.code).length;
              const active=courseUnit===c.code;
              return (
                <div key={c.code} className="btn-press" onClick={()=>{setCourseUnit(c.code);setYear("all");}} style={{padding:"10px 14px",background:active?`${SUBJECT_META[subject]?.color||T.gold}12`:T.surface,border:`1px solid ${active?SUBJECT_META[subject]?.color||T.gold:T.border}`,borderRadius:8,cursor:"pointer",marginBottom:6}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
                    <div style={{flex:1}}>
                      <div style={{display:"flex",alignItems:"center",gap:7,marginBottom:2}}>
                        <span style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:active?SUBJECT_META[subject]?.color||T.gold:T.gold,fontWeight:700}}>{c.code}</span>
                        <span style={{fontSize:12,color:T.text,fontWeight:active?600:400}}>{c.name}</span>
                      </div>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:T.muted}}>{c.desc}</div>
                    </div>
                    <div style={{display:"flex",alignItems:"center",gap:8,marginLeft:8,flexShrink:0}}>
                      <span style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:T.muted}}>{cnt}q</span>
                      {active&&<span style={{color:SUBJECT_META[subject]?.color||T.gold,fontSize:12}}>✓</span>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* YEAR — only shown when All Units selected (course units span all years) */}
        {subject!=="mixed"&&!courseUnit&&(
          <div className="fi3" style={{marginBottom:20}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.12em",marginBottom:10}}>YEAR</div>
            <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
              {availYears.map(y=>(
                <div key={y} className="btn-press" onClick={()=>setYear(y)} style={{padding:"10px 18px",background:y===year?T.gold:T.surface,border:`1px solid ${y===year?T.gold:T.border}`,borderRadius:8,cursor:"pointer",fontFamily:"'DM Mono',monospace",fontSize:11,color:y===year?T.bg:T.text,fontWeight:y===year?700:400}}>
                  {y==="all"?"All Years":y}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="fi4" style={{marginBottom:24}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.12em",marginBottom:10}}>EXAM MODE</div>
          {modes.map(m=>(
            <div key={m.key} className="btn-press" onClick={()=>setMode(m.key)} style={{padding:"13px 15px",background:mode===m.key?"rgba(184,151,62,0.1)":T.surface,border:`1px solid ${mode===m.key?T.gold:T.border}`,borderRadius:9,cursor:"pointer",marginBottom:8}}>
              <div style={{display:"flex",justifyContent:"space-between"}}>
                <div>
                  <div style={{fontSize:14,color:T.text,fontWeight:mode===m.key?600:400}}>{m.label}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.gold,marginTop:3}}>{m.sub}</div>
                </div>
                {mode===m.key&&<span style={{color:T.gold}}>✓</span>}
              </div>
              <div style={{fontSize:12,color:T.muted,marginTop:6}}>{m.desc}</div>
            </div>
          ))}
        </div>

        {/* Theory Questions — premium-only launch. Founders still get in via
            isFounder (dev/testing convenience), everyone else needs isPremium.
            Free users get a live, clickable card that opens the upgrade flow
            instead of a dead "COMING SOON" button. */}
        {!isJambTrack&&((user?.isPremium||isFounder(user))?(
          <button className="btn-press" onClick={onTheory}
            style={{width:"100%",marginBottom:24,padding:"13px 15px",background:T.surface,border:`1px solid ${T.gold}50`,borderRadius:9,cursor:"pointer",textAlign:"left"}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <div>
                <div style={{fontSize:14,color:T.text,fontWeight:500,display:"flex",alignItems:"center",gap:8}}>
                  <BookOpen size={15} color={T.gold}/>Theory Questions
                </div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,marginTop:3}}>Essay · Short Answer · Structured · AI Grading</div>
              </div>
              <ChevronRight size={16} color={T.gold}/>
            </div>
          </button>
        ):(
          <button className="btn-press" onClick={()=>onUpgrade&&onUpgrade("theory_locked")}
            style={{width:"100%",marginBottom:24,padding:"13px 15px",background:T.surface,border:`1px solid ${T.border}`,borderRadius:9,cursor:"pointer",textAlign:"left"}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <div>
                <div style={{fontSize:14,color:T.text,fontWeight:500,display:"flex",alignItems:"center",gap:8}}>
                  <BookOpen size={15} color={T.muted}/>Theory Questions
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:8,fontWeight:700,letterSpacing:"0.08em",padding:"2px 7px",borderRadius:20,background:`${T.gold}18`,color:T.gold}}>PREMIUM</span>
                </div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,marginTop:3}}>Essay · Short Answer · Structured · AI Grading</div>
              </div>
              <ChevronRight size={16} color={T.gold}/>
            </div>
          </button>
        ))}

        {qCount===0?(
          <div style={{background:`${T.danger}08`,border:`1px solid ${T.danger}25`,borderRadius:10,padding:"16px 18px",textAlign:"center"}}>
            <AlertCircle size={20} color={T.danger} style={{margin:"0 auto 8px"}}/>
            <div style={{fontSize:13,color:T.text,fontWeight:500,marginBottom:4}}>No questions for this selection.</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted}}>Try "All Years" or a different subject.</div>
          </div>
        ):(
          <BtnPrimary onClick={()=>{const qs=getPool();if(!qs.length)return;const tl=modes.find(m2=>m2.key===mode)?.time||60;track("exam_started",{uid:user.uid,subject,year,mode,questionCount:qs.length});onStart({questions:qs,subject,year,mode,timeLimit:tl,startTime:Date.now()});}} T={T}>
            Begin CBT Simulation — {qCount} Questions
          </BtnPrimary>
        )}
      </div>
    </div>
  );
}

// ─── SCIENTIFIC CALCULATOR ────────────────────────────────────────────────────
function ScientificCalc({T,onClose}){
  const[display,setDisplay]=useState("0");
  const[expr,setExpr]=useState("");
  const[justEvaled,setJustEvaled]=useState(false);
  const[deg,setDeg]=useState(true);
  const[minimized,setMinimized]=useState(false);
  const[dragY,setDragY]=useState(0);
  const dragRef=useRef(null);
  const startY=useRef(0);
  const startDragY=useRef(0);

  const toRad=v=>deg?v*(Math.PI/180):v;

  // Touch drag handler — drag up to reposition, swipe down past 75px to close naturally
  const onTouchStart=e=>{
    startY.current=e.touches[0].clientY;
    startDragY.current=dragY;
  };
  const onTouchMove=e=>{
    const delta=e.touches[0].clientY-startY.current;
    const newY=Math.min(180,Math.max(-320,startDragY.current+delta));
    setDragY(newY);
  };
  const onTouchEnd=()=>{
    if(dragY>75){onClose&&onClose();return;}
    if(dragY>0)setDragY(0);
  };

  const press=btn=>{
    if(btn==="AC"){setDisplay("0");setExpr("");setJustEvaled(false);return;}
    if(btn==="⌫"){
      if(justEvaled){setDisplay("0");setExpr("");setJustEvaled(false);return;}
      const nd=display.slice(0,-1)||"0";setDisplay(nd);setExpr(e=>e.slice(0,-1));return;
    }
    if(btn==="="){
      try{
        let ev=expr
          .replace(/×/g,"*").replace(/÷/g,"/")
          .replace(/π/g,String(Math.PI)).replace(/e(?![0-9])/g,String(Math.E))
          .replace(/(\d+)\(/g,"$1*(");
        const extra=(expr.match(/sin\(|cos\(|tan\(|log\(|ln\(|√\(/g)||[]).length;
        ev+=")".repeat(extra);
        const evalSafeMath=(str)=>{
          const tokens=[];
          let i=0;
          while(i<str.length){
            const c=str[i];
            if(/\s/.test(c)){i++;continue;}
            if(/[0-9.]/.test(c)){
              let num="";
              while(i<str.length&&/[0-9.eE+-]/.test(str[i])){
                if((str[i]==="+"||str[i]==="-")&&!/[eE]/.test(str[i-1]||""))break;
                num+=str[i++];
              }
              tokens.push({type:"num",val:parseFloat(num)});
              continue;
            }
            if(/[a-zA-Z√]/.test(c)){
              let fn="";
              while(i<str.length&&/[a-zA-Z0-9√]/.test(str[i]))fn+=str[i++];
              tokens.push({type:"fn",val:fn});
              continue;
            }
            if("+-*/^()".includes(c)){tokens.push({type:"op",val:c});i++;continue;}
            throw new Error("Invalid token");
          }
          let pos=0;
          const peek=()=>tokens[pos];
          const consume=()=>tokens[pos++];
          const parseExpr=()=>{
            let left=parseTerm();
            while(peek()&&(peek().val==="+"||peek().val==="-")){
              const op=consume().val;
              const right=parseTerm();
              left=op==="+"?left+right:left-right;
            }
            return left;
          };
          const parseTerm=()=>{
            let left=parsePower();
            while(peek()&&(peek().val==="*"||peek().val==="/")){
              const op=consume().val;
              const right=parsePower();
              left=op==="*"?left*right:left/right;
            }
            return left;
          };
          const parsePower=()=>{
            let base=parseUnary();
            if(peek()&&peek().val==="^"){consume();base=Math.pow(base,parsePower());}
            return base;
          };
          const parseUnary=()=>{
            if(peek()&&peek().val==="-"){consume();return -parseUnary();}
            if(peek()&&peek().val==="+"){consume();return parseUnary();}
            return parsePrimary();
          };
          const parsePrimary=()=>{
            const t=consume();
            if(!t)throw new Error("Unexpected EOF");
            if(t.type==="num")return t.val;
            if(t.type==="fn"){
              if(peek()?.val==="(")consume();
              const arg=parseExpr();
              if(peek()?.val===")")consume();
              if(t.val==="sin")return Math.sin(toRad(arg));
              if(t.val==="cos")return Math.cos(toRad(arg));
              if(t.val==="tan")return Math.tan(toRad(arg));
              if(t.val==="log")return Math.log10(arg);
              if(t.val==="ln")return Math.log(arg);
              if(t.val==="√"||t.val==="sqrt")return Math.sqrt(arg);
              throw new Error("Unknown fn");
            }
            if(t.val==="("){
              const val=parseExpr();
              if(peek()?.val===")")consume();
              return val;
            }
            throw new Error("Unexpected token");
          };
          const out=parseExpr();
          if(pos<tokens.length)throw new Error("Trailing tokens");
          return out;
        };
        const res=evalSafeMath(ev);
        const fmt=n=>{if(!isFinite(n))return"Error";if(Number.isInteger(n)&&Math.abs(n)<1e15)return String(n);return String(parseFloat(n.toPrecision(10)));};
        const r=fmt(res);setDisplay(r);setExpr(r);setJustEvaled(true);
      }catch{setDisplay("Error");setExpr("");setJustEvaled(true);}
      return;
    }
    if(btn==="±"){const n=parseFloat(display);if(!isNaN(n)){const neg=String(-n);setDisplay(neg);setExpr(e=>e.endsWith(display)?e.slice(0,-display.length)+neg:neg);}return;}
    if(btn==="%"){const n=parseFloat(display);if(!isNaN(n)){const p=String(n/100);setDisplay(p);setExpr(p);}return;}
    if(justEvaled&&!["÷","×","-","+","^"].includes(btn)){setDisplay(btn);setExpr(btn);setJustEvaled(false);return;}
    setJustEvaled(false);
    const sym={"sin(":"sin(","cos(":"cos(","tan(":"tan(","log(":"log(","ln(":"ln(","√(":"√(","π":"π","e":"e","x²":"^2"}[btn]??btn;
    setDisplay(["÷","×","-","+","^","("].includes(sym)?sym:display==="0"&&/\d/.test(sym)?sym:display+sym);
    setExpr(e=>e+sym);
  };

  const Btn=({label,span=1,color,bg,accent})=>(
    <button type="button" onClick={()=>press(label)} style={{
      gridColumn:`span ${span}`,padding:"12px 0",minHeight:46,
      border:accent?"1.5px solid #F2D794":"1.5px solid #E4E8E3",
      borderRadius:12,cursor:"pointer",
      background:bg||(accent?"#FFFDF6":"#FFFFFF"),
      color:color||"#0B4644",
      fontFamily:"'Onest',sans-serif",
      fontSize:label.length>3?12:16,fontWeight:800,
    }}>{label}</button>
  );

  return(
    /* No full-screen backdrop — floats over the question */
    <div ref={dragRef} style={{
      position:"fixed",bottom:68,left:0,right:0,zIndex:700,
      transform:`translateY(${dragY}px)`,
      transition:"transform 0.05s",
      touchAction:"none",
      padding:"0 12px",
    }}>
      <div style={{
        maxWidth:420,margin:"0 auto",
        background:"#FFFCF3",
        borderRadius:22,
        boxShadow:"0 16px 44px rgba(11,70,68,0.28)",
        border:"2px solid #0B4644",
      }}>
        {/* Drag handle — drag up to move, swipe down to dismiss */}
        <div
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          style={{display:"flex",justifyContent:"center",alignItems:"center",padding:"10px 0 6px",cursor:"grab",touchAction:"none"}}>
          <div style={{width:40,height:4,borderRadius:2,background:"#D5DDD8"}}/>
        </div>

        {/* Topbar */}
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"0 14px 8px"}}>
          <div style={{display:"inline-flex",alignItems:"center",gap:6,fontFamily:"'Onest',sans-serif",fontSize:11.5,fontWeight:800,color:"#16684A",letterSpacing:"0.06em"}}>
            <Calculator size={15} color="#16684A"/>
            <span>SCIENTIFIC CALCULATOR</span>
          </div>
          <div style={{display:"flex",gap:6,alignItems:"center"}}>
            <button type="button" onClick={()=>setDeg(d=>!d)} style={{fontFamily:"'Onest',sans-serif",fontSize:11,fontWeight:800,padding:"4px 10px",border:"1px solid #E4E8E3",borderRadius:999,background:deg?"#FDF3D7":"#FFFFFF",color:"#0B4644",cursor:"pointer"}}>{deg?"DEG":"RAD"}</button>
            <button type="button" onClick={()=>setMinimized(m=>!m)} style={{background:"#FFFFFF",border:"1px solid #E4E8E3",borderRadius:999,color:"#56645E",cursor:"pointer",fontSize:11,fontWeight:700,padding:"4px 10px",fontFamily:"'Onest',sans-serif"}}>
              {minimized?"Expand":"Minimise"}
            </button>
            <button type="button" onClick={onClose} style={{width:30,height:30,borderRadius:"50%",background:"#FFFFFF",border:"1px solid #E4E8E3",color:"#0B4644",cursor:"pointer",fontSize:14,fontWeight:800,lineHeight:1}}>✕</button>
          </div>
        </div>

        {/* Display — always visible even when minimized */}
        <div style={{margin:"0 12px 10px",padding:"10px 14px",background:"#0B4644",borderRadius:14,textAlign:"right"}}>
          <div style={{fontFamily:"'Onest',sans-serif",fontSize:11.5,color:"rgba(255,252,243,0.65)",minHeight:15,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{expr||" "}</div>
          <div style={{fontFamily:"'Onest',sans-serif",fontSize:28,fontWeight:800,color:"#FFFFFF",lineHeight:1.1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{display}</div>
        </div>

        {/* Keys — hidden when minimized */}
        {!minimized&&(
          <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:6,padding:"0 12px 14px"}}>
            <Btn label="sin(" accent/><Btn label="cos(" accent/><Btn label="tan(" accent/><Btn label="π" accent/>
            <Btn label="log(" accent/><Btn label="ln(" accent/><Btn label="√(" accent/><Btn label="^" accent/>
            <Btn label="x²" accent/><Btn label="e" accent/><Btn label="(" accent/><Btn label=")" accent/>
            <Btn label="AC" bg="#FDECEC" color="#C93B2B"/><Btn label="±" bg="#E8EFEA"/><Btn label="%" bg="#E8EFEA"/><Btn label="÷" bg="#FDF3D7"/>
            <Btn label="7"/><Btn label="8"/><Btn label="9"/><Btn label="×" bg="#FDF3D7"/>
            <Btn label="4"/><Btn label="5"/><Btn label="6"/><Btn label="-" bg="#FDF3D7"/>
            <Btn label="1"/><Btn label="2"/><Btn label="3"/><Btn label="+" bg="#FDF3D7"/>
            <Btn label="⌫"/><Btn label="0"/><Btn label="."/>
            <Btn label="=" bg="#0B4644" color="#FFFFFF"/>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── BASIC EXAM-HALL CALCULATOR (For Mock Exams — Matches Real JAMB/JUPEB Hall Rules) ─
function BasicCalc({T,onClose}){
  const[display,setDisplay]=useState("0");
  const[prevVal,setPrevVal]=useState(null);
  const[op,setOp]=useState(null);
  const[waitingForNext,setWaitingForNext]=useState(false);

  const pressDigit=d=>{
    if(waitingForNext){
      setDisplay(d==="."?"0.":String(d));
      setWaitingForNext(false);
      return;
    }
    if(d==="."&&display.includes("."))return;
    setDisplay(display==="0"&&d!=="."?String(d):display+String(d));
  };

  const compute=(a,b,operator)=>{
    if(operator==="+")return a+b;
    if(operator==="-")return a-b;
    if(operator==="×")return a*b;
    if(operator==="÷")return b===0?NaN:a/b;
    return b;
  };

  const fmt=n=>{
    if(!isFinite(n))return"Error";
    return String(parseFloat(Number(n).toPrecision(10)));
  };

  const pressOp=nextOp=>{
    const current=parseFloat(display);
    if(prevVal===null){
      setPrevVal(current);
    }else if(op&&!waitingForNext){
      const result=compute(prevVal,current,op);
      setPrevVal(result);
      setDisplay(fmt(result));
    }
    setWaitingForNext(true);
    setOp(nextOp);
  };

  const pressEquals=()=>{
    if(op===null||prevVal===null)return;
    const current=parseFloat(display);
    const result=compute(prevVal,current,op);
    setDisplay(fmt(result));
    setPrevVal(null);
    setOp(null);
    setWaitingForNext(true);
  };

  const pressSpecial=key=>{
    if(key==="C"){
      setDisplay("0");setPrevVal(null);setOp(null);setWaitingForNext(false);return;
    }
    if(key==="±"){
      const n=parseFloat(display);
      if(!isNaN(n))setDisplay(fmt(-n));
      return;
    }
    if(key==="%"){
      const n=parseFloat(display);
      if(!isNaN(n))setDisplay(fmt(n/100));
      return;
    }
    if(key==="√"){
      const n=parseFloat(display);
      setDisplay(n<0?"Error":fmt(Math.sqrt(n)));
      setWaitingForNext(true);
    }
  };

  const Key=({label,onClick,bg="#FFFFFF",color="#0B4644",border="#E4E8E3"})=>(
    <button
      type="button"
      onClick={onClick}
      style={{
        height:48,
        borderRadius:12,
        border:`1.5px solid ${border}`,
        background:bg,
        color,
        fontFamily:"'Onest',sans-serif",
        fontSize:17,
        fontWeight:800,
        cursor:"pointer",
      }}
    >
      {label}
    </button>
  );

  return(
    <div style={{position:"fixed",bottom:68,left:0,right:0,zIndex:700,padding:"0 12px"}}>
      <div style={{
        maxWidth:360,
        margin:"0 auto",
        background:"#FFFCF3",
        borderRadius:22,
        border:"2px solid #0B4644",
        boxShadow:"0 16px 40px rgba(11,70,68,0.28)",
        padding:"14px",
      }}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:10}}>
          <div>
            <div style={{display:"inline-flex",alignItems:"center",gap:5,fontSize:11,fontWeight:800,color:"#16684A",letterSpacing:"0.06em"}}>
              <Calculator size={14} color="#16684A"/>
              <span>BASIC CALCULATOR</span>
            </div>
            <div style={{fontSize:10.5,color:"#56645E"}}>Standard exam-hall mode</div>
          </div>
          <button type="button" onClick={onClose} style={{width:30,height:30,borderRadius:"50%",background:"#FFFFFF",border:"1px solid #E4E8E3",color:"#0B4644",fontWeight:800,cursor:"pointer"}}>✕</button>
        </div>

        <div style={{background:"#0B4644",color:"#FFFFFF",borderRadius:14,padding:"10px 14px",textAlign:"right",marginBottom:10}}>
          <div style={{fontSize:11,color:"rgba(255,252,243,0.65)",minHeight:15}}>{prevVal!==null&&op?`${prevVal} ${op}`:" "}</div>
          <div style={{fontSize:28,fontWeight:800,lineHeight:1.1,overflow:"hidden",textOverflow:"ellipsis"}}>{display}</div>
        </div>

        <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:7}}>
          <Key label="C" onClick={()=>pressSpecial("C")} bg="#FDECEC" color="#C93B2B" border="#F3B7B2"/>
          <Key label="√" onClick={()=>pressSpecial("√")} bg="#E8EFEA"/>
          <Key label="%" onClick={()=>pressSpecial("%")} bg="#E8EFEA"/>
          <Key label="÷" onClick={()=>pressOp("÷")} bg="#FDF3D7" border="#F2D794"/>

          <Key label="7" onClick={()=>pressDigit("7")}/>
          <Key label="8" onClick={()=>pressDigit("8")}/>
          <Key label="9" onClick={()=>pressDigit("9")}/>
          <Key label="×" onClick={()=>pressOp("×")} bg="#FDF3D7" border="#F2D794"/>

          <Key label="4" onClick={()=>pressDigit("4")}/>
          <Key label="5" onClick={()=>pressDigit("5")}/>
          <Key label="6" onClick={()=>pressDigit("6")}/>
          <Key label="-" onClick={()=>pressOp("-")} bg="#FDF3D7" border="#F2D794"/>

          <Key label="1" onClick={()=>pressDigit("1")}/>
          <Key label="2" onClick={()=>pressDigit("2")}/>
          <Key label="3" onClick={()=>pressDigit("3")}/>
          <Key label="+" onClick={()=>pressOp("+")} bg="#FDF3D7" border="#F2D794"/>

          <Key label="±" onClick={()=>pressSpecial("±")} bg="#E8EFEA"/>
          <Key label="0" onClick={()=>pressDigit("0")}/>
          <Key label="." onClick={()=>pressDigit(".")}/>
          <Key label="=" onClick={pressEquals} bg="#0B4644" color="#FFFFFF" border="#0B4644"/>
        </div>
      </div>
    </div>
  );
}

// ─── EXAM SCREEN ──────────────────────────────────────────────────────────────
function ExamScreen({config,user,onEnd,onQuit,onLimitHit,dark,setDark,T,navOffset=0,initialCurrent=0,initialAnswers={}}) {
  const {questions,subject,year,mode,timeLimit,startTime}=config;
  const [current,setCurrent]=useState(initialCurrent);
  const [answers,setAnswers]=useState(initialAnswers);
  const [timeLeft,setTimeLeft]=useState(()=>Math.max(0,timeLimit*60-Math.floor((Date.now()-startTime)/1000)));
  const [showNav,setShowNav]=useState(false);
  const [showQuit,setShowQuit]=useState(false);
  const [showReport,setShowReport]=useState(false);
  const [showCalc,setShowCalc]=useState(false);
  const [lastAnswer,setLastAnswer]=useState(null);
  const timerRef=useRef(null);
  const answersRef=useRef(answers);
  const totalQ=questions.length;

  // Keep answersRef current so the auto-submit timer always reads latest answers
  useEffect(()=>{answersRef.current=answers;},[answers]);

  // Save enough to fully reconstruct this session if the app gets closed mid-way —
  // question ids (not the full objects) plus current position and answers so far.
  useEffect(()=>{
    if(!questions.length)return;
    saveResumeSnapshot({
      uid:user?.uid||null,
      subject,year,mode,timeLimit,startTime,
      questionIds:questions.map(q=>q.id),
      current,answers,
      savedAt:Date.now(),
    });
  },[current,answers]); // eslint-disable-line react-hooks/exhaustive-deps

  // B.4 — Cognitive Signals: objective, observed-only. No interpretation yet.
  const currentRef=useRef(current);
  useEffect(()=>{currentRef.current=current;},[current]);
  const questionFirstSeenRef=useRef({});      // index -> timestamp of first-ever view
  const questionEnterTimeRef=useRef({});      // index -> timestamp entered on the current visit
  const questionTotalTimeRef=useRef({});      // index -> accumulated seconds across all visits
  const questionFirstAnswerTimeRef=useRef({});// index -> seconds from first-seen to first answer
  const questionAnswerChangesRef=useRef({});  // index -> count of changes after the first answer
  const questionVisitCountRef=useRef({});     // index -> number of times this question was viewed

  // Track entry/exit per question so total time and revisits are accurate regardless of nav direction
  useEffect(()=>{
    const idx=current;
    const now=Date.now();
    questionEnterTimeRef.current[idx]=now;
    questionVisitCountRef.current[idx]=(questionVisitCountRef.current[idx]||0)+1;
    if(questionFirstSeenRef.current[idx]===undefined)questionFirstSeenRef.current[idx]=now;
    return()=>{
      const enter=questionEnterTimeRef.current[idx];
      if(enter){
        const elapsed=(Date.now()-enter)/1000;
        questionTotalTimeRef.current[idx]=(questionTotalTimeRef.current[idx]||0)+elapsed;
      }
    };
  },[current]);

  // Flushes the in-progress visit's time into the accumulator — needed because handleSubmit
  // can fire mid-visit (button click or auto-submit), before the effect cleanup above would run.
  const flushCurrentQuestionTime=()=>{
    const idx=currentRef.current;
    const enter=questionEnterTimeRef.current[idx];
    if(enter){
      const elapsed=(Date.now()-enter)/1000;
      questionTotalTimeRef.current[idx]=(questionTotalTimeRef.current[idx]||0)+elapsed;
      questionEnterTimeRef.current[idx]=null; // prevent double-counting if cleanup also fires
    }
  };

  const fmt=s=>`${String(Math.floor(s/60)).padStart(2,"0")}:${String(s%60).padStart(2,"0")}`;
  const q=questions[current];
  const answeredCount=Object.keys(answers).length;
  const isWarning=timeLeft<300&&timeLeft>=60,isUrgent=timeLeft<60;
  const timerColor=isUrgent?T.danger:isWarning?T.warn:T.gold;
  const timerClass=isUrgent?"timer-urgent":isWarning?"timer-fast":"timer-pulse";

  // Keep a ref to user.uid so handleSubmit never needs user in its deps (prevents timer jitter)
  const userUidRef=useRef(user?.uid);
  useEffect(()=>{userUidRef.current=user?.uid;},[user?.uid]);

  // handleSubmit reads from ref so it's safe to call from stale closures (e.g. timer)
  const handleSubmit=useCallback(()=>{
    clearInterval(timerRef.current);
    clearResumeSnapshot();
    flushCurrentQuestionTime();
    const submitTimestamp=new Date().toISOString();
    const latestAnswers=answersRef.current;
    const duration=Math.round((Date.now()-startTime)/1000);
    let correct=0;const wrongTopics=[];
    const qResults=questions.map((q,i)=>{
      const ua=latestAnswers[i];const ok=answersMatch(ua,q.correctAnswer);
      if(ok)correct++;else if(q.topic&&q.topic!=="Uncategorized")wrongTopics.push(q.topic);
      const opts=q.options&&typeof q.options==="object"?q.options:{};
      const userAnswerText=ua?(opts[ua]??opts[normAnswerKey(ua)]??null):null;
      const correctAnswerText=opts[q.correctAnswer]??opts[normAnswerKey(q.correctAnswer)]??null;
      const totalTime=questionTotalTimeRef.current[i]?Math.round(questionTotalTimeRef.current[i]*10)/10:0;
      return{questionId:q.id,question:q.question,topic:q.topic,correct:ok,userAnswer:ua||null,userAnswerText,correctAnswer:q.correctAnswer,correctAnswerText,explanation:q.explanation||"",
        // B.4 — Cognitive Signals (observed only, no interpretation)
        firstAnswerTime:questionFirstAnswerTimeRef.current[i]??null,
        totalTime,timeSpent:totalTime, // timeSpent kept for existing analytics reads (avgTimeWrong/avgTimeRight etc.)
        answerChanges:questionAnswerChangesRef.current[i]||0,
        skipped:!ua,
        revisited:(questionVisitCountRef.current[i]||0)>1,
      };
    });
    const total=questions.length,pct=Math.round((correct/total)*100);
    track("exam_completed",{uid:userUidRef.current,subject,pct,grade:grade(pct),duration});
    trackLearningOutcome("practice_completed",{uid:userUidRef.current,subject,mode,pct,total,duration});
    onEnd({subject:subject==="mixed"?"Mixed":subject,year:year==="all"?"All Years":year,mode,correct,total,pct,grade:grade(pct),wrongTopics:[...new Set(wrongTopics)],questionResults:qResults,duration,date:new Date().toISOString(),submitTimestamp});
  },[questions,subject,year,mode,startTime,onEnd]);

  useEffect(()=>{
    timerRef.current=setInterval(()=>setTimeLeft(t=>{if(t<=1){clearInterval(timerRef.current);handleSubmit();return 0;}return t-1;}),1000);
    return()=>clearInterval(timerRef.current);
  },[handleSubmit]);

  const handleAnswer=opt=>{
    const isNew=answers[current]===undefined;
    // B.4 — Cognitive Signals: record on the same "isNew" check the limit logic already uses
    if(isNew){
      const firstSeen=questionFirstSeenRef.current[current]||Date.now();
      questionFirstAnswerTimeRef.current[current]=Math.round(((Date.now()-firstSeen)/1000)*10)/10;
    }else{
      questionAnswerChangesRef.current[current]=(questionAnswerChangesRef.current[current]||0)+1;
    }
    // Mid-exam limit check — only applies to drill mode (mock exams are free diagnostic, never interrupted)
    if(!user?.isPremium&&isNew&&mode==="drill"){
      const usedSoFar=(user?.questionsToday||0)+Object.keys(answers).length+1;
      if(usedSoFar>FREE_DAILY_LIMIT){
        clearInterval(timerRef.current);
        clearResumeSnapshot();
        flushCurrentQuestionTime();
        const finalAnswers={...answers,[current]:opt};
        const duration=Math.round((Date.now()-startTime)/1000);
        let correct=0;const wrongTopics=[];
        const qResults=Object.entries(finalAnswers)
          .sort((a,b)=>parseInt(a[0])-parseInt(b[0]))
          .map(([idx,ua])=>{
            const i=parseInt(idx);
            const q=questions[i];
            const ok=answersMatch(ua,q.correctAnswer);
            if(ok)correct++;else if(q.topic&&q.topic!=="Uncategorized")wrongTopics.push(q.topic);
            const opts=q.options&&typeof q.options==="object"?q.options:{};
            const userAnswerText=ua?(opts[ua]??opts[normAnswerKey(ua)]??null):null;
            const correctAnswerText=opts[q.correctAnswer]??opts[normAnswerKey(q.correctAnswer)]??null;
            const totalTime=questionTotalTimeRef.current[i]?Math.round(questionTotalTimeRef.current[i]*10)/10:0;
            return{questionId:q.id,question:q.question,topic:q.topic,correct:ok,userAnswer:ua,userAnswerText,correctAnswer:q.correctAnswer,correctAnswerText,explanation:q.explanation||"",
              firstAnswerTime:questionFirstAnswerTimeRef.current[i]??null,totalTime,timeSpent:totalTime,
              answerChanges:questionAnswerChangesRef.current[i]||0,skipped:!ua,revisited:(questionVisitCountRef.current[i]||0)>1};
          });
        const total=qResults.length;
        const pct=Math.round((correct/total)*100);
        onLimitHit&&onLimitHit({
          subject:subject==="mixed"?"Mixed":subject,
          year:year==="all"?"All Years":year,
          mode,correct,total,pct,grade:grade(pct),
          wrongTopics:[...new Set(wrongTopics)],
          questionResults:qResults,
          duration,date:new Date().toISOString(),hitLimit:true,submitTimestamp:new Date().toISOString(),
        });
        return;
      }
    }
    if(typeof navigator!=="undefined"&&navigator.vibrate)navigator.vibrate(12);
    setAnswers(a=>({...a,[current]:opt}));
    setLastAnswer(opt);
    setTimeout(()=>setLastAnswer(null),300);
  };

  const activeTimerColor = isUrgent ? "#C93B2B" : isWarning ? "#D97706" : "#0B4644";

  return (
    <div style={{minHeight:"100dvh",background:"#FFFCF3",color:"#0B4644",display:"flex",flexDirection:"column",fontFamily:"'Onest',sans-serif"}}>
      {showQuit&&<ConfirmQuit onConfirm={()=>{clearInterval(timerRef.current);clearResumeSnapshot();track("exam_abandoned",{uid:user?.uid});onQuit();}} onCancel={()=>setShowQuit(false)} answered={answeredCount} total={totalQ}/>}
      {showReport&&<ReportModal question={q} user={user} onClose={()=>setShowReport(false)} onSubmit={data=>track("question_reported",{uid:user?.uid,...data})}/>}
      <AnimatePresence>
        {showCalc && (config?.mode === "full" || config?.calculatorMode === "basic"
          ? <BasicCalc T={T} onClose={()=>setShowCalc(false)}/>
          : <ScientificCalc T={T} onClose={()=>setShowCalc(false)}/>
        )}
      </AnimatePresence>

      {/* Crisp CrediQ Top Sticky Bar */}
      <div style={{background:"#FFFFFF",padding:"13px 18px",borderBottom:"1px solid #E4E8E3",display:"flex",justifyContent:"space-between",alignItems:"center",position:"sticky",top:0,zIndex:10}}>
        <button className="btn-press" onClick={()=>setShowQuit(true)} style={{background:"#F4F6F3",border:"1px solid #E4E8E3",borderRadius:999,color:"#0B4644",cursor:"pointer",padding:"6px 12px 6px 8px",display:"inline-flex",alignItems:"center",gap:4,fontFamily:"'Onest',sans-serif",fontSize:13,fontWeight:700}}>
          <ChevronLeft size={16} strokeWidth={2.5}/><span>Exit</span>
        </button>

        <div style={{textAlign:"center"}}>
          <div style={{fontSize:11,fontWeight:800,color:"#16684A",letterSpacing:"0.06em",textTransform:"uppercase"}}>
            {subject==="mixed"?"Exam Mock":subject==="drill"?"Focused Drill":subject}
          </div>
          <div style={{fontSize:14,fontWeight:800,color:"#0B4644"}}>
            Question {current+1} <span style={{color:"#56645E",fontWeight:600}}>of {totalQ}</span>
          </div>
        </div>

        <div style={{display:"flex",alignItems:"center",gap:8}}>
          <button className="btn-press" onClick={()=>setShowCalc(true)} title="Calculator" aria-label="Calculator" style={{width:36,height:36,borderRadius:11,background:"#F4F6F3",border:"1px solid #E4E8E3",color:"#0B4644",cursor:"pointer",display:"inline-flex",alignItems:"center",justifyContent:"center"}}>
            <Calculator size={17} strokeWidth={2}/>
          </button>
          <button className="btn-press" onClick={()=>setShowReport(true)} title="Flag question" aria-label="Flag question" style={{width:36,height:36,borderRadius:11,background:"#F4F6F3",border:"1px solid #E4E8E3",color:"#56645E",cursor:"pointer",display:"inline-flex",alignItems:"center",justifyContent:"center"}}>
            <Flag size={15} strokeWidth={2}/>
          </button>
          <div className={timerClass} style={{display:"inline-flex",alignItems:"center",gap:5,background:isUrgent?"#FDECEC":isWarning?"#FDF3D7":"#E8EFEA",border:`1px solid ${isUrgent?"#F3B7B2":isWarning?"#F2D794":"#D5E0D7"}`,borderRadius:999,padding:"6px 11px",fontSize:14,fontWeight:800,color:activeTimerColor,fontVariantNumeric:"tabular-nums"}}>
            <BrandClockIcon size={15} color={activeTimerColor}/>
            <span>{fmt(timeLeft)}</span>
          </div>
        </div>
      </div>

      {isWarning&&!isUrgent&&(
        <div style={{background:"#FDF3D7",borderBottom:"1px solid #F2D794",padding:"8px 18px",textAlign:"center"}}>
          <span style={{fontSize:12.5,fontWeight:800,color:"#B45309"}}>5 minutes remaining — review your unanswered questions</span>
        </div>
      )}
      {isUrgent&&(
        <div style={{background:"#FDECEC",borderBottom:"1px solid #F3B7B2",padding:"8px 18px",textAlign:"center"}}>
          <span style={{fontSize:12.5,fontWeight:800,color:"#C93B2B"}}>Under 1 minute remaining — submit when ready</span>
        </div>
      )}

      <div className="exam-prog-track"><div className="exam-prog-fill" style={{width:`${Math.round((answeredCount/totalQ)*100)}%`}}/></div>

      {showNav&&(
        <div style={{background:"#FFFFFF",padding:"14px 18px",borderBottom:"1px solid #E4E8E3",boxShadow:"0 8px 24px rgba(11,70,68,0.08)"}}>
          <div style={{maxWidth:760,margin:"0 auto"}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
              <span style={{fontSize:12,fontWeight:800,color:"#56645E",letterSpacing:"0.05em"}}>QUESTION MAP ({answeredCount} OF {totalQ} ANSWERED)</span>
              <button onClick={()=>setShowNav(false)} style={{background:"none",border:"none",color:"#56645E",cursor:"pointer",padding:4}}><X size={16}/></button>
            </div>
            <div style={{display:"flex",flexWrap:"wrap",gap:7}}>
              {questions.map((_,i)=>{
                const isCur=i===current;
                const isAns=Boolean(answers[i]);
                return(
                  <button key={i} className="btn-press" onClick={()=>{setCurrent(i);setShowNav(false);}} style={{width:36,height:36,borderRadius:10,border:isCur?"2px solid #0B4644":isAns?"1.5px solid #16684A":"1px solid #E4E8E3",cursor:"pointer",fontFamily:"'Onest',sans-serif",fontSize:13,fontWeight:800,background:isCur?"#FAB008":isAns?"#E6F4EC":"#F4F6F3",color:isCur?"#0B4644":isAns?"#16684A":"#56645E"}}>{i+1}</button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <div className="question-enter" key={current} style={{flex:1,padding:"22px 18px",paddingBottom:124+navOffset}}>
        <div style={{maxWidth:760,margin:"0 auto",width:"100%"}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,marginBottom:14}}>
            {q.topic?(
              <span style={{display:"inline-flex",alignItems:"center",background:"#E8EFEA",border:"1px solid #D5E0D7",borderRadius:999,padding:"5px 12px",fontSize:12,fontWeight:700,color:"#0B4644"}}>
                {subject==="mixed"&&q.subject?`${q.subject} · `:""}{q.topic}
              </span>
            ):<span/>}
            <button className="btn-press" onClick={()=>setShowNav(!showNav)} style={{fontFamily:"'Onest',sans-serif",fontSize:12.5,fontWeight:700,color:"#0B4644",background:"#FFFFFF",border:"1.5px solid #E4E8E3",borderRadius:999,padding:"6px 12px",cursor:"pointer",whiteSpace:"nowrap"}}>
              {answeredCount}/{totalQ} answered {showNav?"▲":"▼"}
            </button>
          </div>

          <div style={{background:"#FFFFFF",border:"1.5px solid #E4E8E3",borderRadius:22,padding:"20px 18px",marginBottom:16,boxShadow:"var(--cq-shadow-card)"}}>
            <div style={{fontSize:17,color:"#0B4644",lineHeight:1.58,fontWeight:600,whiteSpace:"pre-wrap"}}>
              {renderMathText(q.question,T)}
            </div>
          </div>

          <div style={{display:"flex",flexDirection:"column",gap:10}}>
            {Object.entries(q.options).sort(([a],[b])=>a.charCodeAt(0)-b.charCodeAt(0)).map(([k,v])=>{
              const selected=answers[current]===k;
              return (
                <button key={k} onClick={()=>handleAnswer(k)} className={`btn-press${lastAnswer===k&&selected?" answer-bounce":""}`} style={{width:"100%",padding:"15px 16px",border:selected?"2.2px solid #16684A":"1.5px solid #E4E8E3",borderRadius:16,background:selected?"#EEF7F1":"#FFFFFF",cursor:"pointer",textAlign:"left",display:"flex",gap:13,alignItems:"flex-start",transition:"all .15s",boxShadow:selected?"0 6px 18px rgba(22,104,74,0.1)":"none"}}>
                  <span style={{width:28,height:28,borderRadius:"50%",background:selected?"#16684A":"#F4F6F3",border:selected?"none":"1.5px solid #D5DDD8",color:selected?"#FFFFFF":"#0B4644",fontSize:13,fontWeight:800,display:"inline-flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>{k}</span>
                  <span style={{fontSize:15.5,color:"#0B4644",fontWeight:selected?700:500,lineHeight:1.48,paddingTop:2}}>{renderMathText(v,T)}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div style={{position:"fixed",bottom:navOffset,left:0,right:0,background:"#FFFFFF",borderTop:"1px solid #E4E8E3",padding:"12px 18px",zIndex:150}}>
        <div style={{maxWidth:760,margin:"0 auto",width:"100%",display:"flex",gap:10}}>
          <button className="btn-press" onClick={()=>setCurrent(c=>Math.max(0,c-1))} disabled={current===0} style={{flex:1,height:50,border:"1.5px solid #E4E8E3",borderRadius:14,background:"#FFFFFF",color:current===0?"#B8C4BE":"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:14,fontWeight:700,cursor:current===0?"not-allowed":"pointer"}}>← Previous</button>
          {current<totalQ-1
            ?<button className="btn-press" onClick={()=>setCurrent(c=>Math.min(totalQ-1,c+1))} style={{flex:2,height:50,border:"none",borderRadius:14,background:"#0B4644",color:"#FFFFFF",fontFamily:"'Onest',sans-serif",fontSize:15,fontWeight:800,cursor:"pointer"}}>Next Question →</button>
            :<button className="btn-press" onClick={handleSubmit} style={{flex:2,height:50,border:"2px solid #0B4644",borderRadius:14,background:"#FAB008",color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:15,fontWeight:800,cursor:"pointer"}}>
              {answeredCount<totalQ?`Submit (${totalQ-answeredCount} left)`:"Submit Answers →"}
            </button>
          }
        </div>
      </div>
    </div>
  );
}

// ─── DRILL SCREEN ─────────────────────────────────────────────────────────────
// ─── AI TUTOR ─────────────────────────────────────────────────────────────────
const AI_TUTOR_DAILY_CAP=60;
const AI_TUTOR_FREE_DAILY_CAP=3; // free users get this many real tries/day before the paywall
// "Genetics" is the only topic tag that could contain cross/probability-style
// questions (confirmed against the real topic list) — Llama 3.1 8B was tested
// and found unreliable specifically on that question type. Whole topic
// excluded until questions are tagged more granularly.
const AI_TUTOR_EXCLUDED_TOPICS=["Genetics"];
// Bump this any time api/ai-tutor.js's prompt changes meaningfully (new
// requirements, deeper explanations, etc). Every cached explanation/note
// whose stored version doesn't match is treated as stale and silently
// regenerated on next open — no manual cache-wiping needed. Old cached
// docs predating this field entirely (undefined) will also correctly
// miss the check and regenerate.
// Bumped 3 -> 4: Explain mode now also returns 3-5 bundled follow-up
// questions (Learning Engine Architecture v1, Phase 1) in the same
// generation call. This is a real output-shape change, so every existing
// cached explanation needs one regeneration to pick up aiTutorFollowUps —
// exactly the case this version field exists for.
const AI_TUTOR_PROMPT_VERSION=4;
// Separate from AI_TUTOR_PROMPT_VERSION on purpose: Notes and Explain modes
// have independent prompts in ai-tutor.js, so a change to one shouldn't force
// every previously-cached instance of the OTHER to regenerate. Bumped from an
// implicit 3 (shared) to 1 (its own series) when the Notes prompt was
// deepened to full A-level textbook depth with a key-terms section and
// practice problems — that change needs old shallow cached notes to
// regenerate, but explain-mode's cache is untouched by it.
const TOPIC_NOTES_PROMPT_VERSION=1;
const aiTutorTodayKey=()=>new Date().toISOString().slice(0,10);

// Read-only, informational check — NOT the security boundary (that's still
// enforced server-side in ai-tutor.js against this same counter doc). Used
// purely to show "X left today" before the student taps, so the cap is felt
// as something they're about to use up (loss framing) rather than a surprise
// wall after the fact.
async function getAiTutorRemainingToday(user){
  if(!user?.uid||user?.isPremium)return null;
  try{
    return await getAiTutorRemainingFromSupabase(user.uid,false,AI_TUTOR_FREE_DAILY_CAP,AI_TUTOR_DAILY_CAP);
  }catch{return null;}
}

async function getAiTutorExplanation({user,question,questionId,studentAnswer,style}){
  if(AI_TUTOR_EXCLUDED_TOPICS.includes(question.topic))return{blocked:"excluded-topic"};

  const styleKey=style==="beginner"?"beginner":"step_by_step";
  try{
    const cachedObj=await getCachedQuestionAiExplanation(questionId,styleKey,String(AI_TUTOR_PROMPT_VERSION));
    if(cachedObj){
      if(typeof cachedObj==="string")return{text:cachedObj,followUps:[],cached:true};
      if(cachedObj.text)return{text:cachedObj.text,followUps:cachedObj.followUps||[],cached:true};
    }
  }catch{}

  const cap=user?.isPremium?AI_TUTOR_DAILY_CAP:AI_TUTOR_FREE_DAILY_CAP;
  const remaining=await getAiTutorRemainingFromSupabase(user?.uid,Boolean(user?.isPremium),AI_TUTOR_FREE_DAILY_CAP,AI_TUTOR_DAILY_CAP);
  if(remaining<=0)return{blocked:"daily-cap-reached"};
  const isLastFreeUse=!user?.isPremium&&remaining===1;

  let res;
  const doFetch=async()=>{
    const {data:{session}}=await supabase.auth.getSession();
    const token=session?.access_token||"";
    return fetch("/api/ai-tutor",{
      method:"POST",
      headers:{"Content-Type":"application/json","Authorization":`Bearer ${token}`},
      body:JSON.stringify({
        examTrack:question.examTrack||user?.examTrack||"JAMB",
        subject:question.subject,topic:question.topic,question:question.question,
        options:question.options,correctAnswer:question.correctAnswer,studentAnswer,
        explanation:question.explanation,difficulty:question.difficulty,style,isLastFreeUse
      })
    });
  };

  try{res=await doFetch();}catch(err){return{blocked:"network-error"};}

  if(res.status===429){
    let retryAfter=null;
    try{retryAfter=(await res.json())?.retryAfterSeconds;}catch{}
    if(retryAfter&&retryAfter>0&&retryAfter<=20){
      await new Promise(r=>setTimeout(r,retryAfter*1000+300));
      try{res=await doFetch();}catch(err){return{blocked:"network-error"};}
    }
  }

  if(res.status===429)return{blocked:"rate-limited"};
  if(!res.ok)return{blocked:"generation-failed"};

  const data=await res.json();
  if(!data.text)return{blocked:"generation-failed"};

  const followUps=Array.isArray(data.followUps)?data.followUps:[];

  try{
    await setCachedQuestionAiExplanation(questionId,styleKey,String(AI_TUTOR_PROMPT_VERSION),{text:data.text,followUps});
  }catch(err){console.error("Failed to cache AI Tutor result:",err);}

  return{text:data.text,followUps,cached:false};
}

async function getFollowUpAnswer({user,question,questionId,followUp,groundingExplanation}){
  const doFetch=async()=>{
    const {data:{session}}=await supabase.auth.getSession();
    const token=session?.access_token||"";
    return fetch("/api/ai-tutor",{
      method:"POST",
      headers:{"Content-Type":"application/json","Authorization":`Bearer ${token}`},
      body:JSON.stringify({
        mode:"followup",
        examTrack:question.examTrack||user?.examTrack||"JAMB",
        subject:question.subject,topic:question.topic,
        originalQuestion:question.question,groundingExplanation,
        followUpQuestion:followUp.question,difficulty:followUp.difficulty,type:followUp.type
      })
    });
  };

  let res;
  try{res=await doFetch();}catch(err){return{blocked:"network-error"};}

  if(res.status===429){
    let retryAfter=null;
    try{retryAfter=(await res.json())?.retryAfterSeconds;}catch{}
    if(retryAfter&&retryAfter>0&&retryAfter<=20){
      await new Promise(r=>setTimeout(r,retryAfter*1000+300));
      try{res=await doFetch();}catch(err){return{blocked:"network-error"};}
    }
  }

  if(res.status===429)return{blocked:"rate-limited"};
  if(!res.ok)return{blocked:"generation-failed"};

  const data=await res.json();
  if(!data.answer)return{blocked:"generation-failed"};

  return{answer:data.answer,cached:false};
}

const topicSlug=topic=>(topic||"general").toLowerCase().trim()
  .replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"")||"general";

async function getTopicNotes({user,subject,topic,courseCode:explicitCourseCode,courseName:explicitCourseName,courseDesc:explicitCourseDesc,keywords:explicitKeywords,examTrack:explicitExamTrack,studyStyle:explicitStudyStyle}){
  const courseCode=explicitCourseCode||getCourseUnit(subject,topic)||"";
  const styleSuffix=explicitStudyStyle==="understanding"?"-simple":"";
  const slug=topicSlug(topic)+styleSuffix;
  try{
    const cachedNotes=await getCachedTopicNotes(subject,slug);
    if(cachedNotes)return{text:cachedNotes,cached:true};
  }catch{}

  // Allow free users' 1st daily Study class (gated in StudyScreen) to generate if not yet cached

  const course=(JUPEB_COURSES[subject]||[]).find(c=>c.code===courseCode);
  const courseName=explicitCourseName||course?.name||"";
  const courseDesc=explicitCourseDesc||course?.desc||"";
  const courseKeywords=explicitKeywords||course?.keywords||[];

  const doFetch=async()=>{
    const {data:{session}}=await supabase.auth.getSession();
    const token=session?.access_token||"";
    return fetch("/api/ai-tutor",{
      method:"POST",
      headers:{"Content-Type":"application/json","Authorization":`Bearer ${token}`},
      body:JSON.stringify({
        mode:"notes",subject,topic,
        courseCode,courseName,courseDesc,
        keywords:courseKeywords.slice(0,25),
        examTrack:explicitExamTrack||user?.examTrack||"JUPEB",
        studyStyle:explicitStudyStyle||"textbook",
      })
    });
  };

  let res;
  try{res=await doFetch();}catch(err){return{blocked:"network-error"};}

  if(res.status===429){
    let retryAfter=null;
    try{retryAfter=(await res.json())?.retryAfterSeconds;}catch{}
    if(retryAfter&&retryAfter>0&&retryAfter<=20){
      await new Promise(r=>setTimeout(r,retryAfter*1000+300));
      try{res=await doFetch();}catch(err){return{blocked:"network-error"};}
    }
  }

  if(res.status===429)return{blocked:"rate-limited"};
  if(!res.ok)return{blocked:"generation-failed"};

  const data=await res.json();
  if(!data.text)return{blocked:"generation-failed"};

  try{
    await setCachedTopicNotes(subject,slug,topic||"",courseCode,data.text);
  }catch(err){console.error("Failed to cache topic notes:",err);}

  return{text:data.text,cached:false};
}

async function sendAiTutorChatMessage({user,messages,questionContext}){
  // Allow free users' 1st daily Study class (gated in StudyScreen) to generate if not yet cached

  const doFetch=async()=>{
    const {data:{session}}=await supabase.auth.getSession();
    const token=session?.access_token||"";
    return fetch("/api/ai-tutor",{
      method:"POST",
      headers:{"Content-Type":"application/json","Authorization":`Bearer ${token}`},
      body:JSON.stringify({mode:"chat",messages,questionContext:questionContext||null}),
    });
  };

  let res;
  try{res=await doFetch();}catch(err){return{blocked:"network-error"};}

  if(res.status===429){
    let retryAfter=null;
    try{retryAfter=(await res.json())?.retryAfterSeconds;}catch{}
    if(retryAfter&&retryAfter>0&&retryAfter<=20){
      await new Promise(r=>setTimeout(r,retryAfter*1000+300));
      try{res=await doFetch();}catch(err){return{blocked:"network-error"};}
    }
  }

  if(res.status===429)return{blocked:"rate-limited"};
  if(res.status===403)return{blocked:"premium-required"};
  if(!res.ok)return{blocked:"generation-failed"};

  const data=await res.json();
  if(!data.answer)return{blocked:"generation-failed"};
  return{text:data.answer};
}

// Lightweight renderer for AI Tutor output — handles **bold** headers and
// inline **bold**, real paragraph spacing. No markdown library dependency;
// just enough to stop raw ** characters from showing to students.
// Each header is styled deterministically here — not left to the model to
// get right, since it controls the exact header text via the prompt anyway.
const AI_TUTOR_SECTION_STYLE={
  "Concept":{icon:"•",color:"#0B4644"},
  "Formula":{icon:"∑",color:"#16684A"},
  "Steps":{icon:"→",color:"#16684A"},
  "Why this is correct":{icon:"✓",color:"#16684A"},
  "Common mistake":{icon:"!",color:"#B45309"},
  "Remember":{icon:"★",color:"#D99B00"},
  "Try this yourself":{icon:"?",color:"#0B4644"},
};

function renderInlineBold(line,T){
  const parts=line.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part,i)=>{
    if(part.startsWith("**")&&part.endsWith("**")){
      return <strong key={i} style={{color:T.text,fontWeight:700}}>{part.slice(2,-2)}</strong>;
    }
    return part;
  });
}

// ── Unified KaTeX + Content Engine (bundled katex — 100% synchronous & offline-ready) ──
function useKatexReady(){ return true; }
function MathInline({latex}){
  const res=renderLatexSafe(latex,false);
  if(res.html)return <span dangerouslySetInnerHTML={{__html:res.html}}/>;
  return <span style={{fontWeight:600}}>{res.fallbackText}</span>;
}
function MathBlock({latex}){
  const res=renderLatexSafe(latex,true);
  if(res.html)return <div style={{overflowX:"auto",textAlign:"center"}} dangerouslySetInnerHTML={{__html:res.html}}/>;
  return <div style={{fontWeight:700,textAlign:"center"}}>{res.fallbackText}</div>;
}
function preprocessMathText(text,subject=""){
  return normalizeLearningText(text,{subject});
}
function renderMathText(line,T,subject=""){
  if(!line)return null;
  const str=String(line);
  // If multi-line or contains a Markdown table / structured list, render full blocks cleanly
  if(str.includes("\n")||str.includes("|")){
    return <ContentRenderer content={str} subject={subject} compact={true}/>;
  }
  return <InlineContent text={str} subject={subject} strongColor={T?.text||"var(--cq-ink, #0B4644)"}/>;
}

// ── Shared Listen button — same speak logic used everywhere text needs to
// be read aloud (AI Tutor explanations, and now typed/pasted notes too).
// Pulled into one component so there's only one place to fix if the speech
// conversion ever needs adjusting again, instead of two copies drifting apart.
function ListenButton({text,T}){
  const[speaking,setSpeaking]=useState(false);
  const queueRef=useRef([]);
  const idxRef=useRef(0);

  // Speaks the next queued chunk, chaining off onend. Splitting into small
  // utterances (instead of one giant one) works around a real Android/Chrome
  // limitation: the native TTS engine Chrome delegates to silently drops —
  // no onerror, no onstart, nothing — any single utterance beyond roughly
  // 2-4k characters. AI Tutor's per-question explanations are short enough
  // to rarely hit that; full Topic Notes (multi-section, multi-paragraph)
  // routinely blow past it, which is why only Notes' Listen button broke
  // even though it's the exact same component/logic as AI Tutor's.
  const speakNext=()=>{
    if(idxRef.current>=queueRef.current.length){setSpeaking(false);return;}
    const chunk=queueRef.current[idxRef.current];
    idxRef.current+=1;
    const u=new SpeechSynthesisUtterance(chunk);
    u.rate=0.95;
    u.onend=speakNext;
    u.onerror=()=>setSpeaking(false);
    window.speechSynthesis.speak(u);
  };

  const speak=()=>{
    if(!window.speechSynthesis)return;
    if(speaking){window.speechSynthesis.cancel();setSpeaking(false);queueRef.current=[];idxRef.current=0;return;}
    window.speechSynthesis.cancel();
    let plain=text.replace(/\*\*/g,"").replace(/[🧠📐🪜✅⚠️⭐✏️]/g,"");
    for(let pass=0;pass<2;pass++){
      plain=plain.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g," $1 over $2 ");
    }
    const powerWord=n=>n==="2"?" squared ":n==="3"?" cubed ":` to the power of ${n} `;
    plain=plain
      .replace(/\^\{([^{}]+)\}/g,(_,n)=>powerWord(n))
      .replace(/\^([a-zA-Z0-9])/g,(_,n)=>powerWord(n));
    plain=plain
      .replace(/_\{([^{}]+)\}/g," sub $1 ")
      .replace(/_([a-zA-Z0-9])/g," sub $1 ");
    plain=plain
      .replace(/\\sqrt\{([^{}]+)\}/g," square root of $1 ")
      .replace(/\\left|\\right/g,"")
      .replace(/\\times/g," times ")
      .replace(/\\div/g," divided by ")
      .replace(/\\pm/g," plus or minus ")
      .replace(/\\approx/g," approximately equals ")
      .replace(/\\neq/g," does not equal ")
      .replace(/\\leq/g," less than or equal to ")
      .replace(/\\geq/g," greater than or equal to ")
      .replace(/\\sin/g," sine ")
      .replace(/\\cos/g," cosine ")
      .replace(/\\tan/g," tangent ")
      .replace(/\\theta/g," theta ")
      .replace(/\\lambda/g," lambda ")
      .replace(/\\mu/g," mu ")
      .replace(/\\omega/g," omega ")
      .replace(/\\alpha/g," alpha ")
      .replace(/\\beta/g," beta ")
      .replace(/\\gamma/g," gamma ")
      .replace(/\\Delta/g," delta ")
      .replace(/\\pi/g," pi ")
      .replace(/\\([a-zA-Z]+)/g,"$1")
      .replace(/\$\$|\$/g,"")
      .replace(/[{}]/g," ");
    plain=plain
      .replace(/\bma\b/g," m times a ")
      .replace(/\bmg\b/g," m times g ")
      .replace(/\bmv\b/g," m times v ")
      .replace(/\but\b/g," u times t ")
      .replace(/\bPV\b/g," P times V ");
    plain=plain
      .replace(/²/g," squared ")
      .replace(/³/g," cubed ")
      .replace(/√/g," square root of ")
      .replace(/±/g," plus or minus ")
      .replace(/≈/g," approximately equals ")
      .replace(/≠/g," does not equal ")
      .replace(/≤/g," less than or equal to ")
      .replace(/≥/g," greater than or equal to ")
      .replace(/×/g," times ")
      .replace(/÷/g," divided by ")
      .replace(/π/g," pi ")
      .replace(/θ/g," theta ")
      .replace(/Δ/g," delta ")
      .replace(/°/g," degrees ")
      .replace(/=/g," equals ")
      .replace(/\//g," over ")
      .replace(/\s{2,}/g," ");
    // Split into speech-safe chunks at sentence/line boundaries, capped
    // well under the ~2-4k silent-failure threshold described above.
    const sentences=plain.match(/[^.!?\n]+[.!?\n]*/g)||[plain];
    const chunks=[];
    let current="";
    for(const s of sentences){
      if((current+s).length>200){
        if(current.trim())chunks.push(current.trim());
        current=s;
      }else{
        current+=s;
      }
    }
    if(current.trim())chunks.push(current.trim());
    queueRef.current=chunks;
    idxRef.current=0;
    setSpeaking(true);
    // Chrome/Android can silently drop an utterance queued in the same tick
    // as cancel() — pushing the first chunk to the next tick avoids the race.
    setTimeout(speakNext,50);
  };

  if(!text||!text.trim())return null;

  return(
    <button type="button" onClick={speak} style={{marginBottom:10,background:speaking?"#FDF3D7":"#F4F6F3",border:speaking?"1.5px solid #FAB008":"1px solid #E4E8E3",borderRadius:999,padding:"6px 12px",color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:12.5,fontWeight:700,cursor:"pointer",display:"inline-flex",alignItems:"center",gap:6}}>
      <BrandSpeakerIcon size={15} color="#0B4644" active={speaking}/>
      <span>{speaking?"Stop audio":"Listen"}</span>
    </button>
  );
}

function AiTutorFormattedText({text,T,collapsible=false}){
  const[showAnswer,setShowAnswer]=useState(false);
  const[openSet,setOpenSet]=useState(()=>new Set([0]));
  useKatexReady(); // kicks off KaTeX CDN load on mount; re-renders once ready
  const normalizedText=preprocessMathText(text);
  const lines=normalizedText.split("\n").filter(l=>l.trim().length>0);
  const answerBlock=normalizedText.includes("**Answer**")?normalizedText.split("**Answer**")[1].trim():null;

  const sections=[];
  let current=null;
  let formulaLineShown=false;
  for(const raw of lines){
    const trimmed=raw.trim();
    const isHeader=/^\*\*[^*]+\*\*$/.test(trimmed);
    if(isHeader){
      const raw2=trimmed.slice(2,-2);
      // Supports "**Formula**" (old, still works) and "**Formula: Newton's
      // Second Law**" (new) — category drives icon/styling/special-render
      // behavior (e.g. the LaTeX box below), title is what's shown on screen.
      const colonIdx=raw2.indexOf(":");
      const category=(colonIdx===-1?raw2:raw2.slice(0,colonIdx)).trim();
      const title=(colonIdx===-1?raw2:raw2.slice(colonIdx+1)).trim();
      formulaLineShown=false;
      if(category==="Answer"){current=null;continue;}
      const style=AI_TUTOR_SECTION_STYLE[category]||{icon:"▸",color:T.gold};
      current={label:title||category,category,icon:style.icon,color:style.color,bodyLines:[]};
      sections.push(current);
      continue;
    }
    if(current===null)continue;
    current.bodyLines.push(trimmed);
  }

  const toggleSection=idx=>setOpenSet(s=>{
    const next=new Set(s);
    next.has(idx)?next.delete(idx):next.add(idx);
    return next;
  });

  const renderBody=(sec)=>{
    const joined=sec.bodyLines.join("\n");
    return <ContentRenderer content={joined} compact={true}/>;
  };

  return(
    <div style={{fontSize:13,color:T.text}}>
      <ListenButton text={normalizedText} T={T}/>
      {/* Phase 2 fix: follow-up answers deliberately have NO **Header** lines
          (FOLLOWUP_SYSTEM_PROMPT explicitly forbids them, since a follow-up
          is one focused answer, not a multi-section breakdown). The section
          parser above only pushes into `sections` when it hits a header, so
          header-less text used to render nothing at all here except the
          Listen button — this is the plain-text fallback for exactly that
          case. Explain/Notes mode always produce headers, so this branch
          never fires for them; nothing about their rendering changes. */}
      {sections.length===0&&lines.length>0&&(
        <ContentRenderer content={normalizedText} compact={true}/>
      )}
      {sections.map((sec,idx)=>{
        const isOpen=!collapsible||openSet.has(idx);
        return(
          <div key={idx} style={collapsible?{marginTop:idx===0?0:10,borderBottom:idx<sections.length-1?`1px solid ${T.border}`:"none",paddingBottom:idx<sections.length-1?10:0}:undefined}>
            <div
              onClick={collapsible?()=>toggleSection(idx):undefined}
              style={{marginTop:collapsible?0:(idx===0?0:16),marginBottom:6,fontWeight:700,color:sec.color,fontSize:12,letterSpacing:"0.02em",display:"flex",alignItems:"center",justifyContent:"space-between",cursor:collapsible?"pointer":"default"}}
            >
              <span style={{display:"flex",alignItems:"center",gap:6}}><span>{sec.icon}</span><span>{sec.label}</span></span>
              {collapsible&&<ChevronRight size={14} style={{transform:isOpen?"rotate(90deg)":"none",transition:"transform .15s",color:T.muted}}/>}
            </div>
            {isOpen&&renderBody(sec)}
          </div>
        );
      })}
      {answerBlock&&(
        <div style={{marginTop:10}}>
          {!showAnswer?(
            <button onClick={()=>setShowAnswer(true)} style={{background:"none",border:`1px solid ${T.gold}`,borderRadius:8,padding:"8px 14px",color:T.gold,fontSize:11,fontWeight:700,cursor:"pointer"}}>
              Show answer & working
            </button>
          ):(
            <div style={{padding:12,borderRadius:8,background:T.surface,border:`1px solid ${T.gold}33`,fontSize:12.5,lineHeight:1.5}}>
              {answerBlock.split("\n").filter(l=>l.trim()).map((l,i)=>(
                <div key={i} style={{marginBottom:3}}>{renderMathText(l,T)}</div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const AI_TUTOR_DELIGHT_LINES=[
  "Nice question.",
  "Most students actually get this wrong.",
  "You're improving.",
  "Good instinct asking about this one.",
  "This one trips up a lot of people on exam day.",
];

function AiTutorButton({user,question,questionId,studentAnswer,onUpgrade,T,remainingToday,setRemainingToday}){
  const[state,setState]=useState("idle");
  const[explanation,setExplanation]=useState(null);
  const[beginnerExplanation,setBeginnerExplanation]=useState(null);
  const[viewMode,setViewMode]=useState("standard"); // "standard" | "beginner"
  const[beginnerLoading,setBeginnerLoading]=useState(false);
  const[blockedReason,setBlockedReason]=useState(null);
  const[delightLine,setDelightLine]=useState(null);
  const[followUps,setFollowUps]=useState([]); // Phase 2: clickable follow-ups
  // remainingToday/setRemainingToday now come from TutorScreen (fetched once
  // per session, not once per question) — see the comment on that state in
  // TutorScreen for why. No local fetch here anymore.

  if(AI_TUTOR_EXCLUDED_TOPICS.includes(question.topic))return null;

  const handleTap=async()=>{
    // Enforce 3 free Q Explainers per day for free users (whether cached or uncached)
    const uid=user?.uid||"anon";
    const qKey=String(questionId||question?.id||question?.q||"").slice(0,80);
    const todayStr=new Date().toISOString().slice(0,10);
    const quotaKey=`cq_free_explainers_${uid}`;
    if(!user?.isPremium){
      try{
        const raw=localStorage.getItem(quotaKey);
        const parsed=raw?JSON.parse(raw):null;
        const usedIds=(parsed&&parsed.date===todayStr&&Array.isArray(parsed.ids))?parsed.ids:[];
        if(usedIds.length>=3&&!usedIds.includes(qKey)){
          setRemainingToday&&setRemainingToday(0);
          if(onUpgrade){onUpgrade("ai_tutor_stuck");}else{setState("paywall-tease");}
          return;
        }
        // Server-side Supabase check so clearing localStorage cannot bypass the 3/day cap
        const {data:usageRows}=await supabase.from("ai_tutor_usage").select("usage_count").eq("learner_id",uid).eq("usage_date",todayStr).limit(1);
        const serverUsed=Number(usageRows?.[0]?.usage_count||0);
        if(serverUsed>=3&&!usedIds.includes(qKey)){
          setRemainingToday&&setRemainingToday(0);
          if(onUpgrade){onUpgrade("ai_tutor_stuck");}else{setState("paywall-tease");}
          return;
        }
      }catch{}
    }
    setState("loading");
    const result=await getAiTutorExplanation({user,question,questionId,studentAnswer});
    if(result.text){
      setExplanation(result.text);
      setFollowUps(result.followUps||[]);
      setDelightLine(AI_TUTOR_DELIGHT_LINES[Math.floor(Math.random()*AI_TUTOR_DELIGHT_LINES.length)]);
      setState("shown");
      if(!user?.isPremium){
        try{
          const raw=localStorage.getItem(quotaKey);
          const parsed=raw?JSON.parse(raw):null;
          const usedIds=(parsed&&parsed.date===todayStr&&Array.isArray(parsed.ids))?parsed.ids:[];
          const isNewForDay=qKey&&!usedIds.includes(qKey);
          if(isNewForDay)usedIds.push(qKey);
          localStorage.setItem(quotaKey,JSON.stringify({date:todayStr,ids:usedIds}));
          if(result.cached&&isNewForDay){
            supabase.rpc("increment_ai_tutor_usage_v1",{p_usage_date:todayStr}).catch(()=>{});
          }
          if(setRemainingToday)setRemainingToday(Math.max(0,3-usedIds.length));
        }catch{
          if(remainingToday!=null)setRemainingToday(r=>Math.max(0,(r||0)-1));
        }
      }
    }
    else if(result.blocked==="daily-cap-reached"&&!user?.isPremium){
      setRemainingToday&&setRemainingToday(0);
      if(onUpgrade){onUpgrade("ai_tutor_stuck");}else{setState("paywall-tease");}
    }
    else{setBlockedReason(result.blocked);setState("blocked");}
  };

  const handleSimpler=async()=>{
    if(beginnerExplanation){setViewMode("beginner");return;} // already fetched, free toggle
    setBeginnerLoading(true);
    const result=await getAiTutorExplanation({user,question,questionId,studentAnswer,style:"beginner"});
    setBeginnerLoading(false);
    if(result.text){setBeginnerExplanation(result.text);setViewMode("beginner");}
    // silent fail — student still has the standard explanation on screen
  };

  if(state==="shown"){
    const shownText=viewMode==="beginner"&&beginnerExplanation?beginnerExplanation:explanation;
    return(
      <div style={{marginTop:12,padding:16,borderRadius:18,background:"#FFFFFF",border:"1.5px solid #E4E8E3",boxShadow:"var(--cq-shadow-card)"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
          <div style={{display:"inline-flex",alignItems:"center",gap:6,fontFamily:"'Onest',sans-serif",fontSize:11.5,fontWeight:800,letterSpacing:"0.06em",color:"#16684A"}}>
            <BrandSparkIcon size={15} color="#16684A"/>
            <span>Q’S BREAKDOWN</span>
          </div>
          {viewMode==="standard"?(
            <button type="button" onClick={handleSimpler} disabled={beginnerLoading} style={{background:"#FFFDF6",border:"1.5px solid #F2D794",borderRadius:999,padding:"5px 12px",color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:12,fontWeight:700,cursor:"pointer",display:"inline-flex",alignItems:"center",gap:5}}>
              <BrandBulbIcon size={14} color="#0B4644"/>
              <span>{beginnerLoading?"Simplifying…":"Explain Simply"}</span>
            </button>
          ):(
            <button type="button" onClick={()=>setViewMode("standard")} style={{background:"#F4F6F3",border:"1px solid #E4E8E3",borderRadius:999,padding:"5px 12px",color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:12,fontWeight:700,cursor:"pointer"}}>
              ← Standard breakdown
            </button>
          )}
        </div>
        {delightLine&&<div style={{fontSize:13,color:"#16684A",fontWeight:600,marginBottom:8}}>{delightLine}</div>}
        <AiTutorFormattedText text={shownText} T={T}/>
        {followUps.length>0&&(
          <div style={{marginTop:16}}>
            <div style={{fontFamily:"'Onest',sans-serif",fontSize:11,fontWeight:800,letterSpacing:"0.07em",color:"#56645E",marginBottom:8}}>
              KEEP LEARNING
            </div>
            {followUps.map((f,i)=>(
              <FollowUpItem key={f.question} followUp={f} index={i} user={user} question={question} questionId={questionId}
                groundingExplanation={shownText} T={T}
                onAnswered={(idx,answer)=>setFollowUps(prev=>prev.map((x,xi)=>xi===idx?{...x,answer}:x))}/>
            ))}
          </div>
        )}
      </div>
    );
  }

  if(state==="paywall-tease"){
    return(
      <div style={{marginTop:12,padding:16,borderRadius:18,background:"#FFFDF6",border:"1.5px solid #FAB008",textAlign:"center"}}>
        <div style={{fontSize:14,fontWeight:600,color:"#0B4644",lineHeight:1.45,marginBottom:12}}>
          You’re close — Q’s step-by-step explanation is ready.
        </div>
        <button onClick={()=>onUpgrade&&onUpgrade("ai_tutor_stuck")} className="btn-press"
          style={{width:"100%",height:50,borderRadius:14,border:"2px solid #0B4644",
            background:"#FAB008",
            color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:15,fontWeight:800,cursor:"pointer"}}>
          Unlock Q Without Limits →
        </button>
      </div>
    );
  }

  if(state==="blocked"){
    const message=(blockedReason==="daily-cap-reached"||blockedReason==="rate-limited")
      ?"Q is helping other students right now. Try again in a moment."
      :"Couldn’t load Q’s breakdown right now — try again in a moment.";
    const canRetry=["network-error","generation-failed","rate-limited","daily-cap-reached"].includes(blockedReason);
    return(
      <div style={{marginTop:12}}>
        <div style={{fontSize:13,color:"#56645E"}}>{message}</div>
        {canRetry&&(
          <button onClick={handleTap} className="btn-press"
            style={{marginTop:8,padding:"8px 14px",borderRadius:12,border:"1.5px solid #E4E8E3",
              background:"#FFFFFF",color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:13,
              fontWeight:700,cursor:"pointer",display:"inline-flex",alignItems:"center",gap:6}}>
            <RefreshCw size={13}/> Try again
          </button>
        )}
      </div>
    );
  }

  return(
    <>
      <button onClick={handleTap} disabled={state==="loading"} className="btn-press"
        style={{marginTop:12,width:"100%",height:48,padding:"0 16px",borderRadius:14,border:"1.5px solid #16684A",
          background:"#EEF7F1",color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:14,fontWeight:800,
          cursor:state==="loading"?"default":"pointer",display:"inline-flex",alignItems:"center",justifyContent:"center",gap:7}}>
        <BrandBulbIcon size={16} color="#0B4644"/>
        <span>{state==="loading"?"Q is thinking…":"Walk me through this step by step"}</span>
      </button>
      {remainingToday!=null&&(
        <div style={{marginTop:6,textAlign:"center",fontFamily:"'Onest',sans-serif",fontSize:12,color:"#56645E"}}>
          {remainingToday>0?`${remainingToday} free Q walkthrough${remainingToday===1?"":"s"} left today`:"Free walkthroughs used for today — resets at midnight"}
        </div>
      )}
    </>
  );
}

// ─── FOLLOW-UP ITEM (Phase 2) ─────────────────────────────────────────────────
// One tappable "Keep Learning" question under an explanation. Idle -> tap ->
// loading -> shown, same shape as AiTutorButton itself. If followUp.answer is
// already present (cached from a previous student's tap on this same
// question, or a previous visit), tapping shows it instantly with zero
// network call — that's the whole point of Phase 2's caching.
function FollowUpItem({followUp,index,user,question,questionId,groundingExplanation,onAnswered,T}){
  const[state,setState]=useState(followUp.answer?"shown":"idle");
  const[answerText,setAnswerText]=useState(followUp.answer||null);
  const[blockedReason,setBlockedReason]=useState(null);

  const TYPE_LABELS={understand:"Understand",memorize:"Memorize",mistake:"Avoid Mistakes",practice:"Practice",related:"Related"};

  const handleTap=async()=>{
    if(state==="shown"){setState("collapsed");return;} // tap again to close, no refetch
    if(state==="collapsed"||answerText){setState("shown");return;}
    setState("loading");
    const result=await getFollowUpAnswer({user,question,questionId,followUp,groundingExplanation});
    if(result.answer){
      setAnswerText(result.answer);
      setState("shown");
      onAnswered&&onAnswered(index,result.answer);
    }else{
      setBlockedReason(result.blocked);
      setState("blocked");
    }
  };

  return(
    <div style={{marginBottom:8}}>
      <button onClick={handleTap} disabled={state==="loading"} className="btn-press"
        style={{width:"100%",textAlign:"left",padding:"10px 12px",borderRadius:8,border:`1px solid ${T.border}`,
          background:T.surface,color:T.text,fontSize:12.5,cursor:state==="loading"?"default":"pointer",
          display:"flex",justifyContent:"space-between",alignItems:"center",gap:10}}>
        <span>{followUp.question}</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:8.5,color:T.gold,whiteSpace:"nowrap",opacity:0.8}}>
          {state==="loading"?"…":(TYPE_LABELS[followUp.type]||"")}
        </span>
      </button>
      {state==="shown"&&(
        <div style={{marginTop:6,padding:12,borderRadius:8,background:T.surface,border:`1px solid ${T.border}`,fontSize:12.5,lineHeight:1.55}}>
          <AiTutorFormattedText text={answerText} T={T}/>
        </div>
      )}
      {state==="blocked"&&(
        <div style={{marginTop:4}}>
          <div style={{fontSize:10.5,color:T.muted,fontStyle:"italic"}}>
            {blockedReason==="daily-cap-reached"||blockedReason==="rate-limited"
              ?"Our AI Tutor is currently helping other students — try again in a little while."
              :"Couldn't load this right now — try again in a moment."}
          </div>
          <button onClick={handleTap} className="btn-press"
            style={{marginTop:6,padding:"6px 12px",borderRadius:7,border:`1px solid ${T.gold}55`,
              background:"transparent",color:T.gold,fontFamily:"'DM Mono',monospace",fontSize:9.5,
              fontWeight:700,cursor:"pointer",display:"inline-flex",alignItems:"center",gap:5}}>
            <RefreshCw size={11}/> Try again
          </button>
        </div>
      )}
    </div>
  );
}

// ─── TOPIC NOTES BUTTON ───────────────────────────────────────────────────────
// Separate from AiTutorButton on purpose — this generates notes on the WHOLE
// topic (not just the current question), so it's offered independently of
// whether the student has tapped AI Tutor at all. Premium-only, no free-cap
// tier (unlike AI Tutor's 3/day) since it's a heavier, cached-once value-add.
function TopicNotesButton({user,subject,topic,T,courseCode,courseName,courseDesc,keywords,examTrack,studyStyle,onUpgrade,onOpenStudy,autoLoad=false}){
  const[state,setState]=useState(autoLoad?"loading":"idle"); // idle | loading | shown | paywall | blocked
  const[notesText,setNotesText]=useState(null);
  const[blockedReason,setBlockedReason]=useState(null);

  const handleTap=useCallback(async()=>{
    // Direct jump straight into the Study lesson page (never regenerate inline when Study router is available!)
    if(onOpenStudy&&!autoLoad){
      onOpenStudy(subject,topic);
      return;
    }
    setState("loading");
    const result=await getTopicNotes({user,subject,topic,courseCode,courseName,courseDesc,keywords,examTrack,studyStyle});
    if(result.text){setNotesText(result.text);setState("shown");}
    else if(result.blocked==="premium-required"){setState("paywall");}
    else{setBlockedReason(result.blocked);setState("blocked");}
  },[user,subject,topic,courseCode,courseName,courseDesc,keywords,examTrack,studyStyle]);

  useEffect(()=>{
    if(autoLoad&&topic){
      handleTap();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[autoLoad,subject,topic,examTrack,studyStyle]);

  if(!topic)return null;

  if(state==="shown"){
    return(
      <div style={{marginTop:10,padding:16,borderRadius:18,background:"#FFFFFF",border:"1.5px solid #E4E8E3"}}>
        <div style={{display:"flex",alignItems:"center",gap:6,fontSize:11.5,fontWeight:800,letterSpacing:"0.06em",color:"#16684A",marginBottom:10}}>
          <GoldStarIcon size={14}/>
          <span>FULL {studyStyle==="understanding"?"SIMPLE EXPLANATION":"CHAPTER"} · {topic.toUpperCase()}</span>
        </div>
        <AiTutorFormattedText text={notesText} T={T} collapsible={true}/>
      </div>
    );
  }

  if(state==="paywall"){
    return(
      <div style={{marginTop:10,padding:16,borderRadius:18,background:"#FFFDF6",border:"1.5px solid #FAB008",textAlign:"center"}}>
        <div style={{fontSize:13.5,fontWeight:600,color:"#0B4644",lineHeight:1.45,marginBottom:12}}>
          Deep syllabus chapters & simple explanations unlock with CrediQ Pass (₦790/mo).
        </div>
        <button onClick={()=>onUpgrade&&onUpgrade("notes_paywall")} className="btn-press"
          style={{width:"100%",height:48,padding:"0 16px",borderRadius:14,border:"2px solid #0B4644",
            background:"#FAB008",
            color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:14.5,fontWeight:800,cursor:"pointer"}}>
          Unlock Full Chapters →
        </button>
      </div>
    );
  }

  if(state==="blocked"){
    const message=blockedReason==="rate-limited"
      ?"Notes generation is busy right now — try again in a little while."
      :"Couldn't generate notes right now — try again shortly.";
    return(
      <div style={{marginTop:10}}>
        <div style={{fontSize:12.5,color:"#56645E"}}>{message}</div>
        <button onClick={handleTap} className="btn-press"
          style={{marginTop:8,padding:"8px 14px",borderRadius:12,border:"1px solid #E4E8E3",
            background:"#FFFFFF",color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:12.5,
            fontWeight:700,cursor:"pointer",display:"inline-flex",alignItems:"center",gap:6}}>
          <RefreshCw size={12}/> Try again
        </button>
      </div>
    );
  }

  if(autoLoad&&state==="loading"){
    return(
      <div style={{marginTop:10,padding:16,borderRadius:18,background:"#FFFFFF",border:"1.5px solid #E4E8E3"}}>
        <div style={{fontSize:12,fontWeight:800,color:"#16684A",marginBottom:10}}>
          Preparing {studyStyle==="understanding"?"simple explanation":"lesson notes"} for {topic}…
        </div>
        <div className="skeleton" style={{height:14,borderRadius:6,marginBottom:8,width:"92%"}}/>
        <div className="skeleton" style={{height:14,borderRadius:6,marginBottom:8,width:"78%"}}/>
        <div className="skeleton" style={{height:14,borderRadius:6,width:"64%"}}/>
      </div>
    );
  }

  return(
    <button onClick={handleTap} disabled={state==="loading"} className="btn-press"
      style={{marginTop:10,width:"100%",height:46,padding:"0 16px",borderRadius:14,border:"1.5px solid #E4E8E3",
        background:"#FFFFFF",color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:14,fontWeight:700,
        cursor:state==="loading"?"default":"pointer",display:"inline-flex",alignItems:"center",justifyContent:"center",gap:8}}>
      <BookOpen size={15} color="#16684A"/>
      <span>{state==="loading"?"Loading…":"Open Notes"}</span>
    </button>
  );
}

// ─── AI TUTOR CHAT PANEL ──────────────────────────────────────────────────────
// Freeform, multi-turn chat grounded in one theory question — the "Theory"
// entry point inside AI Tutor. Owns its own conversation state; the caller
// just hands it a question object (real Firestore theoryQuestions shape) and
// an onBack. Not cached (see sendAiTutorChatMessage) — every send is a real
// Groq call, capped server-side at AI_TUTOR_CHAT_DAILY_CAP messages/day.
// Splits a theory question into the same (A)/(B) + (i)/(ii)/(iii) structure
// TheoryScreen already displays via SubQuestionText/parseRomanSubParts — just
// flattened into groups here so each individual part can be made tappable
// in Theory Chat, instead of only readable there. One group per subQuestion
// (or one group total for a flat question with no subQuestions); each group
// holds one or more items (roman sub-parts when present, else the whole
// subQuestion as a single item).
function getQuestionPartGroups(question){
  const sqs=question.subQuestions||[];
  if(sqs.length===0){
    const text=theoryQuestionPreview(question);
    if(!text)return[];
    return[{label:"",marks:theoryQuestionMarks(question),stem:"",items:[{badgeLabel:"",text,marks:null}]}];
  }
  return sqs.map(sq=>{
    const partLabel=sq.part?`(${sq.part.toUpperCase()})`:"";
    const parsed=parseRomanSubParts(sq.text);
    const items=parsed
      ?parsed.parts.map(rp=>({badgeLabel:rp.label,text:rp.content,marks:rp.marks}))
      :[{badgeLabel:"",text:sq.text||"",marks:sq.marks}];
    return{label:partLabel,marks:sq.marks,stem:parsed?parsed.stem:"",items};
  });
}
// The tappable version of TheoryScreen's read-only question breakdown — same
// (A)/(B) grouping and (i)/(ii)/(iii) rows, but every row is a button. Tapping
// one calls onTapPart with a ready-made label ("(A)(I)") and that part's own
// text, so the caller can ask about it immediately without the student typing.
function QuestionPartsBreakdown({question,onTapPart,T}){
  const groups=getQuestionPartGroups(question);
  if(groups.length===0)return null;
  return(
    <div style={{display:"flex",flexDirection:"column",gap:10}}>
      {groups.map((g,gi)=>(
        <div key={gi} style={{background:T.bg,border:`1px solid ${T.border}`,borderRadius:10,padding:"10px 12px"}}>
          {g.label&&(
            <div style={{display:"flex",justifyContent:"space-between",marginBottom:6}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:T.gold,fontWeight:700}}>{g.label}</span>
              {g.marks&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted}}>{g.marks} mark{g.marks==1?"":"s"}</span>}
            </div>
          )}
          {g.stem&&(
            <div style={{fontSize:12.5,lineHeight:1.55,color:T.text,marginBottom:8}}>{renderMathText(g.stem,T)}</div>
          )}
          <div style={{display:"flex",flexDirection:"column"}}>
            {g.items.map((item,ii)=>(
              <button key={ii} onClick={()=>onTapPart(`${g.label}${item.badgeLabel}`.trim(),item.text)} className="btn-press"
                style={{display:"flex",gap:8,alignItems:"flex-start",textAlign:"left",background:"none",border:"none",
                  padding:"6px 4px",borderRadius:8,cursor:"pointer",width:"100%"}}>
                {item.badgeLabel&&(
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:11,fontWeight:700,color:T.gold,flexShrink:0,minWidth:22,paddingTop:1}}>{item.badgeLabel}</span>
                )}
                <div style={{flex:1,fontSize:13,lineHeight:1.55,color:T.text}}>
                  {renderMathText(item.text,T)}
                  {item.marks&&(
                    <span style={{marginLeft:8,fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,whiteSpace:"nowrap"}}>
                      [{item.marks} mark{item.marks==1||item.marks==="1"?"":"s"}]
                    </span>
                  )}
                </div>
                <MessageCircle size={13} style={{flexShrink:0,marginTop:3,color:T.gold,opacity:0.55}}/>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function AiTutorChatPanel({user,question,T,onBack}){
  useKatexReady(); // kicks off the KaTeX CDN load on mount (same as AiTutorFormattedText/TheoryScreen) —
  // without this, math in the AI's replies here silently stays in the raw-LaTeX
  // italic fallback forever if the student hasn't visited a screen that already
  // triggered the load, which is exactly the "\text{cm} \div 10" text bug.
  const[messages,setMessages]=useState([]); // {role:"user"|"assistant",content}
  const[input,setInput]=useState("");
  const[sending,setSending]=useState(false);
  const[error,setError]=useState("");
  const[qExpanded,setQExpanded]=useState(true); // full question breakdown starts open, collapses once the chat gets going
  const scrollRef=useRef(null);

  useEffect(()=>{
    scrollRef.current?.scrollTo({top:scrollRef.current.scrollHeight,behavior:"smooth"});
  },[messages,sending]);

  // Built once per selected question, not per message — the model is told to
  // treat this as the standing context for the whole conversation. Mirrors
  // the exact same subQuestions fallback grade-theory.js and getModelAnswerForPart
  // already use, so the "model answer" text sent here matches what the
  // student can already see elsewhere for this same question.
  const questionContext={
    subject:question.subject||"",
    topic:question.topic||"",
    // theoryQuestionPreview applies the same subQuestions-vs-question
    // fallback TheoryScreen uses — some docs store only a bare course/unit
    // header in `question` (see the comment on that function), so reading
    // it raw here would hand the model a header instead of the real
    // question text.
    questionText:theoryQuestionPreview(question),
    modelAnswer:(question.subQuestions?.length?question.subQuestions:[{part:"main",text:question.question||"",answer:question.answer||""}])
      .map(sq=>`(${(sq.part||"").toUpperCase()}) ${sq.text||""}${sq.answer?` — ${sq.answer}`:""}`).join("\n"),
  };
  const pinnedMarks=theoryQuestionMarks(question);

  const send=async()=>{
    await sendMessage(input);
  };

  // Shared by the typed Send button AND by tapping a question part directly
  // — same network call either way, so "Explain (A)(I)" tapped on the
  // breakdown behaves exactly like the student typed it themselves.
  const sendMessage=async(text)=>{
    const trimmed=(text||"").trim();
    if(!trimmed||sending)return;
    const nextMessages=[...messages,{role:"user",content:trimmed}];
    setMessages(nextMessages);setInput("");setSending(true);setError("");
    setQExpanded(false); // reclaim the screen for the conversation once it's actually started
    const result=await sendAiTutorChatMessage({user,messages:nextMessages,questionContext});
    setSending(false);
    if(result.text){
      setMessages(m=>[...m,{role:"assistant",content:result.text}]);
    }else if(result.blocked==="rate-limited"){
      setError("You've hit today's Chat limit — try again tomorrow.");
    }else if(result.blocked==="premium-required"){
      setError("AI Tutor Chat is a Premium feature.");
    }else{
      setError("Couldn't get a response — try again.");
    }
  };

  // Tapping a part on the breakdown asks about it directly — no typing.
  const askAboutPart=(label,text)=>{
    sendMessage(label?`Help me with ${label}: ${text}`:`Help me with this: ${text}`);
  };

  return(
    <div style={{display:"flex",flexDirection:"column",height:"100dvh",background:"#FFFCF3",color:"#0B4644",fontFamily:"'Onest',sans-serif"}}>
      <div style={{padding:"14px 18px",borderBottom:"1px solid #E4E8E3",background:"#FFFFFF",
        maxHeight:qExpanded?"48vh":"none",overflowY:qExpanded?"auto":"visible"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
          <button onClick={onBack} className="btn-press"
            style={{background:"none",border:"none",color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:13.5,fontWeight:700,
              cursor:"pointer",display:"inline-flex",alignItems:"center",gap:4,padding:0}}>
            <ChevronLeft size={16} strokeWidth={2.4}/> Change question
          </button>
          <button onClick={()=>setQExpanded(e=>!e)} className="btn-press"
            style={{background:"#F4F6F3",border:"1px solid #E4E8E3",borderRadius:999,color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:12,fontWeight:700,
              cursor:"pointer",display:"inline-flex",alignItems:"center",gap:4,padding:"5px 11px"}}>
            {qExpanded?"Hide question":"Show question"}
            <ChevronDown size={13} style={{transform:qExpanded?"rotate(180deg)":"none",transition:"transform .15s"}}/>
          </button>
        </div>
        <div style={{display:"flex",alignItems:"center",gap:6,flexWrap:"wrap",marginBottom:8}}>
          <TopicChips topic={question.topic} T={T} max={2}/>
          {(question.year||question.paperNumber||pinnedMarks)&&(
            <span style={{fontSize:12,fontWeight:600,color:"#56645E"}}>
              {question.year||""}{question.paperNumber?` · Paper ${question.paperNumber}`:""}{pinnedMarks?` · ${pinnedMarks} marks`:""}
            </span>
          )}
        </div>
        {qExpanded?(
          <>
            <QuestionPartsBreakdown question={question} onTapPart={askAboutPart} T={T}/>
            <div style={{fontSize:12,color:"#56645E",marginTop:10}}>
              Tap any part above to ask Q about it directly
            </div>
          </>
        ):(
          <div style={{fontSize:13.5,color:"#0B4644",lineHeight:1.5,fontWeight:600,
            display:"-webkit-box",WebkitLineClamp:2,WebkitBoxOrient:"vertical",overflow:"hidden"}}>
            {renderMathText(theoryQuestionPreview(question),T)}
          </div>
        )}
      </div>

      <div ref={scrollRef} style={{flex:1,overflowY:"auto",padding:"16px 18px",display:"flex",flexDirection:"column",gap:14}}>
        {messages.length===0&&(
          <div style={{fontSize:14,color:"#56645E",textAlign:"center",marginTop:28,lineHeight:1.55,maxWidth:360,alignSelf:"center"}}>
            Ask anything about this question — why a step works, how marks are split, or a simpler way to think about it.
          </div>
        )}
        {messages.map((m,i)=>(
          <div key={i} style={{display:"flex",flexDirection:"column",alignSelf:m.role==="user"?"flex-end":"flex-start",maxWidth:"86%"}}>
            {m.role==="assistant"&&(
              <div style={{fontSize:11,fontWeight:800,letterSpacing:"0.06em",color:"#16684A",marginBottom:4,marginLeft:2}}>
                Q · TUTOR
              </div>
            )}
            <div style={{
              background:m.role==="user"?"#0B4644":"#FFFFFF",
              border:m.role==="user"?"none":"1.5px solid #E4E8E3",
              borderRadius:m.role==="user"?"18px 18px 4px 18px":"18px 18px 18px 4px",
              padding:"12px 14px",
              boxShadow:m.role==="user"?"none":"var(--cq-shadow-card)"}}>
              {m.role==="assistant"&&<ListenButton text={m.content} T={T}/>}
              {preprocessMathText(m.content).split("\n").filter(l=>l.trim()).map((l,li)=>(
                <div key={li} style={{fontSize:14,lineHeight:1.58,color:m.role==="user"?"#FFFFFF":"#0B4644",marginBottom:4}}>{renderMathText(l,T)}</div>
              ))}
            </div>
          </div>
        ))}
        {sending&&(
          <div style={{display:"flex",flexDirection:"column",alignSelf:"flex-start",maxWidth:"85%"}}>
            <div style={{fontSize:11,fontWeight:800,letterSpacing:"0.06em",color:"#16684A",marginBottom:4,marginLeft:2}}>
              Q · TUTOR
            </div>
            <div style={{background:"#FFFFFF",border:"1.5px solid #E4E8E3",borderRadius:"18px 18px 18px 4px",
              padding:"12px 16px",display:"flex",gap:5,alignItems:"center"}}>
              {[0,1,2].map(i=>(
                <span key={i} style={{width:6,height:6,borderRadius:"50%",background:"#FAB008",
                  animation:`blink 1s ease-in-out ${i*0.18}s infinite`}}/>
              ))}
            </div>
          </div>
        )}
        {error&&<div style={{alignSelf:"center",fontSize:13,color:"#C93B2B",fontWeight:600,textAlign:"center"}}>{error}</div>}
      </div>

      <div style={{padding:"12px 18px",paddingBottom:"calc(12px + env(safe-area-inset-bottom,0px))",borderTop:"1px solid #E4E8E3",background:"#FFFFFF",display:"flex",gap:8,alignItems:"center"}}>
        <input value={input} onChange={e=>setInput(e.target.value)}
          onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();send();}}}
          placeholder="Ask Q about this question…" disabled={sending}
          style={{flex:1,padding:"12px 16px",borderRadius:999,border:"1.5px solid #E4E8E3",background:"#FFFCF3",color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:14,outline:"none"}}/>
        <button onClick={send} disabled={sending||!input.trim()} className="btn-press"
          style={{padding:"12px 20px",borderRadius:999,border:"none",background:"#0B4644",color:"#FFFFFF",
            fontFamily:"'Onest',sans-serif",fontSize:14,
            fontWeight:800,cursor:sending||!input.trim()?"default":"pointer",opacity:sending||!input.trim()?0.45:1,flexShrink:0}}>
          {sending?"…":"Send"}
        </button>
      </div>
    </div>
  );
}

// ─── DRILL SCREEN ─────────────────────────────────────────────────────────────
function DrillScreen({user,history,QB,onEnd,onBack,dark,setDark,T,showToast,onUpgrade,resumeSession,onResumeConsumed}) {
  const weakTopics=useMemo(()=>calcWeakTopics(history),[history]);
  const userSubjects=user.subjects||[];
  const [drillMode,setDrillMode]=useState("weak");
  const [selSub,setSelSub]=useState(userSubjects[0]||"");
  const [selCourse,setSelCourse]=useState(null);
  const [startedWith,setStartedWith]=useState(null);
  const [drillLabel,setDrillLabel]=useState("");
  const [selectedSubject,setSelectedSubject]=useState(userSubjects[0]||"");
  const [pendingDrill,setPendingDrill]=useState(null);
  const [confidence,setConfidence]=useState(null);
  const [resumeMeta,setResumeMeta]=useState(null); // {current,answers,startTime} for a resumed drill
  const qbLoaded=Object.keys(QB).length>0;
  const capStatus=user?.isPremium?null:DrillCap.check(user.uid);

  // Apply an interrupted drill session handed down from the dashboard's resume banner
  useEffect(()=>{
    if(resumeSession&&!startedWith){
      setStartedWith(resumeSession.questions);
      setSelectedSubject(resumeSession.subject);
      setResumeMeta({current:resumeSession.current||0,answers:resumeSession.answers||{},startTime:resumeSession.startTime});
      onResumeConsumed&&onResumeConsumed();
    }
  },[resumeSession]); // eslint-disable-line react-hooks/exhaustive-deps

  const subjectMeta=SUBJECT_META[selSub]||{color:"#B8973E",icon:"BKS"};
  const courses=JUPEB_COURSES[selSub]||[];

  // Enrich weak topics with their course codes (for display)
  const weakTopicsLabeled=useMemo(()=>
    weakTopics.map(t=>{
      // Try user's own subjects first before searching all
      for(const sub of (userSubjects||[])){
        const code=getQuestionCourse(sub,t);
        if(code)return{topic:t,code,subject:sub};
      }
      const{subject,code}=findTopicCourse(t);
      return{topic:t,code,subject};
    })
  ,[weakTopics,userSubjects]);

  if(startedWith){
    return <ExamScreen config={{questions:startedWith,subject:selectedSubject||userSubjects[0]||"Drill",year:"mixed",mode:"drill",timeLimit:15,startTime:resumeMeta?.startTime||Date.now()}} initialCurrent={resumeMeta?.current||0} initialAnswers={resumeMeta?.answers||{}} user={user} onEnd={r=>{track("drill_completed",{uid:user?.uid,pct:r.pct});onEnd({...r,mode:"Drill",confidence});setConfidence(null);setResumeMeta(null);}} onQuit={()=>{setStartedWith(null);setConfidence(null);setResumeMeta(null);}} onLimitHit={async partialResult=>{if(partialResult){await onEnd({...partialResult,mode:"Drill",confidence});setConfidence(null);setResumeMeta(null);}else{setStartedWith(null);setConfidence(null);setResumeMeta(null);}}} dark={dark} setDark={setDark} T={T} navOffset={65}/>;
  }

  const startDrill=async(questions,label,subjectName)=>{
    if(!qbLoaded){showToast&&showToast("Questions are still loading. Try again in a moment.","info");return;}
    if(!questions||questions.length===0){showToast&&showToast("No questions found for this selection. Try another.","info");return;}
    if(!user?.isPremium){
      // Weekly drill cap — 5 drill sessions per week for free users
      const cap=DrillCap.check(user.uid);
      if(!cap.allowed){
        showToast&&showToast("You've used all 5 free drills this week. Upgrade for unlimited.","info");
        onUpgrade&&onUpgrade();
        return;
      }
      try{
        const{allowed}=await checkDailyLimit(user.uid,false);
        if(!allowed){showToast&&showToast("Daily limit reached — upgrade to Premium to keep drilling.","info");onBack();return;}
      }catch{}
      DrillCap.increment(user.uid);
    }
    const shuffled=[...questions].sort(()=>Math.random()-0.5).slice(0,10);
    setDrillLabel(label);
    if(subjectName)setSelectedSubject(subjectName);
    setPendingDrill(shuffled);
  };

  // Confidence picker modal
  if(pendingDrill&&!confidence){
    return(
      <div style={{minHeight:"100dvh",background:"#FFFCF3",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:24,fontFamily:"'Onest',sans-serif"}}>
        <div style={{width:"100%",maxWidth:410,background:"#FFFFFF",border:"1.5px solid #E4E8E3",borderRadius:24,padding:26,boxShadow:"var(--cq-shadow-card)"}}>
          <div style={{fontSize:11,fontWeight:800,color:"#16684A",letterSpacing:"0.08em",marginBottom:10,textAlign:"center"}}>BEFORE YOU START</div>
          <div style={{fontSize:22,fontWeight:800,color:"#0B4644",marginBottom:4,textAlign:"center"}}>How confident do you feel on</div>
          <div style={{fontSize:22,fontWeight:800,color:"#16684A",marginBottom:22,textAlign:"center"}}>{drillLabel}<span className="cq-gold-dot">?</span></div>
          {[
            {level:"High",label:"High — I know this well",bg:"#EEF7F1",border:"#16684A",color:"#0B4644"},
            {level:"Medium",label:"Medium — Somewhat sure",bg:"#FFFDF6",border:"#FAB008",color:"#0B4644"},
            {level:"Low",label:"Low — Still figuring it out",bg:"#F4F6F3",border:"#D5DDD8",color:"#0B4644"},
          ].map(opt=>(
            <button key={opt.level} type="button" className="btn-press" onClick={()=>{setConfidence(opt.level);setStartedWith(pendingDrill);setPendingDrill(null);}} style={{
              width:"100%",padding:"14px 16px",border:`1.5px solid ${opt.border}`,borderRadius:14,
              background:opt.bg,color:opt.color,
              fontFamily:"'Onest',sans-serif",fontSize:14.5,fontWeight:800,cursor:"pointer",
              marginBottom:10,textAlign:"left",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <span>{opt.label}</span>
              <ChevronRight size={16} color="#0B4644"/>
            </button>
          ))}
          <button type="button" onClick={()=>setPendingDrill(null)} style={{width:"100%",padding:"10px",border:"none",background:"transparent",color:"#56645E",fontFamily:"'Onest',sans-serif",fontSize:13.5,fontWeight:700,cursor:"pointer",marginTop:4}}>Cancel</button>
        </div>
      </div>
    );
  }

  return (
    <div className="screen-enter" style={{minHeight:"100dvh",background:"#FFFCF3",color:"#0B4644",paddingBottom:96,fontFamily:"'Onest',sans-serif"}}>
      <div style={{background:"#FFFFFF",padding:"18px 20px 16px",borderBottom:"1px solid #E4E8E3"}}>
        <div style={{maxWidth:760,margin:"0 auto"}}>
          <button className="btn-press" onClick={onBack} style={{background:"none",border:"none",color:"#0B4644",cursor:"pointer",fontFamily:"'Onest',sans-serif",fontSize:14,fontWeight:700,padding:0,display:"inline-flex",alignItems:"center",gap:5,marginBottom:10}}>
            <ChevronLeft size={18} strokeWidth={2.5}/> <span>Back</span>
          </button>
          <div style={{fontSize:28,fontWeight:800,color:"#0B4644",letterSpacing:"-0.025em",lineHeight:1.1}}>Focused Drill<span className="cq-gold-dot">.</span></div>
          <div style={{fontSize:14,color:"#56645E",marginTop:4}}>10 targeted questions · 15 minutes</div>
          {capStatus&&(
            <div style={{display:"inline-flex",alignItems:"center",gap:6,marginTop:10,
              background:capStatus.remaining>0?"#FFFDF6":"#FDECEC",
              border:`1px solid ${capStatus.remaining>0?"#F2D794":"#F3B7B2"}`,
              borderRadius:999,padding:"4px 12px"}}>
              <span style={{fontSize:11.5,fontWeight:800,
                color:capStatus.remaining>0?"#0B4644":"#C93B2B"}}>
                {capStatus.remaining>0?`${capStatus.remaining} of 5 free drills left this week`:"Weekly free drill limit reached"}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* QB loading warning */}
      {!qbLoaded&&(
        <div style={{background:"#FFFDF6",borderBottom:"1px solid #F2D794",padding:"10px 18px",display:"flex",alignItems:"center",justifyContent:"center",gap:8}}>
          <div style={{display:"flex",gap:5}}>{[0,1,2].map(i=><div key={i} style={{width:5,height:5,borderRadius:"50%",background:"#FAB008",animation:`blink 1.2s ${i*0.2}s ease-in-out infinite`}}/>)}</div>
          <span style={{fontSize:12.5,fontWeight:700,color:"#0B4644"}}>Loading question bank — ready shortly</span>
        </div>
      )}

      <div style={{padding:"18px",maxWidth:760,margin:"0 auto",width:"100%"}}>
        {/* Mode toggle — 3 tabs */}
        <div className="fi1" style={{display:"flex",background:"#F4F6F3",borderRadius:14,padding:4,marginBottom:20,gap:4,border:"1px solid #E4E8E3"}}>
          {[{key:"weak",label:"Weak Spots"},{key:"course",label:"By Unit"},{key:"subject",label:"By Subject"}].map(m=>(
            <button key={m.key} className="btn-press" onClick={()=>setDrillMode(m.key)} style={{flex:1,padding:"10px 0",border:"none",borderRadius:11,background:drillMode===m.key?"#0B4644":"transparent",color:drillMode===m.key?"#FFFFFF":"#56645E",fontFamily:"'Onest',sans-serif",fontSize:13,cursor:"pointer",fontWeight:drillMode===m.key?800:600}}>
              {m.label}
            </button>
          ))}
        </div>

        {/* ── WEAK SPOTS — per subject ── */}
        {drillMode==="weak"&&(
          weakTopics.length===0?(
            <div className="fi2" style={{textAlign:"center",padding:"44px 20px",background:"#FFFFFF",border:"1.5px solid #E4E8E3",borderRadius:22}}>
              <div style={{margin:"0 auto 14px",display:"inline-flex"}}><BrandTargetIcon size={36} color="#16684A"/></div>
              <div style={{fontSize:20,fontWeight:800,color:"#0B4644",marginBottom:6}}>No weak spots flagged yet<span className="cq-gold-dot">.</span></div>
              <div style={{fontSize:14,color:"#56645E",lineHeight:1.5,marginBottom:20}}>
                Complete a practice test first — Q will spot the exact topics costing you marks and queue them here.
              </div>
              <BtnPrimary onClick={onBack}>Back to Tests →</BtnPrimary>
            </div>
          ):(
            <>
              {[...new Set([...userSubjects,...weakTopicsLabeled.map(w=>w.subject).filter(Boolean)])].map(sub=>{
                const subBlockers=weakTopicsLabeled.filter(w=>w.subject===sub);
                if(!subBlockers.length)return null;
                const meta=SUBJECT_META[sub]||{color:"#16684A",icon:"SUB"};
                return (
                  <div key={sub} className="fi2" style={{background:"#FFFFFF",border:"1.5px solid #E4E8E3",borderRadius:18,padding:"16px",marginBottom:12,boxShadow:"var(--cq-shadow-card)"}}>
                    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12}}>
                      <div style={{display:"flex",alignItems:"center",gap:10}}>
                        <SubjectBadge code={meta.icon} size={18}/>
                        <div style={{fontSize:16,color:"#0B4644",fontWeight:800}}>{sub}</div>
                      </div>
                      <button className="btn-press" onClick={()=>{
                        const qs=getQuestionsForDrill(QB,[sub],subBlockers.map(b=>b.topic),10);
                        startDrill(qs,`${sub} Weak Spots`,sub);
                      }} style={{background:"#EEF7F1",border:"1px solid #C8DFD1",borderRadius:999,padding:"6px 12px",color:"#16684A",fontFamily:"'Onest',sans-serif",fontSize:12.5,fontWeight:800,cursor:"pointer",flexShrink:0}}>
                        Fix These →
                      </button>
                    </div>
                    {subBlockers.slice(0,4).map(({topic,code},i)=>(
                      <div key={topic} style={{display:"flex",alignItems:"center",gap:9,marginBottom:i<subBlockers.length-1?7:0,padding:"9px 11px",background:"#F9FAF8",border:"1px solid #E9ECE8",borderRadius:11}}>
                        <span style={{width:8,height:8,borderRadius:"50%",background:i===0?"#C93B2B":"#FAB008",flexShrink:0}}/>
                        <span style={{fontSize:14,fontWeight:600,color:"#0B4644",flex:1}}>{topic}</span>
                        {code&&<span style={{fontSize:11,fontWeight:800,color:"#56645E",background:"#E8EFEA",borderRadius:6,padding:"2px 7px",flexShrink:0}}>{code}</span>}
                      </div>
                    ))}
                  </div>
                );
              })}
              <BtnPrimary onClick={()=>{
                const q=getQuestionsForDrill(QB,userSubjects,weakTopics,10);
                startDrill(q,"All Weak Spots","mixed");
              }}>Drill All Weak Spots — 10 Questions →</BtnPrimary>
            </>
          )
        )}

        {/* ── BY COURSE (001-004) ── */}
        {drillMode==="course"&&(
          <>
            <div className="fi2" style={{marginBottom:16}}>
              <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.07em",marginBottom:10}}>SELECT SUBJECT</div>
              <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
                {userSubjects.map(sub=>{
                  const active=sub===selSub;
                  return (
                    <button key={sub} className="btn-press" onClick={()=>{setSelSub(sub);setSelCourse(null);}} style={{padding:"9px 16px",border:active?"2px solid #0B4644":"1.5px solid #E4E8E3",borderRadius:999,background:active?"#0B4644":"#FFFFFF",cursor:"pointer",fontFamily:"'Onest',sans-serif",fontSize:13.5,color:active?"#FFFFFF":"#0B4644",fontWeight:active?800:600}}>
                      {sub}
                    </button>
                  );
                })}
              </div>
            </div>

            {selSub&&courses.length>0&&(
              <div className="fi3" style={{marginBottom:20}}>
                <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.07em",marginBottom:10}}>SELECT COURSE UNIT</div>
                {courses.map(c=>{
                  const qCount=qbLoaded?getQuestionsForCourse(QB,selSub,c.code).length:0;
                  const active=c.code===selCourse;
                  return (
                    <div key={c.code} className="btn-press" onClick={()=>setSelCourse(c.code)} style={{padding:"15px 16px",background:active?"#EEF7F1":"#FFFFFF",border:active?"2px solid #16684A":"1.5px solid #E4E8E3",borderRadius:16,cursor:"pointer",marginBottom:9}}>
                      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
                        <div style={{flex:1}}>
                          <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:4}}>
                            <span style={{fontSize:12,color:"#16684A",background:"#E8EFEA",padding:"2px 8px",borderRadius:6,fontWeight:800}}>{c.code}</span>
                            <span style={{fontSize:15,color:"#0B4644",fontWeight:700}}>{c.name}</span>
                          </div>
                          <div style={{fontSize:13,color:"#56645E",lineHeight:1.45}}>{c.desc}</div>
                        </div>
                        <div style={{textAlign:"right",marginLeft:10,flexShrink:0}}>
                          {qbLoaded?<div style={{fontSize:12,fontWeight:700,color:"#56645E"}}>{qCount} Qs</div>:<div style={{fontSize:12,color:"#56645E"}}>…</div>}
                          {active&&<div style={{fontSize:13,fontWeight:800,color:"#16684A",marginTop:2}}>✓</div>}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {selCourse&&(
              <BtnPrimary onClick={()=>{
                const qs=getQuestionsForCourse(QB,selSub,selCourse);
                startDrill(qs,selCourse,selSub);
              }}>Start {selCourse} Drill — 10 Questions →</BtnPrimary>
            )}
          </>
        )}

        {/* ── BY SUBJECT ── */}
        {drillMode==="subject"&&(
          <>
            <div className="fi2" style={{marginBottom:20}}>
              <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.07em",marginBottom:10}}>SELECT SUBJECT</div>
              <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
                {userSubjects.map(sub=>{
                  const active=sub===selSub;
                  return (
                    <button key={sub} className="btn-press" onClick={()=>setSelSub(sub)} style={{padding:"10px 16px",border:active?"2px solid #0B4644":"1.5px solid #E4E8E3",borderRadius:999,background:active?"#0B4644":"#FFFFFF",cursor:"pointer",fontFamily:"'Onest',sans-serif",fontSize:14,color:active?"#FFFFFF":"#0B4644",fontWeight:active?800:600}}>
                      {sub}
                    </button>
                  );
                })}
              </div>
            </div>
            {selSub&&(
              <div className="fi3">
                <BtnPrimary onClick={()=>startDrill(getAllQuestionsForSubject(QB,selSub),`${selSub} Drill`,selSub)}>
                  Start {selSub} Drill — 10 Questions →
                </BtnPrimary>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ─── TUTOR SCREEN — learn while answering, immediate per-question reveal ──────
// ─── REFERENCE BANK — static formulas/constants/tables, zero AI cost ──────────
// v1 starter set. Real, correct, useful now — meant to grow over time, not
// exhaustive on day one. Formulas use $$...$$ / $...$ so they reuse the exact
// same KaTeX rendering already built for AI Tutor (MathBlock/MathInline).
const REFERENCE_BANK={
  Mathematics:[
    {category:"Derivatives",items:[
      {name:"sin x",formula:"$$\\frac{d}{dx}(\\sin x) = \\cos x$$"},
      {name:"cos x",formula:"$$\\frac{d}{dx}(\\cos x) = -\\sin x$$"},
      {name:"tan x",formula:"$$\\frac{d}{dx}(\\tan x) = \\sec^{2} x$$"},
      {name:"cot x",formula:"$$\\frac{d}{dx}(\\cot x) = -\\csc^{2} x$$"},
      {name:"sec x",formula:"$$\\frac{d}{dx}(\\sec x) = \\sec x \\tan x$$"},
      {name:"csc x",formula:"$$\\frac{d}{dx}(\\csc x) = -\\csc x \\cot x$$"},
      {name:"eˣ",formula:"$$\\frac{d}{dx}(e^{x}) = e^{x}$$"},
      {name:"aˣ",formula:"$$\\frac{d}{dx}(a^{x}) = a^{x}\\ln a$$"},
      {name:"ln x",formula:"$$\\frac{d}{dx}(\\ln x) = \\frac{1}{x}$$"},
      {name:"xⁿ (power rule)",formula:"$$\\frac{d}{dx}(x^{n}) = nx^{n-1}$$"},
      {name:"Product rule",formula:"$$\\frac{d}{dx}(uv) = u'v + uv'$$"},
      {name:"Quotient rule",formula:"$$\\frac{d}{dx}\\left(\\frac{u}{v}\\right) = \\frac{u'v - uv'}{v^{2}}$$"},
      {name:"Chain rule",formula:"$$\\frac{dy}{dx} = \\frac{dy}{du}\\cdot\\frac{du}{dx}$$"},
      {name:"Parametric",formula:"$$\\frac{dy}{dx} = \\frac{dy/d\\theta}{dx/d\\theta}$$"},
    ]},
    {category:"Integrals",items:[
      {name:"sin x",formula:"$$\\int \\sin x \\, dx = -\\cos x + C$$"},
      {name:"cos x",formula:"$$\\int \\cos x \\, dx = \\sin x + C$$"},
      {name:"sec²x",formula:"$$\\int \\sec^{2} x \\, dx = \\tan x + C$$"},
      {name:"eˣ",formula:"$$\\int e^{x} \\, dx = e^{x} + C$$"},
      {name:"1/x",formula:"$$\\int \\frac{1}{x} \\, dx = \\ln|x| + C$$"},
      {name:"xⁿ (n ≠ -1)",formula:"$$\\int x^{n} \\, dx = \\frac{x^{n+1}}{n+1} + C$$"},
      {name:"Integration by parts",formula:"$$\\int u \\, dv = uv - \\int v \\, du$$"},
    ]},
    {category:"Trig identities",items:[
      {name:"Pythagorean",formula:"$$\\sin^{2}\\theta + \\cos^{2}\\theta = 1$$"},
      {name:"Double angle (sin)",formula:"$$\\sin 2\\theta = 2\\sin\\theta\\cos\\theta$$"},
      {name:"Double angle (cos)",formula:"$$\\cos 2\\theta = \\cos^{2}\\theta - \\sin^{2}\\theta$$"},
      {name:"tan θ",formula:"$$\\tan\\theta = \\frac{\\sin\\theta}{\\cos\\theta}$$"},
      {name:"1 + tan²θ",formula:"$$1 + \\tan^{2}\\theta = \\sec^{2}\\theta$$"},
      {name:"Sine rule",formula:"$$\\frac{a}{\\sin A} = \\frac{b}{\\sin B} = \\frac{c}{\\sin C}$$"},
      {name:"Cosine rule",formula:"$$a^{2} = b^{2} + c^{2} - 2bc\\cos A$$"},
    ]},
    {category:"Series & Binomial",items:[
      {name:"Arithmetic sum",formula:"$$S_n = \\frac{n}{2}\\left(2a + (n-1)d\\right)$$"},
      {name:"Geometric sum",formula:"$$S_n = \\frac{a(1-r^{n})}{1-r}$$"},
      {name:"Sum to infinity",formula:"$$S_\\infty = \\frac{a}{1-r}, \\ |r|<1$$"},
      {name:"Binomial theorem",formula:"$$(a+b)^{n} = \\sum_{k=0}^{n} \\binom{n}{k}a^{n-k}b^{k}$$"},
      {name:"Quadratic formula",formula:"$$x = \\frac{-b \\pm \\sqrt{b^{2}-4ac}}{2a}$$"},
    ]},
    {category:"Indices & Logarithms",items:[
      {name:"Product law (indices)",formula:"$$a^{m}\\times a^{n} = a^{m+n}$$"},
      {name:"Quotient law (indices)",formula:"$$\\frac{a^{m}}{a^{n}} = a^{m-n}$$"},
      {name:"Power law (indices)",formula:"$$(a^{m})^{n} = a^{mn}$$"},
      {name:"Negative index",formula:"$$a^{-n} = \\frac{1}{a^{n}}$$"},
      {name:"Fractional index",formula:"$$a^{\\frac{1}{n}} = \\sqrt[n]{a}$$"},
      {name:"Product law (logs)",formula:"$$\\log(mn) = \\log m + \\log n$$"},
      {name:"Quotient law (logs)",formula:"$$\\log\\left(\\frac{m}{n}\\right) = \\log m - \\log n$$"},
      {name:"Power law (logs)",formula:"$$\\log(m^{n}) = n\\log m$$"},
      {name:"Change of base",formula:"$$\\log_{a} b = \\frac{\\log b}{\\log a}$$"},
    ]},
    {category:"Complex Numbers",items:[
      {name:"Modulus",formula:"$$|z| = \\sqrt{a^{2}+b^{2}}, \\ z=a+bi$$"},
      {name:"Argument",formula:"$$\\arg(z) = \\tan^{-1}\\left(\\frac{b}{a}\\right)$$"},
      {name:"Polar form",formula:"$$z = r(\\cos\\theta + i\\sin\\theta)$$"},
      {name:"De Moivre's theorem",formula:"$$z^{n} = r^{n}(\\cos n\\theta + i\\sin n\\theta)$$"},
      {name:"Conjugate",formula:"$$\\bar{z} = a - bi$$"},
    ]},
    {category:"Coordinate Geometry",items:[
      {name:"Distance between two points",formula:"$$d = \\sqrt{(x_2-x_1)^{2}+(y_2-y_1)^{2}}$$"},
      {name:"Midpoint",formula:"$$M = \\left(\\frac{x_1+x_2}{2}, \\frac{y_1+y_2}{2}\\right)$$"},
      {name:"Gradient",formula:"$$m = \\frac{y_2-y_1}{x_2-x_1}$$"},
      {name:"Equation of a line",formula:"$$y - y_1 = m(x - x_1)$$"},
      {name:"Equation of a circle",formula:"$$(x-a)^{2}+(y-b)^{2}=r^{2}$$"},
      {name:"Parallel lines",formula:"$$m_1 = m_2$$"},
      {name:"Perpendicular lines",formula:"$$m_1 \\times m_2 = -1$$"},
    ]},
    {category:"Vectors",items:[
      {name:"Magnitude of a vector",formula:"$$|\\vec{r}| = \\sqrt{x^{2}+y^{2}+z^{2}}$$"},
      {name:"Dot product",formula:"$$\\vec{a}\\cdot\\vec{b} = |\\vec{a}||\\vec{b}|\\cos\\theta$$"},
      {name:"Cross product magnitude",formula:"$$|\\vec{a}\\times\\vec{b}| = |\\vec{a}||\\vec{b}|\\sin\\theta$$"},
      {name:"Unit vector",formula:"$$\\hat{a} = \\frac{\\vec{a}}{|\\vec{a}|}$$"},
    ]},
    {category:"Kinematics & Mechanics",items:[
      {name:"Velocity",formula:"$$v = u + at$$"},
      {name:"Displacement",formula:"$$s = ut + \\frac{1}{2}at^{2}$$"},
      {name:"v² equation",formula:"$$v^{2} = u^{2}+2as$$"},
      {name:"Relative velocity",formula:"$$\\vec{v}_{AB} = \\vec{v}_A - \\vec{v}_B$$"},
    ]},
    {category:"Statics & Moments",items:[
      {name:"Moment of a force",formula:"$$M = F \\times d$$"},
      {name:"Principle of moments",formula:"$$\\text{sum of clockwise moments} = \\text{sum of anticlockwise moments}$$"},
      {name:"Moment of inertia (point mass)",formula:"$$I = mr^{2}$$"},
      {name:"Radius of gyration",formula:"$$k = \\sqrt{\\frac{I}{m}}$$"},
    ]},
    {category:"Statistics — Measures",items:[
      {name:"Mean",formula:"$$\\bar{x} = \\frac{\\sum x}{n}$$"},
      {name:"Mean (frequency data)",formula:"$$\\bar{x} = \\frac{\\sum fx}{\\sum f}$$"},
      {name:"Variance",formula:"$$\\sigma^{2} = \\frac{\\sum(x-\\bar{x})^{2}}{n}$$"},
      {name:"Standard deviation",formula:"$$\\sigma = \\sqrt{\\frac{\\sum(x-\\bar{x})^{2}}{n}}$$"},
      {name:"Median (grouped data)",formula:"$$Median = L + \\left(\\frac{\\frac{n}{2}-CF}{f}\\right)h$$"},
    ]},
    {category:"Statistics — Probability & Distributions",items:[
      {name:"Combination",formula:"$$^{n}C_r = \\frac{n!}{r!(n-r)!}$$"},
      {name:"Permutation",formula:"$$^{n}P_r = \\frac{n!}{(n-r)!}$$"},
      {name:"Binomial probability",formula:"$$P(X=r) = \\,^{n}C_r\\, p^{r}q^{n-r}$$"},
      {name:"Binomial mean",formula:"$$E(X) = np$$"},
      {name:"Binomial variance",formula:"$$Var(X) = npq$$"},
      {name:"Standardized normal variable",formula:"$$z = \\frac{x-\\mu}{\\sigma}$$"},
      {name:"Correlation coefficient",formula:"$$r = \\frac{\\sum(x-\\bar{x})(y-\\bar{y})}{\\sqrt{\\sum(x-\\bar{x})^{2}\\sum(y-\\bar{y})^{2}}}$$"},
    ]},
  ],
  Physics:[
    {category:"Constants",items:[
      {name:"Speed of light, c",formula:"$$c = 3.0 \\times 10^{8} \\text{ m/s}$$"},
      {name:"Gravitational constant, G",formula:"$$G = 6.67 \\times 10^{-11} \\text{ N m}^{2}\\text{kg}^{-2}$$"},
      {name:"Acceleration due to gravity, g",formula:"$$g = 9.8 \\text{ m/s}^{2}$$"},
      {name:"Planck's constant, h",formula:"$$h = 6.626 \\times 10^{-34} \\text{ J s}$$"},
      {name:"Elementary charge, e",formula:"$$e = 1.6 \\times 10^{-19} \\text{ C}$$"},
      {name:"Electron mass",formula:"$$m_e = 9.11 \\times 10^{-31} \\text{ kg}$$"},
      {name:"Avogadro's number",formula:"$$N_A = 6.022 \\times 10^{23} \\text{ mol}^{-1}$$"},
      {name:"Boltzmann constant, k",formula:"$$k = 1.38 \\times 10^{-23} \\text{ J/K}$$"},
    ]},
    {category:"Mechanics",items:[
      {name:"Newton's 2nd law",formula:"$$F = ma$$"},
      {name:"Kinematics (v)",formula:"$$v = u + at$$"},
      {name:"Kinematics (s)",formula:"$$s = ut + \\frac{1}{2}at^{2}$$"},
      {name:"Kinematics (v²)",formula:"$$v^{2} = u^{2} + 2as$$"},
      {name:"Momentum",formula:"$$p = mv$$"},
      {name:"Kinetic energy",formula:"$$KE = \\frac{1}{2}mv^{2}$$"},
      {name:"Gravitational PE",formula:"$$PE = mgh$$"},
      {name:"Work done",formula:"$$W = Fd\\cos\\theta$$"},
      {name:"Power",formula:"$$P = \\frac{W}{t}$$"},
    ]},
    {category:"Electricity",items:[
      {name:"Ohm's law",formula:"$$V = IR$$"},
      {name:"Power (electrical)",formula:"$$P = IV = I^{2}R$$"},
      {name:"Coulomb's law",formula:"$$F = \\frac{kq_1q_2}{r^{2}}$$"},
      {name:"Capacitance",formula:"$$C = \\frac{Q}{V}$$"},
    ]},
    {category:"Waves & Modern Physics",items:[
      {name:"Wave equation",formula:"$$v = f\\lambda$$"},
      {name:"Photon energy",formula:"$$E = hf$$"},
      {name:"Photon momentum",formula:"$$p = \\frac{h}{\\lambda}$$"},
    ]},
    {category:"Elasticity & Fluids",items:[
      {name:"Hooke's law",formula:"$$F = ke$$"},
      {name:"Young's modulus",formula:"$$E = \\frac{F/A}{e/l}$$"},
      {name:"Elastic potential energy",formula:"$$E_p = \\frac{1}{2}ke^{2}$$"},
      {name:"Pressure in a fluid",formula:"$$P = h\\rho g$$"},
      {name:"Upthrust (Archimedes' principle)",formula:"$$U = \\rho V g$$"},
      {name:"Bernoulli's equation",formula:"$$P + \\frac{1}{2}\\rho v^{2} + \\rho g h = \\text{constant}$$"},
      {name:"Terminal velocity (Stokes' law)",formula:"$$v = \\frac{2r^{2}(\\rho - \\sigma)g}{9\\eta}$$"},
    ]},
    {category:"SHM & Circular Motion",items:[
      {name:"Angular velocity",formula:"$$\\omega = \\frac{2\\pi}{T} = 2\\pi f$$"},
      {name:"Centripetal acceleration",formula:"$$a = \\frac{v^{2}}{r} = \\omega^{2}r$$"},
      {name:"Centripetal force",formula:"$$F = \\frac{mv^{2}}{r}$$"},
      {name:"SHM acceleration",formula:"$$a = -\\omega^{2}x$$"},
      {name:"SHM period (mass–spring)",formula:"$$T = 2\\pi\\sqrt{\\frac{m}{k}}$$"},
      {name:"SHM period (simple pendulum)",formula:"$$T = 2\\pi\\sqrt{\\frac{l}{g}}$$"},
    ]},
    {category:"Heat & Thermodynamics",items:[
      {name:"Boyle's law",formula:"$$P_1V_1 = P_2V_2$$"},
      {name:"Charles's law",formula:"$$\\frac{V_1}{T_1} = \\frac{V_2}{T_2}$$"},
      {name:"Pressure law",formula:"$$\\frac{P_1}{T_1} = \\frac{P_2}{T_2}$$"},
      {name:"Ideal gas equation",formula:"$$PV = nRT$$"},
      {name:"Heat capacity",formula:"$$Q = mc\\Delta\\theta$$"},
      {name:"Latent heat",formula:"$$Q = mL$$"},
      {name:"Linear expansion",formula:"$$l = l_0(1+\\alpha\\Delta\\theta)$$"},
    ]},
    {category:"Optics",items:[
      {name:"Refractive index",formula:"$$n = \\frac{\\sin i}{\\sin r}$$"},
      {name:"Critical angle",formula:"$$\\sin C = \\frac{1}{n}$$"},
      {name:"Mirror / lens formula",formula:"$$\\frac{1}{f} = \\frac{1}{u}+\\frac{1}{v}$$"},
      {name:"Linear magnification",formula:"$$m = \\frac{v}{u} = \\frac{h_i}{h_o}$$"},
      {name:"Power of a lens",formula:"$$P = \\frac{1}{f}$$"},
    ]},
    {category:"Circuits — Series & Parallel",items:[
      {name:"Resistors in series",formula:"$$R = R_1+R_2+R_3$$"},
      {name:"Resistors in parallel",formula:"$$\\frac{1}{R} = \\frac{1}{R_1}+\\frac{1}{R_2}+\\frac{1}{R_3}$$"},
      {name:"EMF & internal resistance",formula:"$$\\varepsilon = I(R+r)$$"},
      {name:"Capacitors in parallel",formula:"$$C = C_1+C_2+C_3$$"},
      {name:"Capacitors in series",formula:"$$\\frac{1}{C} = \\frac{1}{C_1}+\\frac{1}{C_2}+\\frac{1}{C_3}$$"},
      {name:"Energy stored in a capacitor",formula:"$$E = \\frac{1}{2}CV^{2}$$"},
    ]},
    {category:"Electromagnetism",items:[
      {name:"Faraday's law (induced EMF)",formula:"$$\\varepsilon = -\\frac{d\\Phi}{dt}$$"},
      {name:"Magnetic flux",formula:"$$\\Phi = BA$$"},
      {name:"Force on a current-carrying conductor",formula:"$$F = BIl\\sin\\theta$$"},
      {name:"Transformer equation",formula:"$$\\frac{V_p}{V_s} = \\frac{N_p}{N_s}$$"},
    ]},
    {category:"Modern & Nuclear Physics",items:[
      {name:"Photoelectric equation",formula:"$$hf = \\phi + KE_{max}$$"},
      {name:"Mass–energy equivalence",formula:"$$E = mc^{2}$$"},
      {name:"Radioactive decay law",formula:"$$N = N_0 e^{-\\lambda t}$$"},
      {name:"Half-life",formula:"$$t_{1/2} = \\frac{0.693}{\\lambda}$$"},
      {name:"de Broglie wavelength",formula:"$$\\lambda = \\frac{h}{p}$$"},
    ]},
  ],
  Chemistry:[
    {category:"Constants",items:[
      {name:"Gas constant, R",formula:"$$R = 8.314 \\text{ J mol}^{-1}\\text{K}^{-1}$$"},
      {name:"Avogadro's number",formula:"$$N_A = 6.022 \\times 10^{23} \\text{ mol}^{-1}$$"},
      {name:"Faraday's constant, F",formula:"$$F = 96500 \\text{ C mol}^{-1}$$"},
      {name:"Standard molar volume",formula:"$$V_m = 22.4 \\text{ L at STP}$$"},
    ]},
    {category:"Mole Concept & Gas Laws",items:[
      {name:"Moles",formula:"$$n = \\frac{\\text{mass}}{\\text{molar mass}}$$"},
      {name:"Ideal gas law",formula:"$$PV = nRT$$"},
      {name:"Boyle's law",formula:"$$P_1V_1 = P_2V_2$$"},
      {name:"Concentration",formula:"$$c = \\frac{n}{V}$$"},
    ]},
    {category:"Equilibrium & Kinetics",items:[
      {name:"Equilibrium constant",formula:"$$K_c = \\frac{[\\text{products}]}{[\\text{reactants}]}$$"},
      {name:"pH",formula:"$$pH = -\\log[H^{+}]$$"},
      {name:"First-order half-life",formula:"$$t_{1/2} = \\frac{0.693}{k}$$"},
    ]},
    {category:"Electrochemistry",items:[
      {name:"Faraday's 1st law",formula:"$$m = \\frac{Q \\times M}{F \\times z}$$"},
      {name:"Cell EMF",formula:"$$E_{cell} = E_{cathode} - E_{anode}$$"},
    ]},
    {category:"Organic Chemistry",items:[
      {name:"Alkanes (general formula)",formula:"$$C_nH_{2n+2}$$"},
      {name:"Alkenes (general formula)",formula:"$$C_nH_{2n}$$"},
      {name:"Alkynes (general formula)",formula:"$$C_nH_{2n-2}$$"},
      {name:"Empirical → molecular formula",formula:"$$n = \\frac{\\text{molecular mass}}{\\text{empirical formula mass}}$$"},
      {name:"Percentage composition",formula:"$$\\% = \\frac{\\text{mass of element}}{\\text{molar mass of compound}}\\times 100$$"},
    ]},
    {category:"Thermochemistry",items:[
      {name:"Heat energy",formula:"$$Q = mc\\Delta T$$"},
      {name:"Enthalpy change",formula:"$$\\Delta H = H_{products} - H_{reactants}$$"},
      {name:"Hess's law",formula:"$$\\Delta H_{reaction} = \\sum \\Delta H_{products} - \\sum \\Delta H_{reactants}$$"},
    ]},
    {category:"Quantitative Analysis",items:[
      {name:"Dilution formula",formula:"$$C_1V_1 = C_2V_2$$"},
      {name:"Titration at equivalence",formula:"$$\\frac{C_AV_A}{C_BV_B} = \\frac{n_A}{n_B}$$"},
      {name:"Number of moles",formula:"$$n = \\frac{m}{M} = \\frac{V}{V_m} = cV$$"},
    ]},
  ],
};

function ReferenceBankScreen({user,onBack,dark,setDark,T}){
  useKatexReady();
  const userSubjects=(user.subjects||[]).filter(s=>REFERENCE_BANK[s]);
  const availableSubjects=Object.keys(REFERENCE_BANK).filter(s=>userSubjects.length===0||userSubjects.includes(s));
  const[selSub,setSelSub]=useState(availableSubjects[0]||"Mathematics");
  const[query,setQuery]=useState("");

  const categories=REFERENCE_BANK[selSub]||[];
  const filtered=query.trim()?categories.map(cat=>({
    ...cat,
    items:cat.items.filter(it=>it.name.toLowerCase().includes(query.toLowerCase())||cat.category.toLowerCase().includes(query.toLowerCase()))
  })).filter(cat=>cat.items.length>0):categories;

  return(
    <div className="screen-enter" style={{minHeight:"100dvh",background:"#FFFCF3",color:"#0B4644",paddingBottom:90,fontFamily:"'Onest',sans-serif"}}>
      <div style={{background:"#FFFFFF",padding:"18px 20px 16px",borderBottom:"1px solid #E4E8E3"}}>
        <div style={{maxWidth:760,margin:"0 auto"}}>
          <button className="btn-press" onClick={onBack} style={{background:"none",border:"none",color:"#0B4644",cursor:"pointer",fontFamily:"'Onest',sans-serif",fontSize:14,fontWeight:700,padding:0,display:"inline-flex",alignItems:"center",gap:5,marginBottom:10}}>
            <ChevronLeft size={18} strokeWidth={2.5}/> <span>Back</span>
          </button>
          <div style={{display:"flex",alignItems:"center",gap:8}}>
            <Sigma size={22} color="#16684A"/>
            <div style={{fontSize:26,fontWeight:800,color:"#0B4644",letterSpacing:"-0.025em"}}>Formula Bank<span className="cq-gold-dot">.</span></div>
          </div>
          <div style={{fontSize:13.5,color:"#56645E",marginTop:3}}>Key formulas, constants & equations for quick revision</div>
        </div>
      </div>

      <div style={{padding:18,maxWidth:760,margin:"0 auto",width:"100%"}}>
        <div style={{position:"relative",marginBottom:14}}>
          <Search size={16} color="#56645E" style={{position:"absolute",left:14,top:"50%",transform:"translateY(-50%)"}}/>
          <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search formulas e.g. 'derivative of sin', 'pH'..."
            style={{width:"100%",padding:"12px 14px 12px 38px",borderRadius:14,border:"1.5px solid #E4E8E3",background:"#FFFFFF",color:"#0B4644",fontSize:14,fontFamily:"'Onest',sans-serif",outline:"none"}}/>
        </div>

        <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:20}}>
          {availableSubjects.map(sub=>{
            const active=sub===selSub;
            return(
              <button key={sub} className="btn-press" onClick={()=>{setSelSub(sub);setQuery("");}} style={{padding:"8px 15px",border:active?"2px solid #0B4644":"1.5px solid #E4E8E3",borderRadius:999,background:active?"#0B4644":"#FFFFFF",cursor:"pointer",fontFamily:"'Onest',sans-serif",fontSize:13,color:active?"#FFFFFF":"#0B4644",fontWeight:active?800:600}}>
                {sub}
              </button>
            );
          })}
        </div>

        {filtered.length===0&&(
          <div style={{textAlign:"center",padding:"40px 0",color:"#56645E",fontSize:14}}>No matching formulas found.</div>
        )}

        {filtered.map(cat=>(
          <div key={cat.category} style={{marginBottom:22}}>
            <div style={{fontSize:11.5,fontWeight:800,color:"#16684A",letterSpacing:"0.07em",marginBottom:8}}>{cat.category.toUpperCase()}</div>
            {cat.items.map(it=>(
              <div key={it.name} style={{padding:"14px 16px",background:"#FFFFFF",borderRadius:16,border:"1.5px solid #E4E8E3",marginBottom:9,boxShadow:"var(--cq-shadow-card)"}}>
                <div style={{fontSize:13,fontWeight:700,color:"#56645E",marginBottom:5}}>{it.name}</div>
                <div style={{fontSize:16,color:"#0B4644",fontWeight:700}}>
                  {renderMathText(it.formula,T)}
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── THEORY QUESTION PREVIEW HELPERS (Theory Chat picker + pinned header) ──
// Mirrors the exact fallback TheoryScreen already uses (see its "Question
// text — only when flat" comment, ~line 11656): many theoryQuestions docs
// store a bare course/unit header in `question` (e.g. "PHY 003: ELECTRICITY
// AND MAGNETISM") and keep the real content in subQuestions[].text. Reading
// `question` unconditionally — which the old chat picker and pinned header
// both did — is what surfaced those headers as "questions" on screen. Same
// data, same fallback TheoryScreen already trusts; just applied here too.
// Renders a possibly multi-topic string as compact pills instead of one
// giant wrapped label. Some theory docs (esp. "Paper 1 quickfire" style —
// several short unrelated sub-parts in one document) have a topic field
// that's a comma-joined list of every topic the question touches, not a
// single canonical topic — that's real content, not bad data, so it's kept
// as-is and just rendered sensibly here rather than as one wrapped pill.
function TopicChips({topic,T,max=2}){
  if(!topic)return null;
  const parts=topic.split(",").map(s=>s.trim()).filter(Boolean);
  if(parts.length===0)return null;
  const shown=parts.slice(0,max);
  const extra=parts.length-shown.length;
  return(
    <div style={{display:"flex",alignItems:"center",gap:5,flexWrap:"wrap"}}>
      {shown.map((t,i)=>(
        <span key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.gold,letterSpacing:"0.06em",
          background:"rgba(184,151,62,0.1)",border:"1px solid rgba(184,151,62,0.25)",borderRadius:10,padding:"2px 8px",whiteSpace:"nowrap"}}>
          {t.toUpperCase()}
        </span>
      ))}
      {extra>0&&(
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,whiteSpace:"nowrap"}}>+{extra} more</span>
      )}
    </div>
  );
}
function theoryQuestionPreview(q){
  if(!q)return"";
  const sqs=q.subQuestions||[];
  if(sqs.length>0){
    const joined=sqs.map(sq=>sq.text).filter(Boolean).join(" ").trim();
    if(joined)return joined;
  }
  return(q.question||"").trim();
}
function theoryQuestionMarks(q){
  if(!q)return null;
  if(q.totalMarks)return q.totalMarks;
  const sqs=q.subQuestions||[];
  if(sqs.length>0){
    const sum=sqs.reduce((s,sq)=>s+(Number(sq.marks)||0),0);
    return sum||null;
  }
  return null;
}
function groupTheoryQuestionsByYear(questions){
  const groups={};
  questions.forEach(q=>{
    const y=q.year||"Other";
    (groups[y]=groups[y]||[]).push(q);
  });
  return Object.keys(groups).sort((a,b)=>(b==="Other"?-1:a==="Other"?1:b-a)).map(y=>({year:y,items:groups[y]}));
}
// One tappable past-question card — tap opens Theory Chat with that question
// already selected, no intermediate step. Visual language matches the rest
// of Crediq (surface/border/gold from the theme) rather than a generic list row.
function TheoryQuestionCard({q,onSelect}){
  const preview=theoryQuestionPreview(q)||"(question text unavailable)";
  const marks=theoryQuestionMarks(q);
  return(
    <button onClick={()=>onSelect(q)} className="btn-press"
      style={{textAlign:"left",width:"100%",padding:"15px 16px",borderRadius:18,
        border:"1.5px solid #E4E8E3",background:"#FFFFFF",cursor:"pointer",
        display:"flex",flexDirection:"column",gap:8,fontFamily:"'Onest',sans-serif"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}>
        <div style={{display:"flex",alignItems:"center",gap:6,flexWrap:"wrap"}}>
          {q.topic&&(
            <span style={{fontSize:11,fontWeight:700,color:"#16684A",background:"#E8F3EC",border:"1px solid #C8DFD1",borderRadius:999,padding:"3px 10px"}}>
              {String(q.topic).split("—")[0].trim()}
            </span>
          )}
          {q.paperNumber&&(
            <span style={{fontSize:11.5,fontWeight:700,color:"#56645E"}}>Paper {q.paperNumber}</span>
          )}
        </div>
        {marks&&(
          <span style={{fontSize:11.5,fontWeight:800,color:"#0B4644",background:"#FFFDF6",border:"1px solid #F2D794",borderRadius:999,padding:"3px 9px",whiteSpace:"nowrap",flexShrink:0}}>
            {marks} mark{marks===1?"":"s"}
          </span>
        )}
      </div>
      <div style={{display:"flex",alignItems:"flex-start",gap:10}}>
        <div style={{flex:1,fontSize:14,fontWeight:600,lineHeight:1.5,color:"#0B4644",
          display:"-webkit-box",WebkitLineClamp:3,WebkitBoxOrient:"vertical",overflow:"hidden"}}>
          {preview}
        </div>
        <ChevronRight size={17} style={{flexShrink:0,marginTop:2,color:"#16684A"}}/>
      </div>
    </button>
  );
}

function TutorScreen({user,QB,onBack,dark,setDark,T,onUpgrade,onOpenStudy,resumeSession,onResumeConsumed,initialSubject}) {
  const userSubjects=user.subjects||[];
  const[selSub,setSelSub]=useState(initialSubject||userSubjects[0]||"");
  const[session,setSession]=useState(null); // array of questions once started
  const[idx,setIdx]=useState(0);
  const[selectedOpt,setSelectedOpt]=useState(null);
  const[revealed,setRevealed]=useState(false);
  const[showReport,setShowReport]=useState(false);
  const[showSummary,setShowSummary]=useState(false);
  const[answersByIndex,setAnswersByIndex]=useState({});
  const[showCalc,setShowCalc]=useState(false);
  const[tutorMode,setTutorMode]=useState("mcq");
  const[theorySubject,setTheorySubject]=useState(initialSubject||userSubjects[0]||"");
  const[theoryQuestions,setTheoryQuestions]=useState([]);
  const[theoryQLoading,setTheoryQLoading]=useState(false);
  const[theoryQErr,setTheoryQErr]=useState("");
  const[selectedChatQuestion,setSelectedChatQuestion]=useState(null);
  const[showNotes,setShowNotes]=useState(false);
  const[showFormulaBank,setShowFormulaBank]=useState(false);
  const autoStartedRef=useRef(false);
  const qbLoaded=Object.keys(QB).length>0;

  // Real JAMB Use of English allocates ~17-20% (10/60) to Prescribed Text (Wounds to Wings).
  const pickGuidedSession=(all,subj,count=10)=>{
    const shuffle=arr=>[...arr].sort(()=>Math.random()-0.5);
    if(subj==="Use of English"){
      const isNovel=q=>/prescribed text|wounds to wings/i.test(q.topic||"");
      const novelQs=shuffle(all.filter(isNovel));
      const otherQs=shuffle(all.filter(q=>!isNovel(q)));
      const novelQuota=Math.min(novelQs.length,Math.max(2,Math.round(count*0.2)));
      const combined=[...novelQs.slice(0,novelQuota),...otherQs.slice(0,count-novelQuota)];
      return shuffle(combined).slice(0,count);
    }
    return shuffle(all).slice(0,count);
  };

  // Auto-start guided session immediately if launched from Study or Tests with a subject
  useEffect(()=>{
    if(initialSubject&&qbLoaded&&!session&&!resumeSession&&!autoStartedRef.current){
      const all=getAllQuestionsForSubject(QB,initialSubject);
      if(all&&all.length>0){
        autoStartedRef.current=true;
        const shuffled=pickGuidedSession(all,initialSubject,10);
        setSelSub(initialSubject);
        setSession(shuffled);
        setIdx(0);
        setSelectedOpt(null);
        setRevealed(false);
        setAnswersByIndex({});
        setShowSummary(false);
      }
    }
  },[initialSubject,qbLoaded,QB,session,resumeSession]);

  // Session-level "remaining AI Tutor uses today" — fetched ONCE per session
  // start, not per question. AiTutorButton used to re-fetch this on every
  // mount (which happens every time a question is revealed, since it's
  // conditionally rendered inside {revealed && (...)}), turning a purely
  // informational read into one of the highest-volume Firestore reads in
  // the whole app during a busy exam period. This is not the security
  // boundary (ai-tutor.js enforces the real cap server-side) — it's just
  // UI, so a session-level snapshot decremented locally after each real
  // generation is exactly as correct for the student as a fresh read every
  // question would be, at a fraction of the reads.
  const[remainingToday,setRemainingToday]=useState(null); // null = unknown/premium
  useEffect(()=>{
    let cancelled=false;
    getAiTutorRemainingToday(user).then(r=>{if(!cancelled)setRemainingToday(r);});
    return()=>{cancelled=true;};
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[user?.uid]);

  // Ends the session everywhere it can end (finished the last question, or
  // exited manually) — centralized so the resume snapshot always gets cleared
  // and can never resurrect a session the student actually finished.
  const endSession=()=>{clearResumeSnapshot();setSession(null);};

  // Apply an interrupted AI Tutor session handed down from the dashboard's
  // resume flow (or auto-resumed silently at the App level on a quick reload).
  useEffect(()=>{
    if(resumeSession&&!session){
      setSession(resumeSession.questions);
      setSelSub(resumeSession.subject);
      setIdx(resumeSession.idx||0);
      setSelectedOpt(resumeSession.selectedOpt??null);
      setRevealed(!!resumeSession.revealed);
      setAnswersByIndex(resumeSession.answersByIndex||{});
      setShowSummary(false);
      onResumeConsumed&&onResumeConsumed();
    }
  },[resumeSession]); // eslint-disable-line react-hooks/exhaustive-deps

  // Save enough to fully reconstruct this session if the app gets closed mid-way.
  useEffect(()=>{
    if(!session||!session.length)return;
    saveResumeSnapshot({
      uid:user?.uid||null,
      subject:selSub,mode:"tutor",
      questionIds:session.map(q=>q.id),
      current:idx,selectedOpt,revealed,answersByIndex,
      savedAt:Date.now(),
    });
  },[session,idx,selectedOpt,revealed,answersByIndex]); // eslint-disable-line react-hooks/exhaustive-deps

  const startSession=()=>{
    const all=getAllQuestionsForSubject(QB,selSub);
    if(!all||all.length===0)return;
    const shuffled=pickGuidedSession(all,selSub,10);
    setSession(shuffled);setIdx(0);setSelectedOpt(null);setRevealed(false);setAnswersByIndex({});setShowSummary(false);
  };

  // Loads a lightweight, unfiltered batch of this subject's theory questions
  // for the chat picker — same Firestore collection TheoryScreen uses, but
  // deliberately without its year/paper filters or KNOWN_BROKEN_THEORY_IDS
  // exclusion list: this is browse-to-chat, not a scored session, so a
  // stale/broken question here is just a bad pick a student scrolls past,
  // not a mark-affecting problem the way it would be in a real Theory run.
  const loadTheoryQuestionsForChat=async()=>{
    if(!theorySubject){setTheoryQErr("Select a subject first");return;}
    setTheoryQLoading(true);setTheoryQErr("");setTheoryQuestions([]);
    try{
      const allQs=await fetchQuestionsFromSupabase(theorySubject,"JUPEB");
      const qs=(allQs||[]).filter(q=>q.examType==="THEORY"||q.type==="theory").map(q=>({
        ...q,
        subQuestions:(q.subQuestions||[]).map(sq=>({
          ...sq,
          text:sq.text||sq.question||"",
          answer:sq.answer||sq.modelAnswer||sq.markingGuide||"",
        })),
        answer:q.answer||q.modelAnswer||q.markingGuide||"",
      }));
      if(!qs.length)setTheoryQErr("No theory questions found for this subject.");
      setTheoryQuestions(qs);
    }catch(err){setTheoryQErr("Couldn't load questions — try again.");}
    setTheoryQLoading(false);
  };

  const [comboStreak,setComboStreak]=useState(0);

  const pickOption=letter=>{
    if(revealed)return;
    setSelectedOpt(letter);setRevealed(true);
    setAnswersByIndex(prev=>({...prev,[idx]:letter}));
    const curQ=session?.[idx];
    const right=curQ&&answersMatch(letter,curQ.correctAnswer);
    if(right){
      const nextStreak=comboStreak+1;
      setComboStreak(nextStreak);
      try{
        if(typeof navigator!=="undefined"&&navigator.vibrate){
          navigator.vibrate(nextStreak>=3?[14,36,20]:12);
        }
      }catch{}
    }else{
      setComboStreak(0);
    }
  };

  const previous=()=>{
    if(idx<=0)return;
    const prevIdx=idx-1;
    setIdx(prevIdx);
    setSelectedOpt(answersByIndex[prevIdx]??null);
    setRevealed(answersByIndex[prevIdx]!=null);
    window.scrollTo({top:0,behavior:"smooth"});
  };

  const next=()=>{
    if(idx+1>=session.length){clearResumeSnapshot();setShowSummary(true);window.scrollTo({top:0,behavior:"smooth"});return;}
    const nextIdx=idx+1;
    setIdx(nextIdx);
    setSelectedOpt(answersByIndex[nextIdx]??null);
    setRevealed(answersByIndex[nextIdx]!=null);
    window.scrollTo({top:0,behavior:"smooth"});
  };

  const jumpTo=targetIdx=>{
    if(targetIdx<0||targetIdx>=session.length)return;
    setIdx(targetIdx);
    setSelectedOpt(answersByIndex[targetIdx]??null);
    setRevealed(answersByIndex[targetIdx]!=null);
    window.scrollTo({top:0,behavior:"smooth"});
  };

  // ── Completed session summary ──
  if(session&&showSummary){
    const correct=session.reduce((n,item,i)=>n+(answersMatch(answersByIndex[i],item.correctAnswer)?1:0),0);
    return(
      <div className="screen-enter" style={{minHeight:"100dvh",background:"#FFFCF3",color:"#0B4644",padding:"28px 18px 96px",fontFamily:"Onest,sans-serif"}}>
        <div style={{maxWidth:620,margin:"0 auto",textAlign:"center"}}>
          <div style={{fontSize:12,fontWeight:800,color:"#16684A",letterSpacing:".08em",marginBottom:12}}>GUIDED PRACTICE COMPLETE</div>
          <div style={{fontSize:30,fontWeight:900}}>Well done<span className="cq-gold-dot">.</span></div>
          <div style={{fontSize:15,color:"#56645E",marginTop:8}}>{selSub} · {session.length} questions</div>
          <div style={{margin:"26px 0 18px",padding:24,borderRadius:24,background:"#FFFFFF",border:"1.5px solid #E4E8E3"}}>
            <div style={{fontSize:48,fontWeight:900,color:"#0B4644"}}>{correct}/{session.length}</div>
            <div style={{fontSize:14,fontWeight:700,color:"#56645E"}}>Correct answers</div>
            <div style={{display:"flex",justifyContent:"center",gap:22,marginTop:18,fontSize:13,fontWeight:700}}><span style={{color:"#16684A"}}>{correct} correct</span><span style={{color:"#C93B2B"}}>{session.length-correct} incorrect</span></div>
            <div style={{height:9,background:"#F0F2ED",borderRadius:99,overflow:"hidden",marginTop:18}}><div style={{height:"100%",width:(Math.round(correct/session.length*100))+"%",background:"#16684A",borderRadius:99}}/></div>
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:10}}>
            <BtnPrimary onClick={()=>{startSession();window.scrollTo({top:0,behavior:"smooth"});}}>Practice 10 more {selSub} →</BtnPrimary>
            <button className="btn-press" onClick={()=>{endSession();onBack&&onBack();}} style={{height:48,borderRadius:14,border:"1.5px solid #0B4644",background:"#FFFFFF",color:"#0B4644",fontFamily:"Onest,sans-serif",fontSize:14,fontWeight:800,cursor:"pointer"}}>Done · Back to Tests</button>
            <button className="btn-press" onClick={()=>{setIdx(0);setSelectedOpt(answersByIndex[0]??null);setRevealed(answersByIndex[0]!=null);setShowSummary(false);window.scrollTo({top:0,behavior:"smooth"});}} style={{height:46,borderRadius:14,border:"1.5px solid #DDE5DE",background:"transparent",color:"#56645E",fontFamily:"Onest,sans-serif",fontSize:13.5,fontWeight:700,cursor:"pointer"}}>Review answers</button>
          </div>
        </div>
      </div>
    );
  }

  // ── Subject picker (before a session starts) ──
  if(!session){
    return(
      <div className="screen-enter" style={{minHeight:"100dvh",background:"#FFFCF3",color:"#0B4644",paddingBottom:96,fontFamily:"'Onest',sans-serif"}}>
        <div style={{background:"#FFFFFF",padding:"18px 20px 16px",borderBottom:"1px solid #E4E8E3"}}>
          <div style={{maxWidth:760,margin:"0 auto"}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
              <button className="btn-press" onClick={onBack} style={{background:"none",border:"none",color:"#0B4644",cursor:"pointer",fontFamily:"'Onest',sans-serif",fontSize:14,fontWeight:700,padding:0,display:"inline-flex",alignItems:"center",gap:5}}>
                <ChevronLeft size={18} strokeWidth={2.5}/> <span>Back</span>
              </button>
              <div style={{display:"flex",alignItems:"center",gap:8}}>
                <button className="btn-press" onClick={()=>setShowFormulaBank(true)} title="Formula Bank" style={{height:34,padding:"0 11px",borderRadius:999,background:"#F4F6F3",border:"1px solid #E4E8E3",color:"#0B4644",cursor:"pointer",display:"inline-flex",alignItems:"center",gap:5,fontSize:12,fontWeight:700}}>
                  <Sigma size={14}/> <span>Formulas</span>
                </button>
              </div>
            </div>
            <div style={{fontSize:28,fontWeight:800,color:"#0B4644",letterSpacing:"-0.025em",lineHeight:1.1}}>Guided Practice<span className="cq-gold-dot">.</span></div>
            <div style={{fontSize:14,color:"#56645E",marginTop:4}}>Learn one question at a time with instant explanations — no timer pressure</div>
          </div>
        </div>

        {!qbLoaded&&(
          <div style={{background:"#FFFDF6",borderBottom:"1px solid #F2D794",padding:"10px 18px",display:"flex",alignItems:"center",justifyContent:"center",gap:8}}>
            <span style={{fontSize:13,fontWeight:700,color:"#0B4644"}}>Loading your questions — ready in a moment…</span>
          </div>
        )}

        {(user?.examTrack||"JUPEB")==="JUPEB"&&(
          <div style={{padding:"16px 18px 0",maxWidth:760,margin:"0 auto",width:"100%"}}>
            <div style={{display:"flex",gap:6,background:"#F4F6F3",padding:4,borderRadius:14,border:"1px solid #E4E8E3"}}>
              <button onClick={()=>{setTutorMode("mcq");setSelectedChatQuestion(null);}} className="btn-press"
                style={{flex:1,padding:"10px 12px",borderRadius:11,border:"none",
                  background:tutorMode==="mcq"?"#0B4644":"transparent",color:tutorMode==="mcq"?"#FFFFFF":"#56645E",
                  fontFamily:"'Onest',sans-serif",fontSize:13.5,fontWeight:800,cursor:"pointer"}}>
                Objective Practice
              </button>
              <button onClick={()=>setTutorMode("theory")} className="btn-press"
                style={{flex:1,padding:"10px 12px",borderRadius:11,border:"none",
                  background:tutorMode==="theory"?"#0B4644":"transparent",color:tutorMode==="theory"?"#FFFFFF":"#56645E",
                  fontFamily:"'Onest',sans-serif",fontSize:13.5,fontWeight:800,cursor:"pointer",display:"inline-flex",alignItems:"center",justifyContent:"center",gap:6}}>
                <span>Theory Chat</span>
                <span style={{fontSize:9.5,fontWeight:800,padding:"2px 6px",borderRadius:999,background:tutorMode==="theory"?"#FAB008":"rgba(250,176,8,0.22)",color:"#0B4644",letterSpacing:"0.04em"}}>SOON</span>
              </button>
            </div>
          </div>
        )}

        {tutorMode==="mcq"&&(
        <div style={{padding:18,maxWidth:760,margin:"0 auto",width:"100%"}}>
          <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.07em",marginBottom:10}}>CHOOSE SUBJECT</div>
          <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:22}}>
            {userSubjects.map(sub=>{
              const active=sub===selSub;
              return(
                <button key={sub} className="btn-press" onClick={()=>setSelSub(sub)} style={{padding:"10px 16px",border:active?"2px solid #0B4644":"1.5px solid #E4E8E3",borderRadius:999,background:active?"#0B4644":"#FFFFFF",cursor:"pointer",fontFamily:"'Onest',sans-serif",fontSize:14,color:active?"#FFFFFF":"#0B4644",fontWeight:active?800:600}}>
                  {sub}
                </button>
              );
            })}
          </div>
          {selSub&&(
            <BtnPrimary onClick={startSession} disabled={!qbLoaded}>
              {qbLoaded?`Start ${selSub} — 10 Questions →`:"Loading questions…"}
            </BtnPrimary>
          )}
        </div>
        )}

        {tutorMode==="theory"&&(
          <div style={{padding:20,maxWidth:760,margin:"0 auto",width:"100%"}}>
            <div style={{position:"relative",borderRadius:22,overflow:"hidden",border:"1.5px solid #E4E8E3",background:"#FFFFFF"}}>
              {/* Blurred preview backdrop */}
              <div aria-hidden="true" style={{filter:"blur(4.5px)",opacity:0.45,pointerEvents:"none",userSelect:"none",padding:22}}>
                <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.07em",marginBottom:10}}>CHOOSE SUBJECT</div>
                <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:18}}>
                  {["Physics","Chemistry","Biology"].map(s=>(
                    <span key={s} style={{padding:"9px 15px",borderRadius:999,border:"1.5px solid #E4E8E3",fontSize:13.5,fontWeight:700,color:"#0B4644"}}>{s}</span>
                  ))}
                </div>
                <div style={{height:54,borderRadius:14,background:"#F4F6F3",marginBottom:12}}/>
                <div style={{height:54,borderRadius:14,background:"#F4F6F3"}}/>
              </div>
              {/* Crisp Coming Soon Overlay */}
              <div style={{position:"absolute",inset:0,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",textAlign:"center",padding:24,background:"rgba(255,252,243,0.72)",backdropFilter:"blur(3px)"}}>
                <span style={{display:"inline-flex",alignItems:"center",padding:"4px 12px",borderRadius:999,background:"#FAB008",color:"#0B4644",fontSize:11,fontWeight:900,letterSpacing:"0.08em",textTransform:"uppercase",marginBottom:10}}>
                  COMING SOON
                </span>
                <div style={{fontSize:19,fontWeight:800,color:"#0B4644",marginBottom:6}}>
                  Theory Chat with Q<span className="cq-gold-dot">.</span>
                </div>
                <div style={{fontSize:13.5,color:"#56645E",lineHeight:1.5,maxWidth:320,marginBottom:16}}>
                  Live part-by-part Theory Chat isn’t available yet. Practise Objective questions or Written Theory marking in the meantime.
                </div>
                <button type="button" onClick={()=>setTutorMode("mcq")} className="btn-press"
                  style={{padding:"10px 18px",borderRadius:12,background:"#0B4644",color:"#FFFFFF",border:"none",fontFamily:"'Onest',sans-serif",fontSize:13.5,fontWeight:800,cursor:"pointer"}}>
                  Back to Objective Practice
                </button>
              </div>
            </div>
          </div>
        )}

        {false&&tutorMode==="theory"&&!user.isPremium&&(
          <div style={{padding:22,maxWidth:760,margin:"0 auto",width:"100%"}}>
            <div style={{background:"#FFFDF6",border:"1.5px solid #FAB008",borderRadius:20,padding:22,textAlign:"center"}}>
              <div style={{fontSize:18,fontWeight:800,color:"#0B4644",marginBottom:6}}>Unlock Theory Walkthrough<span className="cq-gold-dot">.</span></div>
              <div style={{fontSize:14,color:"#56645E",lineHeight:1.5,marginBottom:16}}>
                Discuss real past JUPEB theory questions part-by-part with Q using your CrediQ Pass (₦790/mo).
              </div>
              <button onClick={()=>onUpgrade&&onUpgrade("theory_chat_paywall")} className="btn-press"
                style={{width:"100%",height:50,borderRadius:14,border:"2px solid #0B4644",
                  background:"#FAB008",
                  color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:15,fontWeight:800,cursor:"pointer"}}>
                View CrediQ Pass →
              </button>
            </div>
          </div>
        )}

        {false&&tutorMode==="theory"&&user.isPremium&&!selectedChatQuestion&&(
          <div style={{padding:18,maxWidth:760,margin:"0 auto",width:"100%"}}>
            <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.07em",marginBottom:10}}>CHOOSE SUBJECT</div>
            <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:18}}>
              {userSubjects.map(sub=>{
                const active=sub===theorySubject;
                return(
                  <button key={sub} className="btn-press" onClick={()=>{setTheorySubject(sub);setTheoryQuestions([]);setTheoryQErr("");}}
                    style={{padding:"10px 16px",border:active?"2px solid #0B4644":"1.5px solid #E4E8E3",borderRadius:999,background:active?"#0B4644":"#FFFFFF",cursor:"pointer",fontFamily:"'Onest',sans-serif",fontSize:14,color:active?"#FFFFFF":"#0B4644",fontWeight:active?800:600}}>
                    {sub}
                  </button>
                );
              })}
            </div>
            {theorySubject&&(
              <BtnPrimary onClick={loadTheoryQuestionsForChat}>
                {theoryQLoading?"Loading…":`Load ${theorySubject} Theory Questions →`}
              </BtnPrimary>
            )}
            {theoryQErr&&<div style={{marginTop:10,fontSize:13,color:"#C93B2B",fontWeight:600}}>{theoryQErr}</div>}
            {theoryQLoading&&(
              <div style={{marginTop:18,display:"flex",flexDirection:"column",gap:10}}>
                {[0,1,2].map(i=>(
                  <div key={i} className="skeleton" style={{height:76,borderRadius:16,border:"1px solid #E4E8E3"}}/>
                ))}
              </div>
            )}
            {!theoryQLoading&&theoryQuestions.length>0&&(
              <div style={{marginTop:22}}>
                <div style={{fontSize:11.5,fontWeight:800,color:"#16684A",letterSpacing:"0.07em",marginBottom:4}}>
                  PICK A PAST QUESTION TO DISCUSS
                </div>
                <div style={{fontSize:13,color:"#56645E",marginBottom:16}}>
                  {theoryQuestions.length} question{theoryQuestions.length===1?"":"s"} · tap any one to open Q’s walkthrough
                </div>
                {groupTheoryQuestionsByYear(theoryQuestions).map(group=>(
                  <div key={group.year} style={{marginBottom:22}}>
                    <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:10}}>
                      <span style={{fontSize:18,fontWeight:800,color:"#0B4644"}}>{group.year}</span>
                      <div style={{flex:1,height:1,background:"#E4E8E3"}}/>
                      <span style={{fontSize:12,fontWeight:600,color:"#56645E"}}>
                        {group.items.length} question{group.items.length===1?"":"s"}
                      </span>
                    </div>
                    <div style={{display:"flex",flexDirection:"column",gap:10}}>
                      {group.items.map(q=>(
                        <TheoryQuestionCard key={q.id} q={q} onSelect={setSelectedChatQuestion} T={T}/>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {false&&tutorMode==="theory"&&user.isPremium&&selectedChatQuestion&&(
          <AnimatePresence>
            <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:0.15}}
              style={{position:"fixed",inset:0,zIndex:200,background:"#FFFCF3"}}>
              <AiTutorChatPanel user={user} question={selectedChatQuestion} T={T} onBack={()=>setSelectedChatQuestion(null)}/>
            </motion.div>
          </AnimatePresence>
        )}

        <AnimatePresence>{showFormulaBank&&(
          <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:0.15}} style={{position:"fixed",inset:0,zIndex:200,overflowY:"auto"}}>
            <ReferenceBankScreen user={user} onBack={()=>setShowFormulaBank(false)} dark={dark} setDark={setDark} T={T}/>
          </motion.div>
        )}</AnimatePresence>
        <AnimatePresence>{showNotes&&(
          <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:0.15}} style={{position:"fixed",inset:0,zIndex:200,overflowY:"auto"}}>
            <SyllabusScreen user={user} onBack={()=>setShowNotes(false)} T={T} onUpgrade={onUpgrade}/>
          </motion.div>
        )}</AnimatePresence>
      </div>
    );
  }

  // ── Active session — one question at a time, immediate reveal ──
  const q=session[idx];
  const optionEntries=Object.entries(q.options||{}).sort(([a],[b])=>a.localeCompare(b));
  const isCorrect=answersMatch(selectedOpt,q.correctAnswer);

  return(
    <div className="screen-enter" style={{minHeight:"100dvh",background:"#FFFCF3",color:"#0B4644",paddingBottom:100,fontFamily:"'Onest',sans-serif"}}>
      {showReport&&<ReportModal question={q} user={user} onClose={()=>setShowReport(false)} onSubmit={data=>track("question_reported",{uid:user?.uid,...data})}/>}
      <AnimatePresence>{showCalc&&<ScientificCalc T={T} onClose={()=>setShowCalc(false)}/>}</AnimatePresence>
      <AnimatePresence>{showFormulaBank&&(
        <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:0.15}} style={{position:"fixed",inset:0,zIndex:200,overflowY:"auto"}}>
          <ReferenceBankScreen user={user} onBack={()=>setShowFormulaBank(false)} dark={dark} setDark={setDark} T={T}/>
        </motion.div>
      )}</AnimatePresence>
      <AnimatePresence>{showNotes&&(
        <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:0.15}} style={{position:"fixed",inset:0,zIndex:200,overflowY:"auto"}}>
          <SyllabusScreen user={user} onBack={()=>setShowNotes(false)} T={T} onUpgrade={onUpgrade}/>
        </motion.div>
      )}</AnimatePresence>

      <div style={{background:"#FFFFFF",padding:"13px 18px",borderBottom:"1px solid #E4E8E3",position:"sticky",top:0,zIndex:10}}>
        <div style={{maxWidth:720,margin:"0 auto",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <button className="btn-press" onClick={()=>{endSession();onBack&&onBack();}} style={{background:"#F4F6F3",border:"1px solid #E4E8E3",borderRadius:999,color:"#0B4644",cursor:"pointer",fontFamily:"'Onest',sans-serif",fontSize:13,fontWeight:700,padding:"6px 12px 6px 8px",display:"inline-flex",alignItems:"center",gap:4}}>
            <ChevronLeft size={16} strokeWidth={2.5}/> <span>Exit</span>
          </button>

          <div style={{textAlign:"center"}}>
            <div style={{fontSize:11,fontWeight:800,color:"#16684A",letterSpacing:"0.06em"}}>{selSub.toUpperCase()}</div>
            <div style={{fontSize:14,fontWeight:800,color:"#0B4644"}}>{idx+1} <span style={{color:"#56645E",fontWeight:600}}>of {session.length}</span></div>
          </div>

          <div style={{display:"flex",alignItems:"center",gap:7}}>
            <button className="btn-press" onClick={()=>setShowCalc(true)} title="Calculator" aria-label="Calculator" style={{width:36,height:36,borderRadius:11,background:"#F4F6F3",border:"1px solid #E4E8E3",color:"#0B4644",cursor:"pointer",display:"inline-flex",alignItems:"center",justifyContent:"center"}}>
              <Calculator size={17}/>
            </button>
            <button className="btn-press" onClick={()=>setShowFormulaBank(true)} title="Formula Bank" aria-label="Formula Bank" style={{width:36,height:36,borderRadius:11,background:"#F4F6F3",border:"1px solid #E4E8E3",color:"#0B4644",cursor:"pointer",display:"inline-flex",alignItems:"center",justifyContent:"center"}}>
              <Sigma size={16}/>
            </button>
            <button className="btn-press" onClick={()=>setShowReport(true)} title="Flag question" aria-label="Flag question" style={{width:36,height:36,borderRadius:11,background:"#F4F6F3",border:"1px solid #E4E8E3",color:"#56645E",cursor:"pointer",display:"inline-flex",alignItems:"center",justifyContent:"center"}}>
              <Flag size={15}/>
            </button>
          </div>
        </div>
      </div>

      <div className="exam-prog-track"><div className="exam-prog-fill" style={{width:`${Math.round(((idx+(revealed?1:0))/session.length)*100)}%`}}/></div>

      <div
        onTouchStart={(e)=>{
          if(e.touches.length!==1){return;}
          e.currentTarget.dataset.sx=String(e.touches[0].clientX);
          e.currentTarget.dataset.sy=String(e.touches[0].clientY);
        }}
        onTouchEnd={(e)=>{
          if(e.changedTouches.length!==1)return;
          const sx=Number(e.currentTarget.dataset.sx);
          const sy=Number(e.currentTarget.dataset.sy);
          if(!Number.isFinite(sx)||!Number.isFinite(sy))return;
          const dx=e.changedTouches[0].clientX-sx;
          const dy=Math.abs(e.changedTouches[0].clientY-sy);
          if(Math.abs(dx)>64&&Math.abs(dx)>dy*1.6){
            if(dx<0&&idx+1<session.length)jumpTo(idx+1);
            else if(dx>0&&idx>0)jumpTo(idx-1);
          }
        }}
        style={{padding:"22px 18px",maxWidth:720,margin:"0 auto",width:"100%"}}
      >
        {q.topic&&(
          <div style={{display:"inline-flex",background:"#E8EFEA",border:"1px solid #D5E0D7",borderRadius:999,padding:"5px 12px",fontSize:12,fontWeight:700,color:"#0B4644",marginBottom:14}}>
            {q.topic}
          </div>
        )}

        <div style={{background:"#FFFFFF",border:"1.5px solid #E4E8E3",borderRadius:22,padding:"20px 18px",marginBottom:16,boxShadow:"var(--cq-shadow-card)"}}>
          {(q.diagramUrl||(/^(https?:\/\/|\/|data:)/i.test(String(q.imageUrl||""))))&&(
            <div style={{marginBottom:14,borderRadius:14,overflow:"hidden",border:"1px solid #E4E8E3",background:"#FBF8ED",padding:10,display:"flex",justifyContent:"center"}}>
              <img
                src={q.diagramUrl||q.imageUrl}
                alt={`Diagram for ${q.topic||q.subject||"question"}`}
                loading="lazy"
                style={{maxWidth:"100%",maxHeight:240,objectFit:"contain",borderRadius:8,display:"block"}}
                onError={(e)=>{ if(e.currentTarget?.parentElement) e.currentTarget.parentElement.style.display="none"; }}
              />
            </div>
          )}
          <div style={{fontSize:17,lineHeight:1.58,fontWeight:600,color:"#0B4644",whiteSpace:"pre-wrap"}}>{renderMathText(q.question,T)}</div>
        </div>

        {optionEntries.map(([letter,text])=>{
          const isSel=selectedOpt===letter;
          const isRight=answersMatch(letter,q.correctAnswer);
          let border="1.5px solid #E4E8E3",bg="#FFFFFF",badgeBg="#F4F6F3",badgeCol="#0B4644";
          if(revealed&&isRight){border="2.2px solid #16684A";bg="#EEF7F1";badgeBg="#16684A";badgeCol="#FFFFFF";}
          else if(revealed&&isSel&&!isRight){border="2px solid #C93B2B";bg="#FDECEC";badgeBg="#C93B2B";badgeCol="#FFFFFF";}
          else if(isSel){border="2px solid #0B4644";bg="#FFFDF6";badgeBg="#FAB008";badgeCol="#0B4644";}
          return(
            <button key={letter} onClick={()=>pickOption(letter)} disabled={revealed} className="btn-press"
              style={{width:"100%",padding:"15px 16px",border,borderRadius:16,background:bg,
                cursor:revealed?"default":"pointer",textAlign:"left",display:"flex",gap:13,alignItems:"flex-start",
                marginBottom:10,transition:"all 0.15s"}}>
              <span style={{width:28,height:28,borderRadius:"50%",background:badgeBg,color:badgeCol,fontSize:13,fontWeight:800,display:"inline-flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>{letter}</span>
              <span style={{color:"#0B4644",fontSize:15.5,fontWeight:isSel||(revealed&&isRight)?700:500,lineHeight:1.48,paddingTop:2}}>{renderMathText(text,T)}</span>
            </button>
          );
        })}

        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,margin:"10px 0 8px"}}>
          {idx>0?(
            <button className="btn-press" onClick={previous} style={{height:46,padding:"0 16px",borderRadius:14,border:"1.5px solid #DDE5DE",background:"#FFFFFF",color:"#0B4644",fontFamily:"Onest,sans-serif",fontSize:14,fontWeight:800,cursor:"pointer"}}>← Previous</button>
          ):<div/>}
          {!revealed&&(
            <button className="btn-press" onClick={next} style={{height:46,padding:"0 18px",borderRadius:14,border:"1.5px solid #0B4644",background:"#0B4644",color:"#FFFFFF",fontFamily:"Onest,sans-serif",fontSize:14,fontWeight:800,cursor:"pointer"}}>
              {idx+1>=session.length?"Finish Practice":"Next question →"}
            </button>
          )}
        </div>

        {/* Assessment Navigator — jump directly to any question */}
        {session.length>1&&(
          <div style={{margin:"10px 0 6px",padding:"12px 14px",borderRadius:16,background:"#FFFFFF",border:"1.5px solid #E4E8E3"}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
              <span style={{fontSize:11,fontWeight:800,letterSpacing:"0.08em",textTransform:"uppercase",color:"#56645E"}}>
                Question Navigator
              </span>
              <span style={{fontSize:12,fontWeight:700,color:"#56645E"}}>
                {Object.keys(answersByIndex).length}/{session.length} answered
              </span>
            </div>
            <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
              {session.map((item,i)=>{
                const picked=answersByIndex[i];
                const isCur=i===idx;
                const isItemRight=picked!=null&&answersMatch(picked,item.correctAnswer);
                let bg="#F7F8F5",fg="#0B4644",border="1.5px solid #E4E8E3";
                if(isCur){bg="#FAB008";fg="#0B4644";border="2px solid #0B4644";}
                else if(picked!=null&&isItemRight){bg="#EEF7F1";fg="#16684A";border="1.5px solid #16684A";}
                else if(picked!=null){bg="#FDECEC";fg="#C93B2B";border="1.5px solid #C93B2B";}
                return(
                  <button
                    key={item.id||i}
                    type="button"
                    onClick={()=>jumpTo(i)}
                    aria-label={`Jump to question ${i+1}`}
                    style={{minWidth:34,height:32,padding:"0 8px",borderRadius:10,background:bg,color:fg,border,fontFamily:"Onest,sans-serif",fontSize:12.5,fontWeight:800,cursor:"pointer"}}
                  >
                    {i+1}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {revealed&&(
          <div className="fi1" style={{marginTop:16}}>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:10,marginBottom:12}}>
              <div style={{display:"flex",alignItems:"center",gap:6}}>
                {isCorrect
                  ?<><CheckCircle size={17} color="#16684A"/><span style={{color:"#16684A",fontSize:14.5,fontWeight:800}}>Correct</span></>
                  :<><AlertCircle size={17} color="#C93B2B"/><span style={{color:"#C93B2B",fontSize:14.5,fontWeight:800}}>Correct answer is {q.correctAnswer}</span></>}
              </div>
              {isCorrect&&comboStreak>=3&&(
                <motion.span
                  initial={{scale:0.7,opacity:0,y:6}}
                  animate={{scale:1,opacity:1,y:0}}
                  transition={{type:"spring",stiffness:440,damping:18}}
                  style={{background:"#FAB008",color:"#0B4644",fontSize:11.5,fontWeight:900,padding:"4px 11px",borderRadius:999,letterSpacing:"0.04em",boxShadow:"0 4px 12px rgba(250,176,8,0.28)"}}
                >
                  {comboStreak} IN A ROW!
                </motion.span>
              )}
            </div>
            {q.explanation&&(
              <div style={{padding:"15px 16px",borderRadius:18,background:"#FFFFFF",border:"1.5px solid #E4E8E3",fontSize:14.5,lineHeight:1.6,color:"#0B4644",whiteSpace:"pre-wrap",marginBottom:6}}>
                <div style={{marginBottom:8}}>
                  <span style={{fontSize:11,fontWeight:800,letterSpacing:"0.08em",textTransform:"uppercase",color:"#16684A"}}>Explanation</span>
                </div>
                {renderMathText(q.explanation,T,q.subject||selSub||"")}
              </div>
            )}

            <AiTutorButton user={user} question={q} questionId={q.id} studentAnswer={selectedOpt} onUpgrade={onUpgrade} T={T} remainingToday={remainingToday} setRemainingToday={setRemainingToday}/>
            <TopicNotesButton user={user} subject={q.subject||selSub} topic={q.topic} T={T} onUpgrade={onUpgrade} onOpenStudy={onOpenStudy}/>

            <div style={{marginTop:16}}>
              <BtnPrimary onClick={next}>
                {idx+1>=session.length?"Finish Practice":"Next Question →"}
              </BtnPrimary>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── NOTES SCREEN ─────────────────────────────────────────────────────────────
// ─── JUPEB SYLLABUS (topic-level, for the syllabus/notes browser) ────────────
// Sourced from the official published syllabus per subject where available —
// this is a full topic breakdown, not just the coarse course-level "desc" used
// for keyword-matching elsewhere. 13 of 19 subjects have official topic lists;
// the remaining 6 (Geography, French, History, Igbo, Music, Yoruba) fall back
// to a coarser topic list derived from JUPEB_COURSES' own "desc" field until
// their official syllabi are sourced too.
const JUPEB_SYLLABUS={
  "Physics":[
    {code:"PHY 001",name:"Mechanics & Properties of Matter",topics:["Units","Vectors","Particle Kinetics","Dynamics","The Gravitational Field","Work, Energy & Power","Circular & Oscillatory Motion","Elasticity","Hydrostatics","Hydrodynamics"]},
    {code:"PHY 002",name:"Heat, Waves and Optics",topics:["Ideal Gases","Temperature & Thermometry","Thermodynamics","Electromagnetic Waves","Geometrical Optics","Lenses & Optical Instruments","Oscillation of Waves","Wave Theory of Light","Sound Waves"]},
    {code:"PHY 003",name:"Electricity & Magnetism",topics:["Electrostatics","Capacitors","Current Electricity","Magnetic Field","Force on a Conductor & Moving Charge","Electromagnetic Induction","Alternating Current (AC) Circuit"]},
    {code:"PHY 004",name:"Modern Physics",topics:["Atomic Structure","Elements of Modern Physics","X-Ray","Wave Particle Duality","Principles of Radioactivity","Introduction to Semi-Conductors","Applied Physics"]},
  ],
  "Chemistry":[
    {code:"CHM 001",name:"General Chemistry",topics:["Measurements","Nature of Matter","Atomic Masses","Atomic Structure","Periodicity","Mole Concept","Types of Chemical Reactions","Chemical Bonding"]},
    {code:"CHM 002",name:"Physical Chemistry",topics:["Kinetic Molecular Theory of Gases","Solution","Thermochemistry","Electrochemistry","Chemical Kinetics","Equilibrium State","Nuclear Chemistry"]},
    {code:"CHM 003",name:"Inorganic Chemistry",topics:["Periodicity of Elements","Chemistry of Hydrogen","S-Block Elements","P-Block Elements","D-Block Elements"]},
    {code:"CHM 004",name:"Organic Chemistry",topics:["Structure and Bonding in Organic Compounds","Purification","Organic Reactions","Isomerism in Organic Compounds","Organic Compounds","Macromolecules","Biotechnology","Petroleum Industry"]},
  ],
  "Mathematics":[
    {code:"MAT 001",name:"Advanced Pure Mathematics",topics:["Real Numbers","Algebra","Complex Numbers","Trigonometry","Coordinate Geometry"]},
    {code:"MAT 002",name:"Calculus",topics:["Differentiation","Exponential Functions","Logarithm Function","Integration","Second Order Differential Equations"]},
    {code:"MAT 003",name:"Applied Mathematics",topics:["Vectors","Kinematics of Motion in a Straight Line","Newtonian Mechanics","Forces and Equilibrium","Equilibrium of a Rigid Body"]},
    {code:"MAT 004",name:"Statistics",topics:["Description of a Data Set","Mathematics of Counting","Random Variables","Normal Random Variables","Regression and Correlation","Basic Sampling Techniques"]},
  ],
  "Agricultural Science":[
    {code:"AGR 001",name:"Agronomy & Crop Production",topics:["Soil Physical Properties","Soil Chemical Properties","Soil Fertility","Soil & Water Conservation","Irrigation","Plant Growth & Development","Water & Nutrient Uptake","Photosynthesis & Respiration","Principles of Crop Production","Principles of Horticulture and Ornamental Crop Production","Principles of Crops Production","Farm Mechanization & Engineering","Animal Power & Animal Draught Implements"]},
    {code:"AGR 002",name:"Animal Science & Production",topics:["Animal Nutrition","Reproductive System of Farm Animals","Animal Breeding","Animal Products","Animal Health"]},
    {code:"AGR 003",name:"Wildlife, Aquaculture and Agro-forestry",topics:["Importance of Wildlife and Forestry to the Nigerian Economy","Principles of Agro-forestry","Forestry and Climate Change","Wildlife and Forest Conservation","Deforestation and Desertification","Utilization of Forest Resources","Marketing of Forest Products","Aquaculture: Environment & Economy"]},
    {code:"AGR 004",name:"Agricultural Economics & Extension",topics:["Principles of Agricultural Economics","Principles of Agricultural Extension","Farm Management","Marketing of Farm Produce"]},
  ],
  "Biology":[
    {code:"BIO 001",name:"General Biology",topics:["Origin of Living Things","Living Things in Nature and Biological Molecules","Cell Organization, Structure and Function","Cell Division, Genetics, Variation and Heredity","Systematics: Taxonomy and Nomenclature","Ecology","Biology Methods and Application","Evolution"]},
    {code:"BIO 002",name:"Basic Botany",topics:["Basic Characteristics and Diversity of Plants","Taxonomy of Lower and Higher Plants","Plant Conservation","Plant Tissues and Functions","Plant Morphology/Anatomy","Nutrition in Plants","Transport System in Plants","Respiration","Plant Reproduction","Growth Regulators","Crop Improvement","Economic and Ecological Importance of Plants"]},
    {code:"BIO 003",name:"Microbiology",topics:["History of the Discovery of Microorganisms","Types and Taxonomic Groupings of Microorganisms","Structure, Morphology and Characteristics of Microorganisms","Microbial Ecology","Microbial Nucleic Acids in Information Storage and Transfer"]},
    {code:"BIO 004",name:"Fundamentals of Zoology",topics:["Diversity and General Characteristics of Animals","Systematics (Taxonomy) of Animals","Evolution of Animals","Invertebrates","Introduction to Chordates","Ecological and Economic Importance of Animals","Physiological Processes","Transport of Substance Across Membrane"]},
  ],
  "Economics":[
    {code:"ECN 001",name:"Principles of Economics I",topics:["Introduction","Basic Economic Principles","Tools and Methods of Economic Analysis","The Price System","Theory of Consumer Behavior","Theory of the Firm","Market Structure","Theory of Income Distribution","Government Intervention"]},
    {code:"ECN 002",name:"Principles of Economics II",topics:["Circular Flow of Income","National Income Accounting","Theory of National Income and Determination","Money and Banking","Inflation and Unemployment","Public Finance"]},
    {code:"ECN 003",name:"Applied Economics I",topics:["Economic Structure of West Africa","Growth and Development","Population","International Trade"]},
    {code:"ECN 004",name:"Applied Economics II",topics:["Measurement & Application in Macroeconomics","Applied Issues in Labour Economics","Stabilization Policies in Developing Countries","International Economic Institutions"]},
  ],
  "Government":[
    {code:"GOV 001",name:"Elements of Government",topics:["Nature of Government & Politics","Basic Concepts of Government","The State: Structure & Types of Government","Constitution & Constitutionalism","Governance & Citizenship"]},
    {code:"GOV 002",name:"Fundamentals of Government",topics:["Political Ideas & Thoughts","Political Parties, Party Systems & Pressure Groups","Public Opinion & Propaganda","Elections & Electoral System","Political & Social Change","Public Administration","International Relations"]},
    {code:"GOV 003",name:"Nigerian Government & Politics",topics:["Pre-Colonial Systems of Government in Nigeria","Colonial Administration in Nigeria","Development of Political Parties in Nigeria","Elections & Electoral Process in Nigeria","Major Political Crises in Nigeria","Reasons for Military Intervention","Nigerian Foreign Policy"]},
    {code:"GOV 004",name:"African Government & Politics",topics:["Africa Before European Invasion","Colonial Systems of Administration in Africa","Constitutional Development of Selected West African Countries","The Nationalist Movement in West Africa","Military Intervention in Africa","Democratization & Political Process in Africa"]},
  ],
  "Accounting":[
    {code:"ACC 001",name:"Basic Financial Accounting",topics:["Introduction","Structure of the IASB","Basic Steps in Bookkeeping up to the Trial Balance","Debit and Credit Entries","Accounting Errors and Corrections","Bank Reconciliation Statement","End of Period Adjustment","Financial Statements of Sole Proprietorship","Manufacturing Accounts","Partnership Accounts","Incomplete Records","Accounts of Clubs and Societies","Financial Statements of Limited Liability Companies"]},
    {code:"ACC 002",name:"Basic Cost & Management Accounting",topics:["Introduction to Cost & Management Accounting","Basic Elements of Cost","Material Costing","Quantitative Models for Material and Stock Control","Labour Costing","Overhead Cost","Job Costing","Costing Techniques","Cost-Volume-Profit Analysis","Budgeting","Investment Appraisal"]},
    {code:"ACC 003",name:"Basic Auditing",topics:["History of Auditing","Nature and Scope of Auditing","Audit Framework","Audit Communication","Audit Report","Contemporary Issues in Auditing"]},
    {code:"ACC 004",name:"Basic Principles of Nigerian Taxation",topics:["History of Tax","Tax Authorities in Nigeria","Tax Administration in Nigeria","Basis Periods","Computation of Tax Liabilities"]},
  ],
  "Business Studies":[
    {code:"BUS 001",name:"Business and its Environment",topics:["Enterprise","Business Enterprise","Size of a Business","Stakeholders in a Business","Business Objectives","Organizations","Communication"]},
    {code:"BUS 002",name:"Finance and Accounting",topics:["Business Finance","Working Capital Management","Cost","Accounting Fundamentals","Budgeting"]},
    {code:"BUS 003",name:"Management I",topics:["Management and Leadership","Motivation","Human Resource Management","Marketing"]},
    {code:"BUS 004",name:"Management II",topics:["Operations","Strategic Management"]},
  ],
  "CRS":[
    {code:"CRS 001",name:"Old Testament Studies: History & Religion of Israel and Judah",topics:["Formation & Composition of the Old Testament","Mosaic Authorship of the Pentateuch","The Rise of Monarchy in Israel","The Divided Kingdoms & The Exiles","The Rise of Prophecy in Israel"]},
    {code:"CRS 002",name:"New Testament Studies: The Synoptic Gospels",topics:["Historical Background of the New Testament","The Synopsis, Materials & Canonization of the New Testament","The Synoptic Gospels & The Synoptic Problem","Modern Criticism of the Gospel","Literature & Theology of the Synoptic Gospels"]},
    {code:"CRS 003",name:"History of Christianity in West Africa",topics:["Previous Attempts at Christianizing Africa","Establishing Christianity in Sierra Leone","The Planting of Christianity in the Gold Coast (Ghana)","The Planting of Christianity in Nigeria","The Rise of the African Independent Churches","Pentecostalism in Nigeria","Proliferation of Churches in Nigeria"]},
    {code:"CRS 004",name:"Religion and Society",topics:["Relationship Between Religion & Society","Sociological Theories of Religion","Measures of Religion","Functions of Religion","Religion, Peace & Conflict Resolution","Religious Personality & Human Values","Christianity's Response to Contemporary Issues"]},
  ],
  "Literature in English":[
    {code:"LIT 001",name:"Introduction to Drama",topics:["Introduction to Drama","The Classical Tradition","European Drama (Renaissance Tradition)","European Drama (Modern Tradition)","American Drama (Modern Tradition)","African Drama (Modern Tradition)"]},
    {code:"LIT 002",name:"Prose Fiction",topics:["Introduction to Prose Fiction","The European Prose Tradition","African Prose (Modern African Novel)"]},
    {code:"LIT 003",name:"Introduction to Poetry",topics:["Introduction to Poetry","The Classical Tradition","European Poetry (Medieval and Renaissance)","European Poetry (19th and 20th Centuries)","African Poetry (Modern Tradition)"]},
    {code:"LIT 004",name:"Unseen Prose & Poetry",topics:["Literary Appreciation (Unseen)"]},
  ],
  "Islamic Religious Studies":[
    {code:"ISS 001",name:"History of Islam",topics:["History of Islam"]},
    {code:"ISS 002",name:"Tawhid & Ibadat",topics:["Tawhid & Ibadat"]},
    {code:"ISS 003",name:"Qur'anic Studies",topics:["Qur'anic Studies"]},
    {code:"ISS 004",name:"Introduction to the Study of Hadith",topics:["Introduction to the Study of Hadith"]},
  ],
  "Visual Arts":[
    {code:"VSA 001",name:"Art History",topics:["Art History"]},
    {code:"VSA 002",name:"Two Dimensional Design",topics:["Painting","Textile","Graphics","Photography","Drawing"]},
    {code:"VSA 003",name:"Three Dimensional Design",topics:["Sculpture","Ceramics"]},
    {code:"VSA 004",name:"The Decorative Arts & Other Craft Traditions",topics:["The Decorative Arts and Other Craft Traditions"]},
  ],
};
// Fallback for the 6 subjects lacking an official topic list yet — split each
// course's existing coarse "desc" string into rough topic-sized chunks. Less
// precise than the sourced subjects above, but still browsable and still
// generates real notes; swap these out once official syllabi come in.
function fallbackSyllabusFor(subject){
  const courses=JUPEB_COURSES[subject];
  if(!courses)return null;
  return courses.map(c=>({code:c.code,name:c.name,topics:(c.desc||"").split("·").map(s=>s.trim()).filter(Boolean)}));
}
function getSyllabusFor(subject){
  return JUPEB_SYLLABUS[subject]||fallbackSyllabusFor(subject)||[];
}

// ─── SYLLABUS SCREEN (full syllabus browser → AI-generated deep notes) ───────
// Replaces the old personal note-jotting screen. Subject → course unit →
// topic, each topic opening into TopicNotesButton's cached/AI-generated
// full-topic notes — the same generation path used elsewhere, so a topic
// opened here and one opened mid-drill share the exact same cache.
function SyllabusScreen({user,onBack,T,onUpgrade}) {
  const userSubjects=user.subjects||[];
  const [openSubject,setOpenSubject]=useState(userSubjects[0]||null);
  const [openCourse,setOpenCourse]=useState(null);
  const [openTopic,setOpenTopic]=useState(null);

  return(
    <div className="screen-enter" style={{minHeight:"100dvh",background:"#FFFCF3",color:"#0B4644",paddingBottom:90,fontFamily:"'Onest',sans-serif"}}>
      <div style={{background:"#FFFFFF",padding:"18px 20px 16px",borderBottom:"1px solid #E4E8E3"}}>
        <div style={{maxWidth:720,margin:"0 auto"}}>
          <button className="btn-press" onClick={onBack} style={{background:"none",border:"none",color:"#0B4644",cursor:"pointer",fontFamily:"'Onest',sans-serif",fontSize:14,fontWeight:700,padding:0,display:"inline-flex",alignItems:"center",gap:5,marginBottom:10}}>
            <ChevronLeft size={18} strokeWidth={2.5}/> <span>Back</span>
          </button>
          <div style={{fontSize:26,fontWeight:800,color:"#0B4644",letterSpacing:"-0.025em"}}>Study Notes<span className="cq-gold-dot">.</span></div>
          <div style={{fontSize:13.5,color:"#56645E",marginTop:3}}>Browse your syllabus topics and open clear study chapters</div>
        </div>
      </div>

      <div style={{padding:18,maxWidth:720,margin:"0 auto",width:"100%"}}>
        {userSubjects.length===0&&(
          <div style={{textAlign:"center",padding:"40px 0",color:"#56645E",fontSize:14}}>Add your subjects in your profile to browse the syllabus.</div>
        )}
        {userSubjects.map(subject=>{
          const courses=getSyllabusFor(subject);
          const isOpen=openSubject===subject;
          return(
            <div key={subject} style={{marginBottom:12,borderRadius:18,border:"1.5px solid #E4E8E3",background:"#FFFFFF",overflow:"hidden",boxShadow:"var(--cq-shadow-card)"}}>
              <button className="btn-press" onClick={()=>{setOpenSubject(isOpen?null:subject);setOpenCourse(null);}}
                style={{width:"100%",padding:"16px 18px",background:"#FFFFFF",border:"none",display:"flex",justifyContent:"space-between",alignItems:"center",cursor:"pointer"}}>
                <span style={{fontFamily:"'Onest',sans-serif",fontSize:16,fontWeight:800,color:"#0B4644"}}>{subject}</span>
                <ChevronDown size={18} color="#56645E" style={{transform:isOpen?"rotate(180deg)":"none",transition:"transform .15s"}}/>
              </button>
              {isOpen&&(
                <div style={{padding:"4px 14px 14px"}}>
                  {courses.length===0&&<div style={{fontSize:13,color:"#56645E",padding:"8px 4px"}}>No syllabus data for this subject yet.</div>}
                  {courses.map(course=>{
                    const courseOpen=openCourse===course.code;
                    return(
                      <div key={course.code} style={{marginTop:8}}>
                        <button className="btn-press" onClick={()=>setOpenCourse(courseOpen?null:course.code)}
                          style={{width:"100%",padding:"12px 14px",background:"#F9FAF8",border:"1px solid #E4E8E3",borderRadius:12,display:"flex",justifyContent:"space-between",alignItems:"center",cursor:"pointer"}}>
                          <span style={{textAlign:"left"}}>
                            <span style={{fontSize:11,fontWeight:800,color:"#16684A",letterSpacing:"0.05em",display:"block"}}>{course.code}</span>
                            <span style={{fontSize:14,fontWeight:700,color:"#0B4644"}}>{course.name}</span>
                          </span>
                          <ChevronDown size={16} color="#56645E" style={{transform:courseOpen?"rotate(180deg)":"none",transition:"transform .15s",flexShrink:0}}/>
                        </button>
                        {courseOpen&&(
                          <div style={{padding:"6px 4px 2px"}}>
                            {course.topics.map(topic=>{
                              const topicOpen=openTopic===`${subject}|${course.code}|${topic}`;
                              return(
                                <div key={topic}>
                                  <button className="btn-press" onClick={()=>setOpenTopic(topicOpen?null:`${subject}|${course.code}|${topic}`)}
                                    style={{width:"100%",padding:"11px 8px",background:"none",border:"none",borderBottom:"1px solid #EEF1EE",display:"flex",justifyContent:"space-between",alignItems:"center",cursor:"pointer",textAlign:"left"}}>
                                    <span style={{fontSize:14,fontWeight:600,color:"#0B4644"}}>{topic}</span>
                                    <span style={{fontSize:12,fontWeight:800,color:"#16684A",flexShrink:0,marginLeft:8}}>{topicOpen?"Hide":"Open"}</span>
                                  </button>
                                  {topicOpen&&(
                                    <TopicNotesButton user={user} subject={subject} topic={topic} T={T}
                                      courseCode={course.code} courseName={course.name} keywords={[]} onUpgrade={onUpgrade}/>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── CANVAS HELPER ────────────────────────────────────────────────────────────
function roundRect(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();}

// ─── RESULTS SCREEN ───────────────────────────────────────────────────────────
function ResultsScreen({result,user,history,onHome,onRetry,onDrill,dark,setDark,T,onUpgrade,onUpdateUser}) {
  const {subject,year,correct,total,pct,wrongTopics,questionResults,mode,preReadiness=0,postReadiness=0,hitLimit=false,confidence=null}=result;
  const readinessDelta=postReadiness-preReadiness;
  const g=grade(pct),gc=gradeColor(g,T);
  const [showReview,setShowReview]=useState(false);
  const [showShareModal,setShowShareModal]=useState(false);
  const [reportingQuestion,setReportingQuestion]=useState(null);

  // Auto-pop Share Report Card once after the 1.6s score count-up animation completes
  useEffect(()=>{
    const t=setTimeout(()=>setShowShareModal(true),1950);
    return ()=>clearTimeout(t);
  },[]);
  // B.5 Part 4 — Results closes the conversation: only speaks about yesterday if
  // today's session genuinely touched that same topic. Never fabricate a connection.
  const loopClosing=(()=>{
    const lr=user?.lastReflection;
    if(!lr?.date||!lr?.weakTopic)return null;
    const yesterdayStr=new Date(Date.now()-86400000).toISOString().split("T")[0];
    if(lr.date!==yesterdayStr)return null;
    const todaysTopics=(questionResults||[]).map(q=>q.topic);
    if(!todaysTopics.includes(lr.weakTopic))return null;
    const stillWrong=(wrongTopics||[]).includes(lr.weakTopic);
    return{topic:lr.weakTopic,recovered:!stillWrong};
  })();
  // B.3 — Promise Engine v1 (Reflection)
  const [reflectionSaved,setReflectionSaved]=useState(false);
  const [savingReflection,setSavingReflection]=useState(false);
  const REFLECTION_OPTIONS=[
    {key:"topic",label:"The topic felt unfamiliar"},
    {key:"rushed",label:"I moved too fast"},
    {key:"confidence",label:"Second-guessed myself"},
    {key:"guessed",label:"Had to guess a few"},
  ];
  const saveReflection=async(option)=>{
    if(savingReflection||!user?.uid)return;
    setSavingReflection(true);
    const todayStr=new Date().toISOString().split("T")[0];
    const reflectionWeakTopic=sortedWrongTopics[0]?.[0]||wrongTopics?.[0]||subject;
    const lastReflection={date:todayStr,weakTopic:reflectionWeakTopic,reflection:option.label,reflectionKey:option.key};
    try{
      await Promise.all([
        // Convenience field — cheap single-read for tomorrow's Dashboard banner
        updateLearnerProfileFields(user.uid,{lastReflection}),
        // Permanent history — every reflection preserved, not overwritten. This is what makes
        // future questions like "does 'I rushed' correlate with low scores?" answerable at all.
        addDoc(collection(db,"reflections"),{
          uid:user.uid,date:todayStr,weakTopic:reflectionWeakTopic,
          reflection:option.label,reflectionKey:option.key,
          subject,pct,sessionId:result?.sessionId||null,createdAt:serverTimestamp(),
        }),
      ]);
      onUpdateUser&&onUpdateUser({...user,lastReflection});
      setReflectionSaved(true);
    }catch(e){
      // Non-blocking — reflection is a nice-to-have memory signal, never worth failing the results screen over
      setReflectionSaved(true);
    }finally{
      setSavingReflection(false);
    }
  };
  const isCelebration=pct>=60;
  const EASE=[0.16,1,0.3,1];
  const baseCopy=CELEBRATE_COPY[user?.course]||CELEBRATE_COPY["Other"];
  const uniShortName=user?.targetUniversity||"";
  const copy={
    win:uniShortName&&isCelebration
      ?`That's ${uniShortName} ${user?.course?.split("/")[0]?.trim()||""} energy. Keep it up.`
      :baseCopy.win,
    push:baseCopy.push
  };
  const gradeClass=g==="A"?"grade-reveal-a":g==="B"?"grade-reveal-b":g==="F"?"grade-reveal-f":"grade-reveal";
  const sg=shareGrade(pct);
  const sortedWrongTopics=Object.entries(
    (questionResults||[])
      .filter(q=>!q.correct&&q.topic)
      .reduce((m,q)=>{m[q.topic]=(m[q.topic]||0)+1;return m;},{})
  ).sort((a,b)=>b[1]-a[1]);

  const qPose = pct >= 70 ? "celebration" : pct >= 50 ? "proud" : "supportive";
  const heroAccent = pct >= 70 ? "#16684A" : pct >= 50 ? "#FAB008" : "#D97706";

  return (
    <>
      {reportingQuestion&&<ReportModal question={reportingQuestion} user={user} onClose={()=>setReportingQuestion(null)}/>}
      {showShareModal&&(
        <div style={{position:"fixed",inset:0,background:"rgba(6,22,21,0.72)",backdropFilter:"blur(6px)",zIndex:300,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:"20px",fontFamily:"'Onest',sans-serif"}} onClick={()=>setShowShareModal(false)}>
          <div onClick={e=>e.stopPropagation()} style={{width:"100%",maxWidth:400,background:"#FFFCF3",borderRadius:26,padding:16,border:"2px solid #0B4644",boxShadow:"0 24px 60px rgba(0,0,0,0.42)"}}>
            <div style={{width:"100%",marginBottom:14}}>
              <CrediQShareCard
                grade={g}
                score={correct}
                total={total}
                subject={subject==="Mixed"?"Exam Mock":subject}
                username={user?.name?.split(" ")[0]||"Scholar"}
                readinessDelta={readinessDelta}
                preReadiness={preReadiness}
                postReadiness={postReadiness}
                coachNote={sortedWrongTopics[0]?.[0]?`Good effort showing up. Tightening ${sortedWrongTopics[0][0]} is your fastest jump from here.`:(isCelebration?copy.win:copy.push)}
              />
            </div>
            <button onClick={()=>{
              exportCrediQReportCardPng({
                grade:g,
                score:correct,
                total,
                subject:subject==="Mixed"?"Exam Mock":subject,
                username:user?.name?.split(" ")[0]||"Scholar",
                readinessDelta,
                preReadiness,
                postReadiness,
                coachNote:sortedWrongTopics[0]?.[0]?`Good effort showing up. Tightening ${sortedWrongTopics[0][0]} is your fastest jump from here.`:(isCelebration?copy.win:copy.push),
              });
            }} style={{width:"100%",height:50,border:"1.5px solid #0B4644",borderRadius:14,background:"#FAB008",color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:15,fontWeight:800,cursor:"pointer",marginBottom:8,display:"flex",alignItems:"center",justifyContent:"center",gap:8}}>
              <MessageCircle size={16}/> Share Report Card
            </button>
            <button onClick={()=>setShowShareModal(false)} style={{width:"100%",height:44,border:"1px solid #E4E8E3",borderRadius:12,background:"#FFFFFF",color:"#56645E",fontFamily:"'Onest',sans-serif",fontSize:13.5,fontWeight:700,cursor:"pointer"}}>Close</button>
          </div>
        </div>
      )}

      <div className="screen-enter" style={{minHeight:"100dvh",background:"#FFFCF3",color:"#0B4644",padding:"20px 18px 48px",fontFamily:"'Onest',sans-serif"}}>
        <div style={{maxWidth:720,margin:"0 auto",width:"100%"}}>
          {/* Top bar */}
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:18}}>
            <Logo size={21} onDark={false}/>
            <button type="button" onClick={onHome} style={{background:"#FFFFFF",border:"1px solid #E4E8E3",borderRadius:999,padding:"7px 14px",fontSize:13,fontWeight:700,color:"#0B4644",cursor:"pointer"}}>
              Done
            </button>
          </div>

          {/* 3-Beat Duolingo-Choreographed Hero Score Card */}
          <motion.div
            initial={{opacity:0,y:16,scale:0.98}}
            animate={{opacity:1,y:0,scale:1}}
            transition={{duration:0.42,ease:EASE}}
            style={{background:"radial-gradient(circle at 85% 20%, rgba(250,176,8,0.16) 0%, rgba(11,70,68,0) 52%), linear-gradient(155deg, #07312F 0%, #0B4644 58%, #0E5651 100%)",borderRadius:28,padding:"24px 22px 22px",color:"#FFFFFF",marginBottom:16,boxShadow:"0 16px 38px rgba(11,70,68,0.22)"}}
          >
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:14,marginBottom:16}}>
              <div>
                <div style={{fontSize:11,fontWeight:800,color:"#FAB008",letterSpacing:"0.08em",marginBottom:8}}>
                  <span>SESSION COMPLETE · {(subject==="Mixed"?"EXAM MOCK":subject).toUpperCase()}</span>
                </div>

                {/* BEAT 1 (0.0s -> 1.55s): Slow Haptic Score Count-Up */}
                <div style={{fontSize:58,fontWeight:800,color:"#FAB008",lineHeight:0.98,letterSpacing:"-0.035em"}}>
                  <AnimatedNumber value={pct} suffix="%" duration={1550} hapticTicks={true}/>
                </div>

                {/* BEAT 2 (1.45s): Grade Stamp + Correct Ratio Spring In */}
                <motion.div
                  initial={{opacity:0,y:8,scale:0.92}}
                  animate={{opacity:1,y:0,scale:1}}
                  transition={{delay:1.42,type:"spring",stiffness:420,damping:22}}
                  style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap",marginTop:10}}
                >
                  <span style={{background:"#FAB008",color:"#0B4644",fontSize:12,fontWeight:900,padding:"3px 10px",borderRadius:999,letterSpacing:"0.04em"}}>
                    GRADE {g}
                  </span>
                  <span style={{fontSize:14.5,fontWeight:700,color:"#FFFCF3"}}>
                    {correct} of {total} correct
                  </span>
                </motion.div>
              </div>

              {/* BEAT 2 (1.45s): Q Celebration / Reaction Mascot */}
              <motion.div
                initial={{opacity:0,scale:0.68,rotate:-8}}
                animate={{opacity:1,scale:1,rotate:0}}
                transition={{delay:1.42,type:"spring",stiffness:380,damping:18}}
                style={{width:104,height:104,flexShrink:0}}
              >
                <QMascotImage pose={qPose} size={256} alt="Q reacting to your session" style={{width:"100%",height:"100%",objectFit:"contain"}}/>
              </motion.div>
            </div>

            {/* BEAT 3 (1.95s): Live Projected Score Level-Up Strip + Q Takeaway */}
            <motion.div
              initial={{opacity:0,y:12}}
              animate={{opacity:1,y:0}}
              transition={{delay:1.92,duration:0.38,ease:EASE}}
            >
              {typeof result.postProjected==="number" && result.postProjected>0 ? (
                <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,flexWrap:"wrap",background:"rgba(250,176,8,0.14)",border:"1px solid rgba(250,176,8,0.42)",borderRadius:16,padding:"11px 14px",marginBottom:10}}>
                  <div>
                    <div style={{fontSize:10.5,fontWeight:800,letterSpacing:"0.08em",color:"rgba(255,252,243,0.72)",textTransform:"uppercase"}}>
                      {result.projectedScale===16?"Projected JUPEB Score":"Projected JAMB Score"}
                    </div>
                    <div style={{fontSize:20,fontWeight:900,color:"#FAB008",lineHeight:1.15,marginTop:2}}>
                      {result.preProjected>0 && result.postProjected!==result.preProjected
                        ? `${result.preProjected} → ${result.postProjected} / ${result.projectedScale===16?"16 pts":"400"}`
                        : `${result.postProjected} / ${result.projectedScale===16?"16 pts":"400"}`}
                    </div>
                  </div>
                  <span style={{
                    background: result.postProjected>(result.preProjected||0) ? "rgba(22,163,110,0.28)" : "rgba(255,252,243,0.12)",
                    color: result.postProjected>(result.preProjected||0) ? "#6EE7B7" : "#FFFCF3",
                    border: result.postProjected>(result.preProjected||0) ? "1px solid rgba(110,231,183,0.4)" : "1px solid rgba(255,252,243,0.2)",
                    borderRadius:999,
                    padding:"5px 12px",
                    fontSize:12,
                    fontWeight:800,
                  }}>
                    {!result.preProjected
                      ? "Projection Unlocked"
                      : result.postProjected>result.preProjected
                      ? `+${result.postProjected-result.preProjected} ${result.projectedScale===16?"pts":"pts"} Climb`
                      : result.postProjected===result.preProjected
                      ? "Holding Steady"
                      : `${result.postProjected-result.preProjected} pts · Tighten Weak Topics`}
                  </span>
                </div>
              ) : (
                <div style={{display:"inline-flex",alignItems:"center",gap:7,background:"rgba(250,176,8,0.16)",border:"1px solid rgba(250,176,8,0.42)",borderRadius:999,padding:"5px 12px",fontSize:12,fontWeight:800,color:"#FAB008",marginBottom:10}}>
                  <span>
                    {readinessDelta>0
                      ?`+${readinessDelta}% Readiness Jump (${preReadiness}% → ${postReadiness}%)`
                      :pct>=70
                      ?`Strong Mastery · ${correct * 2}+ Exam Marks Locked`
                      :`+${correct} Verified Questions Practised`}
                  </span>
                </div>
              )}

              <div style={{background:"rgba(255,252,243,0.09)",border:"1px solid rgba(255,252,243,0.14)",borderRadius:16,padding:"12px 14px",fontSize:13.5,lineHeight:1.48,color:"rgba(255,252,243,0.95)"}}>
                {isCelebration
                  ?(sortedWrongTopics[0]?`Strong work! Only a couple of slips came from ${sortedWrongTopics[0][0]}.`:"Clean run — your grasp of these questions is solid.")
                  :(sortedWrongTopics[0]?`Good effort showing up. Tightening ${sortedWrongTopics[0][0]} is your fastest jump from here.`:"Review the missed questions below so the exact concepts stick.")}
              </div>
            </motion.div>
          </motion.div>

          {hitLimit&&(
            <div style={{background:"#FFFDF6",border:"1.5px solid #FAB008",borderRadius:16,padding:"14px 16px",marginBottom:14,textAlign:"center"}}>
              <div style={{fontSize:13,fontWeight:800,color:"#0B4644",marginBottom:3}}>Daily free drill limit reached</div>
              <div style={{fontSize:12.5,color:"#56645E"}}>Activate CrediQ Pass (₦790/mo) for unlimited daily drills.</div>
            </div>
          )}

          {/* Confidence vs Performance (for Drills) */}
          {confidence&&mode==="Drill"&&(()=>{
            const expected=confidence==="High"?75:confidence==="Medium"?50:30;
            const over=pct<expected-15;
            const under=pct>expected+15;
            const spot=!over&&!under;
            return(
              <div style={{background:"#FFFFFF",border:"1.5px solid #E4E8E3",borderRadius:18,padding:"16px",marginBottom:14,boxShadow:"var(--cq-shadow-card)"}}>
                <div style={{fontSize:11,fontWeight:800,color:"#56645E",letterSpacing:"0.07em",marginBottom:10}}>CONFIDENCE VS ACTUAL SCORE</div>
                <div style={{display:"flex",justifyContent:"space-around",alignItems:"center",marginBottom:10}}>
                  <div style={{textAlign:"center"}}>
                    <div style={{fontSize:11,fontWeight:700,color:"#56645E"}}>Predicted</div>
                    <div style={{fontSize:20,fontWeight:800,color:"#0B4644"}}>{confidence}</div>
                  </div>
                  <div style={{color:"#56645E",fontWeight:800}}>→</div>
                  <div style={{textAlign:"center"}}>
                    <div style={{fontSize:11,fontWeight:700,color:"#56645E"}}>Scored</div>
                    <div style={{fontSize:20,fontWeight:800,color:heroAccent}}>{pct}%</div>
                  </div>
                </div>
                <div style={{fontSize:13,color:"#16684A",textAlign:"center",fontWeight:700}}>
                  {spot?"Accurate self-awareness — right on target.":over?"Good catch — spend a few minutes reviewing this topic’s lesson.":"You know more than you thought — trust your preparation!"}
                </div>
              </div>
            );
          })()}

          {/* Weak Topics to Recover */}
          {wrongTopics?.length>0&&(
            <div style={{background:"#FFFFFF",border:"1.5px solid #E4E8E3",borderRadius:20,padding:"18px",marginBottom:14,boxShadow:"var(--cq-shadow-card)"}}>
              <div style={{display:"flex",alignItems:"center",gap:7,fontSize:11.5,fontWeight:800,color:"#16684A",letterSpacing:"0.07em",marginBottom:8}}>
                <BrandTargetIcon size={16} color="#16684A"/>
                <span>FASTEST MARKS TO RECOVER</span>
              </div>
              <div style={{fontSize:16,fontWeight:800,color:"#0B4644",marginBottom:4}}>
                {wrongTopics[0]}{wrongTopics[1]?` & ${wrongTopics[1]}`:""}
              </div>
              <div style={{fontSize:13.5,color:"#56645E",marginBottom:14,lineHeight:1.45}}>
                Fixing {wrongTopics.length===1?"this topic":"these topics"} is the quickest way to lift your projected score.
              </div>
              <button className="btn-press" onClick={()=>onDrill&&onDrill()} style={{width:"100%",height:48,border:"none",borderRadius:14,background:"#EEF7F1",color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:14,fontWeight:800,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:6}}>
                <span>Practise Weak Spots →</span>
              </button>
            </div>
          )}

          {/* Quick One-Tap Reflection */}
          <div style={{background:"#FFFFFF",border:"1.5px solid #E4E8E3",borderRadius:20,padding:"16px 18px",marginBottom:16}}>
            {reflectionSaved?(
              <div style={{textAlign:"center",padding:"4px 0",fontSize:13.5,fontWeight:700,color:"#16684A"}}>
                ✓ Noted — Q will factor that into your next recommendation.
              </div>
            ):(
              <>
                <div style={{fontSize:14.5,fontWeight:800,color:"#0B4644",marginBottom:10}}>
                  What felt trickiest in this session<span className="cq-gold-dot">?</span>
                </div>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
                  {REFLECTION_OPTIONS.map(opt=>(
                    <button key={opt.key} className="btn-press" disabled={savingReflection} onClick={()=>saveReflection(opt)}
                      style={{padding:"11px 10px",border:"1.5px solid #E4E8E3",borderRadius:12,background:"#FFFCF3",
                        color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:13,fontWeight:600,cursor:savingReflection?"default":"pointer",
                        textAlign:"left",lineHeight:1.35,opacity:savingReflection?0.6:1}}>
                      {opt.label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Action Stack */}
          <div style={{display:"flex",flexDirection:"column",gap:10}}>
            <BtnPrimary onClick={()=>setShowReview(!showReview)}>
              {showReview?"Hide Answer Review ▲":`Review Your Answers (${(questionResults||[]).length}) ▼`}
            </BtnPrimary>

            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
              <button className="btn-press" onClick={onRetry} style={{height:50,border:"1.5px solid #0B4644",borderRadius:14,background:"#FFFFFF",color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:14.5,fontWeight:800,cursor:"pointer"}}>
                Practise Again
              </button>
              <button className="btn-press" onClick={onHome} style={{height:50,border:"1.5px solid #E4E8E3",borderRadius:14,background:"#FFFFFF",color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:14.5,fontWeight:800,cursor:"pointer"}}>
                Back to Home
              </button>
            </div>

            <button className="btn-press" onClick={()=>{track("share_result",{uid:user?.uid,grade:g,pct});setShowShareModal(true);}} style={{width:"100%",height:46,border:"1.5px solid #F2D794",borderRadius:14,background:"#FFFDF6",color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:13.5,fontWeight:800,cursor:"pointer"}}>
              Share Result Card
            </button>
          </div>

          {showReview&&(
            <div style={{marginTop:18,display:"flex",flexDirection:"column",gap:12}}>
              {(questionResults||[]).map((r,i)=>(
                <div key={i} style={{background:"#FFFFFF",border:`1.5px solid ${r.correct?"#C8DFD1":"#F3B7B2"}`,borderRadius:18,padding:"16px"}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
                    <span style={{fontSize:12.5,fontWeight:700,color:"#56645E"}}>Q{i+1}{r.topic?` · ${r.topic}`:""}</span>
                    <div style={{display:"flex",alignItems:"center",gap:10}}>
                      <span style={{fontSize:12,fontWeight:800,color:r.correct?"#16684A":"#C93B2B"}}>{r.correct?"✓ Correct":"✕ Missed"}</span>
                      <button className="btn-press" onClick={()=>setReportingQuestion({id:r.questionId,question:r.question,subject,topic:r.topic})}
                        style={{display:"inline-flex",alignItems:"center",gap:4,background:"none",border:"none",cursor:"pointer",padding:"2px 4px",color:"#56645E",fontSize:11.5,fontWeight:700}}
                        title="Flag question">
                        <Flag size={12}/>
                        <span>Flag</span>
                      </button>
                    </div>
                  </div>
                  <div style={{fontSize:15,fontWeight:600,color:"#0B4644",lineHeight:1.55,marginBottom:10}}>{renderMathText(r.question,T)}</div>
                  {!r.correct&&(
                    <div style={{fontSize:13,color:"#C93B2B",background:"#FDECEC",borderRadius:10,padding:"9px 12px",marginBottom:10,lineHeight:1.5}}>
                      <div>Your choice: <strong>{r.userAnswer||"Skipped"}</strong>{r.userAnswerText?` — ${r.userAnswerText}`:""}</div>
                      <div style={{color:"#16684A",marginTop:2}}>Correct answer: <strong>{r.correctAnswer}</strong>{r.correctAnswerText?` — ${r.correctAnswerText}`:""}</div>
                    </div>
                  )}
                  {r.explanation&&(
                    <div style={{background:"#F9FAF8",border:"1px solid #E4E8E3",borderRadius:12,padding:"12px 14px"}}>
                      <div style={{fontSize:11,fontWeight:800,color:"#16684A",letterSpacing:"0.06em",marginBottom:4}}>EXPLANATION</div>
                      <div style={{fontSize:13.5,color:"#0B4644",lineHeight:1.55}}>{renderMathText(r.explanation,T)}</div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

// ─── LEARN FROM MISTAKES — cross-session wrong-answer review, free for everyone ──
function MistakesScreen({history,user,T,onDrill,onBack}) {
  const [subjectFilter,setSubjectFilter]=useState("All");
  const [reportingQuestion,setReportingQuestion]=useState(null);

  const allMistakes=useMemo(()=>{
    const out=[];
    (history||[]).forEach(session=>{
      (session.questionResults||[]).forEach(q=>{
        if(!q.correct){
          out.push({...q,subject:session.subject,date:session.date});
        }
      });
    });
    return out.sort((a,b)=>new Date(b.date||0)-new Date(a.date||0));
  },[history]);

  const subjects=useMemo(()=>{
    const s=new Set(allMistakes.map(m=>m.subject).filter(Boolean));
    return ["All",...s];
  },[allMistakes]);

  const filtered=subjectFilter==="All"?allMistakes:allMistakes.filter(m=>m.subject===subjectFilter);

  return (
    <div className="screen-enter" style={{minHeight:"100dvh",background:"#FFFCF3",color:"#0B4644",paddingBottom:96,fontFamily:"'Onest',sans-serif"}}>
      {reportingQuestion&&<ReportModal question={reportingQuestion} user={user} onClose={()=>setReportingQuestion(null)}/>}
      <div style={{background:"#FFFFFF",padding:"18px 20px 16px",borderBottom:"1px solid #E4E8E3"}}>
        <div style={{maxWidth:760,margin:"0 auto"}}>
          <button onClick={onBack} style={{background:"none",border:"none",color:"#0B4644",cursor:"pointer",padding:0,display:"inline-flex",alignItems:"center",gap:5,fontSize:14,fontWeight:700,marginBottom:10}}>
            <ChevronLeft size={18} strokeWidth={2.5}/> <span>Back</span>
          </button>
          <div style={{fontSize:28,fontWeight:800,color:"#0B4644",letterSpacing:"-0.025em",lineHeight:1.1}}>Review Mistakes<span className="cq-gold-dot">.</span></div>
          <div style={{fontSize:14,color:"#56645E",marginTop:4}}>Every missed question across your sessions, gathered in one place</div>
        </div>
      </div>

      <div style={{padding:"18px",maxWidth:760,margin:"0 auto",width:"100%"}}>
        {allMistakes.length===0?(
          <div style={{textAlign:"center",padding:"48px 24px",background:"#FFFFFF",border:"1.5px solid #E4E8E3",borderRadius:22}}>
            <div style={{fontSize:20,fontWeight:800,color:"#0B4644",marginBottom:8}}>Nothing missed yet<span className="cq-gold-dot">.</span></div>
            <div style={{fontSize:14,color:"#56645E",lineHeight:1.55}}>
              Complete a practice test and any question you miss will appear here with its step-by-step correction.
            </div>
          </div>
        ):(
          <>
            {subjects.length>2&&(
              <div style={{display:"flex",gap:8,overflowX:"auto",marginBottom:16,paddingBottom:4}}>
                {subjects.map(s=>(
                  <button key={s} onClick={()=>setSubjectFilter(s)}
                    style={{flexShrink:0,padding:"8px 16px",borderRadius:999,border:subjectFilter===s?"2px solid #0B4644":"1.5px solid #E4E8E3",
                      background:subjectFilter===s?"#0B4644":"#FFFFFF",color:subjectFilter===s?"#FFFFFF":"#0B4644",
                      fontFamily:"'Onest',sans-serif",fontSize:13,fontWeight:subjectFilter===s?800:600,cursor:"pointer",whiteSpace:"nowrap"}}>
                    {s}
                  </button>
                ))}
              </div>
            )}
            <div style={{display:"flex",flexDirection:"column",gap:12}}>
              {filtered.map((r,i)=>(
                <div key={i} style={{background:"#FFFFFF",border:"1.5px solid #F3B7B2",borderRadius:18,padding:"16px",boxShadow:"var(--cq-shadow-card)"}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
                    <span style={{fontSize:12.5,fontWeight:700,color:"#56645E"}}>{r.subject||"Practice"}{r.topic?` · ${r.topic}`:""}</span>
                    <button className="btn-press" onClick={()=>setReportingQuestion({id:r.questionId,question:r.question,subject:r.subject,topic:r.topic})}
                      style={{display:"inline-flex",alignItems:"center",gap:4,background:"none",border:"none",cursor:"pointer",padding:"2px 4px",color:"#56645E",fontSize:11.5,fontWeight:700}}>
                      <Flag size={12}/>
                      <span>Flag</span>
                    </button>
                  </div>
                  <div style={{fontSize:15,fontWeight:600,color:"#0B4644",lineHeight:1.55,marginBottom:10}}>{renderMathText(r.question,T)}</div>
                  <div style={{fontSize:13,color:"#C93B2B",background:"#FDECEC",borderRadius:10,padding:"9px 12px",marginBottom:10,lineHeight:1.5}}>
                    <div>Your choice: <strong>{r.userAnswer||"Skipped"}</strong>{r.userAnswerText?` — ${r.userAnswerText}`:""}</div>
                    <div style={{color:"#16684A",marginTop:2}}>Correct answer: <strong>{r.correctAnswer}</strong>{r.correctAnswerText?` — ${r.correctAnswerText}`:""}</div>
                  </div>
                  {r.explanation&&(
                    <div style={{background:"#F9FAF8",border:"1px solid #E4E8E3",borderRadius:12,padding:"12px 14px",marginBottom:10}}>
                      <div style={{fontSize:11,fontWeight:800,color:"#16684A",letterSpacing:"0.06em",marginBottom:4}}>EXPLANATION</div>
                      <div style={{fontSize:13.5,color:"#0B4644",lineHeight:1.55}}>{renderMathText(r.explanation,T)}</div>
                    </div>
                  )}
                  <button className="btn-press" onClick={()=>onDrill&&onDrill()}
                    style={{width:"100%",height:44,border:"1.5px solid #C8DFD1",borderRadius:12,background:"#EEF7F1",
                      color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:13.5,fontWeight:800,cursor:"pointer"}}>
                    Practise Similar Questions →
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ─── ANALYTICS SCREEN (redesigned) ───────────────────────────────────────────
function AnalyticsScreen({user,history,dark,setDark,T,onUpgrade,onNav}) {
  const isPremium=user?.isPremium;
  // Filter out "Mixed" and "Drill" sessions — only real subject sessions
  const cleanHistory=useMemo(()=>history.filter(h=>h.subject&&h.subject!=="Mixed"&&h.subject!=="Drill"&&h.subject!=="Random Warm-Up"&&h.subject!=="All Subjects Practice"),[history]);
  const readiness=useMemo(()=>calcReadiness(cleanHistory),[cleanHistory]);
  const subjectStats=useMemo(()=>calcSubjectStats(cleanHistory),[cleanHistory]);
  const recent10=cleanHistory.slice(-10);
  const studyMins=useMemo(()=>calcStudyTime(cleanHistory),[cleanHistory]);
  const streak=Streak.get();
  const [expandedSubject,setExpandedSubject]=useState(null);
  const [showCalculator,setShowCalculator]=useState(false);
  const userSubjects=user?.subjects||[];
  const onDrillTopic=(sub,topic)=>{onNav&&onNav("drill");};

  // Per-subject weak topics (not mixed)
  const subjectWeakMap=useMemo(()=>{
    const map={};
    userSubjects.forEach(sub=>{
      const subH=cleanHistory.filter(h=>h.subject===sub);
      if(!subH.length){map[sub]=[];return;}
      const topicCount={};
      subH.forEach(h=>(h.wrongTopics||[]).forEach(t=>{topicCount[t]=(topicCount[t]||0)+1;}));
      // Also check recent sessions (last 5) for recency weight
      const recent=subH.slice(-5);
      const recentCount={};
      recent.forEach(h=>(h.wrongTopics||[]).forEach(t=>{recentCount[t]=(recentCount[t]||0)+1;}));
      const sorted=Object.entries(topicCount)
        .map(([topic,count])=>({topic,count,recent:recentCount[topic]||0,score:count+(recentCount[topic]||0)*2}))
        .sort((a,b)=>b.score-a.score)
        .slice(0,5);
      map[sub]=sorted;
    });
    return map;
  },[cleanHistory,userSubjects]);

  // Find strongest + weakest from clean data
  const strongest=Object.entries(subjectStats).filter(([k])=>k!=="Mixed"&&k!=="Drill").sort((a,b)=>{
    const aAvg=a[1].totalPct/a[1].sessions,bAvg=b[1].totalPct/b[1].sessions;
    return bAvg-aAvg;
  })[0];
  const weakest=Object.entries(subjectStats).filter(([k])=>k!=="Mixed"&&k!=="Drill").sort((a,b)=>{
    const aAvg=a[1].totalPct/a[1].sessions,bAvg=b[1].totalPct/b[1].sessions;
    return aAvg-bAvg;
  })[0];

  return (
    <div className="screen-enter" style={{minHeight:"100dvh",background:T.bg,color:T.text,paddingBottom:80}}>
      <div style={{background:T.navBg,padding:"20px 20px 16px",borderBottom:`1px solid ${T.navBorder}`}}>
        <div style={{maxWidth:1000,margin:"0 auto",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div><Logo size={18} onDark={true}/><div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"rgba(184,151,62,0.5)",letterSpacing:"0.15em",marginTop:4}}>JUPEB REPORT</div></div>
          <ThemeBtn dark={dark} setDark={setDark} T={T}/>
        </div>
      </div>
      <div style={{padding:"18px",maxWidth:1000,margin:"0 auto",width:"100%"}}>
        {cleanHistory.length===0?(
          <div style={{textAlign:"center",padding:"52px 24px"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.gold}50`,letterSpacing:"0.2em",marginBottom:16}}>YOUR JUPEB REPORT</div>
            <div style={{fontFamily:"'Playfair Display',serif",fontSize:22,fontWeight:700,color:T.text,marginBottom:10}}>No score report yet.</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,lineHeight:1.9,marginBottom:24}}>
              Complete your first practice session<br/>and we'll build your full JUPEB profile.
            </div>
            <button className="btn-press" onClick={()=>onNav&&onNav("setup")} style={{padding:"14px 32px",border:"none",borderRadius:11,background:"linear-gradient(135deg,#004B3B 0%,#1B3A2A 50%,#8A6A1E 100%)",color:"#F7F3EC",fontFamily:"'Playfair Display',serif",fontSize:15,fontWeight:700,cursor:"pointer"}}>
              Start Practice →
            </button>
          </div>
        ):(
          <>
            {/* Learn From Mistakes — free entry point, deliberately placed above the premium gate below */}
            <button className="btn-press" onClick={()=>onNav&&onNav("mistakes")}
              style={{width:"100%",padding:"13px 16px",marginBottom:16,border:`1px solid ${T.gold}40`,borderRadius:10,
                background:`${T.gold}0d`,color:T.gold,fontFamily:"'DM Mono',monospace",fontSize:10,fontWeight:700,
                cursor:"pointer",letterSpacing:"0.05em",display:"flex",alignItems:"center",justifyContent:"center",gap:8}}>
              📖 Learn From Mistakes →
            </button>

            {/* Premium gate - show lock screen OR real content */}
            {!isPremium&&history.length>0?(
              <div style={{position:"relative",borderRadius:12,overflow:"hidden",marginBottom:16}}>
                {/* Blurred fake content behind */}
                <div style={{filter:"blur(6px)",pointerEvents:"none",userSelect:"none"}}>
                  <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8,marginBottom:14}}>
                    {["5","485m","3d"].map((v,i)=>(
                      <div key={i} style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:9,padding:"12px 10px",textAlign:"center"}}>
                        <div style={{fontFamily:"'Playfair Display',serif",fontSize:22,fontWeight:900,color:T.gold}}>{v}</div>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:T.muted}}>████</div>
                      </div>
                    ))}
                  </div>
                  <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:12,padding:"20px",marginBottom:10}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,marginBottom:8}}>YOUR SCORE ESTIMATE</div>
                    <div style={{fontFamily:"'Playfair Display',serif",fontSize:48,color:T.gold,fontWeight:900}}>██%</div>
                    <div style={{height:6,background:`${T.muted}22`,borderRadius:3,marginTop:8}}><div style={{width:"45%",height:"100%",background:T.gold,borderRadius:3}}/></div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,marginTop:8}}>████████████████</div>
                  </div>
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:10}}>
                    {["STRONGEST SUBJECT","WEAKEST SUBJECT"].map(l=>(
                      <div key={l} style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:10,padding:"14px",height:100}}>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted,marginBottom:8}}>{l}</div>
                        <div style={{fontFamily:"'Playfair Display',serif",fontSize:20,color:T.gold}}>███</div>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:14,color:T.success}}>██%</div>
                      </div>
                    ))}
                  </div>
                  <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:10,padding:"14px",marginBottom:10,height:120}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted,marginBottom:8}}>ACCURACY TREND</div>
                    <div style={{display:"flex",gap:6,alignItems:"flex-end",height:60}}>
                      {[40,55,48,62,70].map((h,i)=><div key={i} style={{flex:1,height:`${h}%`,background:T.gold,borderRadius:2,opacity:0.5}}/>)}
                    </div>
                  </div>
                </div>
                {/* Lock overlay */}
                <div style={{position:"absolute",top:0,left:0,right:0,bottom:0,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",background:"rgba(10,20,15,0.85)",padding:24,textAlign:"center"}}>
                  <div style={{fontSize:40,marginBottom:12}}>🔒</div>
                  <div style={{fontFamily:"'Playfair Display',serif",fontSize:22,fontWeight:700,color:"#F7F3EC",marginBottom:8}}>Unlock Full Analytics</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:"rgba(247,243,236,0.5)",marginBottom:20,lineHeight:1.8}}>Readiness trend · Subject mastery · Weak areas · Accuracy over time</div>
                  <button onClick={onUpgrade} style={{background:"linear-gradient(135deg,#004B3B,#8A6A1E)",border:"none",borderRadius:8,padding:"14px 28px",color:"#F7F3EC",fontFamily:"'DM Mono',monospace",fontSize:10,cursor:"pointer",letterSpacing:"0.1em",width:"100%"}}>UNLOCK FOR ₦2,500 →</button>
                </div>
              </div>
            ):(
            <>
            {/* Stats summary row */}
            <div className="fi1" style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8,marginBottom:14}}>
              {[
                {label:"SESSIONS",value:cleanHistory.length,color:T.gold},
                {label:"STUDY TIME",value:`${studyMins}m`,color:T.success},
                {label:"STREAK",value:`${streak.count}d`,color:T.warn},
              ].map(s=>(
                <div key={s.label} style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:9,padding:"12px 10px",textAlign:"center"}}>
                  <div style={{fontFamily:"'Playfair Display',serif",fontSize:22,fontWeight:900,color:s.color,lineHeight:1,marginBottom:4}}>{s.value}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:T.muted,letterSpacing:"0.1em"}}>{s.label}</div>
                </div>
              ))}
            </div>

            {/* Readiness */}
            <div className="fi1" style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:12,padding:"16px 18px",marginBottom:14}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:T.muted,letterSpacing:"0.12em",marginBottom:6}}>YOUR SCORE ESTIMATE</div>
              <div style={{fontFamily:"'Playfair Display',serif",fontSize:42,fontWeight:900,color:readiness>=70?T.success:readiness>=50?T.gold:T.warn,lineHeight:1,marginBottom:10}}>{readiness}%</div>
              <div style={{height:5,background:`${T.muted}33`,borderRadius:3}}>
                <div style={{height:"100%",width:`${readiness}%`,background:`linear-gradient(90deg,${T.gold},${T.gold2})`,borderRadius:3}}/>
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,marginTop:8}}>
                {readiness>=70?"You're exam ready. Don't let up.":readiness>=50?`${70-readiness}% more to hit exam-ready territory.`:"Keep going. Every session moves the number."}
              </div>
            </div>

            {/* Strongest + weakest */}
            {(strongest||weakest)&&(
              <div className="fi2" style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:14}}>
                {strongest&&(()=>{const avg=Math.round(strongest[1].totalPct/strongest[1].sessions);const meta=SUBJECT_META[strongest[0]]||{icon:"BKS",color:"#B8973E"};return(
                  <div style={{background:`${T.success}10`,border:`1px solid ${T.success}30`,borderRadius:9,padding:"12px 14px"}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:T.success,letterSpacing:"0.1em",marginBottom:6}}>STRONGEST</div>
                    <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:4}}><SubjectBadge code={meta.icon} color={meta.color} size={16}/><span style={{fontSize:12,color:T.text,fontWeight:600}}>{strongest[0]}</span></div>
                    <div style={{fontFamily:"'Playfair Display',serif",fontSize:20,fontWeight:900,color:T.success}}>{avg}%</div>
                  </div>
                );})()}
                {weakest&&weakest[0]!==strongest?.[0]&&(()=>{const avg=Math.round(weakest[1].totalPct/weakest[1].sessions);const meta=SUBJECT_META[weakest[0]]||{icon:"BKS",color:"#B8973E"};return(
                  <div style={{background:`${T.danger}08`,border:`1px solid ${T.danger}25`,borderRadius:9,padding:"12px 14px"}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:T.danger,letterSpacing:"0.1em",marginBottom:6}}>NEEDS WORK</div>
                    <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:4}}><SubjectBadge code={meta.icon} color={meta.color} size={16}/><span style={{fontSize:12,color:T.text,fontWeight:600}}>{weakest[0]}</span></div>
                    <div style={{fontFamily:"'Playfair Display',serif",fontSize:20,fontWeight:900,color:T.danger}}>{avg}%</div>
                  </div>
                );})()}
              </div>
            )}

            {/* ── PER-SUBJECT BREAKDOWN — the heart of Score Report ── */}
            <div className="fi2" style={{marginBottom:14}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.1em",marginBottom:12}}>YOUR SUBJECTS — JUPEB GRADE ESTIMATE</div>
              {userSubjects.map(sub=>{
                const stat=subjectStats[sub];
                const avg=stat&&stat.sessions>0?Math.round(stat.totalPct/stat.sessions):null;
                const jg=avg!=null?jupebGrade(avg):null;
                const meta=SUBJECT_META[sub]||{color:T.gold,icon:"BKS"};
                const mastery=calcMastery(cleanHistory,sub);
                const topicMap=calcSubjectTopicMap(cleanHistory,sub);
                const limiter=findGradeLimiter(cleanHistory,sub);
                const expanded=expandedSubject===sub;
                const nextGradeMap={A:null,B:"A",C:"B",D:"C",E:"D",F:"E"};
                const nextGrade=jg?nextGradeMap[jg.grade]:null;
                const subBlockers=subjectWeakMap[sub]||[];

                if(!stat){
                  // No data for this subject yet — show motivating empty state
                  return (
                    <div key={sub} style={{background:T.surface,border:`1px solid ${T.border}`,borderLeft:`3px solid ${meta.color}44`,borderRadius:9,padding:"14px 16px",marginBottom:8}}>
                      <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:6}}>
                        <SubjectBadge code={meta.icon} color={meta.color} size={18}/>
                        <div style={{flex:1}}>
                          <div style={{fontSize:13,fontWeight:600,color:T.text}}>{sub}</div>
                          <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,marginTop:2}}>No sessions yet</div>
                        </div>
                        <div style={{fontFamily:"'Playfair Display',serif",fontSize:22,fontWeight:900,color:`${T.muted}44`}}>—</div>
                      </div>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,lineHeight:1.7}}>
                        Start practising {sub} to see your grade estimate here.
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={sub} style={{background:T.surface,border:`1px solid ${subBlockers.length>0?`${T.danger}30`:T.border}`,borderRadius:9,marginBottom:10,borderLeft:`3px solid ${jg?jg.color:meta.color}`,overflow:"hidden"}}>

                    {/* Subject header — tap to expand topic map */}
                    <div className="btn-press" onClick={()=>setExpandedSubject(expanded?null:sub)} style={{padding:"14px 16px",cursor:"pointer"}}>
                      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
                        <div style={{display:"flex",alignItems:"center",gap:10}}>
                          <SubjectBadge code={meta.icon} color={meta.color} size={20}/>
                          <div>
                            <div style={{fontSize:14,fontWeight:600,color:T.text}}>{sub}</div>
                            <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,marginTop:1}}>{stat.sessions} session{stat.sessions!==1?"s":""} · best: {stat.best}%</div>
                          </div>
                        </div>
                        <div style={{display:"flex",alignItems:"center",gap:10}}>
                          {mastery>0&&<MasteryRing pct={mastery} color={jg?jg.color:meta.color} size={36}/>}
                          <div style={{textAlign:"right"}}>
                            <div style={{display:"flex",alignItems:"baseline",gap:4,justifyContent:"flex-end"}}>
                              <div style={{fontFamily:"'Playfair Display',serif",fontSize:28,fontWeight:900,color:jg?jg.color:`${T.muted}66`,lineHeight:1}}>{jg?jg.grade:"—"}</div>
                              {nextGrade&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:`${T.muted}66`}}>→{nextGrade}</div>}
                            </div>
                            <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted}}>{avg}% · {jg?jg.points:0}pt{jg?.points!==1?"s":""}</div>
                          </div>
                        </div>
                      </div>

                      {/* Accuracy bar */}
                      <div style={{height:5,background:`${T.muted}22`,borderRadius:3,marginBottom:8}}>
                        <div style={{height:"100%",width:`${avg||0}%`,background:jg?jg.color:meta.color,borderRadius:3,transition:"width 0.8s ease"}}/>
                      </div>

                      {/* Grade limiter explanation */}
                      {limiter&&(
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:limiter.status==="blocker"?"#f97316":"#fb923c",lineHeight:1.6,marginBottom:4}}>
                          "{limiter.topic}" is holding your {sub} grade back{nextGrade?` — improve it to reach ${nextGrade}`:""}
                        </div>
                      )}

                      {/* Subject score blockers — per subject, not mixed */}
                      {subBlockers.length>0&&(
                        <div style={{marginTop:8,borderTop:`1px solid ${T.border}`,paddingTop:8}}>
                          <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:"rgba(239,68,68,0.55)",letterSpacing:"0.12em",marginBottom:6}}>🔴 {sub.toUpperCase()} SCORE BLOCKERS</div>
                          {subBlockers.slice(0,3).map((b,i)=>(
                            <div key={b.topic} className="btn-press" onClick={e=>{e.stopPropagation();onNav&&onNav("drill");}}
                              style={{display:"flex",alignItems:"center",gap:8,padding:"6px 8px",borderRadius:6,background:`rgba(239,68,68,${i===0?0.06:0.03})`,marginBottom:4,cursor:"pointer"}}>
                              <span style={{fontSize:10}}>{i===0?"🔴":"🟡"}</span>
                              <span style={{fontSize:12,color:T.text,flex:1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{b.topic}</span>
                              <span style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:i===0?"#ef4444":"#f59e0b",flexShrink:0}}>×{b.count} wrong</span>
                              <span style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.gold,flexShrink:0}}>Fix →</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {topicMap.length>0&&(
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:`${T.gold}88`,marginTop:8,textAlign:"center"}}>
                          {expanded?"▲ Hide topic map":`▼ Topic map · ${topicMap.length} topics tracked`}
                        </div>
                      )}
                    </div>

                    {/* Expanded topic map */}
                    {expanded&&topicMap.length>0&&(
                      <div style={{padding:"4px 14px 14px",borderTop:`1px solid ${T.border}`}}>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted,letterSpacing:"0.12em",margin:"10px 0 8px"}}>TOPIC MAP — {sub}</div>
                        {topicMap.map(t=>(
                          <div key={t.topic} className="btn-press" onClick={()=>onNav&&onNav("drill")}
                            style={{display:"flex",alignItems:"center",gap:10,padding:"8px 8px",borderRadius:6,cursor:"pointer",marginBottom:4,background:`${t.color}08`}}>
                            <span style={{fontSize:11}}>{t.status==="strong"?"🟢":t.status==="needs-work"?"🟡":"🔴"}</span>
                            <span style={{fontSize:12,color:T.text,flex:1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{t.topic}</span>
                            <span style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:t.color,flexShrink:0,fontWeight:700}}>{t.accuracy}%</span>
                            <span style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted,flexShrink:0}}>{t.label}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {expanded&&topicMap.length===0&&(
                      <div style={{padding:"12px 16px",borderTop:`1px solid ${T.border}`,fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,lineHeight:1.7}}>
                        Topic-level data builds after a few more sessions.<br/>Keep practising {sub}.
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Trend chart */}
            {recent10.length>1&&(
              <div className="fi3" style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:9,padding:"14px 16px",marginBottom:14}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.1em",marginBottom:12}}>ACCURACY TREND (LAST {recent10.length} SESSIONS)</div>
                <TrendChart data={recent10} T={T}/>
                <div style={{display:"flex",justifyContent:"space-between",marginTop:8}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:T.muted}}>Earliest</span>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:T.muted}}>Latest</span>
                </div>
              </div>
            )}

            {/* Points Calculator */}
            <div className="fi3 btn-press" onClick={()=>setShowCalculator(true)} style={{background:"rgba(184,151,62,0.06)",border:`1px solid ${T.gold}33`,borderRadius:9,padding:"13px 15px",marginBottom:14,cursor:"pointer",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <div>
                <div style={{fontFamily:"'Playfair Display',serif",fontSize:14,fontWeight:700,color:T.text}}>Points Calculator</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,marginTop:2}}>See your total JUPEB points & university gap</div>
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:14,color:T.gold}}>→</div>
            </div>
          </>
            )}
          </>
        )}
      </div>
      {showCalculator&&<PointsCalculatorModal user={user} subjectStats={subjectStats} history={history} T={T} onClose={()=>setShowCalculator(false)}/>}
    </div>
  );
}

// ─── POINTS CALCULATOR MODAL ──────────────────────────────────────────────────
function PointsCalculatorModal({user,subjectStats,history,T,onClose}) {
  const userSubjects=user?.subjects||[];
  const [grades,setGrades]=useState(()=>{
    const g={};
    userSubjects.forEach(sub=>{
      const stat=subjectStats[sub];
      const avg=stat?Math.round(stat.totalPct/stat.sessions):50;
      g[sub]=jupebGrade(avg).grade;
    });
    return g;
  });
  const [uni,setUni]=useState("UNILAG");
  const [uniCourse,setUniCourse]=useState(user?.course||"Medicine / Surgery");
  const GRADE_PTS={A:5,B:4,C:3,D:2,E:1,F:0};
  const base=Object.values(grades).reduce((s,g)=>s+GRADE_PTS[g],0);
  const bonus=Object.values(grades).every(g=>g!=="F")&&Object.values(grades).length>0?1:0;
  const total=base+bonus;
  const selectedUniData=UNIVERSITIES_DATA.find(u=>u.shortName===uni);
  const cutoff=selectedUniData?.courses[uniCourse]?.minPoints||getRequiredPoints(uni,uniCourse)||11;
  const gap=cutoff-total;

  return (
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.6)",zIndex:300,display:"flex",alignItems:"flex-end",justifyContent:"center"}} onClick={onClose}>
      <div onClick={e=>e.stopPropagation()} style={{background:T.bg,borderRadius:"16px 16px 0 0",padding:"20px 20px 28px",width:"100%",maxWidth:480,maxHeight:"85vh",overflowY:"auto"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16}}>
          <div style={{fontFamily:"'Playfair Display',serif",fontSize:18,fontWeight:900,color:T.text}}>Points Calculator</div>
          <button onClick={onClose} style={{background:"none",border:"none",color:T.muted,cursor:"pointer"}}><X size={18}/></button>
        </div>

        {userSubjects.map(sub=>(
          <div key={sub} style={{marginBottom:14}}>
            <div style={{fontSize:13,color:T.text,marginBottom:6}}>{sub}</div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(6,1fr)",gap:5}}>
              {["A","B","C","D","E","F"].map(g=>(
                <button key={g} className="btn-press" onClick={()=>setGrades(prev=>({...prev,[sub]:g}))}
                  style={{padding:"10px 0",border:`1px solid ${grades[sub]===g?T.gold:T.border}`,borderRadius:8,
                    background:grades[sub]===g?"rgba(184,151,62,0.12)":"transparent",
                    color:grades[sub]===g?T.gold:T.muted,fontFamily:"'Playfair Display',serif",fontSize:15,fontWeight:700,cursor:"pointer"}}>
                  {g}
                </button>
              ))}
            </div>
          </div>
        ))}

        <div style={{background:"rgba(184,151,62,0.06)",border:`1px solid ${T.gold}33`,borderRadius:10,padding:"16px",marginTop:16,marginBottom:14,textAlign:"center"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.12em",marginBottom:6}}>YOUR TOTAL</div>
          <div style={{fontFamily:"'Playfair Display',serif",fontSize:42,fontWeight:900,color:total>=cutoff?"#4ade80":"#f97316"}}>{total} <span style={{fontSize:18,color:T.muted}}>/ 16</span></div>
          {bonus===1&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"#4ade80",marginTop:4}}>+1 bonus point — no F ✓</div>}
        </div>

        <div style={{marginBottom:8}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.1em",marginBottom:8}}>COMPARE TO A TARGET</div>
          <div style={{display:"flex",gap:8,marginBottom:8}}>
            <select value={uni} onChange={e=>setUni(e.target.value)} style={{flex:1,padding:"11px",borderRadius:8,border:`1px solid ${T.border}`,background:T.surface,color:T.text,fontFamily:"'DM Mono',monospace",fontSize:11}}>
              {UNIVERSITIES_DATA.map(u=><option key={u.shortName} value={u.shortName}>{u.shortName}</option>)}
            </select>
            <select value={uniCourse} onChange={e=>setUniCourse(e.target.value)} style={{flex:1,padding:"11px",borderRadius:8,border:`1px solid ${T.border}`,background:T.surface,color:T.text,fontFamily:"'DM Mono',monospace",fontSize:11}}>
              {selectedUniData?Object.keys(selectedUniData.courses).map(c=><option key={c} value={c}>{c}</option>):ALL_COURSES.map(c=><option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          {selectedUniData&&selectedUniData.courses[uniCourse]&&(
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted}}>
              {selectedUniData.courses[uniCourse].label} · Prefers: {selectedUniData.courses[uniCourse].combination.join(", ")}
            </div>
          )}
        </div>

        <div style={{textAlign:"center",padding:"12px",fontFamily:"'DM Mono',monospace",fontSize:11,
          color:gap<=0?"#4ade80":"#f97316"}}>
          {gap<=0?`✓ You meet the ${cutoff}-point requirement`:`Gap: ${gap} pt${gap!==1?"s":""} — improve one subject by one grade to close it`}
        </div>
      </div>
    </div>
  );
}

// ─── TIMETABLE SCREEN ─────────────────────────────────────────────────────────
function TimetableScreen({user,onBack}) {
  const userSubjects=user?.subjects||[];
  const activeTrack=user?.examTrack||"JUPEB";
  const today=new Date();today.setHours(0,0,0,0);

  return (
    <div className="screen-enter" style={{minHeight:"100dvh",background:"#FFFCF3",color:"#0B4644",paddingBottom:96,fontFamily:"'Onest',sans-serif"}}>
      <div style={{background:"#FFFFFF",padding:"18px 20px 16px",borderBottom:"1px solid #E4E8E3"}}>
        <div style={{maxWidth:760,margin:"0 auto"}}>
          <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:10}}>
            <button className="btn-press" onClick={onBack} style={{background:"none",border:"none",color:"#0B4644",cursor:"pointer",fontFamily:"'Onest',sans-serif",fontSize:14,fontWeight:700,padding:0,display:"inline-flex",alignItems:"center",gap:5}}>
              <ChevronLeft size={18} strokeWidth={2.5}/> <span>Back</span>
            </button>
          </div>
          <div style={{fontSize:28,fontWeight:800,color:"#0B4644",letterSpacing:"-0.025em",lineHeight:1.1}}>2026 Exam Timetable<span className="cq-gold-dot">.</span></div>
          <div style={{fontSize:14,color:"#56645E",marginTop:4}}>
            {activeTrack==="JAMB"?"UTME CBT window & JUPEB official schedule":"August 3–14, 2026 · Official JUPEB schedule"}
          </div>
        </div>
      </div>

      <div style={{padding:"18px",maxWidth:760,margin:"0 auto",width:"100%"}}>
        {/* Exam countdown hero */}
        <div className="fi1" style={{background:"#0B4644",border:"2px solid #0B4644",borderRadius:24,padding:"24px 20px",marginBottom:22,textAlign:"center",boxShadow:"0 12px 30px rgba(11,70,68,0.16)"}}>
          <div style={{display:"inline-flex",alignItems:"center",gap:6,background:"rgba(250,176,8,0.15)",border:"1px solid rgba(250,176,8,0.35)",borderRadius:999,padding:"4px 12px",marginBottom:10}}>
            <GoldStarIcon size={13}/>
            <span style={{fontSize:11,fontWeight:800,color:"#FAB008",letterSpacing:"0.08em"}}>TIME UNTIL FIRST EXAM</span>
          </div>
          <div style={{fontSize:54,fontWeight:800,color:"#FAB008",lineHeight:1,letterSpacing:"-0.03em"}}>{getDaysUntilExam(activeTrack)}</div>
          <div style={{fontSize:13,fontWeight:800,color:"#FFFFFF",letterSpacing:"0.08em",marginTop:4}}>DAYS REMAINING</div>
          <div style={{fontSize:13,color:"rgba(255,252,243,0.75)",marginTop:8}}>
            {activeTrack==="JAMB"?"2026 JAMB UTME Computer-Based Examination":"Monday 3 August 2026 · 8:30 AM"}
          </div>
        </div>

        {/* Week 1 */}
        <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.07em",marginBottom:12}}>WEEK 1 — OBJECTIVE (MCQ / CBT)</div>
        {JUPEB_TIMETABLE.slice(0,5).map(entry=>{
          const d=new Date(entry.date);d.setHours(0,0,0,0);
          const isPast=d<today,isToday=d.getTime()===today.getTime();
          const days=daysUntil(entry.date);
          const hasMySubject=entry.subjects.some(s=>userSubjects.includes(s));
          return (
            <div key={entry.date} style={{background:hasMySubject?"#F6FBF7":"#FFFFFF",border:hasMySubject?"2px solid #16684A":"1.5px solid #E4E8E3",borderRadius:18,padding:"16px",marginBottom:10,opacity:isPast?0.55:1}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:10}}>
                <div>
                  <div style={{fontSize:16,fontWeight:800,color:"#0B4644"}}>{entry.label}</div>
                  <div style={{fontSize:11.5,fontWeight:800,color:"#16684A",marginTop:2,letterSpacing:"0.05em"}}>{entry.type}</div>
                </div>
                <div style={{textAlign:"right"}}>
                  {isPast?<div style={{fontSize:11.5,fontWeight:800,color:"#56645E"}}>DONE</div>:
                   isToday?<div style={{fontSize:11.5,fontWeight:800,color:"#16684A",background:"#E8F3EC",padding:"3px 10px",borderRadius:999}}>TODAY</div>:
                   <div style={{fontSize:22,fontWeight:800,color:hasMySubject?"#16684A":"#0B4644",lineHeight:1}}>{days}<span style={{fontSize:12,fontWeight:600,color:"#56645E"}}> days</span></div>}
                </div>
              </div>
              <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
                {entry.subjects.map(s=>{
                  const isMine=userSubjects.includes(s);
                  return (
                    <span key={s} style={{fontSize:12,color:isMine?"#0B4644":"#56645E",background:isMine?"#E8F3EC":"#F4F6F3",border:`1px solid ${isMine?"#16684A":"#E4E8E3"}`,borderRadius:999,padding:"4px 10px",fontWeight:isMine?800:600}}>
                      {s}{isMine?" ✓":""}
                    </span>
                  );
                })}
              </div>
              {entry.note&&<div style={{fontSize:12.5,color:"#56645E",marginTop:10}}>{entry.note}</div>}
            </div>
          );
        })}

        {/* Week 2 */}
        <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.07em",marginBottom:12,marginTop:22}}>WEEK 2 — ESSAY & PRACTICAL</div>
        {JUPEB_TIMETABLE.slice(5).map(entry=>{
          const d=new Date(entry.date);d.setHours(0,0,0,0);
          const isPast=d<today;
          const days=daysUntil(entry.date);
          const hasMySubject=entry.subjects.some(s=>userSubjects.includes(s));
          return (
            <div key={entry.date} style={{background:hasMySubject?"#FFFDF6":"#FFFFFF",border:hasMySubject?"2px solid #FAB008":"1.5px solid #E4E8E3",borderRadius:18,padding:"16px",marginBottom:10,opacity:isPast?0.55:1}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:10}}>
                <div>
                  <div style={{fontSize:16,fontWeight:800,color:"#0B4644"}}>{entry.label}</div>
                  <div style={{fontSize:11.5,fontWeight:800,color:"#D99B00",marginTop:2,letterSpacing:"0.05em"}}>{entry.type}</div>
                </div>
                <div style={{textAlign:"right"}}>
                  {isPast?<div style={{fontSize:11.5,fontWeight:800,color:"#56645E"}}>DONE</div>:
                   <div style={{fontSize:22,fontWeight:800,color:hasMySubject?"#0B4644":"#56645E",lineHeight:1}}>{days}<span style={{fontSize:12,fontWeight:600,color:"#56645E"}}> days</span></div>}
                </div>
              </div>
              <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
                {entry.subjects.map(s=>{
                  const isMine=userSubjects.includes(s);
                  return (
                    <span key={s} style={{fontSize:12,color:isMine?"#0B4644":"#56645E",background:isMine?"#FDF3D7":"#F4F6F3",border:`1px solid ${isMine?"#FAB008":"#E4E8E3"}`,borderRadius:999,padding:"4px 10px",fontWeight:isMine?800:600}}>
                      {s}{isMine?" ✓":""}
                    </span>
                  );
                })}
              </div>
              {entry.note&&<div style={{fontSize:12.5,color:"#56645E",marginTop:10}}>{entry.note}</div>}
            </div>
          );
        })}

        <div style={{background:"#FFFFFF",border:"1.5px solid #E4E8E3",borderRadius:16,padding:"14px 16px",marginTop:12}}>
          <div style={{fontSize:11.5,fontWeight:800,color:"#16684A",letterSpacing:"0.06em",marginBottom:4}}>SCHEDULE NOTE</div>
          <div style={{fontSize:13,color:"#56645E",lineHeight:1.55}}>Your selected subjects are highlighted above. Always confirm final hall timings with your centre closer to exam week.</div>
        </div>
      </div>
    </div>
  );
}

// ─── AMBASSADOR SCREEN ────────────────────────────────────────────────────────
function AmbassadorScreen({user,onBack}) {
  const referralCount=user?.referralCount||0;
  const currentTier=AMBASSADOR_TIERS.find(t=>referralCount>=t.min&&referralCount<=t.max)||AMBASSADOR_TIERS[0];
  const nextTier=AMBASSADOR_TIERS[AMBASSADOR_TIERS.indexOf(currentTier)+1];
  const toNext=nextTier?nextTier.min-referralCount:0;
  const [refData,setRefData]=useState(null);
  const [loading,setLoading]=useState(true);
  const [leaderboard]=useState([]);
  const [ambClicks,setAmbClicks]=useState(0);
  const referralLink=`https://crediq.com.ng/?ref=${user?.referralCode||""}`;

  useEffect(()=>{
    if(!user?.referralCode&&!user?.uid)return;
    getReferralStatsFromSupabase(user?.uid,user?.referralCode).then(stats=>{
      setRefData(prev=>({...prev,...stats,signupsList:prev?.signupsList||[]}));
      if(stats.clicks)setAmbClicks(stats.clicks);
      setLoading(false);
    }).catch(()=>setLoading(false));
  },[user?.referralCode,user?.uid]);

  const signupsList=(refData?.signupsList||[]).slice().reverse();
  const paidCount=signupsList.filter(s=>s.isPaid).length;
  const earnings=refData?.earnings||0;

  const copyLink=()=>{
    navigator.clipboard?.writeText(referralLink);
  };
  const shareLink=()=>{
    if(navigator.share){navigator.share({title:"Join me on CrediQ",text:`Are you using CrediQ for exam prep? Let's prepare together:\n${referralLink}`}).catch(()=>{});}
    else{navigator.clipboard?.writeText(referralLink);}
  };

  const fmt=iso=>{
    const d=new Date(iso);
    return d.toLocaleDateString("en-NG",{day:"numeric",month:"short"});
  };

  return (
    <div className="screen-enter" style={{minHeight:"100dvh",background:"#FFFCF3",color:"#0B4644",paddingBottom:96,fontFamily:"'Onest',sans-serif"}}>
      <div style={{background:"#FFFFFF",padding:"18px 20px 16px",borderBottom:"1px solid #E4E8E3"}}>
        <div style={{maxWidth:760,margin:"0 auto"}}>
          <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:10}}>
            <button className="btn-press" onClick={onBack} style={{background:"none",border:"none",color:"#0B4644",cursor:"pointer",fontFamily:"'Onest',sans-serif",fontSize:14,fontWeight:700,padding:0,display:"inline-flex",alignItems:"center",gap:5}}>
              <ChevronLeft size={18} strokeWidth={2.5}/> <span>Back</span>
            </button>
          </div>
          <div style={{fontSize:28,fontWeight:800,color:"#0B4644",letterSpacing:"-0.025em",lineHeight:1.1}}>Campus Ambassador<span className="cq-gold-dot">.</span></div>
          <div style={{fontSize:14,color:"#56645E",marginTop:4}}>Invite classmates and study together across JAMB & JUPEB</div>
        </div>
      </div>

      <div style={{padding:"18px",maxWidth:760,margin:"0 auto",width:"100%"}}>

        {/* Stats row */}
        <div className="fi1" style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:16}}>
          {[
            {label:"LINK CLICKS",value:ambClicks,color:"#0B4644"},
            {label:"SIGNED UP",value:refData?.signups||0,color:"#D99B00"},
            {label:"PASS ACTIVE",value:paidCount,color:"#16684A"},
            {label:"EARNINGS",value:`₦${earnings.toLocaleString()}`,color:"#0B4644"},
          ].map(s=>(
            <div key={s.label} style={{background:"#FFFFFF",border:"1.5px solid #E4E8E3",borderRadius:18,padding:"16px 12px",textAlign:"center"}}>
              <div style={{fontSize:24,fontWeight:800,color:s.color}}>{s.value}</div>
              <div style={{fontSize:11,fontWeight:800,color:"#56645E",marginTop:4,letterSpacing:"0.06em"}}>{s.label}</div>
            </div>
          ))}
        </div>

        {/* Badge */}
        <div className="fi1" style={{background:"#0B4644",border:"2px solid #0B4644",borderRadius:22,padding:"22px 20px",textAlign:"center",marginBottom:16}}>
          <div style={{width:52,height:52,borderRadius:"50%",background:"rgba(250,176,8,0.16)",border:"1.5px solid #FAB008",display:"inline-flex",alignItems:"center",justifyContent:"center",marginBottom:10}}>
            <Award size={26} color="#FAB008"/>
          </div>
          <div style={{fontSize:22,fontWeight:800,color:"#FFFFFF",marginBottom:6}}>{currentTier.name} Ambassador</div>
          <div style={{fontSize:12.5,fontWeight:700,color:"#FAB008",background:"rgba(255,255,255,0.08)",borderRadius:999,padding:"6px 14px",display:"inline-block"}}>{currentTier.reward}</div>
        </div>

        {/* Progress */}
        {nextTier&&(
          <div className="fi2" style={{background:"#FFFFFF",border:"1.5px solid #E4E8E3",borderRadius:18,padding:"16px",marginBottom:16}}>
            <div style={{display:"flex",justifyContent:"space-between",marginBottom:8}}>
              <span style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.06em"}}>PROGRESS TO {nextTier.name.toUpperCase()}</span>
              <span style={{fontSize:12,fontWeight:800,color:"#16684A"}}>{toNext} more</span>
            </div>
            <div style={{height:8,background:"#EEF2EE",borderRadius:999,marginBottom:8,overflow:"hidden"}}>
              <div style={{height:"100%",width:`${Math.min(100,(referralCount-currentTier.min)/(nextTier.min-currentTier.min)*100)}%`,background:"#16684A",borderRadius:999,transition:"width .8s"}}/>
            </div>
            <div style={{fontSize:13,color:"#56645E",fontWeight:600}}>{nextTier.name}: {nextTier.reward}</div>
          </div>
        )}

        {/* Share link */}
        <div className="fi2" style={{background:"#FFFDF6",border:"1.5px solid #F2D794",borderRadius:20,padding:"18px",marginBottom:16}}>
          <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.06em",marginBottom:8}}>YOUR REFERRAL LINK</div>
          <div style={{fontSize:13.5,fontWeight:700,color:"#0B4644",marginBottom:14,wordBreak:"break-all",lineHeight:1.45,background:"#FFFFFF",padding:"10px 12px",borderRadius:12,border:"1px solid #E4E8E3"}}>{referralLink}</div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
            <button className="btn-press" onClick={copyLink} style={{height:44,border:"1.5px solid #0B4644",borderRadius:12,background:"#FFFFFF",color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:13,fontWeight:800,cursor:"pointer"}}>Copy Link</button>
            <button className="btn-press" onClick={shareLink} style={{height:44,border:"none",borderRadius:12,background:"#0B4644",color:"#FFFFFF",fontFamily:"'Onest',sans-serif",fontSize:13,fontWeight:800,cursor:"pointer"}}>Share Now</button>
          </div>
          <div style={{fontSize:12,color:"#56645E",marginTop:10}}>Code: <span style={{color:"#0B4644",fontWeight:800}}>{user?.referralCode}</span> — works via link or signup entry</div>
        </div>

        {/* Signups list */}
        <div className="fi3" style={{marginBottom:16}}>
          <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.06em",marginBottom:10}}>REFERRED STUDENTS — {signupsList.length}</div>
          {loading&&<div style={{fontSize:13,color:"#56645E",textAlign:"center",padding:"20px 0"}}>Loading...</div>}
          {!loading&&signupsList.length===0&&(
            <div style={{background:"#FFFFFF",border:"1.5px solid #E4E8E3",borderRadius:18,padding:"22px",textAlign:"center"}}>
              <Users size={26} color="#16684A" style={{margin:"0 auto 8px"}}/>
              <div style={{fontSize:13.5,color:"#56645E",lineHeight:1.5}}>No signups yet. Share your link with your study group to get started.</div>
            </div>
          )}
          {signupsList.map((s,i)=>(
            <div key={i} style={{background:"#FFFFFF",border:"1.5px solid #E4E8E3",borderRadius:16,padding:"13px 16px",marginBottom:8,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <div>
                <div style={{fontSize:14,fontWeight:800,color:"#0B4644"}}>{s.name}</div>
                <div style={{fontSize:12,color:"#56645E",marginTop:2}}>{s.date?fmt(s.date):"—"}</div>
              </div>
              <div style={{fontSize:11.5,fontWeight:800,padding:"4px 11px",borderRadius:999,
                background:s.isPaid?"#E8F3EC":"#FFFDF6",
                color:s.isPaid?"#16684A":"#D99B00",
                border:`1px solid ${s.isPaid?"#C8DFD1":"#F2D794"}`}}>
                {s.isPaid?"✓ PASS":"FREE"}
              </div>
            </div>
          ))}
        </div>

        {/* Leaderboard */}
        {leaderboard.length>0&&(
          <div className="fi4" style={{marginBottom:16}}>
            <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.06em",marginBottom:12}}>AMBASSADOR LEADERBOARD</div>
            {leaderboard.map((amb,i)=>{
              const isMe=amb.code===user?.referralCode;
              return(
                <div key={amb.code||i} style={{background:isMe?"#FFFDF6":"#FFFFFF",border:`1.5px solid ${isMe?"#FAB008":"#E4E8E3"}`,borderRadius:14,padding:"12px 14px",marginBottom:6,display:"flex",alignItems:"center",gap:12}}>
                  <div style={{fontSize:15,fontWeight:800,color:i<3?"#D99B00":"#56645E",minWidth:28}}>#{i+1}</div>
                  <div style={{flex:1}}>
                    <div style={{fontSize:14,color:"#0B4644",fontWeight:isMe?800:600}}>{amb.name||"Ambassador"}{isMe?" (You)":""}</div>
                    <div style={{fontSize:12,color:"#56645E",marginTop:2}}>{amb.school||"—"}</div>
                  </div>
                  <div style={{textAlign:"right"}}>
                    <div style={{fontSize:16,fontWeight:800,color:"#16684A"}}>{amb.premiumReferrals||amb.totalReferrals||0}</div>
                    <div style={{fontSize:10,fontWeight:700,color:"#56645E"}}>PASS</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Tiers */}
        <div className="fi4">
          <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.06em",marginBottom:12}}>AMBASSADOR TIERS</div>
          {AMBASSADOR_TIERS.map((tier)=>{
            const isActive=tier.name===currentTier.name;
            const isAchieved=referralCount>=tier.min;
            return (
              <div key={tier.name} style={{background:isActive?"#FFFDF6":"#FFFFFF",border:`1.5px solid ${isActive?"#FAB008":"#E4E8E3"}`,borderRadius:16,padding:"13px 16px",marginBottom:8,opacity:!isAchieved&&!isActive?0.55:1}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                  <div style={{display:"flex",alignItems:"center",gap:12}}>
                    <div style={{width:34,height:34,borderRadius:10,background:"#E8F3EC",display:"flex",alignItems:"center",justifyContent:"center"}}>
                      <Award size={18} color="#16684A"/>
                    </div>
                    <div>
                      <div style={{fontSize:14,fontWeight:800,color:"#0B4644"}}>{tier.name}{isActive?" · Current":""}</div>
                      <div style={{fontSize:12,color:"#56645E",marginTop:2}}>{tier.min}{tier.max<999?`–${tier.max}`:"+"} referrals · {tier.reward}</div>
                    </div>
                  </div>
                  {isAchieved&&<CheckCircle size={17} color="#16684A"/>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ─── WHY PREMIUM SCREEN ───────────────────────────────────────────────────────
function WhyPremiumScreen({user,onBack,onUpgrade}) {
  const daysLeft=getDaysUntilExam(user?.examTrack||"JUPEB");
  return (
    <div style={{minHeight:"100dvh",background:"#FFFCF3",color:"#0B4644",paddingBottom:72,fontFamily:"'Onest',sans-serif"}}>

      {/* Header */}
      <div style={{background:"#FFFFFF",padding:"18px 20px 14px",borderBottom:"1px solid #E4E8E3"}}>
        <div style={{maxWidth:540,margin:"0 auto",display:"flex",alignItems:"center",gap:10}}>
          <button className="btn-press" onClick={onBack} style={{background:"none",border:"none",color:"#0B4644",cursor:"pointer",display:"inline-flex",alignItems:"center",gap:5,fontFamily:"'Onest',sans-serif",fontSize:14,fontWeight:700,padding:0}}>
            <ChevronLeft size={18} strokeWidth={2.5}/> <span>Back</span>
          </button>
        </div>
      </div>

      <div style={{maxWidth:540,margin:"0 auto",padding:"24px 20px"}}>
        {/* Hero */}
        <div style={{textAlign:"center",marginBottom:24}}>
          <div style={{fontSize:12,fontWeight:800,color:"#16684A",letterSpacing:"0.08em",marginBottom:12}}>{daysLeft} DAYS TO EXAM</div>
          <div style={{fontSize:32,fontWeight:800,color:"#0B4644",lineHeight:1.08,letterSpacing:"-0.025em",marginBottom:8}}>
            Watch your projected score grow<span className="cq-gold-dot">.</span>
          </div>
          <div style={{fontSize:14,color:"#56645E",lineHeight:1.5}}>
            Unlock unlimited study lessons, tests, and written theory to keep building your JAMB (/400) or JUPEB (/16) score · ₦790/mo Single or ₦890/mo Dual.
          </div>
        </div>

        {/* Cards */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginBottom:22}}>

          {/* Free */}
          <div style={{background:"#FFFFFF",border:"1.5px solid #E4E8E3",borderRadius:20,padding:"18px 15px"}}>
            <div style={{fontSize:11,fontWeight:800,color:"#56645E",letterSpacing:"0.07em",marginBottom:4}}>FREE PLAN</div>
            <div style={{fontSize:22,fontWeight:800,color:"#0B4644",marginBottom:12}}>₦0</div>
            <div style={{display:"flex",flexDirection:"column",gap:9}}>
              {[
                "Live readiness & score projection",
                "Past objective questions & mocks",
                "3 free Q explanations daily",
                "Unlimited drills locked",
                "Full Theory marking locked",
              ].map((t,i)=>(
                <div key={i} style={{display:"flex",alignItems:"flex-start",gap:7}}>
                  <span style={{color:i<3?"#16684A":"#C93B2B",fontSize:13,fontWeight:800,flexShrink:0}}>{i<3?"✓":"✕"}</span>
                  <span style={{fontSize:12.5,color:i<3?"#0B4644":"#56645E",lineHeight:1.4,fontWeight:i<3?600:500}}>{t}</span>
                </div>
              ))}
            </div>
          </div>

          {/* CrediQ Pass */}
          <div style={{background:"#FFFDF6",border:"2px solid #FAB008",borderRadius:20,padding:"18px 15px",position:"relative"}}>
            <div style={{position:"absolute",top:-10,right:12,background:"#FAB008",border:"1px solid #0B4644",borderRadius:999,padding:"2px 10px",fontSize:10,color:"#0B4644",fontWeight:800}}>PASS</div>
            <div style={{fontSize:11,fontWeight:800,color:"#D99B00",letterSpacing:"0.07em",marginBottom:4}}>CREDIQ PASS</div>
            <div style={{fontSize:22,fontWeight:800,color:"#0B4644",marginBottom:12}}>₦790<span style={{fontSize:12,fontWeight:600,color:"#56645E"}}>/mo</span></div>
            <div style={{display:"flex",flexDirection:"column",gap:9}}>
              {[
                "Everything in Free",
                "Unlimited Q Study & Explain Simply",
                "Unlimited targeted weak-topic drills",
                "Full JUPEB Theory & instant marking",
                "₦900/mo Combo covers JAMB + JUPEB",
              ].map((t,i)=>(
                <div key={i} style={{display:"flex",alignItems:"flex-start",gap:7}}>
                  <span style={{color:"#16684A",fontSize:13,fontWeight:800,flexShrink:0}}>✓</span>
                  <span style={{fontSize:12.5,color:"#0B4644",lineHeight:1.4,fontWeight:600}}>{t}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* CTA */}
        <button onClick={onUpgrade} className="btn-press" style={{width:"100%",height:54,borderRadius:16,border:"2px solid #0B4644",background:"#FAB008",color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:16,fontWeight:800,cursor:"pointer",boxShadow:"0 8px 22px rgba(250,176,8,0.25)"}}>
          Choose Your CrediQ Pass →
        </button>
        <div style={{textAlign:"center",marginTop:12,fontSize:12,color:"#56645E",lineHeight:1.6}}>
          30-day student pass via Paystack · Card, Bank Transfer or USSD · No forced auto-debit
        </div>
      </div>
    </div>
  );
}

// ─── AMBASSADOR APPLICATION SCREEN ────────────────────────────────────────────
function AmbassadorApplicationScreen({user,onBack,showToast}){
  const[center,setCenter]=useState("");
  const[reach,setReach]=useState("");
  const[why,setWhy]=useState("");
  const[isJupebStudent,setIsJupebStudent]=useState(false);
  const[loading,setLoading]=useState(false);
  const[submitted,setSubmitted]=useState(false);
  const canSubmit=center.trim()&&reach&&why.trim().length>=20&&isJupebStudent;
  const doSubmit=async()=>{
    if(!canSubmit)return;
    setLoading(true);
    try{
      await setDoc(doc(db,"ambassadorApplications",user.uid),{
        name:user.name||"",email:user.email||"",school:user.targetUniversity||"",
        jupebCenter:center.trim(),estimatedReach:reach,whyMe:why.trim(),uid:user.uid,
        isJupebStudent:true,status:"pending",appliedAt:serverTimestamp(),
      });
      setSubmitted(true);
    }catch(e){showToast&&showToast("Couldn't submit — check connection.","error");}
    finally{setLoading(false);}
  };
  if(submitted)return(
    <div style={{minHeight:"100dvh",background:"#FFFCF3",fontFamily:"'Onest',sans-serif",
      display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:"32px 24px",textAlign:"center"}}>
      <div style={{width:56,height:56,borderRadius:"50%",background:"#E8F3EC",border:"1.5px solid #16684A",display:"flex",alignItems:"center",justifyContent:"center",marginBottom:16}}>
        <CheckCircle size={28} color="#16684A"/>
      </div>
      <div style={{fontSize:26,fontWeight:800,color:"#0B4644",marginBottom:8}}>Application sent<span className="cq-gold-dot">.</span></div>
      <div style={{fontSize:14,color:"#56645E",lineHeight:1.6,marginBottom:28,maxWidth:340}}>
        We will review your application within 24 hours and activate your ambassador referral link once approved.
      </div>
      <button onClick={onBack} className="btn-press" style={{height:48,padding:"0 24px",border:"none",borderRadius:14,
        background:"#0B4644",color:"#FFFFFF",fontFamily:"'Onest',sans-serif",fontSize:14,fontWeight:800,cursor:"pointer"}}>
        ← Back to Profile
      </button>
    </div>
  );
  return(
    <div className="screen-enter" style={{minHeight:"100dvh",background:"#FFFCF3",color:"#0B4644",paddingBottom:72,fontFamily:"'Onest',sans-serif"}}>
      <div style={{background:"#FFFFFF",padding:"18px 20px 16px",borderBottom:"1px solid #E4E8E3"}}>
        <div style={{maxWidth:540,margin:"0 auto"}}>
          <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:10}}>
            <button className="btn-press" onClick={onBack} style={{background:"none",border:"none",color:"#0B4644",cursor:"pointer",fontFamily:"'Onest',sans-serif",fontSize:14,fontWeight:700,padding:0,display:"inline-flex",alignItems:"center",gap:5}}>
              <ChevronLeft size={18} strokeWidth={2.5}/> <span>Back</span>
            </button>
          </div>
          <div style={{fontSize:28,fontWeight:800,color:"#0B4644",letterSpacing:"-0.025em",lineHeight:1.1}}>Campus Ambassador<span className="cq-gold-dot">.</span></div>
          <div style={{fontSize:14,color:"#56645E",marginTop:4}}>Represent CrediQ at your tutorial centre or university</div>
        </div>
      </div>
      <div style={{padding:"20px",maxWidth:540,margin:"0 auto",width:"100%"}}>

        <div style={{background:"#FFFDF6",border:"1.5px solid #F2D794",borderRadius:18,padding:"14px 16px",marginBottom:18}}>
          <div style={{fontSize:11.5,fontWeight:800,color:"#0B4644",letterSpacing:"0.06em",marginBottom:4}}>HOW IT WORKS</div>
          <div style={{fontSize:13.5,color:"#56645E",lineHeight:1.55}}>Apply → get your unique referral link → earn rewards for every classmate who joins and activates a CrediQ Pass.</div>
        </div>

        <div onClick={()=>setIsJupebStudent(!isJupebStudent)}
          style={{display:"flex",alignItems:"flex-start",gap:12,padding:"14px 16px",
            background:isJupebStudent?"#F6FBF7":"#FFFFFF",
            border:`1.5px solid ${isJupebStudent?"#16684A":"#E4E8E3"}`,
            borderRadius:16,marginBottom:16,cursor:"pointer"}}>
          <div style={{width:22,height:22,borderRadius:6,border:`2px solid ${isJupebStudent?"#16684A":"#B8C4BE"}`,
            background:isJupebStudent?"#16684A":"#FFFFFF",flexShrink:0,marginTop:1,
            display:"flex",alignItems:"center",justifyContent:"center"}}>
            {isJupebStudent&&<span style={{color:"#FFFFFF",fontSize:13,fontWeight:800}}>✓</span>}
          </div>
          <div style={{fontSize:13.5,color:"#0B4644",lineHeight:1.5,fontWeight:600}}>
            I confirm I am currently an active <span style={{color:"#16684A",fontWeight:800}}>2026 JAMB or JUPEB candidate</span>.
          </div>
        </div>

        <div style={{marginBottom:16}}>
          <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.06em",marginBottom:6}}>TARGET UNIVERSITY</div>
          <div style={{padding:"13px 15px",background:"#FFFFFF",border:"1.5px solid #E4E8E3",borderRadius:14,fontSize:14,fontWeight:700,color:"#0B4644"}}>{user.targetUniversity||"Not set — update your profile first"}</div>
        </div>

        <div style={{marginBottom:16}}>
          <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.06em",marginBottom:6}}>STUDY CENTRE / TUTORIAL INSTITUTION *</div>
          <input value={center} onChange={e=>setCenter(e.target.value)}
            placeholder="e.g. UNILAG Foundation Centre"
            style={{width:"100%",padding:"13px 15px",background:"#FFFFFF",
              border:`1.5px solid ${center.trim()?"#16684A":"#E4E8E3"}`,borderRadius:14,
              color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:14,outline:"none",boxSizing:"border-box"}}/>
        </div>

        <div style={{marginBottom:16}}>
          <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.06em",marginBottom:8}}>ESTIMATED STUDENT REACH *</div>
          <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
            {["Less than 20","20 – 50","50 – 100","100+"].map(r=>(
              <button key={r} onClick={()=>setReach(r)}
                style={{padding:"9px 16px",border:`1.5px solid ${reach===r?"#0B4644":"#E4E8E3"}`,borderRadius:999,
                  background:reach===r?"#0B4644":"#FFFFFF",color:reach===r?"#FFFFFF":"#0B4644",
                  fontFamily:"'Onest',sans-serif",fontSize:13,fontWeight:700,cursor:"pointer"}}>
                {r}
              </button>
            ))}
          </div>
        </div>

        <div style={{marginBottom:22}}>
          <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.06em",marginBottom:4}}>WHY SHOULD WE PICK YOU? *</div>
          <div style={{fontSize:12,color:"#56645E",marginBottom:8}}>Min. 20 chars · {200-why.length} remaining</div>
          <textarea value={why} onChange={e=>setWhy(e.target.value.slice(0,200))} rows={4}
            placeholder="Your role in your study group or tutorial centre..."
            style={{width:"100%",padding:"13px 15px",background:"#FFFFFF",
              border:`1.5px solid ${why.trim().length>=20?"#16684A":"#E4E8E3"}`,borderRadius:14,
              color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:14,outline:"none",
              resize:"vertical",lineHeight:1.55,boxSizing:"border-box"}}/>
        </div>

        <BtnPrimary onClick={doSubmit} disabled={!canSubmit} loading={loading}>
          Submit Application →
        </BtnPrimary>
      </div>
    </div>
  );
}

// ─── PROFILE SCREEN ───────────────────────────────────────────────────────────
// ─── FOUNDER DASHBOARD ────────────────────────────────────────────────────────
// Module-level cache — reopening dashboard costs 0 reads within 5 min
let _founderCache=null;
let _founderCacheTime=0;
const FOUNDER_CACHE_TTL=5*60*1000;
function FounderDashboardScreen({onBack,T,showToast}){
  const[tab,setTab]=useState("analytics"); // analytics | users | churn | email
  const[stats,setStats]=useState(null);
  const[allUsers,setAllUsers]=useState([]);
  const[loading,setLoading]=useState(true);
  const[refreshing,setRefreshing]=useState(false);
  const[error,setError]=useState("");
  // User table
  const[search,setSearch]=useState("");
  const[filter,setFilter]=useState("all");
  const[sortBy,setSortBy]=useState("joined"); // joined|sessions_high|sessions_low|last_active
  const[selectedUser,setSelectedUser]=useState(null);
  const[grantingPremium,setGrantingPremium]=useState(false);
  // Ambassador
  const[newName,setNewName]=useState("");
  const[newCode,setNewCode]=useState("");
  const[creating,setCreating]=useState(false);
  const[allAmbassadors,setAllAmbassadors]=useState([]);
  const[ambSearch,setAmbSearch]=useState("");
  const[makingAmbassador,setMakingAmbassador]=useState(false);
  // Ambassador applications
  const[applications,setApplications]=useState([]);
  // Email
  const[emailFilter,setEmailFilter]=useState("all");
  const[emailSubject,setEmailSubject]=useState("");
  const[emailBody,setEmailBody]=useState("");
  const[sending,setSending]=useState(false);
  const[emailCount,setEmailCount]=useState(0);
  // Answer-key audit
  const[auditing,setAuditing]=useState(false);
  const[auditResults,setAuditResults]=useState(null); // null=not run, [] = clean, [...] = mismatches
  const[auditError,setAuditError]=useState("");
  const[semanticResults,setSemanticResults]=useState(null); // null=not run, [] = none flagged, [...] = possible mismatches
  const[semanticSkipped,setSemanticSkipped]=useState(0); // count of questions skipped as numeric/code-heavy (unreliable for word-overlap)
  const[numericResults,setNumericResults]=useState(null); // null=not run, [...] = confident mismatches found via digit/code matching
  const[theoryAuditResults,setTheoryAuditResults]=useState(null); // null=not run, [...] = theory content problems (empty question, no gradable answer, data-dump-without-instruction)
  const isDesktop=useIsDesktop(900);

  const load=useCallback(async(isRefresh)=>{
    // Use cache if fresh and not a manual refresh
    if(!isRefresh && _founderCache && (Date.now()-_founderCacheTime)<FOUNDER_CACHE_TTL){
      setAllUsers(_founderCache.allUsers);
      setStats(_founderCache.stats);
      setAllAmbassadors(_founderCache.allAmbassadors);
      setApplications(_founderCache.applications);
      setLoading(false);return;
    }
    isRefresh?setRefreshing(true):setLoading(true);
    try{
      // No cap — the 500-doc limit here used to silently undercount once
      // the collection grew past it, and with no orderBy, WHICH 500 docs
      // came back wasn't even stable between reloads (arbitrary Firestore
      // default order), making stats look like they were "miscounting"
      // randomly. The 5-min module-level cache above absorbs the cost of
      // repeat dashboard opens, so reading the full collection here is fine.
      const usersSnap=await getDocs(collection(db,"users"));
      const users=usersSnap.docs.map(d=>({id:d.id,...d.data()}));
      setAllUsers(users);
      // Test accounts are excluded from every business metric below — they're
      // still visible/manageable in the Users tab via the "Test" filter.
      const realUsers=users.filter(u=>!u.isTestAccount);
      const total=realUsers.length;
      const premium=realUsers.filter(u=>u.isPremium).length;
      const conversion=total>0?((premium/total)*100).toFixed(1):0;
      const today=new Date().toDateString();
      const activeToday=realUsers.filter(u=>u.lastActiveDate===today).length;
      const sessionsCompleted=realUsers.reduce((acc,u)=>acc+(u.totalSessionsCompleted||0),0);
      const schoolMap={};realUsers.forEach(u=>{if(u.targetUniversity){schoolMap[u.targetUniversity]=(schoolMap[u.targetUniversity]||0)+1;}});
      const topSchools=Object.entries(schoolMap).sort((a,b)=>b[1]-a[1]).slice(0,5);
      const heardMap={};realUsers.forEach(u=>{if(u.referralSource){heardMap[u.referralSource]=(heardMap[u.referralSource]||0)+1;}});
      const topHeard=Object.entries(heardMap).sort((a,b)=>b[1]-a[1]);
      const topicMap={};
      const sessSnap=await getDocs(query(collection(db,"sessions"),limit(1000)));
      sessSnap.docs.forEach(d=>{(d.data().wrongTopics||[]).forEach(t=>{topicMap[t]=(topicMap[t]||0)+1;});});
      const topWeakTopics=Object.entries(topicMap).sort((a,b)=>b[1]-a[1]).slice(0,5);
      const ambassSnap=await getDocs(collection(db,"ambassadors"));
      const ambassadors=ambassSnap.docs.map(d=>({id:d.id,...d.data()}));
      const totalAmbassadors=ambassadors.length;
      const totalReferred=ambassadors.reduce((a,b)=>a+(b.totalReferrals||0),0);
      const totalPremiumReferrals=ambassadors.reduce((a,b)=>a+(b.premiumReferrals||0),0);
      const totalPayouts=ambassadors.reduce((a,b)=>a+(b.earnings||0),0);
      const sortedAmbassadors=[...ambassadors].sort((a,b)=>(b.premiumReferrals||0)-(a.premiumReferrals||0));
      const topAmbassadors=sortedAmbassadors.slice(0,10)
        .map(a=>({code:a.code||a.id,name:a.name||"",referred:a.totalReferrals||0,premium:a.premiumReferrals||0,earned:a.earnings||0,clicks:a.clicks||0}));
      setAllAmbassadors(sortedAmbassadors.map(a=>({code:a.code||a.id,name:a.name||"",referred:a.totalReferrals||0,premium:a.premiumReferrals||0,earned:a.earnings||0,clicks:a.clicks||0,email:a.email||"",uid:a.uid||""})));
      // Revenue — daily conversions last 30 days (real users only)
      const revenueByDay={};
      realUsers.filter(u=>u.paidAt).forEach(u=>{
        const day=new Date(u.paidAt).toLocaleDateString("en-GB",{day:"2-digit",month:"short"});
        revenueByDay[day]=(revenueByDay[day]||0)+2500;
      });
      // ── FUNNEL ANALYTICS ──
      const signedUp=realUsers.length;
      const completedOnboarding=realUsers.filter(u=>u.onboarded).length;
      const didFirstSession=realUsers.filter(u=>(u.totalSessionsCompleted||0)>=1).length;
      const regularUsers=realUsers.filter(u=>(u.totalSessionsCompleted||0)>=3).length;
      const premiumCount=realUsers.filter(u=>u.isPremium).length;
      const droppedAtEmail=realUsers.filter(u=>!u.onboarded&&!u.targetUniversity).length;
      const droppedAtOnboarding=realUsers.filter(u=>!u.onboarded&&u.targetUniversity).length;
      const onboardedNoSession=realUsers.filter(u=>u.onboarded&&!(u.totalSessionsCompleted||0)).length;
      const funnel={signedUp,completedOnboarding,didFirstSession,regularUsers,premiumCount,droppedAtEmail,droppedAtOnboarding,onboardedNoSession};

      const testAccountCount=users.length-total;
      setStats({total,premium,conversion,activeToday,sessionsCompleted,topSchools,topWeakTopics,topHeard,totalAmbassadors,totalReferred,totalPremiumReferrals,totalPayouts,topAmbassadors,revenueByDay,totalRevenue:premium*2500,testAccountCount,funnel});
      // Load ambassador applications
      try{
        const appSnap=await getDocs(collection(db,"ambassadorApplications"));
        const apps=appSnap.docs.map(d=>({uid:d.id,...d.data()}));
        setApplications(apps.sort((a,b)=>(b.appliedAt?.seconds||0)-(a.appliedAt?.seconds||0)));
      }catch{}
      // Cache the data
      _founderCache={allUsers:users,stats:{total,premium,conversion,activeToday,sessionsCompleted,topSchools,topWeakTopics,topHeard,totalAmbassadors,totalReferred,totalPremiumReferrals,totalPayouts,topAmbassadors,revenueByDay,totalRevenue:premium*2500,testAccountCount,funnel},allAmbassadors:sortedAmbassadors.map(a=>({code:a.code||a.id,name:a.name||"",referred:a.totalReferrals||0,premium:a.premiumReferrals||0,earned:a.earnings||0,clicks:a.clicks||0,email:a.email||"",uid:a.uid||""})),applications:[]};
      _founderCacheTime=Date.now();
      setError("");
    }catch(e){setError(e?.message||"Check Firestore rules — founder email needs read access.");}
    finally{setLoading(false);setRefreshing(false);}
  },[]);

  useEffect(()=>{load(false);},[load]);

  // ── EXPORT FLAGGED QUESTIONS — CSV ready for review + bulk-fix script ─────────
  const exportAuditCSV=()=>{
    const rows=[];
    (auditResults||[]).forEach(r=>rows.push({
      type:"structural",collection:r.collection,docId:r.id,subject:r.subject,topic:r.topic,
      question:r.question,currentCorrect:r.correctAnswer,currentCorrectText:"",
      suggestedCorrect:"",suggestedCorrectText:"",confidenceOrMethod:"missing/invalid key",
      evidence:`option keys: ${r.optionKeys}`,approved:"",
    }));
    (semanticResults||[]).forEach(r=>rows.push({
      type:"semantic",collection:r.collection,docId:r.id,subject:r.subject,topic:r.topic,
      question:r.question,currentCorrect:r.currentCorrect,currentCorrectText:r.currentCorrectText,
      suggestedCorrect:r.suggestedCorrect,suggestedCorrectText:r.suggestedCorrectText,
      confidenceOrMethod:`${r.confidence}%`,evidence:r.explanation,approved:"",
    }));
    (numericResults||[]).forEach(r=>rows.push({
      type:"numeric",collection:r.collection,docId:r.id,subject:r.subject,topic:r.topic,
      question:r.question,currentCorrect:r.currentCorrect,currentCorrectText:r.currentCorrectText,
      suggestedCorrect:r.suggestedCorrect,suggestedCorrectText:r.suggestedCorrectText,
      confidenceOrMethod:r.method,evidence:r.evidence,approved:"",
    }));
    (theoryAuditResults||[]).forEach(r=>rows.push({
      type:"theory-content",collection:"theoryQuestions",docId:r.id,subject:r.subject,topic:r.topic,
      question:r.question,currentCorrect:"",currentCorrectText:"",
      suggestedCorrect:"",suggestedCorrectText:"",
      confidenceOrMethod:`${r.year||""}${r.paperNumber?" · Paper "+r.paperNumber:""}`,evidence:r.issues,approved:"",
    }));
    if(!rows.length){show("Run the audit first — nothing to export yet.","error");return;}
    const headers=["type","collection","docId","subject","topic","question","currentCorrect","currentCorrectText","suggestedCorrect","suggestedCorrectText","confidenceOrMethod","evidence","approved"];
    const csv=[headers.join(",")].concat(
      rows.map(r=>headers.map(h=>`"${String(r[h]??"").replace(/"/g,'""')}"`).join(","))
    ).join("\n");
    const blob=new Blob([csv],{type:"text/csv;charset=utf-8;"});
    const url=URL.createObjectURL(blob);
    const a=document.createElement("a");
    a.href=url;a.download=`crediq-audit-flagged-${new Date().toISOString().slice(0,10)}.csv`;
    document.body.appendChild(a);a.click();document.body.removeChild(a);
    URL.revokeObjectURL(url);
    show(`Exported ${rows.length} flagged questions. Fill "approved" with yes for each row you've checked, then run the fix script.`,"success");
  };

  const runAnswerAudit=useCallback(async()=>{
    setAuditing(true);setAuditError("");
    try{
      const flagged=[];
      const semanticFlags=[];
      const numericFlags=[];
      const theoryFlags=[];
      let skippedNumeric=0;
      for(const colName of["questions","theoryQuestions"]){
        let snap;
        try{ snap=await getDocs(collection(db,colName)); }catch{ continue; } // collection may not exist
        snap.docs.forEach(d=>{
          const q=d.data();
          if(!q.options||typeof q.options!=="object"){
            // No MCQ options — this is a theory question. Run the separate
            // content-quality check instead of just skipping it silently.
            if(colName==="theoryQuestions"){
              const issues=checkTheoryContentIssues(q);
              if(issues.length){
                theoryFlags.push({
                  id:d.id,subject:q.subject||"",topic:q.topic||"",year:q.year||"",paperNumber:q.paperNumber||"",
                  question:(q.question||"").slice(0,120),
                  issues:issues.join(" · "),
                });
              }
            }
            return;
          }
          const keys=Object.keys(q.options).map(k=>normAnswerKey(k));
          const ca=normAnswerKey(q.correctAnswer);

          // Structural check — does correctAnswer even point to a real option?
          if(!ca||!keys.includes(ca)){
            flagged.push({
              id:d.id,collection:colName,subject:q.subject||"",topic:q.topic||"",
              correctAnswer:q.correctAnswer===undefined?"(missing)":String(q.correctAnswer),
              optionKeys:Object.keys(q.options).join(", "),
              question:(q.question||"").slice(0,80),
            });
            return; // no point running the semantic check on a structurally broken one
          }

          // Semantic check — does correctAnswer point to the RIGHT option?
          // Cross-references explanation text against every option's text using
          // COVERAGE (% of the option's own words found in the explanation) —
          // not a raw count, because many options are a single word ("Sandal",
          // "Staff") and would never reach a 2+ raw-count threshold even on a
          // perfect match. Stemming handles singular/plural mismatches like
          // explanation "sandals" vs option "Sandal".
          const optionTexts=Object.values(q.options);
          const numericLikeCount=optionTexts.filter(v=>looksNumericOrCode(v)).length;
          if(numericLikeCount>=optionTexts.length*0.5){
            // Numeric/code-heavy — word-overlap can't judge this, try the
            // targeted numeric checker instead (digit comparison / substring
            // code matching). Only falls through to "needs manual review"
            // when even that can't resolve it cleanly.
            const result=checkNumericMismatch(q,ca);
            if(result){
              numericFlags.push({
                id:d.id,collection:colName,subject:q.subject||"",topic:q.topic||"",
                question:(q.question||"").slice(0,100),
                currentCorrect:q.correctAnswer,
                currentCorrectText:q.options[Object.keys(q.options).find(k=>normAnswerKey(k)===ca)]||"",
                suggestedCorrect:result.suggestedKey,
                suggestedCorrectText:q.options[result.suggestedKey],
                method:result.method,
                evidence:result.evidence,
              });
            }else{
              skippedNumeric++; // ambiguous even to the numeric checker — genuinely needs a human
            }
          }else if(q.explanation&&q.explanation.trim().length>15){
            const expTokens=new Set(tokenize(q.explanation));
            if(expTokens.size>=2){
              const scores=Object.entries(q.options).map(([k,v])=>({key:k,coverage:optionCoverage(expTokens,v)}));
              const best=scores.reduce((a,b)=>b.coverage>a.coverage?b:a,scores[0]);
              const currentEntry=scores.find(s=>normAnswerKey(s.key)===ca);
              const currentCoverage=currentEntry?currentEntry.coverage:0;
              // Flag when the best-matching option covers at least half its
              // own words in the explanation, AND clearly beats whichever
              // option is currently marked correct.
              if(best.coverage>=0.5&&best.coverage>currentCoverage+0.15&&normAnswerKey(best.key)!==ca){
                semanticFlags.push({
                  id:d.id,collection:colName,subject:q.subject||"",topic:q.topic||"",
                  question:(q.question||"").slice(0,100),
                  currentCorrect:q.correctAnswer,
                  currentCorrectText:currentEntry?q.options[currentEntry.key]:"",
                  suggestedCorrect:best.key,
                  suggestedCorrectText:q.options[best.key],
                  explanation:(q.explanation||"").slice(0,160),
                  confidence:Math.round((best.coverage-currentCoverage)*100),
                });
              }
            }
          }
        });
      }
      semanticFlags.sort((a,b)=>b.confidence-a.confidence);
      setAuditResults(flagged);
      setSemanticResults(semanticFlags);
      setNumericResults(numericFlags);
      setTheoryAuditResults(theoryFlags);
      setSemanticSkipped(skippedNumeric);
    }catch(e){setAuditError(e?.message||"Audit failed — check Firestore rules/connection.");}
    finally{setAuditing(false);}
  },[]);


  // Filtered users
  const today3=new Date();today3.setDate(today3.getDate()-3);
  const filteredUsers=useMemo(()=>{
    let list=allUsers;
    if(filter==="test"){
      list=list.filter(u=>u.isTestAccount);
    }else{
      // Every other view is the "real users" view — test accounts stay
      // reachable only via the dedicated Test filter, so they never
      // quietly skew what the founder is looking at.
      list=list.filter(u=>!u.isTestAccount);
      if(filter==="premium")list=list.filter(u=>u.isPremium);
      else if(filter==="free")list=list.filter(u=>!u.isPremium);
      else if(filter==="never")list=list.filter(u=>!u.totalSessionsCompleted||u.totalSessionsCompleted===0);
      else if(filter==="inactive")list=list.filter(u=>{
        if(!u.lastActiveDate)return true;
        return new Date(u.lastActiveDate)<today3;
      });
      else if(filter==="referred")list=list.filter(u=>!!u.referredBy);
      else if(filter==="no_uni")list=list.filter(u=>!u.targetUniversity);
      else if(filter==="today"){
        const todayStr=new Date().toDateString();
        list=list.filter(u=>u.createdAt?.toDate?.()?.toDateString()===todayStr);
      }
      else if(filter==="week"){
        const weekAgo=Date.now()-7*24*60*60*1000;
        list=list.filter(u=>{const t=u.createdAt?.toDate?.()?.getTime();return t&&t>=weekAgo;});
      }
    }
    if(search.trim()){
      const q=search.toLowerCase();
      list=list.filter(u=>(u.name||"").toLowerCase().includes(q)||(u.email||"").toLowerCase().includes(q)||(u.targetUniversity||"").toLowerCase().includes(q));
    }
    const sorted=[...list];
    if(sortBy==="sessions_high")sorted.sort((a,b)=>(b.totalSessionsCompleted||0)-(a.totalSessionsCompleted||0));
    else if(sortBy==="sessions_low")sorted.sort((a,b)=>(a.totalSessionsCompleted||0)-(b.totalSessionsCompleted||0));
    else if(sortBy==="last_active")sorted.sort((a,b)=>{const da=a.lastActiveDate?new Date(a.lastActiveDate):new Date(0);const db2=b.lastActiveDate?new Date(b.lastActiveDate):new Date(0);return db2-da;});
    else sorted.sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
    return sorted;
  },[allUsers,filter,search,sortBy]);

  // Email recipient count
  useEffect(()=>{
    const real=allUsers.filter(u=>!u.isTestAccount);
    if(emailFilter==="all")setEmailCount(real.filter(u=>u.email).length);
    else if(emailFilter==="premium")setEmailCount(real.filter(u=>u.isPremium&&u.email).length);
    else if(emailFilter==="free")setEmailCount(real.filter(u=>!u.isPremium&&u.email).length);
    else if(emailFilter==="inactive")setEmailCount(real.filter(u=>u.email&&(!u.totalSessionsCompleted||u.totalSessionsCompleted===0)).length);
  },[emailFilter,allUsers]);

  const grantPremium=async(targetUser,revoke)=>{
    setGrantingPremium(true);
    try{
      const updates=revoke?{isPremium:false,premiumExpiry:null}:{isPremium:true,premiumExpiry:null,referralUnlock:"founder_grant"};
      await updateDoc(doc(db,"users",targetUser.id),updates);
      setAllUsers(prev=>prev.map(u=>u.id===targetUser.id?{...u,...updates}:u));
      setSelectedUser(u=>({...u,...updates}));
      showToast?.(revoke?"Premium revoked":"Premium granted ✓","success");
    }catch(e){showToast?.("Failed — check Firestore rules","error");}
    setGrantingPremium(false);
  };

  const resetProfileEdits=async(targetUser)=>{
    try{
      await updateDoc(doc(db,"users",targetUser.id),{profileEdits:0});
      setAllUsers(prev=>prev.map(u=>u.id===targetUser.id?{...u,profileEdits:0}:u));
      setSelectedUser(u=>({...u,profileEdits:0}));
      showToast?.("Profile edits reset — next edit is free","success");
    }catch{showToast?.("Failed","error");}
  };

  const toggleTestAccount=async(targetUser)=>{
    const next=!targetUser.isTestAccount;
    try{
      await updateDoc(doc(db,"users",targetUser.id),{isTestAccount:next});
      setAllUsers(prev=>prev.map(u=>u.id===targetUser.id?{...u,isTestAccount:next}:u));
      setSelectedUser(u=>({...u,isTestAccount:next}));
      showToast?.(next?"Marked as test account — excluded from stats":"Unmarked — now counted as a real user","success");
      load(true); // stats need to recompute with/without this account
    }catch{showToast?.("Failed — check Firestore rules","error");}
  };

  const approveApplication=async(app)=>{
    try{
      const code=makeRef(app.uid);
      await setDoc(doc(db,"ambassadors",code),{
        code,name:app.name||"",email:app.email||"",school:app.school||"",
        department:app.department||"",uid:app.uid,
        totalReferrals:0,earnings:0,premiumReferrals:0,createdAt:serverTimestamp()
      });
      await updateDoc(doc(db,"users",app.uid),{isAmbassador:true,referralCode:code});
      await updateDoc(doc(db,"ambassadorApplications",app.uid),{status:"approved",reviewedAt:serverTimestamp()});
      setApplications(prev=>prev.map(a=>a.uid===app.uid?{...a,status:"approved"}:a));
      showToast?.("Ambassador approved ✓","success");
    }catch{showToast?.("Failed — check Firestore rules","error");}
  };

  const rejectApplication=async(app)=>{
    try{
      await updateDoc(doc(db,"ambassadorApplications",app.uid),{status:"rejected",reviewedAt:serverTimestamp()});
      setApplications(prev=>prev.map(a=>a.uid===app.uid?{...a,status:"rejected"}:a));
      showToast?.("Application rejected","success");
    }catch{showToast?.("Failed","error");}
  };

  const sendEmail=async()=>{
    if(!emailSubject.trim()||!emailBody.trim()){showToast?.("Fill in subject and body","error");return;}
    const apiKey=import.meta.env.VITE_BREVO_API_KEY;
    if(!apiKey){showToast?.("Add VITE_BREVO_API_KEY to Vercel environment variables","error");return;}
    setSending(true);
    try{
      let recipients=allUsers.filter(u=>u.email&&!u.isTestAccount);
      if(emailFilter==="premium")recipients=recipients.filter(u=>u.isPremium);
      else if(emailFilter==="free")recipients=recipients.filter(u=>!u.isPremium);
      else if(emailFilter==="inactive")recipients=recipients.filter(u=>!u.totalSessionsCompleted||u.totalSessionsCompleted===0);
      // Send via Brevo batch (max 50 per call to avoid rate limits)
      const chunks=[];
      for(let i=0;i<recipients.length;i+=50)chunks.push(recipients.slice(i,i+50));
      let sent=0;
      for(const chunk of chunks){
        const res=await fetch("https://api.brevo.com/v3/smtp/email",{
          method:"POST",
          headers:{"Content-Type":"application/json","api-key":apiKey},
          body:JSON.stringify({
            sender:{name:"CrediQ",email:"noreply@credi-q.vercel.app"},
            to:chunk.map(u=>({email:u.email,name:u.name||"Student"})),
            subject:emailSubject,
            htmlContent:`<div style="font-family:system-ui;max-width:600px;margin:0 auto;padding:24px;background:#0a1410;color:#F7F3EC;border-radius:12px">
              <img src="https://crediq.com.ng/icon-192.png" width="48" style="border-radius:10px;margin-bottom:16px"/><br/>
              ${emailBody.replace(/\n/g,"<br/>")}
              <br/><br/><hr style="border-color:rgba(184,151,62,0.2)"/>
              <p style="font-size:12px;color:#9AA89A">CrediQ · JUPEB Preparation · <a href="https://crediq.com.ng" style="color:#B8973E">credi-q.vercel.app</a></p>
            </div>`
          })
        });
        if(!res.ok){const e=await res.text();throw new Error(e);}
        sent+=chunk.length;
      }
      showToast?.(`Sent to ${sent} students ✓`,"success");
      setEmailSubject("");setEmailBody("");
    }catch(e){showToast?.(`Failed: ${e.message}`,"error");}
    setSending(false);
  };

  const makeAmbassador=async(targetUser)=>{
    const code=(targetUser.referralCode||makeRef(targetUser.id)).toUpperCase();
    setMakingAmbassador(true);
    try{
      await setDoc(doc(db,"ambassadors",code),{
        code,name:targetUser.name||code,email:targetUser.email||"",
        uid:targetUser.id,totalReferrals:targetUser.referralCount||0,
        premiumReferrals:0,earnings:0,clicks:0,
        createdAt:serverTimestamp(),source:"founder_promote"
      },{merge:true});
      await updateDoc(doc(db,"users",targetUser.id),{isAmbassador:true});
      setAllUsers(prev=>prev.map(u=>u.id===targetUser.id?{...u,isAmbassador:true}:u));
      setSelectedUser(u=>({...u,isAmbassador:true}));
      const link=`https://crediq.com.ng/?ref=${code}`;
      navigator.clipboard?.writeText(link).catch(()=>{});
      showToast?.(`${targetUser.name||code} is now an ambassador · link copied`,"success");
      load(true);
    }catch(e){showToast?.("Failed — check Firestore rules","error");}
    setMakingAmbassador(false);
  };

  const copyAmbassadorLink=code=>{
    const link=`https://crediq.com.ng/?ref=${code}`;
    navigator.clipboard?.writeText(link).then(()=>showToast?.("Link copied!","success")).catch(()=>showToast?.("Couldn't copy","error"));
  };

  const slugify=s=>s.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,12);

  const createAmbassador=async()=>{
    const code=(newCode.trim()?slugify(newCode):slugify(newName));
    if(!code){showToast?.("Enter a name or code first","error");return;}
    setCreating(true);
    try{
      const existing=await getDoc(doc(db,"ambassadors",code));
      if(existing.exists()){showToast?.("That code already exists","error");setCreating(false);return;}
      await setDoc(doc(db,"ambassadors",code),{code,name:newName.trim()||code,totalReferrals:0,premiumReferrals:0,earnings:0,createdAt:new Date().toISOString()});
      showToast?.(`Ambassador "${code}" created`,"success");
      setNewName("");setNewCode("");load(true);
    }catch(e){showToast?.("Couldn't create — check Firestore rules","error");}
    setCreating(false);
  };

  const StatCard=({label,value,sub,color="#B8973E"})=>(
    <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:12,padding:"18px 16px"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted,letterSpacing:"0.14em",marginBottom:6}}>{label}</div>
      <div style={{fontFamily:"'Playfair Display',serif",fontSize:28,fontWeight:900,color:color||T.gold,lineHeight:1}}>{value}</div>
      {sub&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted,marginTop:4}}>{sub}</div>}
    </div>
  );

  const RankList=({title,items,emptyMsg})=>(
    <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:12,padding:"18px 16px",marginBottom:12}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.14em",marginBottom:12}}>{title}</div>
      {items.length===0?<div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:T.muted}}>{emptyMsg||"No data yet"}</div>
        :items.map(([name,count],i)=>(
          <div key={name} style={{display:"flex",alignItems:"center",gap:10,marginBottom:i<items.length-1?10:0}}>
            <div style={{width:22,height:22,borderRadius:6,background:i===0?"rgba(184,151,62,0.2)":"rgba(255,255,255,0.04)",display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"'DM Mono',monospace",fontSize:9,color:i===0?T.gold:T.muted,fontWeight:700,flexShrink:0}}>{i+1}</div>
            <div style={{flex:1,fontSize:13,color:T.text,fontWeight:i===0?600:400}}>{name}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:T.muted}}>{count}</div>
          </div>
        ))
      }
    </div>
  );

  const pendingCount=applications.filter(a=>a.status==="pending").length;
  const segments=useMemo(()=>allUsers.length?segmentUsers(allUsers):null,[allUsers]);
  const TABS=[
    {id:"analytics",label:"ANALYTICS"},
    {id:"users",label:`USERS (${allUsers.filter(u=>!u.isTestAccount).length})`},
    {id:"segments",label:"SEGMENTS"},
    {id:"intelligence",label:"INTELLIGENCE"},
    {id:"ambassadors",label:`AMBASSADORS (${allAmbassadors.length})`},
    {id:"churn",label:"CHURN"},
    {id:"email",label:"EMAIL"},
    {id:"export",label:"EXPORT"},
    {id:"applications",label:pendingCount>0?`APPLY (${pendingCount})`:"APPLY"},
    {id:"audit",label:"AUDIT"},
  ];

  return(
    <div className="screen-enter" style={{minHeight:"100dvh",background:T.bg,color:T.text,paddingBottom:60}}>
      {/* Header */}
      <div style={{background:T.navBg,borderBottom:`1px solid ${T.navBorder}`}}>
        <div style={{padding:"20px 20px 12px",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
          <div style={{display:"flex",alignItems:"center",gap:12}}>
            <button onClick={onBack} style={{background:"none",border:"none",cursor:"pointer",padding:0}}><ChevronLeft size={22} color={T.muted}/></button>
            <div>
              <div style={{fontFamily:"'Playfair Display',serif",fontSize:18,fontWeight:900,color:T.gold}}>Founder Dashboard</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.gold}60`,letterSpacing:"0.15em",marginTop:2}}>CREDIQ · LIVE ANALYTICS</div>
            </div>
          </div>
          <button onClick={()=>load(true)} disabled={refreshing||loading} className="btn-press" style={{display:"flex",alignItems:"center",gap:6,background:"rgba(184,151,62,0.1)",border:`1px solid ${T.border}`,borderRadius:20,padding:"7px 12px",cursor:"pointer",opacity:refreshing?0.6:1}}>
            <RefreshCw size={12} color={T.gold} style={refreshing?{animation:"spin 0.8s linear infinite"}:{}}/>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.gold,fontWeight:700}}>{refreshing?"...":"REFRESH"}</span>
          </button>
        </div>
        {/* Tabs */}
        <div style={{display:"flex",gap:0,overflowX:"auto",paddingBottom:1}}>
          {TABS.map(t=>(
            <button key={t.id} onClick={()=>setTab(t.id)} style={{
              flexShrink:0,padding:"10px 18px",background:"none",border:"none",
              borderBottom:`2px solid ${tab===t.id?T.gold:"transparent"}`,
              color:tab===t.id?T.gold:T.muted,
              fontFamily:"'DM Mono',monospace",fontSize:9,fontWeight:tab===t.id?700:400,
              cursor:"pointer",letterSpacing:"0.1em",transition:"all 0.2s"
            }}>{t.label}</button>
          ))}
        </div>
      </div>

      <div style={{padding:isDesktop?"24px 40px":"18px",maxWidth:isDesktop?1200:700,margin:"0 auto"}}>
        {loading?<div style={{textAlign:"center",padding:60}}><div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:T.muted,letterSpacing:"0.15em"}}>LOADING DATA…</div></div>
        :error?<div style={{background:"rgba(192,57,43,0.08)",border:"1px solid rgba(192,57,43,0.3)",borderRadius:12,padding:"20px",marginTop:20}}><div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.danger,marginBottom:8}}>ERROR</div><div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:T.muted,lineHeight:1.7}}>{error}</div></div>
        :!stats?<div style={{textAlign:"center",padding:60}}><div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:T.muted}}>No data.</div></div>
        :(
          <>
            {/* ── ANALYTICS TAB ── */}
            {tab==="analytics"&&(
              <div style={{display:isDesktop?"grid":"block",gridTemplateColumns:"1fr 340px",gap:24,alignItems:"start"}}>
                <div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.14em",marginBottom:10}}>OVERVIEW</div>
                  <div style={{display:"grid",gridTemplateColumns:isDesktop?"repeat(3,1fr)":"1fr 1fr",gap:10,marginBottom:20}}>
                    <StatCard label="TOTAL STUDENTS" value={stats.total}/>
                    <StatCard label="PREMIUM USERS" value={stats.premium} color="#4ade80"/>
                    <StatCard label="CONVERSION RATE" value={`${stats.conversion}%`} color="#B8973E"/>
                    <StatCard label="ACTIVE TODAY" value={stats.activeToday} color="#60a5fa"/>
                    <StatCard label="SESSIONS COMPLETED" value={stats.sessionsCompleted} sub="across all users"/>
                    <StatCard label="TOTAL REVENUE" value={`₦${stats.totalRevenue.toLocaleString()}`} color="#4ade80"/>
                  </div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.14em",margin:"20px 0 10px"}}>REFERRAL & AMBASSADOR</div>
                  <div style={{display:"grid",gridTemplateColumns:isDesktop?"repeat(3,1fr)":"1fr 1fr",gap:10,marginBottom:20}}>
                    <StatCard label="TOTAL AMBASSADORS" value={stats.totalAmbassadors}/>
                    <StatCard label="REFERRED USERS" value={stats.totalReferred}/>
                    <StatCard label="PREMIUM REFERRALS" value={stats.totalPremiumReferrals} color="#4ade80"/>
                    <StatCard label="REFERRAL REVENUE" value={`₦${(stats.totalPremiumReferrals*2500).toLocaleString()}`} color="#B8973E"/>
                    <StatCard label="AMBASSADOR PAYOUTS" value={`₦${stats.totalPayouts.toLocaleString()}`} color="#f97316"/>
                  </div>
                  <div style={{display:isDesktop?"grid":"block",gridTemplateColumns:"1fr 1fr",gap:16}}>
                    <RankList title="MOST SELECTED SCHOOLS" items={stats.topSchools} emptyMsg="No school data yet"/>
                    <RankList title="HOW STUDENTS FOUND CREDIQ" items={stats.topHeard} emptyMsg="No referral data yet"/>
                  </div>
                  <RankList title="TOP WEAK TOPICS" items={stats.topWeakTopics} emptyMsg="No session data yet"/>

                  {/* ── CONVERSION FUNNEL ── */}
                  {stats.funnel&&(
                    <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:12,padding:"18px 16px",marginBottom:12}}>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.14em",marginBottom:16}}>CONVERSION FUNNEL — WHERE STUDENTS DROP OFF</div>
                      {[
                        {label:"Signed Up",value:stats.funnel.signedUp,color:"#60a5fa",note:"Created an account"},
                        {label:"Completed Onboarding",value:stats.funnel.completedOnboarding,color:"#B8973E",note:"Selected course, school & subjects"},
                        {label:"Did First Session",value:stats.funnel.didFirstSession,color:"#f97316",note:"Completed at least 1 practice"},
                        {label:"Regular (3+ sessions)",value:stats.funnel.regularUsers,color:"#c084fc",note:"Practicing consistently"},
                        {label:"Premium",value:stats.funnel.premiumCount,color:"#4ade80",note:"Paid ₦2,500"},
                      ].map((step,i,arr)=>{
                        const pct=arr[0].value>0?Math.round((step.value/arr[0].value)*100):0;
                        const dropOff=i>0?arr[i-1].value-step.value:0;
                        return(
                          <div key={step.label} style={{marginBottom:14}}>
                            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:5}}>
                              <div>
                                <span style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:step.color,fontWeight:700}}>{step.value}</span>
                                <span style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,marginLeft:8}}>{step.label}</span>
                              </div>
                              <div style={{textAlign:"right"}}>
                                <span style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:step.color}}>{pct}%</span>
                                {i>0&&dropOff>0&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:"#ef4444",marginLeft:8}}>-{dropOff} dropped</span>}
                              </div>
                            </div>
                            <div style={{height:8,background:"rgba(255,255,255,0.05)",borderRadius:4,overflow:"hidden"}}>
                              <div style={{height:"100%",width:`${pct}%`,background:step.color,borderRadius:4,opacity:0.8}}/>
                            </div>
                            <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.muted}55`,marginTop:3}}>{step.note}</div>
                          </div>
                        );
                      })}
                      {/* Drop-off explanations */}
                      <div style={{marginTop:16,paddingTop:14,borderTop:`1px solid ${T.border}`}}>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted,letterSpacing:"0.12em",marginBottom:10}}>DROP-OFF BREAKDOWN</div>
                        {[
                          {label:"Didn't verify email / complete signup",value:stats.funnel.droppedAtEmail,color:"#ef4444"},
                          {label:"Started onboarding but didn't finish",value:stats.funnel.droppedAtOnboarding,color:"#f97316"},
                          {label:"Onboarded but never practiced",value:stats.funnel.onboardedNoSession,color:"#eab308"},
                        ].map(d=>(
                          <div key={d.label} style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
                            <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,flex:1}}>{d.label}</div>
                            <div style={{fontFamily:"'Playfair Display',serif",fontSize:16,fontWeight:700,color:d.color,marginLeft:12,flexShrink:0}}>{d.value}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                {/* Right: Ambassador management */}
                <div>
                  <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:12,padding:"16px",marginBottom:12}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.14em",marginBottom:10}}>+ NEW AMBASSADOR</div>
                    <input value={newName} onChange={e=>setNewName(e.target.value)} placeholder="Name (e.g. Ella - UNILAG)" style={{width:"100%",padding:"9px 10px",marginBottom:8,background:T.bg,border:`1px solid ${T.border}`,borderRadius:8,color:T.text,fontSize:12,fontFamily:"sans-serif",boxSizing:"border-box"}}/>
                    <input value={newCode} onChange={e=>setNewCode(e.target.value)} placeholder="Code (optional)" style={{width:"100%",padding:"9px 10px",marginBottom:10,background:T.bg,border:`1px solid ${T.border}`,borderRadius:8,color:T.text,fontSize:12,fontFamily:"'DM Mono',monospace",letterSpacing:"0.05em",boxSizing:"border-box"}}/>
                    <button onClick={createAmbassador} disabled={creating} className="btn-press" style={{width:"100%",padding:"10px",background:"rgba(184,151,62,0.15)",border:`1px solid ${T.gold}50`,borderRadius:8,color:T.gold,fontFamily:"'DM Mono',monospace",fontSize:10,fontWeight:700,cursor:"pointer",letterSpacing:"0.06em"}}>
                      {creating?"CREATING...":"CREATE AMBASSADOR"}
                    </button>
                  </div>
                  <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:12,padding:"18px 16px"}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.14em",marginBottom:14}}>🏆 TOP AMBASSADORS</div>
                    {stats.topAmbassadors.length===0?<div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:T.muted}}>No ambassadors yet.</div>
                      :stats.topAmbassadors.map((a,i)=>(
                        <div key={a.code} style={{display:"flex",alignItems:"center",gap:10,marginBottom:i<stats.topAmbassadors.length-1?14:0,paddingBottom:i<stats.topAmbassadors.length-1?14:0,borderBottom:i<stats.topAmbassadors.length-1?`1px solid ${T.border}`:"none"}}>
                          <div style={{width:26,height:26,borderRadius:8,background:i===0?"rgba(184,151,62,0.2)":"rgba(255,255,255,0.04)",display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"'DM Mono',monospace",fontSize:10,color:i===0?T.gold:T.muted,fontWeight:700,flexShrink:0}}>{i===0?"🥇":i===1?"🥈":i===2?"🥉":i+1}</div>
                          <div style={{flex:1,minWidth:0}}>
                            <div style={{fontSize:13,fontWeight:700,color:T.text,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{a.name||a.code}</div>
                            <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted,marginTop:3}}>{a.referred} REF · {a.premium} PREMIUM</div>
                          </div>
                          <button onClick={()=>copyAmbassadorLink(a.code)} className="btn-press" style={{background:"rgba(255,255,255,0.04)",border:`1px solid ${T.border}`,borderRadius:7,padding:6,cursor:"pointer",display:"flex",alignItems:"center"}}><Copy size={12} color={T.muted}/></button>
                          <div style={{textAlign:"right",flexShrink:0}}>
                            <div style={{fontFamily:"'Playfair Display',serif",fontSize:15,fontWeight:700,color:T.gold}}>₦{a.earned.toLocaleString()}</div>
                            <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted}}>EARNED</div>
                          </div>
                        </div>
                      ))
                    }
                  </div>
                </div>
              </div>
            )}

            {/* ── USERS TAB ── */}
            {tab==="users"&&(
              <div>
                {/* Search */}
                <div style={{display:"flex",gap:10,marginBottom:8,flexWrap:"wrap"}}>
                  <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search name, email, school…"
                    style={{flex:"1 1 200px",padding:"10px 14px",background:T.surface,border:`1px solid ${T.border}`,borderRadius:8,color:T.text,fontFamily:"'DM Mono',monospace",fontSize:11,outline:"none"}}/>
                </div>
                {/* Sort */}
                <div style={{display:"flex",gap:6,marginBottom:8,flexWrap:"wrap"}}>
                  {[{v:"joined",l:"NEWEST FIRST"},{v:"sessions_high",l:"MOST SESSIONS ↓"},{v:"sessions_low",l:"LEAST SESSIONS ↑"},{v:"last_active",l:"LAST ACTIVE"}].map(s=>(
                    <button key={s.v} onClick={()=>setSortBy(s.v)} style={{padding:"6px 12px",borderRadius:6,border:`1px solid ${sortBy===s.v?T.gold:T.border}`,background:sortBy===s.v?`${T.gold}12`:"transparent",color:sortBy===s.v?T.gold:T.muted,fontFamily:"'DM Mono',monospace",fontSize:8,cursor:"pointer",letterSpacing:"0.04em",flexShrink:0}}>
                      {s.l}
                    </button>
                  ))}
                </div>
                {/* Filters */}
                <div style={{display:"flex",gap:6,marginBottom:14,flexWrap:"wrap"}}>
                  {["all","premium","free","never","inactive","referred","no_uni","today","week","test"].map(f=>(
                    <button key={f} onClick={()=>setFilter(f)} style={{padding:"8px 14px",borderRadius:8,border:`1px solid ${filter===f?T.gold:T.border}`,background:filter===f?`${T.gold}12`:"transparent",color:filter===f?T.gold:T.muted,fontFamily:"'DM Mono',monospace",fontSize:9,cursor:"pointer",letterSpacing:"0.06em",flexShrink:0}}>
                      {f==="never"?"NEVER PRACTICED":f==="inactive"?"INACTIVE 3D+":f==="no_uni"?"NO UNI SET":f==="today"?"JOINED TODAY":f==="week"?"JOINED 7D":f==="test"?`TEST (${allUsers.filter(u=>u.isTestAccount).length})`:f.toUpperCase()}
                    </button>
                  ))}
                </div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,marginBottom:10}}>{filteredUsers.length} students</div>
                {/* User rows */}
                <div>
                  {filteredUsers.map(u=>(
                    <div key={u.id} onClick={()=>setSelectedUser(u)} className="btn-press"
                      style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:10,padding:"12px 14px",marginBottom:8,cursor:"pointer",display:"flex",alignItems:"center",gap:12}}>
                      <div style={{flex:1,minWidth:0}}>
                        <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:3}}>
                          <div style={{fontSize:14,fontWeight:600,color:T.text,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{u.name||"No name"}</div>
                          {u.isPremium&&<div style={{flexShrink:0,background:"rgba(74,222,128,0.15)",border:"1px solid rgba(74,222,128,0.3)",borderRadius:10,padding:"2px 8px",fontFamily:"'DM Mono',monospace",fontSize:7,color:"#4ade80"}}>PREMIUM</div>}
                          {u.isTestAccount&&<div style={{flexShrink:0,background:"rgba(154,168,154,0.15)",border:"1px solid rgba(154,168,154,0.3)",borderRadius:10,padding:"2px 8px",fontFamily:"'DM Mono',monospace",fontSize:7,color:T.muted}}>TEST</div>}
                        </div>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{u.email}</div>
                      </div>
                      <div style={{textAlign:"right",flexShrink:0}}>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted}}>{u.targetUniversity||"—"}</div>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.muted}60`,marginTop:2}}>{u.totalSessionsCompleted||0} sessions</div>
                      </div>
                      <ChevronRight size={14} color={`${T.muted}50`}/>
                    </div>
                  ))}
                  {filteredUsers.length===0&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:T.muted,textAlign:"center",padding:40}}>No students match this filter.</div>}
                </div>
              </div>
            )}

            {/* ── SEGMENTS TAB ── */}
            {tab==="segments"&&segments&&(()=>{
              const segDefs=[
                {key:"likelyToPay",label:"🎯 Likely to Pay",desc:"3+ sessions, active this week, not premium",color:"#4ade80"},
                {key:"highlyEngaged",label:"🔥 Highly Engaged Free",desc:"5+ sessions, not premium",color:"#f97316"},
                {key:"needsReactivation",label:"💤 Needs Reactivation",desc:"Practiced before, inactive 7+ days",color:"#a78bfa"},
                {key:"inactive",label:"👻 Never Practiced",desc:"Onboarded, 0 sessions, 7+ days old",color:"#60a5fa"},
                {key:"stuckOnboarding",label:"⛔ Stuck in Onboarding",desc:"Signed up but never completed setup",color:"#f43f5e"},
              ];
              const copySegmentCSV=(users,label)=>{
                const csv=["Name,Email,School,Sessions,Joined"]
                  .concat(users.filter(u=>u.email).map(u=>[
                    `"${(u.name||"").replace(/"/g,"")}"`,u.email,
                    `"${(u.targetUniversity||"").replace(/"/g,"")}"`,
                    u.totalSessionsCompleted||0,
                    u.createdAt?.toDate?.()?.toLocaleDateString("en-GB")||"",
                  ].join(","))).join("\n");
                navigator.clipboard?.writeText(csv)
                  .then(()=>showToast?.(`${users.filter(u=>u.email).length} users from "${label}" copied ✓`,"success"))
                  .catch(()=>showToast?.("Couldn't copy","error"));
              };
              return(
                <div style={{maxWidth:640}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.14em",marginBottom:16}}>USER SEGMENTS — WHO TO FOCUS ON</div>
                  {segDefs.map(({key,label,desc,color})=>{
                    const users=segments[key]||[];
                    return(
                      <div key={key} style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:12,padding:"16px",marginBottom:10}}>
                        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:6}}>
                          <div>
                            <div style={{fontFamily:"'Playfair Display',serif",fontSize:16,fontWeight:700,color:"#F7F3EC",marginBottom:2}}>{label}</div>
                            <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted}}>{desc}</div>
                          </div>
                          <div style={{display:"flex",alignItems:"center",gap:10}}>
                            <div style={{fontFamily:"'Playfair Display',serif",fontSize:22,fontWeight:900,color}}>{users.length}</div>
                            {users.length>0&&(
                              <button onClick={()=>copySegmentCSV(users,label)} className="btn-press"
                                style={{padding:"5px 10px",border:`1px solid ${color}40`,borderRadius:6,background:`${color}10`,
                                  color,fontFamily:"'DM Mono',monospace",fontSize:8,cursor:"pointer"}}>
                                CSV
                              </button>
                            )}
                          </div>
                        </div>
                        {users.length>0&&(
                          <div style={{marginTop:8}}>
                            {users.slice(0,4).map((u,i)=>(
                              <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,padding:"4px 0",
                                borderTop:i>0?`1px solid ${T.border}`:undefined,display:"flex",justifyContent:"space-between"}}>
                                <span>{u.name||"—"} · {u.targetUniversity||"No school"}</span>
                                <span style={{color:"rgba(247,243,236,0.3)"}}>{u.email}</span>
                              </div>
                            ))}
                            {users.length>4&&(
                              <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted,marginTop:6,textAlign:"center"}}>
                                +{users.length-4} more — copy CSV to see all
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  <div style={{background:"rgba(184,151,62,0.07)",border:"1px solid rgba(184,151,62,0.2)",borderRadius:10,padding:"12px 16px",marginTop:6}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.gold,marginBottom:4}}>PREDICTED REVENUE (next 7 days)</div>
                    <div style={{fontFamily:"'Playfair Display',serif",fontSize:22,fontWeight:900,color:T.gold}}>
                      ₦{((segments.likelyToPay?.length||0)*2500*0.25).toLocaleString("en-NG",{maximumFractionDigits:0})}
                    </div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted,marginTop:4}}>
                      25% conversion of {segments.likelyToPay?.length||0} "Likely to Pay" users at ₦2,500
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* ── INTELLIGENCE TAB ── */}
            {tab==="intelligence"&&(()=>{
              const real=allUsers.filter(u=>!u.isTestAccount);
              // Most failed topics across all users (from their stored weakTopics)
              const topicCounts={};
              real.forEach(u=>(u.weakTopics||[]).forEach(t=>{topicCounts[t]=(topicCounts[t]||0)+1;}));
              const topTopics=Object.entries(topicCounts).sort((a,b)=>b[1]-a[1]).slice(0,15);
              // School performance
              const schoolMap={};
              real.forEach(u=>{
                const s=u.targetUniversity||"Unknown";
                if(!schoolMap[s])schoolMap[s]={total:0,premium:0,avg:0,sessions:0};
                schoolMap[s].total++;
                if(u.isPremium)schoolMap[s].premium++;
                schoolMap[s].sessions+=u.totalSessionsCompleted||0;
              });
              const schools=Object.entries(schoolMap).sort((a,b)=>b[1].total-a[1].total).slice(0,8)
                .map(([s,d])=>({school:s,...d,convRate:Math.round((d.premium/d.total)*100)}));
              // Acquisition performance
              const heardMap={};
              real.forEach(u=>{const h=u.referralSource||"Unknown";heardMap[h]=(heardMap[h]||0)+1;});
              const channels=Object.entries(heardMap).sort((a,b)=>b[1]-a[1]).slice(0,6);
              return(
                <div style={{maxWidth:640}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.14em",marginBottom:16}}>MARKET INTELLIGENCE — DATA COMPETITORS DON'T HAVE</div>

                  <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:12,padding:"18px",marginBottom:12}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"#ef4444",letterSpacing:"0.1em",marginBottom:12}}>🔴 MOST FAILED TOPICS ACROSS ALL STUDENTS</div>
                    {topTopics.map(([topic,count],i)=>(
                      <div key={topic} style={{display:"flex",alignItems:"center",gap:10,marginBottom:8}}>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,minWidth:20}}>#{i+1}</div>
                        <div style={{flex:1}}>
                          <div style={{display:"flex",justifyContent:"space-between",marginBottom:2}}>
                            <span style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"#F7F3EC"}}>{topic}</span>
                            <span style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:"#ef4444"}}>{count} student{count!==1?"s":""}</span>
                          </div>
                          <div style={{height:4,background:"rgba(255,255,255,0.06)",borderRadius:2}}>
                            <div style={{height:"100%",width:`${Math.min(100,(count/(topTopics[0]?.[1]||1))*100)}%`,background:"#ef4444",borderRadius:2}}/>
                          </div>
                        </div>
                      </div>
                    ))}
                    {topTopics.length===0&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted}}>No topic data yet — data builds as students practice.</div>}
                  </div>

                  <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:12,padding:"18px",marginBottom:12}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.gold,letterSpacing:"0.1em",marginBottom:12}}>🏫 SCHOOL PERFORMANCE</div>
                    {schools.map(s=>(
                      <div key={s.school} style={{marginBottom:10,paddingBottom:10,borderBottom:`1px solid ${T.border}`}}>
                        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:4}}>
                          <span style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"#F7F3EC",fontWeight:600}}>{s.school}</span>
                          <div style={{display:"flex",gap:12}}>
                            <span style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted}}>{s.total} students</span>
                            <span style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.success}}>{s.convRate}% paid</span>
                          </div>
                        </div>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted}}>
                          {s.premium} premium · avg {Math.round(s.sessions/s.total)} sessions/student
                        </div>
                      </div>
                    ))}
                  </div>

                  <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:12,padding:"18px",marginBottom:12}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"#60a5fa",letterSpacing:"0.1em",marginBottom:12}}>📣 ACQUISITION CHANNEL PERFORMANCE</div>
                    {channels.map(([channel,count])=>(
                      <div key={channel} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"8px 0",borderBottom:`1px solid ${T.border}`}}>
                        <span style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"#F7F3EC"}}>{channel}</span>
                        <div style={{display:"flex",alignItems:"center",gap:10}}>
                          <div style={{height:4,width:80,background:"rgba(255,255,255,0.06)",borderRadius:2}}>
                            <div style={{height:"100%",width:`${Math.min(100,(count/(channels[0]?.[1]||1))*100)}%`,background:"#60a5fa",borderRadius:2}}/>
                          </div>
                          <span style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"#60a5fa",minWidth:20}}>{count}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* ── AMBASSADORS TAB ── */}
            {tab==="ambassadors"&&(
              <div style={{maxWidth:800}}>
                {/* Summary stats */}
                <div style={{display:"grid",gridTemplateColumns:isDesktop?"repeat(3,1fr)":"1fr 1fr",gap:10,marginBottom:16}}>
                  <StatCard label="TOTAL AMBASSADORS" value={allAmbassadors.length}/>
                  <StatCard label="TOTAL CLICKS" value={allAmbassadors.reduce((a,b)=>a+(b.clicks||0),0)} color="#60a5fa"/>
                  <StatCard label="TOTAL SIGNUPS" value={allAmbassadors.reduce((a,b)=>a+(b.referred||0),0)} color={T.gold}/>
                  <StatCard label="PREMIUM CONVERSIONS" value={allAmbassadors.reduce((a,b)=>a+(b.premium||0),0)} color="#4ade80"/>
                  <StatCard label="TOTAL PAYOUTS" value={`₦${allAmbassadors.reduce((a,b)=>a+(b.earned||0),0).toLocaleString()}`} color="#f97316"/>
                  <StatCard label="AVG CONVERSION" value={allAmbassadors.length&&allAmbassadors.reduce((a,b)=>a+(b.referred||0),0)>0?`${((allAmbassadors.reduce((a,b)=>a+(b.premium||0),0)/allAmbassadors.reduce((a,b)=>a+(b.referred||0),0))*100).toFixed(0)}%`:"—"} color="#a78bfa"/>
                </div>

                {/* Create form */}
                <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:12,padding:"16px",marginBottom:12}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.14em",marginBottom:10}}>+ CREATE NEW AMBASSADOR</div>
                  <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
                    <input value={newName} onChange={e=>setNewName(e.target.value)} placeholder="Name (e.g. Nancy - LAUTECH)"
                      style={{flex:"1 1 160px",padding:"9px 10px",background:T.bg,border:`1px solid ${T.border}`,borderRadius:8,color:T.text,fontSize:12,fontFamily:"sans-serif",boxSizing:"border-box"}}/>
                    <input value={newCode} onChange={e=>setNewCode(e.target.value)} placeholder="Code (optional)"
                      style={{flex:"1 1 100px",padding:"9px 10px",background:T.bg,border:`1px solid ${T.border}`,borderRadius:8,color:T.text,fontSize:12,fontFamily:"'DM Mono',monospace",letterSpacing:"0.05em",boxSizing:"border-box"}}/>
                    <button onClick={createAmbassador} disabled={creating} className="btn-press"
                      style={{padding:"9px 18px",background:"rgba(184,151,62,0.15)",border:`1px solid ${T.gold}50`,borderRadius:8,color:T.gold,fontFamily:"'DM Mono',monospace",fontSize:10,fontWeight:700,cursor:"pointer",letterSpacing:"0.06em",flexShrink:0}}>
                      {creating?"CREATING...":"CREATE"}
                    </button>
                  </div>
                </div>

                {/* Search */}
                <input value={ambSearch} onChange={e=>setAmbSearch(e.target.value)} placeholder="Search name or code…"
                  style={{width:"100%",padding:"10px 14px",marginBottom:12,background:T.surface,border:`1px solid ${T.border}`,borderRadius:8,color:T.text,fontFamily:"'DM Mono',monospace",fontSize:11,outline:"none",boxSizing:"border-box"}}/>

                {/* Ambassador list */}
                {allAmbassadors
                  .filter(a=>!ambSearch.trim()||
                    (a.name||"").toLowerCase().includes(ambSearch.toLowerCase())||
                    (a.code||"").toLowerCase().includes(ambSearch.toLowerCase()))
                  .map((a,i)=>(
                  <div key={a.code} style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:10,padding:"14px 16px",marginBottom:8}}>
                    <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:10}}>
                      <div style={{width:28,height:28,borderRadius:8,background:i===0?"rgba(184,151,62,0.2)":"rgba(255,255,255,0.04)",display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"'DM Mono',monospace",fontSize:11,color:i===0?T.gold:T.muted,fontWeight:700,flexShrink:0}}>{i===0?"🥇":i===1?"🥈":i===2?"🥉":i+1}</div>
                      <div style={{flex:1,minWidth:0}}>
                        <div style={{fontSize:14,fontWeight:700,color:T.text,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{a.name||a.code}</div>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted,marginTop:1,letterSpacing:"0.08em"}}>{a.code}{a.email?` · ${a.email}`:""}</div>
                      </div>
                      <button onClick={()=>copyAmbassadorLink(a.code)} className="btn-press"
                        style={{background:"rgba(184,151,62,0.08)",border:`1px solid ${T.gold}30`,borderRadius:7,padding:"6px 10px",cursor:"pointer",display:"flex",alignItems:"center",gap:5,flexShrink:0}}>
                        <Copy size={11} color={T.gold}/>
                        <span style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.gold,letterSpacing:"0.06em"}}>COPY LINK</span>
                      </button>
                    </div>
                    <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:6}}>
                      {[
                        {label:"CLICKS",value:a.clicks||0,color:"#60a5fa"},
                        {label:"SIGNUPS",value:a.referred||0,color:T.gold},
                        {label:"PREMIUM",value:a.premium||0,color:"#4ade80"},
                        {label:"EARNED",value:`₦${(a.earned||0).toLocaleString()}`,color:"#a78bfa"},
                      ].map(s=>(
                        <div key={s.label} style={{background:T.bg,borderRadius:8,padding:"8px 4px",textAlign:"center"}}>
                          <div style={{fontFamily:"'Playfair Display',serif",fontSize:16,fontWeight:900,color:s.color}}>{s.value}</div>
                          <div style={{fontFamily:"'DM Mono',monospace",fontSize:7,color:T.muted,marginTop:2,letterSpacing:"0.06em"}}>{s.label}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
                {allAmbassadors.length===0&&(
                  <div style={{textAlign:"center",padding:"40px 20px",fontFamily:"'DM Mono',monospace",fontSize:10,color:T.muted}}>No ambassadors yet. Create one above or promote an existing user from the Users tab.</div>
                )}
              </div>
            )}

            {/* ── CHURN TAB ── */}
            {tab==="churn"&&(()=>{
              const neverPracticed=allUsers.filter(u=>!u.totalSessionsCompleted||u.totalSessionsCompleted===0);
              const inactive=allUsers.filter(u=>{
                if(!u.lastActiveDate)return true;
                const d=new Date(u.lastActiveDate);
                return(Date.now()-d.getTime())>3*24*60*60*1000;
              });
              const copyEmails=list=>{
                const emails=list.map(u=>u.email).filter(Boolean).join(",");
                navigator.clipboard?.writeText(emails).then(()=>showToast?.(`${list.length} emails copied`,"success")).catch(()=>showToast?.("Couldn't copy","error"));
              };
              const ChurnList=({title,color,list,msg})=>(
                <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:12,padding:"18px",marginBottom:16}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
                    <div>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color,letterSpacing:"0.14em",marginBottom:4}}>{title}</div>
                      <div style={{fontFamily:"'Playfair Display',serif",fontSize:24,fontWeight:900,color}}>{list.length}</div>
                    </div>
                    <button onClick={()=>copyEmails(list)} className="btn-press" style={{padding:"8px 14px",border:`1px solid ${T.border}`,borderRadius:8,background:"transparent",color:T.muted,fontFamily:"'DM Mono',monospace",fontSize:9,cursor:"pointer"}}>
                      COPY EMAILS
                    </button>
                  </div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,lineHeight:1.8,marginBottom:12}}>{msg}</div>
                  {list.slice(0,8).map(u=>(
                    <div key={u.id} onClick={()=>setSelectedUser(u)} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"8px 0",borderBottom:`1px solid ${T.border}`,cursor:"pointer"}}>
                      <div style={{fontSize:13,color:T.text}}>{u.name||"—"}</div>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted}}>{u.targetUniversity||"—"}</div>
                    </div>
                  ))}
                  {list.length>8&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:`${T.muted}60`,marginTop:10,textAlign:"center"}}>+{list.length-8} more</div>}
                </div>
              );
              return(
                <div>
                  <ChurnList title="NEVER PRACTICED" color="#f97316" list={neverPracticed} msg="Signed up but never completed a session. Reach out with a personal message — these are your warmest leads."/>
                  <ChurnList title="INACTIVE 3+ DAYS" color="#60a5fa" list={inactive} msg="Were active but went quiet. With 45 days to exam, urgency is your message."/>
                </div>
              );
            })()}

            {/* ── EMAIL TAB ── */}
            {tab==="email"&&(
              <div style={{maxWidth:600}}>
                <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:12,padding:"18px",marginBottom:16}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.14em",marginBottom:14}}>SEND TO</div>
                  <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:16}}>
                    {[
                      {v:"all",l:"All Students"},
                      {v:"premium",l:"Premium Only"},
                      {v:"free",l:"Free Only"},
                      {v:"inactive",l:"Never Practiced"},
                    ].map(({v,l})=>(
                      <button key={v} onClick={()=>setEmailFilter(v)} style={{padding:"8px 14px",borderRadius:8,border:`1px solid ${emailFilter===v?T.gold:T.border}`,background:emailFilter===v?`${T.gold}12`:"transparent",color:emailFilter===v?T.gold:T.muted,fontFamily:"'DM Mono',monospace",fontSize:9,cursor:"pointer"}}>
                        {l}
                      </button>
                    ))}
                  </div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.gold,marginBottom:16}}>~{emailCount} recipients</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.1em",marginBottom:8}}>SUBJECT</div>
                  <input value={emailSubject} onChange={e=>setEmailSubject(e.target.value)} placeholder="e.g. Your JUPEB exam is in 45 days 🔥"
                    style={{width:"100%",padding:"11px 14px",marginBottom:14,background:T.bg,border:`1px solid ${T.border}`,borderRadius:8,color:T.text,fontFamily:"'DM Mono',monospace",fontSize:11,outline:"none",boxSizing:"border-box"}}/>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.1em",marginBottom:8}}>MESSAGE BODY</div>
                  <textarea value={emailBody} onChange={e=>setEmailBody(e.target.value)} placeholder="Write your email here. Tip: come to Claude to write it, paste it here."
                    rows={10} style={{width:"100%",padding:"11px 14px",background:T.bg,border:`1px solid ${T.border}`,borderRadius:8,color:T.text,fontFamily:"'DM Mono',monospace",fontSize:11,outline:"none",resize:"vertical",lineHeight:1.7,boxSizing:"border-box"}}/>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.muted}50`,marginTop:8,marginBottom:16,lineHeight:1.8}}>
                    Sends via Brevo API. Add VITE_BREVO_API_KEY to Vercel environment variables first.<br/>
                    Sign up free at brevo.com — 300 emails/day forever.
                  </div>
                  <button onClick={sendEmail} disabled={sending||!emailSubject.trim()||!emailBody.trim()} className="btn-press"
                    style={{width:"100%",padding:"14px 0",border:"none",borderRadius:10,background:emailSubject.trim()&&emailBody.trim()?"linear-gradient(135deg,#004B3B,#8A6A1E)":"rgba(255,255,255,0.06)",color:emailSubject.trim()&&emailBody.trim()?"#F7F3EC":`${T.muted}60`,fontFamily:"'Playfair Display',serif",fontSize:15,fontWeight:700,cursor:emailSubject.trim()&&emailBody.trim()?"pointer":"not-allowed"}}>
                    {sending?`Sending to ${emailCount} students…`:`Send to ${emailCount} students →`}
                  </button>
                </div>
              </div>
            )}

            {/* ── USER DETAIL MODAL — sibling of every tab, so it works from Users AND Churn ── */}
            <AnimatePresence>
              {selectedUser&&(
                <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}
                  style={{position:"fixed",inset:0,zIndex:600,background:"rgba(0,0,0,0.75)",backdropFilter:"blur(4px)",display:"flex",alignItems:"flex-end",justifyContent:"center"}}
                  onClick={e=>{if(e.target===e.currentTarget)setSelectedUser(null);}}>
                  <motion.div initial={{y:400}} animate={{y:0}} exit={{y:400}} transition={{type:"spring",stiffness:280,damping:28}}
                    style={{width:"100%",maxWidth:540,background:T.bg,borderRadius:"20px 20px 0 0",padding:"0 0 env(safe-area-inset-bottom,0)",maxHeight:"90dvh",overflowY:"auto",boxShadow:"0 -20px 60px rgba(0,0,0,0.5)"}}>
                    <div style={{position:"sticky",top:0,background:T.bg,padding:"14px 18px 12px",borderBottom:`1px solid ${T.border}`,zIndex:1}}>
                      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                        <div style={{display:"flex",alignItems:"center",gap:8}}>
                          <div style={{fontFamily:"'Playfair Display',serif",fontSize:16,fontWeight:900,color:T.text}}>{selectedUser.name||"Student"}</div>
                          {selectedUser.isTestAccount&&<div style={{background:"rgba(154,168,154,0.15)",border:"1px solid rgba(154,168,154,0.3)",borderRadius:10,padding:"2px 8px",fontFamily:"'DM Mono',monospace",fontSize:7,color:T.muted}}>TEST</div>}
                        </div>
                        <button onClick={()=>setSelectedUser(null)} style={{background:"none",border:"none",color:T.muted,cursor:"pointer",fontSize:20}}>✕</button>
                      </div>
                    </div>
                    <div style={{padding:"18px"}}>
                      {[
                        ["Email",selectedUser.email],
                        ["School",selectedUser.targetUniversity||"—"],
                        ["Course",selectedUser.course||"—"],
                        ["Subjects",(selectedUser.subjects||[]).join(", ")||"—"],
                        ["Sessions",selectedUser.totalSessionsCompleted||0],
                        ["Last Active",selectedUser.lastActiveDate||"Never"],
                        ["Referred By",selectedUser.referredBy||"Direct"],
                        ["Referrals Made",selectedUser.referralCount||0],
                        ["Profile Edits",selectedUser.profileEdits||0],
                        ["Joined",selectedUser.createdAt?.toDate?.().toLocaleDateString("en-GB")||"—"],
                        ["How Found",selectedUser.referralSource||"—"],
                      ].map(([k,v])=>(
                        <div key={k} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"10px 0",borderBottom:`1px solid ${T.border}`}}>
                          <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.1em"}}>{k.toUpperCase()}</div>
                          <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:T.text,textAlign:"right",maxWidth:"60%",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{String(v)}</div>
                        </div>
                      ))}
                      <div style={{display:"flex",gap:10,marginTop:18}}>
                        <button onClick={()=>grantPremium(selectedUser,selectedUser.isPremium)} disabled={grantingPremium} className="btn-press"
                          style={{flex:1,padding:"12px 0",border:`1px solid ${selectedUser.isPremium?"rgba(239,68,68,0.4)":"rgba(74,222,128,0.4)"}`,borderRadius:8,background:selectedUser.isPremium?"rgba(239,68,68,0.08)":"rgba(74,222,128,0.08)",color:selectedUser.isPremium?"#ef4444":"#4ade80",fontFamily:"'DM Mono',monospace",fontSize:10,fontWeight:700,cursor:"pointer"}}>
                          {grantingPremium?"...":(selectedUser.isPremium?"REVOKE PREMIUM":"GRANT PREMIUM")}
                        </button>
                        <button onClick={()=>resetProfileEdits(selectedUser)} className="btn-press"
                          style={{flex:1,padding:"12px 0",border:`1px solid ${T.border}`,borderRadius:8,background:"transparent",color:T.muted,fontFamily:"'DM Mono',monospace",fontSize:10,cursor:"pointer"}}>
                          RESET EDITS
                        </button>
                      </div>
                      <button onClick={()=>toggleTestAccount(selectedUser)} className="btn-press"
                        style={{width:"100%",marginTop:10,padding:"12px 0",border:`1px solid ${selectedUser.isTestAccount?"rgba(74,222,128,0.4)":T.border}`,borderRadius:8,background:selectedUser.isTestAccount?"rgba(74,222,128,0.08)":"transparent",color:selectedUser.isTestAccount?"#4ade80":T.muted,fontFamily:"'DM Mono',monospace",fontSize:10,cursor:"pointer"}}>
                        {selectedUser.isTestAccount?"UNMARK AS TEST ACCOUNT":"MARK AS TEST ACCOUNT"}
                      </button>
                      <button onClick={()=>{navigator.clipboard?.writeText(selectedUser.email);showToast?.("Email copied","success");}} className="btn-press"
                        style={{width:"100%",marginTop:10,padding:"12px 0",border:`1px solid ${T.border}`,borderRadius:8,background:"transparent",color:T.muted,fontFamily:"'DM Mono',monospace",fontSize:10,cursor:"pointer"}}>
                        COPY EMAIL
                      </button>
                      <button onClick={()=>selectedUser.isAmbassador?copyAmbassadorLink(selectedUser.referralCode):makeAmbassador(selectedUser)} disabled={makingAmbassador} className="btn-press"
                        style={{width:"100%",marginTop:10,padding:"12px 0",border:`1px solid ${selectedUser.isAmbassador?"rgba(184,151,62,0.4)":"rgba(184,151,62,0.25)"}`,borderRadius:8,background:selectedUser.isAmbassador?"rgba(184,151,62,0.1)":"transparent",color:T.gold,fontFamily:"'DM Mono',monospace",fontSize:10,fontWeight:700,cursor:"pointer",letterSpacing:"0.06em"}}>
                        {makingAmbassador?"...":(selectedUser.isAmbassador?"COPY AMBASSADOR LINK":"MAKE AMBASSADOR")}
                      </button>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* ── EXPORT TAB ── */}
            {tab==="export"&&(()=>{
              const real=allUsers.filter(u=>!u.isTestAccount);
              const now=new Date();
              const daysSince=d=>{if(!d)return null;try{const t=typeof d==="string"?new Date(d):d?.toDate?.();return t?Math.floor((now-t)/(1000*60*60*24)):null;}catch{return null;}};
              const generateExport=()=>{
                return JSON.stringify({
                  exportDate:now.toISOString(),
                  exportFor:"CrediQ JUPEB Prep App — AI Marketing Analysis",
                  instructions:"Analyze this data to help identify: (1) best email copy to convert free users, (2) what segment to target first, (3) what pain points to highlight, (4) what the drop-off reasons likely are, (5) best message timing and channel for each segment.",
                  summary:{
                    totalRealUsers:real.length,
                    premiumUsers:stats.premium,
                    conversionRate:`${stats.conversion}%`,
                    activeToday:stats.activeToday,
                    sessionsCompleted:stats.sessionsCompleted,
                    totalRevenue:`₦${stats.totalRevenue.toLocaleString()}`,
                    examDaysLeft:45,
                    productPrice:"₦2,500 one-time no subscription",
                  },
                  funnel:{
                    signedUp:real.length,
                    completedOnboarding:real.filter(u=>u.onboarded).length,
                    didFirstSession:real.filter(u=>(u.totalSessionsCompleted||0)>=1).length,
                    regular3PlusSessions:real.filter(u=>(u.totalSessionsCompleted||0)>=3).length,
                    premium:real.filter(u=>u.isPremium).length,
                    droppedAtEmailVerification:real.filter(u=>!u.onboarded&&!u.targetUniversity).length,
                    droppedDuringOnboarding:real.filter(u=>!u.onboarded&&u.targetUniversity).length,
                    onboardedButNeverPracticed:real.filter(u=>u.onboarded&&!(u.totalSessionsCompleted||0)).length,
                    note:"Students who drop at onboarding likely didnt verify email or got confused by school/subject selection",
                  },
                  schools:stats.topSchools.map(([s,c])=>({school:s,students:c})),
                  howTheyFoundCrediQ:stats.topHeard.map(([s,c])=>({source:s,count:c})),
                  topWeakTopics:stats.topWeakTopics.map(([t,c])=>({topic:t,timesWrong:c})),
                  referrals:{
                    totalAmbassadors:stats.totalAmbassadors,
                    totalReferredUsers:stats.totalReferred,
                    premiumFromReferrals:stats.totalPremiumReferrals,
                    ambassadorPayouts:`₦${stats.totalPayouts.toLocaleString()}`,
                    note:"Most users came from WhatsApp group shares — word of mouth is primary channel",
                  },
                  userSegments:{
                    neverPracticed:real.filter(u=>!(u.totalSessionsCompleted||0)).map(u=>({
                      name:u.name||"Unknown",school:u.targetUniversity||"Not set",
                      course:u.course||"Not set",joinedDaysAgo:daysSince(u.createdAt),
                      referralSource:u.referralSource||"Unknown",onboarded:u.onboarded||false,
                    })),
                    practicedButNotPremium:real.filter(u=>(u.totalSessionsCompleted||0)>=1&&!u.isPremium).map(u=>({
                      name:u.name||"Unknown",school:u.targetUniversity||"Not set",
                      course:u.course||"Not set",sessions:u.totalSessionsCompleted||0,
                      lastActive:u.lastActiveDate||"Unknown",joinedDaysAgo:daysSince(u.createdAt),
                      referralSource:u.referralSource||"Unknown",
                      weakTopics:(u.weakTopics||[]).slice(0,3),subjects:u.subjects||[],
                    })),
                    premium:real.filter(u=>u.isPremium).map(u=>({
                      name:u.name||"Unknown",school:u.targetUniversity||"Not set",
                      course:u.course||"Not set",sessions:u.totalSessionsCompleted||0,
                      paidAt:u.paidAt||"Unknown",joinedDaysAgo:daysSince(u.createdAt),
                      referralSource:u.referralSource||"Unknown",
                    })),
                  },
                  marketingContext:{
                    examDate:"JUPEB 2026 — approximately 45 days away",
                    productType:"One-time ₦2,500 payment. No subscription. Access until after last exam.",
                    uniqueValue:"Shows exact weak topics per subject + targeted drills to fix them",
                    freeVsPremium:"Free = see your score gaps. Premium = fix them with unlimited targeted drills.",
                    primaryChannel:"WhatsApp groups (most users found CrediQ this way)",
                    userDemographic:"JUPEB students in Nigeria aged 16-22, preparing for university entrance",
                    urgencyHook:"45 days to exam. Students who know their weak topics and fix them score higher.",
                  },
                  suggestedEmailAngles:[
                    "You know your weak topics. Here is why not fixing them will cost you in the exam hall.",
                    "₦2,500 or retake JUPEB next year? Do the math.",
                    "The students scoring highest are not studying everything — they are fixing the right things.",
                    "You found your gaps for free. 45 days left. Premium fixes them.",
                    `${real.filter(u=>(u.totalSessionsCompleted||0)>=3&&!u.isPremium).length} students have practiced 3+ times on free. They know their gaps. Most have not fixed them yet.`,
                  ],
                },null,2);
              };

              const copyExport=()=>{
                const json=generateExport();
                navigator.clipboard?.writeText(json)
                  .then(()=>showToast?.("Full export copied","success"))
                  .catch(()=>showToast?.("Couldn't copy — try download instead","error"));
              };

              const downloadExport=()=>{
                const json=generateExport();
                const blob=new Blob([json],{type:"application/json"});
                const url=URL.createObjectURL(blob);
                const a=document.createElement("a");
                a.href=url;a.download=`crediq-data-${now.toISOString().split("T")[0]}.json`;
                a.click();URL.revokeObjectURL(url);
                showToast?.("Download started","success");
              };

              const copyCSV=()=>{
                const csv=["Name,Email,School,Course,Sessions,Premium,Joined,Source"]
                  .concat(real.filter(u=>u.email).map(u=>[
                    `"${(u.name||"").replace(/"/g,"")}"`,u.email,
                    u.targetUniversity||"",`"${(u.course||"").replace(/"/g,"")}"`,
                    u.totalSessionsCompleted||0,u.isPremium?"YES":"NO",
                    u.createdAt?.toDate?.()?.toLocaleDateString("en-GB")||"",
                    u.referralSource||"",
                  ].join(","))).join("\n");
                navigator.clipboard?.writeText(csv)
                  .then(()=>showToast?.(`${real.filter(u=>u.email).length} users copied as CSV ✓`,"success"))
                  .catch(()=>showToast?.("Couldn't copy","error"));
              };

              return(
                <div style={{maxWidth:640}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.14em",marginBottom:16}}>EXPORT DATA FOR AI ANALYSIS</div>

                  <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:12,padding:"18px",marginBottom:12}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.gold,letterSpacing:"0.12em",marginBottom:8}}>FULL AI ANALYSIS PACK</div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,lineHeight:1.8,marginBottom:16}}>
                      Complete JSON with funnel data, user segments, weak topics, schools, referral sources, marketing context and suggested email angles. Paste directly into Claude or ChatGPT.
                    </div>
                    <div style={{display:"flex",gap:10}}>
                      <button onClick={copyExport} className="btn-press" style={{flex:1,padding:"13px 0",border:`1px solid ${T.gold}40`,borderRadius:8,background:`${T.gold}10`,color:T.gold,fontFamily:"'DM Mono',monospace",fontSize:10,fontWeight:700,cursor:"pointer",letterSpacing:"0.06em"}}>
                        COPY FOR AI →
                      </button>
                      <button onClick={downloadExport} className="btn-press" style={{flex:1,padding:"13px 0",border:`1px solid ${T.border}`,borderRadius:8,background:"transparent",color:T.muted,fontFamily:"'DM Mono',monospace",fontSize:10,cursor:"pointer",letterSpacing:"0.06em"}}>
                        DOWNLOAD .JSON
                      </button>
                    </div>
                  </div>

                  <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:12,padding:"18px",marginBottom:12}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"#60a5fa",letterSpacing:"0.12em",marginBottom:8}}>USER LIST — CSV FORMAT</div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,lineHeight:1.8,marginBottom:16}}>
                      Name, email, school, sessions, premium. Paste into spreadsheet or AI for personalised outreach writing.
                    </div>
                    <button onClick={copyCSV} className="btn-press" style={{width:"100%",padding:"13px 0",border:"1px solid rgba(96,165,250,0.3)",borderRadius:8,background:"rgba(96,165,250,0.08)",color:"#60a5fa",fontFamily:"'DM Mono',monospace",fontSize:10,fontWeight:700,cursor:"pointer",letterSpacing:"0.06em"}}>
                      COPY {real.filter(u=>u.email).length} USERS AS CSV
                    </button>
                  </div>

                  <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:12,padding:"18px",marginBottom:12}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"#c084fc",letterSpacing:"0.12em",marginBottom:12}}>READY-MADE AI PROMPTS — TAP TO COPY</div>
                    {[
                      "Analyze this CrediQ user data and write 3 WhatsApp messages to convert free users to premium. Keep it sounding like a fellow student, not a marketer. Use Nigerian student language.",
                      "Based on this funnel data, what is the single highest-impact thing I should fix to improve my conversion rate from free to premium?",
                      "Write a personalized email for students who have done 3+ sessions but haven't paid. Reference their situation specifically — they know their gaps but haven't fixed them.",
                      "What does the drop-off data tell us about where CrediQ is losing people and what should I fix in the product or onboarding?",
                      "Based on the weak topics and school data, write a targeted WhatsApp message for UNILAG students. Make it feel personal and urgent given 45 days to exam.",
                      "Segment these users and tell me which group I should focus my outreach on first for maximum premium conversions this week.",
                    ].map((prompt,i)=>(
                      <div key={i} onClick={()=>{navigator.clipboard?.writeText(prompt);showToast?.("Prompt copied — paste into Claude or ChatGPT","success");}}
                        className="btn-press" style={{padding:"10px 12px",marginBottom:8,background:"rgba(192,132,252,0.06)",border:"1px solid rgba(192,132,252,0.15)",borderRadius:8,cursor:"pointer"}}>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:7,color:"#c084fc",marginBottom:3,letterSpacing:"0.1em"}}>PROMPT {i+1} — TAP TO COPY</div>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,lineHeight:1.7}}>{prompt}</div>
                      </div>
                    ))}
                  </div>

                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.muted}45`,textAlign:"center",lineHeight:1.8}}>
                    DATA IS LIVE FROM FIRESTORE · FOUNDER ACCESS ONLY · NEVER SHARED EXTERNALLY
                  </div>
                </div>
              );
            })()}

            {tab==="applications"&&(
              <div style={{maxWidth:640}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.14em",marginBottom:16}}>
                  AMBASSADOR APPLICATIONS · {applications.filter(a=>a.status==="pending").length} PENDING
                </div>
                {applications.length===0?(
                  <div style={{textAlign:"center",padding:"40px 20px",fontFamily:"'DM Mono',monospace",fontSize:10,color:T.muted}}>No applications yet.</div>
                ):applications.map(app=>(
                  <div key={app.uid} style={{background:T.surface,border:`1px solid ${
                    app.status==="pending"?`${T.gold}40`:app.status==="approved"?"rgba(74,222,128,0.3)":"rgba(192,57,43,0.3)"}`,
                    borderRadius:12,padding:"18px",marginBottom:10}}>
                    <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:10}}>
                      <div>
                        <div style={{fontFamily:"'Playfair Display',serif",fontSize:16,fontWeight:700,color:T.text,marginBottom:2}}>{app.name||"—"}</div>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted}}>{app.email}</div>
                      </div>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,fontWeight:700,letterSpacing:"0.1em",padding:"4px 10px",borderRadius:20,
                        background:app.status==="pending"?`${T.gold}15`:app.status==="approved"?"rgba(74,222,128,0.12)":"rgba(192,57,43,0.1)",
                        color:app.status==="pending"?T.gold:app.status==="approved"?"#4ade80":"#C0392B"}}>
                        {(app.status||"pending").toUpperCase()}
                      </div>
                    </div>
                    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:10}}>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted}}>📍 {app.school||"—"}</div>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted}}>👥 Reach: {app.estimatedReach||"—"}</div>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,gridColumn:"1/-1"}}>🏛️ {app.jupebCenter||app.department||"—"}</div>
                    </div>
                    {app.whyMe&&(
                      <div style={{background:"rgba(255,255,255,0.03)",border:`1px solid ${T.border}`,borderRadius:8,padding:"10px 12px",marginBottom:12}}>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.muted}60`,marginBottom:4,letterSpacing:"0.1em"}}>WHY ME</div>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:T.muted,lineHeight:1.7}}>{app.whyMe}</div>
                      </div>
                    )}
                    {app.status==="pending"&&(
                      <div style={{display:"flex",gap:8}}>
                        <button onClick={()=>approveApplication(app)} className="btn-press"
                          style={{flex:2,padding:"11px 0",border:"none",borderRadius:8,
                            background:"rgba(74,222,128,0.15)",color:"#4ade80",
                            fontFamily:"'DM Mono',monospace",fontSize:10,fontWeight:700,cursor:"pointer"}}>
                          ✓ Approve
                        </button>
                        <button onClick={()=>rejectApplication(app)} className="btn-press"
                          style={{flex:1,padding:"11px 0",border:`1px solid ${T.border}`,borderRadius:8,
                            background:"transparent",color:T.muted,
                            fontFamily:"'DM Mono',monospace",fontSize:10,cursor:"pointer"}}>
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* ── AUDIT TAB ── */}
            {tab==="audit"&&(
              <div style={{maxWidth:700}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.14em",marginBottom:16}}>
                  ANSWER-KEY AUDIT · checks structural validity + cross-references explanations to catch wrong-but-valid correctAnswer values
                </div>
                <div style={{display:"flex",gap:8,marginBottom:16}}>
                  <button onClick={runAnswerAudit} disabled={auditing} className="btn-press" style={{
                    flex:1,padding:"14px 0",border:"none",borderRadius:10,
                    background:T.gold,color:T.bg,fontFamily:"'DM Mono',monospace",fontSize:11,fontWeight:700,
                    cursor:auditing?"not-allowed":"pointer",opacity:auditing?0.6:1}}>
                    {auditing?"SCANNING…":"RUN AUDIT"}
                  </button>
                  {(auditResults||semanticResults||numericResults||theoryAuditResults)&&(
                    <button onClick={exportAuditCSV} className="btn-press" style={{
                      flex:1,padding:"14px 0",border:`1px solid ${T.gold}`,borderRadius:10,
                      background:"transparent",color:T.gold,fontFamily:"'DM Mono',monospace",fontSize:11,fontWeight:700,cursor:"pointer"}}>
                      ↓ EXPORT CSV
                    </button>
                  )}
                </div>
                {(auditResults||semanticResults||numericResults||theoryAuditResults)&&(
                  <div style={{background:"rgba(96,165,250,0.06)",border:"1px solid rgba(96,165,250,0.2)",borderRadius:10,padding:"12px 14px",marginBottom:16}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"#60a5fa",fontWeight:700,marginBottom:6}}>HOW TO BULK-FIX</div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted,lineHeight:1.8}}>
                      1. Export CSV → open in Sheets/Excel<br/>
                      2. Review each row, type <strong>yes</strong> in the "approved" column for ones you've verified<br/>
                      3. Delete rows you don't want changed (or leave "approved" blank — same effect)<br/>
                      4. Save as CSV, run the fix script (ask for it — <code>node applyAuditFixes.cjs your-file.csv</code>) — dry-run by default, add <code>--apply</code> to actually write to Firestore
                    </div>
                  </div>
                )}
                {auditError&&(
                  <div style={{background:"rgba(192,57,43,0.08)",border:"1px solid rgba(192,57,43,0.3)",borderRadius:10,padding:14,marginBottom:16}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:T.danger}}>{auditError}</div>
                  </div>
                )}
                {auditResults!==null&&!auditError&&(
                  auditResults.length===0?(
                    <div style={{textAlign:"center",padding:"30px 20px",fontFamily:"'DM Mono',monospace",fontSize:11,color:"#4ade80"}}>
                      ✓ Clean — every correctAnswer matches an option key.
                    </div>
                  ):(
                    <>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:T.danger,marginBottom:12,fontWeight:700}}>
                        ⚠ {auditResults.length} question{auditResults.length!==1?"s":""} with a broken correctAnswer
                      </div>
                      {auditResults.map((r,i)=>(
                        <div key={i} style={{background:T.surface,border:`1px solid rgba(192,57,43,0.3)`,borderRadius:10,padding:"12px 14px",marginBottom:8}}>
                          <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted,marginBottom:4}}>{r.collection} / {r.id} · {r.subject} {r.topic?`· ${r.topic}`:""}</div>
                          <div style={{fontSize:12,color:T.text,marginBottom:6,lineHeight:1.5}}>{r.question}{r.question.length>=80?"…":""}</div>
                          <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.danger}}>correctAnswer: <strong>{r.correctAnswer}</strong> · options: <strong>{r.optionKeys}</strong></div>
                        </div>
                      ))}
                    </>
                  )
                )}

                {/* ── SEMANTIC MISMATCH AUDIT — catches "correctAnswer points to the WRONG option" ── */}
                {semanticResults!==null&&!auditError&&(
                  <div style={{marginTop:28}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.14em",marginBottom:6}}>
                      SEMANTIC MISMATCH CHECK · cross-references explanation text vs option text
                    </div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.muted}80`,marginBottom:14,lineHeight:1.7}}>
                      Catches cases where correctAnswer points to a real option letter — but the WRONG one.
                      This is a heuristic, not a guarantee. Review each one before editing Firestore.
                      Numeric/currency/code-heavy questions (Accounting, Economics) are handled separately below.
                    </div>
                    {semanticResults.length===0?(
                      <div style={{textAlign:"center",padding:"20px 20px",fontFamily:"'DM Mono',monospace",fontSize:11,color:"#4ade80"}}>
                        ✓ No likely mismatches found in questions with explanations.
                      </div>
                    ):(
                      <>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:"#f97316",marginBottom:12,fontWeight:700}}>
                          ⚠ {semanticResults.length} possible mismatch{semanticResults.length!==1?"es":""} — sorted by confidence, review top ones first
                        </div>
                        {semanticResults.slice(0,150).map((r,i)=>(
                          <div key={i} style={{background:T.surface,border:"1px solid rgba(249,115,22,0.3)",borderRadius:10,padding:"12px 14px",marginBottom:8}}>
                            <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted,marginBottom:4}}>{r.collection} / {r.id} · {r.subject} {r.topic?`· ${r.topic}`:""} · confidence +{r.confidence}%</div>
                            <div style={{fontSize:12,color:T.text,marginBottom:8,lineHeight:1.5}}>{r.question}{r.question.length>=100?"…":""}</div>
                            <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.danger,marginBottom:3}}>
                              Currently marked correct: <strong>{r.currentCorrect}</strong> — "{r.currentCorrectText}"
                            </div>
                            <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"#4ade80",marginBottom:8}}>
                              Explanation suggests: <strong>{r.suggestedCorrect}</strong> — "{r.suggestedCorrectText}"
                            </div>
                            <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.muted}80`,fontStyle:"italic"}}>
                              "{r.explanation}{r.explanation.length>=160?"…":""}"
                            </div>
                          </div>
                        ))}
                        {semanticResults.length>150&&(
                          <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,textAlign:"center",padding:"12px 0"}}>
                            + {semanticResults.length-150} more not shown — fix the top ones first, then re-run.
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                {/* ── NUMERIC ANSWER CHECKER — handles computed values + codes that word-overlap can't ── */}
                {numericResults!==null&&!auditError&&(
                  <div style={{marginTop:28}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.14em",marginBottom:6}}>
                      NUMERIC & CODE ANSWER CHECK · Accounting/Economics-style questions
                    </div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.muted}80`,marginBottom:14,lineHeight:1.7}}>
                      Two techniques: extracts the final computed number from step-by-step workings and compares digits only
                      (survives OCR corruption like "₦12,418"→"W12418") · checks whether a code like "IAS 2" appears verbatim
                      in the explanation once spacing is stripped. Only flags exact, unambiguous matches — anything unclear is
                      left for manual review, never guessed.
                      {semanticSkipped>0&&<><br/><span style={{color:T.gold}}>{semanticSkipped} questions</span> couldn't be resolved automatically even with this — genuinely need manual review (mixed option types, messy explanations, or date-range answers).</>}
                    </div>
                    {numericResults.length===0?(
                      <div style={{textAlign:"center",padding:"20px 20px",fontFamily:"'DM Mono',monospace",fontSize:11,color:"#4ade80"}}>
                        ✓ No confident mismatches found in numeric/code questions.
                      </div>
                    ):(
                      <>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:"#f97316",marginBottom:12,fontWeight:700}}>
                          ⚠ {numericResults.length} confident mismatch{numericResults.length!==1?"es":""} found
                        </div>
                        {numericResults.slice(0,150).map((r,i)=>(
                          <div key={i} style={{background:T.surface,border:"1px solid rgba(96,165,250,0.3)",borderRadius:10,padding:"12px 14px",marginBottom:8}}>
                            <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted,marginBottom:4}}>{r.collection} / {r.id} · {r.subject} {r.topic?`· ${r.topic}`:""} · {r.method}</div>
                            <div style={{fontSize:12,color:T.text,marginBottom:8,lineHeight:1.5}}>{r.question}{r.question.length>=100?"…":""}</div>
                            <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.danger,marginBottom:3}}>
                              Currently marked correct: <strong>{r.currentCorrect}</strong> — "{r.currentCorrectText}"
                            </div>
                            <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"#4ade80",marginBottom:8}}>
                              Suggested: <strong>{r.suggestedCorrect}</strong> — "{r.suggestedCorrectText}"
                            </div>
                            <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:"#60a5fa",fontStyle:"italic"}}>
                              {r.evidence}
                            </div>
                          </div>
                        ))}
                        {numericResults.length>150&&(
                          <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,textAlign:"center",padding:"12px 0"}}>
                            + {numericResults.length-150} more not shown — fix the top ones first, then re-run.
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                {/* ── THEORY CONTENT AUDIT — first-ever scan of essay/structured questions ── */}
                {theoryAuditResults!==null&&!auditError&&(
                  <div style={{marginTop:28}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.14em",marginBottom:6}}>
                      THEORY CONTENT CHECK · essay/structured questions
                    </div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.muted}80`,marginBottom:14,lineHeight:1.7}}>
                      Checks for empty question text, questions with no gradable model answer anywhere,
                      and question text that looks like a raw data table with no actual instruction.
                    </div>
                    {theoryAuditResults.length===0?(
                      <div style={{textAlign:"center",padding:"20px 20px",fontFamily:"'DM Mono',monospace",fontSize:11,color:"#4ade80"}}>
                        ✓ No content problems found in theory questions.
                      </div>
                    ):(
                      <>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:T.danger,marginBottom:12,fontWeight:700}}>
                          ⚠ {theoryAuditResults.length} theory question{theoryAuditResults.length!==1?"s":""} with a content problem
                        </div>
                        {theoryAuditResults.slice(0,150).map((r,i)=>(
                          <div key={i} style={{background:T.surface,border:"1px solid rgba(192,57,43,0.3)",borderRadius:10,padding:"12px 14px",marginBottom:8}}>
                            <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:T.muted,marginBottom:4}}>theoryQuestions / {r.id} · {r.subject} {r.topic?`· ${r.topic}`:""} {r.year?`· ${r.year}`:""}{r.paperNumber?` · Paper ${r.paperNumber}`:""}</div>
                            <div style={{fontSize:12,color:T.text,marginBottom:6,lineHeight:1.5}}>{r.question||"(empty)"}{r.question.length>=120?"…":""}</div>
                            <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.danger}}>{r.issues}</div>
                          </div>
                        ))}
                        {theoryAuditResults.length>150&&(
                          <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,textAlign:"center",padding:"12px 0"}}>
                            + {theoryAuditResults.length-150} more not shown — fix the top ones first, then re-run.
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            )}

            <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.muted}40`,textAlign:"center",margin:"24px 0",lineHeight:1.8,letterSpacing:"0.08em"}}>
              LIVE FROM FIRESTORE · ONLY VISIBLE TO FOUNDER ACCOUNT
              {stats.testAccountCount>0&&<><br/>{stats.testAccountCount} test account{stats.testAccountCount!==1?"s":""} excluded from stats above</>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ─── PROFILE ──────────────────────────────────────────────────────────────────
// ─── EDIT PROFILE SCREEN ─────────────────────────────────────────────────────
function EditProfileScreen({user,onBack,onSave,dark,setDark,T,showToast}){
  const[name,setName]=useState(user.name||"");
  const[prepMode,setPrepMode]=useState(user.preparationMode||(user.examTracks?.length>1?"BOTH":(user.examTrack||"JUPEB")));
  const[course,setCourse]=useState(user.course||"");
  const[targetUni,setTargetUni]=useState(user.targetUniversity||"");
  const[subjects,setSubjects]=useState(user.subjectsByTrack?.JUPEB?.length?user.subjectsByTrack.JUPEB:(user.examTrack!=="JAMB"?(user.subjects||[]):[]));
  const[jambSubjects,setJambSubjects]=useState(user.subjectsByTrack?.JAMB?.length?user.subjectsByTrack.JAMB:(user.examTrack==="JAMB"&&user.subjects?.length?user.subjects:["Use of English"]));
  const[uniSearch,setUniSearch]=useState("");
  const[howHeard,setHowHeard]=useState(user.referralSource||"");
  const[saving,setSaving]=useState(false);
  const[step,setStep]=useState(0);

  const group=Object.entries(COURSE_GROUPS).find(([,g])=>g.courses.includes(course))?.[0]||"Sciences";
  const availableSubjects=COURSE_GROUPS[group]?.subjects||[];
  const jambAvail=EXAM_CONFIG.JAMB.availableSubjects.filter(s=>s!=="Use of English");

  useEffect(()=>{
    setSubjects(prev=>prev.filter(s=>availableSubjects.includes(s)));
  },[group]);

  const requiredPoints=targetUni&&course?getRequiredPoints(targetUni,course):(user.requiredPoints||13);
  const uniSearchResults=useMemo(()=>searchUniversities(uniSearch,course||null),[uniSearch,course]);
  const jupebUniResults=uniSearchResults.filter(u=>u.acceptsJUPEB);
  const nonJupebUniHit=uniSearchResults.filter(u=>!u.acceptsJUPEB);
  const currentUniData=UNIVERSITIES_DATA.find(u=>u.shortName===targetUni);

  const profileEdits=user.profileEdits||0;
  const signedUpAt=user.createdAt?.toDate?.()||new Date(user.createdAt||Date.now());
  const hoursOld=(Date.now()-signedUpAt.getTime())/(1000*60*60);
  const isFree=profileEdits===0||hoursOld<24;

  const toggleSubject=s=>{
    if(subjects.includes(s))setSubjects(prev=>prev.filter(x=>x!==s));
    else if(subjects.length<3)setSubjects(prev=>[...prev,s]);
  };
  const toggleJambSubject=s=>{
    if(s==="Use of English")return;
    if(jambSubjects.includes(s))setJambSubjects(prev=>prev.filter(x=>x!==s));
    else if(jambSubjects.length<4)setJambSubjects(prev=>[...prev,s]);
  };

  const subjectsValid=prepMode==="JUPEB"?subjects.length===3:prepMode==="JAMB"?jambSubjects.length===4:(subjects.length===3&&jambSubjects.length===4);
  const canSave=Boolean(name.trim()&&course&&targetUni&&subjectsValid);

  const doSave=async()=>{
    if(!canSave)return;
    setSaving(true);
    try{
      const activeTrack=prepMode==="JAMB"?"JAMB":(prepMode==="JUPEB"?"JUPEB":(user.examTrack||"JUPEB"));
      const pathResult=await saveLearnerOnboardingAndPaths(user.uid,{
        name:name.trim(),
        course,
        group,
        preparationMode:prepMode,
        activeExamTrack:activeTrack,
        jupebSubjects:prepMode==="JAMB"?[]:subjects,
        jambSubjects:prepMode==="JUPEB"?[]:jambSubjects,
        targetPoints:requiredPoints,
        targetUniversity:targetUni,
        requiredPoints,
        referralSource:howHeard||user.referralSource||null,
      });
      await updateLearnerProfileFields(user.uid,{
        profileEdits:profileEdits+1,
        lastProfileEdit:new Date().toISOString(),
      });
      const updated={
        ...user,
        ...pathResult,
        profileEdits:profileEdits+1,
        name:name.trim(),
        course,
        group,
        targetUniversity:targetUni,
        targetPoints:requiredPoints,
        requiredPoints,
      };
      onSave(updated);
      showToast("Profile & Exam Tracks updated ✓","success");
    }catch(e){showToast("Failed to save. Try again.","error");}
    finally{setSaving(false);}
  };

  const handleSaveWithPayment=async()=>{
    if(!canSave)return;
    if(isFree){doSave();return;}
    try{
      showToast("Opening secure Paystack checkout…","info");
      const {data:{session}}=await supabase.auth.getSession();
      const token=session?.access_token||"";
      if(!token){showToast("Please sign in again to continue.","error");return;}
      const res=await fetch("/api/create-subscription",{
        method:"POST",
        headers:{"Content-Type":"application/json","Authorization":`Bearer ${token}`},
        body:JSON.stringify({
          purpose:"subject_change",
          examTrack:user.examTrack||"JUPEB",
          callbackUrl:`${window.location.origin}/?purpose=subject_change`
        })
      });
      const data=await res.json().catch(()=>({}));
      if(!res.ok||!data?.authorizationUrl){
        showToast(data?.error||"Could not open Paystack checkout. Please try again.","error");
        return;
      }
      if(data.reference)localStorage.setItem("cq_pending_ref",data.reference);
      localStorage.setItem("cq_pending_purpose","subject_change");
      window.location.href=data.authorizationUrl;
    }catch{
      showToast("Network error opening Paystack. Please check your connection.","error");
    }
  };

  return(
    <div className="screen-enter" style={{minHeight:"100dvh",background:"#FFFCF3",color:"#0B4644",paddingBottom:100,fontFamily:"'Onest',sans-serif"}}>
      {/* Header */}
      <div style={{background:"#FFFFFF",padding:"18px 20px 16px",borderBottom:"1px solid #E4E8E3"}}>
        <div style={{maxWidth:640,margin:"0 auto"}}>
          <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:8}}>
            <button onClick={onBack} className="btn-press" style={{background:"none",border:"none",cursor:"pointer",color:"#0B4644",padding:0,display:"inline-flex",alignItems:"center",gap:5,fontFamily:"'Onest',sans-serif",fontSize:14,fontWeight:700}}>
              <ChevronLeft size={18} strokeWidth={2.5}/> <span>Back</span>
            </button>
          </div>
          <div style={{fontSize:28,fontWeight:800,color:"#0B4644",letterSpacing:"-0.025em",lineHeight:1.1}}>Edit Profile<span className="cq-gold-dot">.</span></div>
          <div style={{fontSize:13,fontWeight:700,color:isFree?"#16684A":"#D99B00",marginTop:4}}>
            {isFree?"Free setup edit available":"₦500 to save setup changes"}
          </div>
        </div>
      </div>

      {!isFree&&(
        <div style={{maxWidth:640,margin:"16px auto 0",padding:"0 18px"}}>
          <div style={{padding:"14px 16px",background:"#FFFDF6",border:"1.5px solid #FAB008",borderRadius:16}}>
            <div style={{fontSize:11.5,fontWeight:800,color:"#D99B00",letterSpacing:"0.06em",marginBottom:4}}>PROFILE CHANGE — ₦500</div>
            <div style={{fontSize:13.5,color:"#56645E",lineHeight:1.5}}>You have already used your complimentary profile edit. Additional setup changes cost ₦500 to prevent account sharing.</div>
          </div>
        </div>
      )}

      <div style={{padding:"20px 18px",maxWidth:640,margin:"0 auto"}}>

        {/* Name */}
        <div style={{marginBottom:22}}>
          <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.07em",marginBottom:8}}>YOUR NAME</div>
          <input value={name} onChange={e=>setName(e.target.value)} placeholder="Full name"
            style={{width:"100%",padding:"14px 16px",background:"#FFFFFF",border:"1.5px solid #E4E8E3",borderRadius:14,color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:15,fontWeight:600,outline:"none",boxSizing:"border-box"}}/>
        </div>

        {/* Course */}
        <div style={{marginBottom:22}}>
          <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.07em",marginBottom:8}}>TARGET COURSE</div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
            {ALL_COURSES.map(c=>{
              const sel=course===c;
              return(
                <button key={c} onClick={()=>setCourse(c)}
                  style={{padding:"11px 13px",borderRadius:12,border:sel?"2px solid #0B4644":"1.5px solid #E4E8E3",background:sel?"#0B4644":"#FFFFFF",color:sel?"#FFFFFF":"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:13,fontWeight:sel?800:600,cursor:"pointer",textAlign:"left"}}>
                  {c}
                </button>
              );
            })}
          </div>
        </div>

        {/* University */}
        <div style={{marginBottom:22}}>
          <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.07em",marginBottom:8}}>TARGET UNIVERSITY</div>

          {targetUni&&(
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"12px 14px",marginBottom:10,background:"#E8F3EC",border:"1.5px solid #16684A",borderRadius:14}}>
              <span style={{fontSize:13.5,color:"#0B4644",fontWeight:800}}>✓ {targetUni}{currentUniData?` — ${currentUniData.name}`:""}</span>
              <button onClick={()=>setTargetUni("")} style={{background:"none",border:"none",color:"#0B4644",cursor:"pointer",fontSize:16,fontWeight:800}}>✕</button>
            </div>
          )}

          <div style={{position:"relative",marginBottom:10}}>
            <input value={uniSearch} onChange={e=>setUniSearch(e.target.value)}
              placeholder="Search by name, city, or abbreviation…"
              style={{width:"100%",background:"#FFFFFF",border:"1.5px solid #E4E8E3",borderRadius:14,padding:"13px 14px 13px 40px",fontSize:14,color:"#0B4644",outline:"none",fontFamily:"'Onest',sans-serif",boxSizing:"border-box"}}/>
            <div style={{position:"absolute",left:13,top:"50%",transform:"translateY(-50%)",color:"#56645E",pointerEvents:"none",display:"flex",alignItems:"center"}}>
              <Search size={16} strokeWidth={2.3}/>
            </div>
            {uniSearch&&(
              <button onClick={()=>setUniSearch("")} style={{position:"absolute",right:10,top:"50%",transform:"translateY(-50%)",background:"none",border:"none",color:"#56645E",cursor:"pointer",fontSize:15,lineHeight:1}}>✕</button>
            )}
          </div>

          {nonJupebUniHit.length>0&&uniSearch.length>=2&&(
            <div style={{marginBottom:10,padding:"12px 14px",background:"#FFFDF6",border:"1.5px solid #F2D794",borderRadius:14}}>
              {nonJupebUniHit.map(u=>(
                <div key={u.shortName} style={{display:"flex",alignItems:"flex-start",gap:8,fontSize:13,color:"#0B4644",lineHeight:1.5}}>
                  <AlertTriangle size={15} color="#D99B00" style={{flexShrink:0,marginTop:2}}/>
                  <span><strong>{u.shortName}:</strong> {u.jupebWarning}</span>
                </div>
              ))}
            </div>
          )}

          <div style={{maxHeight:260,overflowY:"auto",display:"flex",flexDirection:"column",gap:6,background:"#FFFFFF",border:"1.5px solid #E4E8E3",borderRadius:16,padding:10}}>
            {jupebUniResults.length===0
              ?<div style={{fontSize:13,color:"#56645E",textAlign:"center",padding:16}}>No matches — try a different search.</div>
              :jupebUniResults.map(u=>{
                const sel=targetUni===u.shortName;
                return(
                  <button key={u.shortName} onClick={()=>{setTargetUni(u.shortName);setUniSearch("");}}
                    style={{padding:"10px 13px",borderRadius:12,border:sel?"2px solid #16684A":"1px solid #EEF2EE",background:sel?"#F6FBF7":"#FFFFFF",color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:13.5,fontWeight:sel?800:600,cursor:"pointer",textAlign:"left",display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}>
                    <span style={{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{u.shortName} <span style={{color:"#56645E",fontWeight:500}}>· {u.location}</span></span>
                    {u.courses[course]&&<span style={{flexShrink:0,color:"#16684A",fontWeight:800,fontSize:12}}>{u.courses[course].minPoints} pts</span>}
                  </button>
                );
              })
            }
          </div>
        </div>

        {/* How heard */}
        <div style={{marginBottom:22}}>
          <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.07em",marginBottom:8}}>HOW DID YOU HEAR ABOUT US?</div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
            {HEARD_OPTIONS.map(h=>{
              const sel=howHeard===h;
              return(
                <button key={h} onClick={()=>setHowHeard(h)}
                  style={{padding:"11px 13px",borderRadius:12,border:sel?"2px solid #0B4644":"1.5px solid #E4E8E3",background:sel?"#0B4644":"#FFFFFF",color:sel?"#FFFFFF":"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:13,fontWeight:sel?800:600,cursor:"pointer",textAlign:"left"}}>
                  {h}
                </button>
              );
            })}
          </div>
        </div>

        {/* Exam Track & Subjects */}
        <div style={{marginBottom:22}}>
          <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.07em",marginBottom:8}}>EXAM PREPARATION TRACK</div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8}}>
            {[
              {id:"JUPEB",label:"JUPEB Only"},
              {id:"JAMB",label:"JAMB Only"},
              {id:"BOTH",label:"Both Exams"},
            ].map(opt=>{
              const sel=prepMode===opt.id;
              return(
                <button key={opt.id} type="button" onClick={()=>setPrepMode(opt.id)}
                  style={{padding:"11px 8px",borderRadius:12,border:sel?"2px solid #0B4644":"1.5px solid #E4E8E3",background:sel?"#0B4644":"#FFFFFF",color:sel?"#FFFFFF":"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:13,cursor:"pointer",fontWeight:sel?800:600}}>
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {(prepMode==="JUPEB"||prepMode==="BOTH")&&(
          <div style={{marginBottom:24}}>
            <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.07em",marginBottom:4}}>YOUR 3 JUPEB SUBJECTS</div>
            <div style={{fontSize:12.5,color:"#56645E",marginBottom:10}}>{subjects.length} of 3 selected · based on your course group</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
              {availableSubjects.map(s=>{
                const sel=subjects.includes(s);
                const disabled=!sel&&subjects.length>=3;
                return(
                  <button key={s} onClick={()=>!disabled&&toggleSubject(s)}
                    style={{padding:"12px 14px",borderRadius:14,border:sel?"2px solid #16684A":"1.5px solid #E4E8E3",background:sel?"#F6FBF7":"#FFFFFF",color:disabled?"#9AA6A0":"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:13.5,fontWeight:sel?800:600,cursor:disabled?"not-allowed":"pointer",textAlign:"left",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                    <span>{s}</span>
                    {sel&&<span style={{color:"#16684A",fontWeight:800}}>✓</span>}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {(prepMode==="JAMB"||prepMode==="BOTH")&&(
          <div style={{marginBottom:28}}>
            <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.07em",marginBottom:4}}>YOUR 4 JAMB UTME SUBJECTS</div>
            <div style={{fontSize:12.5,color:"#56645E",marginBottom:10}}>{jambSubjects.length} of 4 selected · Use of English is compulsory</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
              <button type="button" disabled
                style={{padding:"12px 14px",borderRadius:14,border:"2px solid #FAB008",background:"#FFFDF6",color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:13.5,fontWeight:800,textAlign:"left",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                <span>Use of English</span>
                <span style={{color:"#D99B00"}}>✓</span>
              </button>
              {jambAvail.map(s=>{
                const sel=jambSubjects.includes(s);
                const disabled=!sel&&jambSubjects.length>=4;
                return(
                  <button key={s} onClick={()=>!disabled&&toggleJambSubject(s)}
                    style={{padding:"12px 14px",borderRadius:14,border:sel?"2px solid #16684A":"1.5px solid #E4E8E3",background:sel?"#F6FBF7":"#FFFFFF",color:disabled?"#9AA6A0":"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:13.5,fontWeight:sel?800:600,cursor:disabled?"not-allowed":"pointer",textAlign:"left",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                    <span>{s}</span>
                    {sel&&<span style={{color:"#16684A",fontWeight:800}}>✓</span>}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Save button */}
        <BtnPrimary onClick={handleSaveWithPayment} disabled={!canSave} loading={saving}>
          {isFree?"Save Changes →":"Pay ₦500 & Save →"}
        </BtnPrimary>

        {!isFree&&(
          <div style={{fontSize:12,color:"#56645E",textAlign:"center",marginTop:12,lineHeight:1.6}}>
            Charged to prevent account sharing · Contact support if you need help
          </div>
        )}
      </div>
    </div>
  );
}


// ─── THEORY GRADING PERSISTENCE ────────────────────────────────────────────
// Phase 1 of Learning_Engine_Architecture_v1.md applied to Theory (deliberately
// scoped down from the full doc — see conversation 2026-08-05): just make sure
// no grading result or API call is ever wasted. Concept-level caching and the
// "Keep Learning" follow-up layer are explicitly deferred to Phase 2/3.
//
// One doc per question, under users/{uid}/theoryGrades/{questionId} — a
// per-user subcollection, same convention as the existing mastery/ and
// theoryHistory/ subcollections in firestore.rules (allow read,write if
// request.auth.uid==uid), rather than a new top-level collection needing its
// own rule shape. Requires adding a theoryGrades match block alongside those
// two in firestore.rules — see chat.
//
// Before calling /api/grade-theory, check this doc: if promptVersion matches
// AND the submitted answer is byte-identical to what was last graded (via
// answerHash), reuse the stored result — no Gemini call, no credit spent.
// Bumping THEORY_GRADING_PROMPT_VERSION (e.g. after a rubric change) makes
// every existing cache entry stop matching, so it regenerates naturally on
// next grade — old entries are never mutated or force-deleted, same pattern
// as AI_TUTOR_PROMPT_VERSION above.
const THEORY_GRADING_PROMPT_VERSION = 1;

// Cheap, deterministic, non-cryptographic fingerprint — only used to detect
// "did the student's submitted answer change since last time", not for any
// security purpose. Covers text content and, for photo answers, the base64
// payload itself (so a re-taken photo of the same page still gets treated as
// a fresh answer if the bytes differ even slightly).
function hashTheoryAnswer(text, photo) {
  const raw = (text || "") + "|" + (photo?.base64 || "");
  let h = 0;
  for (let i = 0; i < raw.length; i++) {
    h = (Math.imul(31, h) + raw.charCodeAt(i)) | 0;
  }
  return String(h);
}

// ─── SUB-QUESTION TEXT — readable sub-part layout ──────────────────────────
// JUPEB theory sub-questions are frequently multi-part within one part, e.g.
// (A) contains "(i) State X. [1 mark] (ii) State Y. [1 mark] (iii) Show Z.
// [2 marks]" as one dense run-on paragraph — that's exactly what students
// found hard to scan (2026-08-06 feedback). This is a display-only parser:
// it never touches Firestore data, just detects the existing (i)/(ii)/(iii)
// numbering already present in the source text and lays each one out as its
// own row with its own mark badge. Falls back to the original single-block
// render untouched for any sq.text that doesn't have 2+ such markers — most
// short sub-questions don't, and should look exactly as they did before.
// Parses "(i) ... (ii) ... (iii) ..." roman-numeral sub-items out of a part's
// stored text, e.g. sq.text for part (B) of the race-car question. Returns
// {stem, parts} — `stem` is whatever text comes BEFORE the first roman
// numeral (e.g. "A race car moves such that its position is given as
// X = 0.75t^n + 5.0t + 1. Find:") and must be shown once, above the list;
// dropping it silently (the previous behavior — this function used to return
// just the array) is a real data-loss bug, not a missing-database-content
// issue: the stem text IS present in sq.text, this function was just
// discarding everything before the first `(i)` match instead of keeping it.
function parseRomanSubParts(text){
  if(!text)return null;
  const ROMAN=/\((i{1,3}|iv|v|vi{0,3}|ix|x)\)/gi;
  const matches=[...text.matchAll(ROMAN)];
  if(matches.length<2)return null;
  const stem=text.slice(0,matches[0].index).trim();
  const parts=[];
  for(let i=0;i<matches.length;i++){
    const label=matches[i][0];
    const start=matches[i].index+label.length;
    const end=i+1<matches.length?matches[i+1].index:text.length;
    let content=text.slice(start,end).trim();
    const markMatch=content.match(/\[\s*(\d+)\s*marks?\s*\]\s*$/i);
    let marks=null;
    if(markMatch){marks=markMatch[1];content=content.slice(0,markMatch.index).trim();}
    parts.push({label,content,marks});
  }
  return{stem,parts};
}
function SubQuestionText({text,T}){
  const parsed=parseRomanSubParts(text);
  if(!parsed){
    return <div style={{fontSize:14,lineHeight:1.6,color:T.text}}>{renderMathText(text,T)}</div>;
  }
  const{stem,parts}=parsed;
  return(
    <div style={{display:"flex",flexDirection:"column",gap:10}}>
      {stem&&(
        <div style={{fontSize:14,lineHeight:1.6,color:T.text}}>{renderMathText(stem,T)}</div>
      )}
      {parts.map((p,i)=>(
        <div key={i} style={{display:"flex",gap:8,alignItems:"flex-start"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:11,fontWeight:700,color:T.gold,flexShrink:0,minWidth:22,paddingTop:1}}>{p.label}</span>
          <div style={{flex:1,fontSize:14,lineHeight:1.6,color:T.text}}>
            {renderMathText(p.content,T)}
            {p.marks&&(
              <span style={{marginLeft:8,fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,whiteSpace:"nowrap"}}>
                [{p.marks} mark{p.marks==="1"?"":"s"}]
              </span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

// Per-subject identity for the Theory setup screen — a plain list of subject
// names read the same regardless of which one, so a curious student had
// nothing to visually latch onto. Icon + one-line description gives each
// subject its own presence without introducing any color outside the
// existing gold/green brand tokens.
const THEORY_SUBJECT_META={
  Physics:{icon:Atom,blurb:"Mechanics, waves, electricity & more"},
  Chemistry:{icon:FlaskConical,blurb:"Organic, inorganic & physical chemistry"},
  Mathematics:{icon:Calculator,blurb:"Pure maths, statistics & mechanics"},
  Biology:{icon:Leaf,blurb:"Cell biology, genetics, ecology & more"},
};
const theorySubjectMeta=s=>THEORY_SUBJECT_META[s]||{icon:BookOpen,blurb:"Past JUPEB theory questions"};

// ─── THEORY SCREEN ────────────────────────────────────────────────────────────
function TheoryScreen({user,initialConfig=null,onEnd,onBack,T,onUpgrade}){
  useKatexReady();
  const[phase,setPhase]=useState(initialConfig?.subject?"loading_direct":"setup");
  const[subject,setSubject]=useState(initialConfig?.subject||user.subjects?.[0]||"Physics");
  const[year,setYear]=useState(initialConfig?.year||"all");
  const[paper,setPaper]=useState(0);
  const[questions,setQuestions]=useState([]);
  const[loading,setLoading]=useState(false);
  const[err,setErr]=useState("");
  const[idx,setIdx]=useState(0);
  const[marks,setMarks]=useState({});
  const[revealed,setRevealed]=useState(new Set());
  const[result,setResult]=useState(null);
  const[lightboxUrl,setLightboxUrl]=useState(null);
  const[availableCount,setAvailableCount]=useState(null);
  const[countLoading,setCountLoading]=useState(false);
  const[timeLeft,setTimeLeft]=useState(0);
  const[timerMode,setTimerMode]=useState("countdown"); // countdown | countup — decided at load time based on total marks
  const[elapsedSeconds,setElapsedSeconds]=useState(0);
  const[gradingProgress,setGradingProgress]=useState({current:0,total:0});
  const[gradingCurrent,setGradingCurrent]=useState(false); // true while THIS question is being graded, immediate-feedback flow
  const[hasReachedReview,setHasReachedReview]=useState(false);
  const[expandedSummaryQ,setExpandedSummaryQ]=useState(null);
  const[showTheoryShare,setShowTheoryShare]=useState(false);

  useEffect(()=>{
    if(phase!=="summary")return;
    const t=setTimeout(()=>setShowTheoryShare(true),1400);
    return ()=>clearTimeout(t);
  },[phase]);
  const startRef=useRef(Date.now());
  const timerRef=useRef(null);

  // ── AI GRADING STATE ──
  // aiCreditsLeft: undefined field on premium users defaults to 30 (grandfathers
  // existing premium in), free users default to 0 — meaning free tier NEVER
  // attempts AI grading and goes straight to the existing manual self-mark UI.
  const aiCreditsLeft=user.aiCredits??(user.isPremium?30:0);
  const canUseAI=user.isPremium&&aiCreditsLeft>0;
  const[gradedResults,setGradedResults]=useState({});   // qId -> AI response
  const[aiError,setAiError]=useState({});               // qId -> true, falls back to manual
  const[answerText,setAnswerText]=useState({});          // qId -> typed text
  const[answerPhoto,setAnswerPhoto]=useState({});        // qId -> {base64,mimeType,previewUrl}
  const[followUpUsed,setFollowUpUsed]=useState({});      // qId -> true, one follow-up only
  const[followUpText,setFollowUpText]=useState({});      // qId -> clarification string
  const[followUpLoading,setFollowUpLoading]=useState(false);
  // "qId-part" -> true. Lets a student expand the real stored model answer
  // per part underneath the AI's one-sentence verdict, addressing the
  // "we're not walking through what we got wrong" feedback complaint without
  // any backend/prompt change — the model answer was already sent to Gemini
  // as the grading rubric (see gradeOneQuestion's `parts` build), just never
  // shown back to the student. Collapsed by default, same lazy pattern as
  // TopicNotesButton elsewhere on this screen.
  const[expandedModelAnswer,setExpandedModelAnswer]=useState({});
  const[rubricChecks,setRubricChecks]=useState({});     // "qId-part-idx" -> boolean (Tier 1 interactive rubric point check)
  const[aiDrawerOpen,setAiDrawerOpen]=useState({});     // qId -> boolean (Tier 3 optional AI marker drawer)
  const[sessionSize,setSessionSize]=useState(initialConfig?.sessionSize||2);
  const fileInputRef=useRef(null);

  // Format sub-question part label naturally like a real Nigerian exam paper:
  // "a-i" -> "(a)(i)", "b-ii" -> "(b)(ii)", "a" -> "(a)"
  const formatExamPartLabel=(part)=>{
    if(!part||part==="main")return "";
    const pieces=String(part).toLowerCase().split(/[-_\s]+/).filter(Boolean);
    return pieces.map(p=>`(${p})`).join("");
  };

  // Unwrap PDF hard line-breaks inside sentences, then split ONLY on genuine numbered/roman/bullet items
  const parseRubricPoints=(rawAnswer)=>{
    if(!rawAnswer||!String(rawAnswer).trim())return[];
    // 1. Join hard PDF line wraps where the next line continues the same sentence
    const rawLines=String(rawAnswer).replace(/\r\n/g,"\n").split("\n").map(l=>l.trim()).filter(Boolean);
    const unwrapped=[];
    for(const line of rawLines){
      const startsNewItem=/^(?:(?:\(?[ivx]+\)|[ivx]+\.)\s+|\(?\d+[.)]\s+|[-*•▪▸]\s+|[A-Z][a-zA-Z\s]{1,22}:)/i.test(line);
      if(unwrapped.length>0&&!startsNewItem){
        unwrapped[unwrapped.length-1]+=" "+line;
      }else{
        unwrapped.push(line);
      }
    }
    // 2. Also split inline roman/numbered sub-items (e.g. "i. ... ii. ... iii. ...") onto upright lines
    let joined=unwrapped.join("\n")
      .replace(/\s+(?=(?:ii|iii|iv|v)\.\s+)/gi,"\n")
      .replace(/\s+(?=\((?:ii|iii|iv|v)\)\s+)/gi,"\n")
      .replace(/\s+(?=\d+\.\s+[A-Z])/g,"\n");
    const items=joined.split("\n").map(s=>s.trim()).filter(s=>s.length>1);
    return items.length>0?items:[String(rawAnswer).trim()];
  };

  // Tier 2 client-side Keyword & Formula Spotter (₦0 AI cost)
  const spotExaminerTerms=(modelText,draftText)=>{
    if(!modelText||!draftText||draftText.trim().length<4)return null;
    const STOP=new Set(["that","this","with","from","have","will","your","they","their","there","which","when","where","what","were","been","being","into","only","also","more","most","some","such","than","then","them","these","those","each","both","very","just","over","under","between","through","during","before","after","above","below","while","about","against","because","therefore","however","hence","thus","using","used","given","find","show","state","define","explain","calculate","determine","value","values","marks","mark","part","answer","equal","equals"]);
    const tokens=String(modelText).toLowerCase().match(/[a-z]{4,}|\d+(?:\.\d+)?/g)||[];
    const uniqueTerms=[...new Set(tokens.filter(w=>!STOP.has(w)))].slice(0,10);
    if(uniqueTerms.length<2)return null;
    const draftLower=String(draftText).toLowerCase();
    const matched=uniqueTerms.filter(t=>draftLower.includes(t));
    return{matchedCount:matched.length,totalCount:uniqueTerms.length,matchedTerms:matched.slice(0,5)};
  };

  // Looks up the actual stored model answer for a given graded part, so it
  // can be shown to the student on demand. Mirrors the exact same lookup
  // gradeOneQuestion already does when building the `parts` payload (see
  // qn.subQuestions?.length fallback to the single qn.answer), so this stays
  // in sync with whatever was actually graded.
  const getModelAnswerForPart=(qn,part)=>{
    const subParts=qn.subQuestions?.length?qn.subQuestions:[{part:"main",answer:qn.answer}];
    const match=subParts.find(sq=>sq.part===part)||subParts[0];
    return match?.answer||"";
  };

  const YEARS=[2019,2020,2021,2022,2024,2025];

  // Subjects confirmed to actually have Theory (essay/structured) content in
  // Firestore, based on which past-paper source PDFs have been transcribed
  // into theoryQuestions so far. user.subjects includes every subject the
  // student is registered for (MCQ + Theory both), which is wider than what
  // Theory practice actually has behind it — e.g. Literature in English has
  // objective questions but zero Theory questions right now, so it was being
  // offered as a Theory subject and silently dead-ending every student who
  // picked it, for every year, with no way to tell it apart from a real
  // "wrong year" miss. Filtering here instead of just showing the empty-state
  // message means students never see a subject they can't actually use.
  //
  // CRS, Islamic Religious Studies, and Literature in English added
  // 2026-08-09 after closing their content gaps (naming-fix rename +
  // 98 new model-answer docs across 2019/2020/2021/2022/2024) — all three
  // now have full 2019-2022,2024-2025 coverage, verified via
  // theoryCoverageReport.cjs against live Firestore, not just known
  // transcription work.
  //
  // Accounting and Business Studies are NOT added yet — they have partial
  // content (2021,2022,2024,2025) but are still missing 2019/2020, so
  // leaving them out for now rather than half-offering a subject.
  //
  // ⚠️ This list should be re-verified against a live distinct-subject query
  // on theoryQuestions once Firestore quota resets — it's built from known
  // transcription work, not a direct DB read, so treat it as "confirmed good"
  // rather than "confirmed complete." Add a subject here only once real
  // Theory content for it has actually been added.
  const THEORY_CONTENT_SUBJECTS=useMemo(()=>new Set([
    "Mathematics","Physics","Chemistry","Agricultural Science",
    "Biology","Economics","Government","Geography",
    "CRS","Islamic Religious Studies","Literature in English"
  ]),[]);
  const subjectList=(user.subjects||[]).filter(s=>THEORY_CONTENT_SUBJECTS.has(s));

  // Docs with confirmed broken question content (empty, raw table data,
  // truncated, merged multiple questions, or OCR corruption), held out of
  // live sessions until real content is restored. The original 116 found on
  // 2026-07-29/30 are now fixed/deleted (see theory-fix-progress.csv) and
  // removed from this list. Add new confirmed-broken docIds here as they're
  // found during testing — use find-by-snippet.cjs to get the exact docId,
  // never guess.
  const KNOWN_BROKEN_THEORY_IDS=useMemo(()=>new Set([
    "PHY-2020-T005","CHE-2024-T004"
  ]),[]);

  // Live count of available questions for the current subject+year from Supabase
  useEffect(()=>{
    if(!subject){setAvailableCount(null);return;}
    let cancelled=false;
    setCountLoading(true);
    fetchQuestionsFromSupabase(subject,"JUPEB")
      .then(allQs=>{
        if(cancelled)return;
        let qs=(allQs||[]).filter(q=>(q.examType==="THEORY"||q.type==="theory")&&!KNOWN_BROKEN_THEORY_IDS.has(q.id));
        if(year!=="all")qs=qs.filter(q=>String(q.year)===String(year));
        setAvailableCount(qs.length);
      })
      .catch(()=>{if(!cancelled)setAvailableCount(null);})
      .finally(()=>{if(!cancelled)setCountLoading(false);});
    return()=>{cancelled=true;};
  },[subject,year]);

  const loadQs=async(overrideSub,overrideYr,overrideSize)=>{
    const targetSub=overrideSub||subject;
    const targetYr=overrideYr??year;
    const targetSize=overrideSize??sessionSize;
    if(!targetSub){setErr("Select a subject first");setPhase("setup");return;}
    setLoading(true);setErr("");
    try{
      const allQs=await fetchQuestionsFromSupabase(targetSub,"JUPEB");
      let qs=(allQs||[])
        .filter(q=>q.examType==="THEORY"||q.type==="theory")
        .map(q=>({
          ...q,
          subQuestions:(q.subQuestions||[]).map(sq=>({
            ...sq,
            text:sq.text||sq.question||"",
            answer:sq.answer||sq.modelAnswer||sq.markingGuide||"",
          })),
          answer:q.answer||q.modelAnswer||q.markingGuide||"",
        }));
      if(targetYr!=="all")qs=qs.filter(q=>String(q.year)===String(targetYr));
      if(paper!==0)qs=qs.filter(q=>q.paperNumber===paper);
      qs=qs.filter(q=>!KNOWN_BROKEN_THEORY_IDS.has(q.id));
      // Fallback to all years if selected year had 0 questions
      if(!qs.length&&targetYr!=="all"){
        qs=(allQs||[])
          .filter(q=>(q.examType==="THEORY"||q.type==="theory")&&!KNOWN_BROKEN_THEORY_IDS.has(q.id))
          .map(q=>({
            ...q,
            subQuestions:(q.subQuestions||[]).map(sq=>({
              ...sq,
              text:sq.text||sq.question||"",
              answer:sq.answer||sq.modelAnswer||sq.markingGuide||"",
            })),
            answer:q.answer||q.modelAnswer||q.markingGuide||"",
          }));
      }
      if(!qs.length){setErr("No theory questions found for this subject.");setPhase("setup");setLoading(false);return;}
      if(targetSize>0&&qs.length>targetSize){
        qs=[...qs].sort(()=>Math.random()-0.5).slice(0,targetSize);
      }
      setQuestions(qs);setIdx(0);setMarks({});setRevealed(new Set());
      setGradedResults({});setAiError({});setAnswerText({});setAnswerPhoto({});
      setFollowUpUsed({});setFollowUpText({});setHasReachedReview(false);
      setRubricChecks({});setAiDrawerOpen({});
      startRef.current=Date.now();
      // Internal pacing assumption for practice purposes — not an official JUPEB timing figure.
      // 90 seconds per mark, floor of 10 minutes. Above ~150 total marks this produces
      // multi-hour countdowns that are unusable, so large sets switch to counting up instead —
      // a countdown implies racing a penalty, which doesn't hold for open-ended batch writing.
      const totalMarksForTiming=qs.reduce((sum,qn)=>sum+(qn.subQuestions?.length
        ?qn.subQuestions.reduce((s,sq)=>s+(sq.marks||1),0)
        :(qn.totalMarks||10)),0);
      if(totalMarksForTiming<=150){
        setTimerMode("countdown");
        setTimeLeft(Math.max(600,Math.round(totalMarksForTiming*90)));
      }else{
        setTimerMode("countup");
        setElapsedSeconds(0);
      }
      setPhase("practice");
    }catch{setErr("Failed to load. Check connection.");}
    finally{setLoading(false);}
  };

  const q=questions[idx];

  const setMark=(qId,part,val)=>setMarks(prev=>({...prev,[qId]:{...(prev[qId]||{}),[part]:val}}));
  const toggleReveal=(qId)=>setRevealed(prev=>{const s=new Set(prev);s.has(qId)?s.delete(qId):s.add(qId);return s;});

  // Resizes to a max dimension and re-encodes as JPEG at reduced quality —
  // keeps handwriting legible while keeping the request well under Vercel's
  // 4.5MB body limit. Confirmed via Vercel logs (2026-08-06) that uncompressed
  // phone-camera photos were hitting 413 Payload Too Large before the
  // grade-theory function even ran — this is the actual fix for that.
  const compressImage=(file,maxDim=1600,quality=0.75)=>new Promise((resolve,reject)=>{
    const img=new Image();
    const url=URL.createObjectURL(file);
    img.onload=()=>{
      URL.revokeObjectURL(url);
      let{width,height}=img;
      if(width>height&&width>maxDim){height=Math.round(height*(maxDim/width));width=maxDim;}
      else if(height>=width&&height>maxDim){width=Math.round(width*(maxDim/height));height=maxDim;}
      const canvas=document.createElement("canvas");
      canvas.width=width;canvas.height=height;
      const ctx=canvas.getContext("2d");
      ctx.drawImage(img,0,0,width,height);
      const dataUrl=canvas.toDataURL("image/jpeg",quality);
      resolve(dataUrl);
    };
    img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error("Could not read image"));};
    img.src=url;
  });

  const handlePhotoSelect=async e=>{
    const file=e.target.files?.[0];
    if(!file||!q)return;
    e.target.value="";
    try{
      const compressedDataUrl=await compressImage(file);
      const base64=compressedDataUrl.split(",")[1];
      setAnswerPhoto(prev=>({...prev,[q.id]:{base64,mimeType:"image/jpeg",previewUrl:compressedDataUrl}}));
    }catch(err){
      console.error("Photo compression failed:",err);
      // Fall back to the original uncompressed read rather than blocking
      // the student entirely — worst case they hit the same 413 as before,
      // not a silent dead end.
      const reader=new FileReader();
      reader.onload=()=>{
        const result=reader.result;
        const base64=String(result).split(",")[1];
        setAnswerPhoto(prev=>({...prev,[q.id]:{base64,mimeType:file.type||"image/jpeg",previewUrl:result}}));
      };
      reader.readAsDataURL(file);
    }
  };

  const gradeOneQuestion=async qn=>{
    const text=(answerText[qn.id]||"").trim();
    const photo=answerPhoto[qn.id];
    if(!text&&!photo)return null;
    const answerHash=hashTheoryAnswer(text,photo);
    const cacheStyle=`theory_grade_${answerHash}`;

    try{
      const cached=await getCachedQuestionAiExplanation(qn.id,cacheStyle,String(THEORY_GRADING_PROMPT_VERSION));
      if(cached&&cached.parts){
        return{...cached,fromCache:true};
      }
    }catch(err){}

    try{
      const parts=(qn.subQuestions?.length?qn.subQuestions:[{part:"main",text:qn.question||"",answer:qn.answer,marks:qn.totalMarks||10}])
        .map(sq=>({part:sq.part,questionText:sq.text||sq.question||"",modelAnswer:sq.answer||sq.modelAnswer||"",maxMarks:sq.marks||qn.totalMarks||10}));
      const questionType=qn.has_diagram?"diagram":(["Physics","Chemistry","Mathematics"].includes(subject)?"numeric":"conceptual");
      const {data:{session}}=await supabase.auth.getSession();
      const token=session?.access_token||"";
      const res=await fetch("/api/grade-theory",{
        method:"POST",headers:{"Content-Type":"application/json","Authorization":`Bearer ${token}`},
        body:JSON.stringify({
          subject,topic:qn.topic||"",questionType,parts,
          studentAnswerText:text||undefined,
          studentAnswerImage:photo?{base64:photo.base64,mimeType:photo.mimeType}:undefined,
        })
      });
      const data=await res.json();
      if(res.status===403){onUpgrade&&onUpgrade("theory_locked");return{error:true};}
      if(!res.ok||data.error||data.fallbackToManual)return{error:true};

      try{
        await setCachedQuestionAiExplanation(qn.id,cacheStyle,String(THEORY_GRADING_PROMPT_VERSION),data);
      }catch(err){}

      return{...data,fromCache:false};
    }catch{return{error:true};}
  };

  const submitCurrentForGrading=async()=>{
    if(!q||gradedResults[q.id]||gradingCurrent)return;
    if(aiCreditsLeft<=0){setAiError(prev=>({...prev,[q.id]:true}));return;}
    setGradingCurrent(true);
    const data=await gradeOneQuestion(q);
    setGradingCurrent(false);
    if(data&&!data.error){
      setGradedResults(prev=>({...prev,[q.id]:data}));
      if(!data.fromCache)updateLearnerProfileFields(user.uid,{aiCredits:Math.max(0,aiCreditsLeft-1)}).catch(()=>{});
    }else{
      setAiError(prev=>({...prev,[q.id]:true}));
    }
  };

  const askFollowUp=async qn=>{
    if(followUpUsed[qn.id])return;
    const graded=gradedResults[qn.id];
    if(!graded)return;
    setFollowUpLoading(true);
    try{
      const {data:{session}}=await supabase.auth.getSession();
      const token=session?.access_token||"";
      const res=await fetch("/api/grade-theory",{
        method:"POST",headers:{"Content-Type":"application/json","Authorization":`Bearer ${token}`},
        body:JSON.stringify({
          subject,topic:qn.topic||"",parts:[{part:"main",modelAnswer:"",maxMarks:1}],
          studentAnswerText:"(follow-up clarification request)",
          isFollowUp:true,priorFeedback:graded.overallFeedback,
        })
      });
      const data=await res.json();
      if(res.ok&&data.clarification)setFollowUpText(prev=>({...prev,[qn.id]:data.clarification}));
    }catch{}
    finally{
      setFollowUpUsed(prev=>({...prev,[qn.id]:true}));
      setFollowUpLoading(false);
    }
  };

  const canNext=()=>{
    if(!q)return false;
    // Unified 3-Tier Theory flow: a student can advance as soon as they either
    // self-check every part against the official examiner rubric (Tier 1 — ₦0 AI cost)
    // OR get Q's optional AI grade (Tier 3).
    if(gradedResults[q.id])return true;
    const sqs=q.subQuestions||[];
    const qm=marks[q.id]||{};
    if(!sqs.length)return !!qm.main;
    return sqs.every(sq=>qm[sq.part]);
  };

  // finish() accepts an explicit results object so runGradingBatch can pass its freshly-computed
  // results directly — reading gradedResults from React state here would risk using a stale
  // snapshot from before the batch's setGradedResults call has actually committed.
  const finish=explicitResults=>{
    const graded=explicitResults||gradedResults;
    clearInterval(timerRef.current);
    const duration=Math.round((Date.now()-startRef.current)/1000);
    let totalM=0,earnedM=0;
    const wrongTopicsSet=new Set();
    let aiGradedCount=0;
    questions.forEach(qn=>{
      const g=graded[qn.id];
      if(g){
        aiGradedCount++;
        totalM+=g.totalPossible||0;
        earnedM+=g.totalAwarded||0;
        if(g.weaknessDetected&&qn.topic&&qn.topic!=="Uncategorized")wrongTopicsSet.add(qn.topic);
        return;
      }
      // Fallback: manual self-marking (free tier, or this question's AI call failed/was skipped)
      const parts=qn.subQuestions?.length?qn.subQuestions:[{part:"main",marks:qn.totalMarks||10}];
      let questionHadWeakness=false;
      parts.forEach(sq=>{
        const m=sq.marks||1;totalM+=m;
        const mk=(marks[qn.id]||{})[sq.part];
        if(mk==="got")earnedM+=m;
        else if(mk==="partial"){earnedM+=m*0.5;questionHadWeakness=true;}
        else if(mk==="missed")questionHadWeakness=true;
      });
      if(questionHadWeakness&&qn.topic&&qn.topic!=="Uncategorized")wrongTopicsSet.add(qn.topic);
    });
    const r={subject,year:year==="all"?"mixed":parseInt(year),paper,questionCount:questions.length,
      totalMarks:totalM,earnedMarks:Math.round(earnedM),
      pct:totalM>0?Math.round((earnedM/totalM)*100):0,
      wrongTopics:[...wrongTopicsSet],aiGradedCount,
      duration,date:new Date().toISOString(),marks};
    setResult(r);onEnd(r);setPhase("summary");
  };

  // Runs the AI grading pass sequentially (one call at a time, never in parallel) — this
  // respects the shared 15-requests-per-minute ceiling across all premium students far
  // better than firing every question's grading call at once.
  const runGradingBatch=async()=>{
    setPhase("grading");
    const answeredQs=questions.filter(qn=>(answerText[qn.id]?.trim()||answerPhoto[qn.id]));
    const toGrade=answeredQs.slice(0,aiCreditsLeft); // never grade more than remaining credits allow
    setGradingProgress({current:0,total:toGrade.length});
    const localResults={};
    const localErrors={};
    let creditsUsed=0;
    for(let i=0;i<toGrade.length;i++){
      const qn=toGrade[i];
      setGradingProgress({current:i+1,total:toGrade.length});
      const data=await gradeOneQuestion(qn);
      if(data&&!data.error){
        localResults[qn.id]=data;
        if(!data.fromCache)creditsUsed++; // cache hits are free — no Gemini call was made
      }
      else{localErrors[qn.id]=true;}
    }
    setGradedResults(localResults);
    setAiError(localErrors);
    if(creditsUsed>0)updateLearnerProfileFields(user.uid,{aiCredits:Math.max(0,aiCreditsLeft-creditsUsed)}).catch(()=>{});
    finish(localResults);
  };

  const handleNext=()=>{
    // Grading now happens per-question as it's answered (see submitCurrentForGrading),
    // not in a batch at the end — so there's no more "Review All Answers" detour for
    // AI-mode users. gradedResults is already fully populated by the time the last
    // question is reached, so finish() has everything it needs either way. The old
    // batch review/grading screens (phase "review"/"grading", runGradingBatch) are
    // left in place below as a dormant fallback rather than deleted, in case a future
    // pass wants to resurrect a "grade the ones I skipped" recovery flow — nothing in
    // the normal flow navigates to them anymore.
    if(idx<questions.length-1){setIdx(i=>i+1);return;}
    finish();
  };

  useEffect(()=>{
    if(phase!=="practice")return;
    timerRef.current=setInterval(()=>{
      if(timerMode==="countdown"){
        setTimeLeft(t=>{
          if(t<=1){
            clearInterval(timerRef.current);
            finish();
            return 0;
          }
          return t-1;
        });
      }else{
        setElapsedSeconds(e=>e+1);
      }
    },1000);
    return()=>clearInterval(timerRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[phase,timerMode]);

  const fmtTime=s=>{
    const h=Math.floor(s/3600),m=Math.floor((s%3600)/60),sec=s%60;
    if(h>0)return `${h}:${String(m).padStart(2,"0")}`;
    return `${String(m).padStart(2,"0")}:${String(sec).padStart(2,"0")}`;
  };
  const displayTime=timerMode==="countdown"?timeLeft:elapsedSeconds;
  const timerIsWarning=timerMode==="countdown"&&timeLeft<300&&timeLeft>=60;
  const timerIsUrgent=timerMode==="countdown"&&timeLeft<60;
  const timerColor=timerIsUrgent?T.danger:timerIsWarning?T.warn:T.gold;
  const timerClass=timerIsUrgent?"timer-urgent":timerIsWarning?"timer-fast":"timer-pulse";

  const activeTheoryTimerColor = timerIsUrgent ? "#C93B2B" : timerIsWarning ? "#D97706" : "#0B4644";

  // Auto-start immediately when launched from TestsScreen or HomeScreen NBS (zero double-setup!)
  const didAutoStartRef=useRef(false);
  useEffect(()=>{
    if(initialConfig?.subject&&!didAutoStartRef.current){
      didAutoStartRef.current=true;
      loadQs(initialConfig.subject,initialConfig.year||"all",initialConfig.sessionSize||2);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);

  if(phase==="loading_direct"){
    return(
      <div style={{minHeight:"100dvh",background:"#FFFCF3",color:"#0B4644",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:24,fontFamily:"'Onest',sans-serif"}}>
        <div style={{width:96,height:96,marginBottom:14}}>
          <QMascotImage pose="attentive" size={256} alt="Q" style={{width:"100%",height:"100%",objectFit:"contain"}}/>
        </div>
        <div style={{fontSize:20,fontWeight:800,color:"#0B4644",marginBottom:4}}>Opening {subject} Paper…</div>
        <div style={{fontSize:13.5,color:"#56645E",fontWeight:500}}>Preparing your official JUPEB questions</div>
      </div>
    );
  }

  // ── SETUP (Redesigned in CrediQ Cream · Forest · Gold) ──
  if(phase==="setup"){
    return(
      <div className="cq-screen-enter" style={{minHeight:"100dvh",background:"#FFFCF3",color:"#0B4644",display:"flex",flexDirection:"column",fontFamily:"'Onest',sans-serif"}}>
        <div style={{padding:"20px 20px 10px",maxWidth:680,margin:"0 auto",width:"100%"}}>
          <button onClick={onBack} className="btn-press" style={{background:"#FFFFFF",border:"1.5px solid #E4E8E3",borderRadius:999,color:"#0B4644",cursor:"pointer",padding:"7px 14px 7px 10px",display:"inline-flex",alignItems:"center",gap:5,fontSize:13.5,fontWeight:700,marginBottom:16}}>
            <ChevronLeft size={16} strokeWidth={2.5}/> <span>Back</span>
          </button>
          <div style={{fontSize:11.5,fontWeight:800,color:"#16684A",letterSpacing:"0.07em",marginBottom:3}}>JUPEB WRITTEN PAPER</div>
          <div style={{fontSize:30,fontWeight:800,color:"#0B4644",letterSpacing:"-0.025em",lineHeight:1.1}}>
            Theory Practice<span className="cq-gold-dot">.</span>
          </div>
        </div>

        <div style={{flex:1,padding:"12px 20px 44px",maxWidth:680,margin:"0 auto",width:"100%",overflowY:"auto"}}>
          {/* 1. Subject Pills */}
          <div style={{marginBottom:20}}>
            <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.07em",marginBottom:10}}>SUBJECT</div>
            <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
              {subjectList.map(s=>{
                const active=subject===s;
                return(
                  <button key={s} type="button" className="btn-press" onClick={()=>setSubject(s)}
                    style={{padding:"10px 16px",borderRadius:999,
                      border:active?"2px solid #0B4644":"1.5px solid #E4E8E3",
                      background:active?"#0B4644":"#FFFFFF",
                      color:active?"#FFFCF3":"#0B4644",
                      cursor:"pointer",fontFamily:"'Onest',sans-serif",fontSize:14,fontWeight:800}}>
                    {s}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Paper Format (2 clear choices instead of 46 overwhelming questions) */}
          <div style={{marginBottom:20}}>
            <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.07em",marginBottom:10}}>PAPER LENGTH</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
              {[
                { size: 2, title: "Quick Practice", sub: "2 questions · ~15 mins", badge: "RECOMMENDED" },
                { size: 4, title: "Full JUPEB Paper", sub: "4 questions · ~40 mins", badge: "EXAM MODE" },
              ].map(opt=>{
                const active=sessionSize===opt.size;
                return(
                  <button key={opt.size} type="button" className="btn-press" onClick={()=>setSessionSize(opt.size)}
                    style={{
                      padding:"15px 14px",borderRadius:18,textAlign:"left",cursor:"pointer",
                      border:active?"2px solid #0B4644":"1.5px solid #E4E8E3",
                      background:active?"#FFFDF6":"#FFFFFF",
                      boxShadow:active?"0 8px 20px rgba(11,70,68,0.08)":"var(--cq-shadow-card)",
                      fontFamily:"'Onest',sans-serif",
                    }}>
                    <div style={{fontSize:10,fontWeight:800,letterSpacing:"0.06em",color:active?"#D99B00":"#7A8983",marginBottom:4}}>
                      {opt.badge}
                    </div>
                    <div style={{fontSize:15.5,fontWeight:800,color:"#0B4644",marginBottom:3}}>{opt.title}</div>
                    <div style={{fontSize:12.5,fontWeight:600,color:"#56645E"}}>{opt.sub}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Compact Exam Year Filter */}
          <div style={{marginBottom:24}}>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:9}}>
              <span style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.07em"}}>PAST YEAR</span>
              {subject&&availableCount!==null&&(
                <span style={{fontSize:12,fontWeight:700,color:availableCount===0?"#C93B2B":"#16684A"}}>
                  {countLoading?"Checking…":availableCount===0?"None for this year":`${availableCount} available`}
                </span>
              )}
            </div>
            <div style={{display:"flex",flexWrap:"wrap",gap:7}}>
              {["all",...YEARS].map(y=>{
                const active=String(year)===String(y);
                return(
                  <button key={y} type="button" className="btn-press" onClick={()=>setYear(String(y))}
                    style={{padding:"8px 14px",borderRadius:999,border:active?"2px solid #0B4644":"1.5px solid #E4E8E3",
                      background:active?"#0B4644":"#FFFFFF",
                      color:active?"#FFFFFF":"#0B4644",cursor:"pointer",
                      fontFamily:"'Onest',sans-serif",fontSize:13,fontWeight:active?800:600}}>
                    {y==="all"?"All Years":y}
                  </button>
                );
              })}
            </div>
          </div>

          {err&&<div style={{background:"#FDECEC",border:"1px solid #F3B7B2",borderRadius:12,padding:"11px 14px",fontSize:13,fontWeight:600,color:"#C93B2B",marginBottom:16}}>{err}</div>}

          <button type="button" className="cq-nbs-cta" onClick={loadQs} disabled={loading||!subject||availableCount===0}
            style={{opacity:(loading||!subject||availableCount===0)?0.55:1,cursor:(loading||!subject||availableCount===0)?"not-allowed":"pointer"}}>
            <span>{loading?"OPENING PAPER…":"OPEN EXAM PAPER"}</span>
            <ChevronRight size={20} strokeWidth={2.5}/>
          </button>
        </div>
      </div>
    );
  }

  // ── PRACTICE (Flagship Classroom-Grade JUPEB Theory Paper — matches StudyScreen craft 1-to-1) ──
  if(phase==="practice"&&q){
    const sqs=q.subQuestions||[];
    const qm=marks[q.id]||{};
    const isRevealed=revealed.has(q.id);
    const markColor={got:"#16684A",partial:"#D97706",missed:"#C93B2B"};
    const markBg={got:"#EEF7F1",partial:"#FDF3D7",missed:"#FDECEC"};
    const markLabel={got:"✓ Full marks",partial:"◐ Partial","missed":"✕ Missed"};
    const currentPhoto=answerPhoto[q.id];
    const isAnswered=canUseAI?!!(answerText[q.id]?.trim()||currentPhoto):false;

    // Split inline roman sub-questions ("i. ... ii. ... iii. ...") onto upright lines
    const splitQuestionSubItems=(rawText)=>{
      if(!rawText)return[];
      const cleaned=String(rawText).replace(/\r\n/g,"\n").trim()
        .replace(/\s+(?=(?:i|ii|iii|iv|v)\.\s+[A-Z])/g,"\n")
        .replace(/\s+(?=\((?:i|ii|iii|iv|v)\)\s+[A-Z])/g,"\n");
      return cleaned.split("\n").map(s=>s.trim()).filter(Boolean);
    };

    return(
      <div className="cq-screen-enter" style={{minHeight:"100dvh",background:"#FFFCF3",color:"#0B4644",display:"flex",flexDirection:"column",fontFamily:"'Onest',sans-serif"}}>
        <div style={{flex:1,padding:"22px 20px 48px",maxWidth:680,margin:"0 auto",width:"100%"}}>
          {/* 1. Clean Cream Top Bar (Round ← Circle + Pill Timer — matches StudyScreen) */}
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:20}}>
            <button type="button" className="btn-press" aria-label="Exit Theory paper"
              onClick={()=>{clearInterval(timerRef.current);onBack();}}
              style={{width:44,height:44,borderRadius:"50%",background:"#FFFFFF",border:"1.5px solid #E4E8E3",
                color:"#0B4644",cursor:"pointer",display:"inline-flex",alignItems:"center",justifyContent:"center",
                boxShadow:"0 2px 8px rgba(11,70,68,0.04)"}}>
              <ChevronLeft size={20} strokeWidth={2.4}/>
            </button>

            <div className={timerClass} style={{display:"inline-flex",alignItems:"center",gap:6,
              background:timerIsUrgent?"#FDECEC":timerIsWarning?"#FDF3D7":"#FFFFFF",
              border:`1.5px solid ${timerIsUrgent?"#F3B7B2":timerIsWarning?"#F2D794":"#E4E8E3"}`,
              borderRadius:999,padding:"8px 15px",fontSize:14,fontWeight:800,color:activeTheoryTimerColor,
              fontVariantNumeric:"tabular-nums",boxShadow:"0 2px 8px rgba(11,70,68,0.04)"}}>
              <BrandClockIcon size={15} color={activeTheoryTimerColor}/>
              <span>{fmtTime(displayTime)}</span>
            </div>
          </div>

          {/* 2. Signature Vertical Tick Progress Bar (matches StudyScreen) */}
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:18}}>
            <div style={{display:"flex",alignItems:"center",gap:5}}>
              {questions.map((_,tIdx)=>{
                const done=tIdx<idx;
                const active=tIdx===idx;
                return(
                  <span key={tIdx} style={{
                    width:active?5:3.5,
                    height:active?22:14,
                    borderRadius:999,
                    background:active?"#0B4644":done?"#16684A":"#D5DDD8",
                    boxShadow:active?"0 0 0 3px rgba(250,176,8,0.42)":"none",
                    transition:"all 200ms ease",
                  }}/>
                );
              })}
            </div>
            <span style={{fontSize:12.5,fontWeight:700,color:"#56645E"}}>
              {q.year?`${q.year} Paper`:"JUPEB Paper"}
            </span>
          </div>

          {/* 3. Editorial Question Title + Gold Accent Bar */}
          <div style={{marginBottom:22}}>
            <div style={{fontSize:13.5,fontWeight:800,color:"#16684A",marginBottom:4}}>
              {subject} · Question {idx+1} of {questions.length}
            </div>
            <h1 style={{fontSize:28,fontWeight:800,color:"#0B4644",lineHeight:1.18,letterSpacing:"-0.025em",margin:"0 0 12px"}}>
              {q.topic&&q.topic!=="Theory"&&q.topic.length<=56?q.topic:`Question ${idx+1}`}<span className="cq-gold-dot">.</span>
            </h1>
            <div style={{width:42,height:4,borderRadius:999,background:"#FAB008"}}/>
          </div>

          {q.question&&q.question.trim()&&sqs.length===0&&(
            <div style={{fontSize:16.5,lineHeight:1.62,fontWeight:500,color:"#0B4644",marginBottom:18,padding:"20px",background:"#FFFFFF",borderRadius:20,border:"1.5px solid #E4E8E3",boxShadow:"var(--cq-shadow-card)",whiteSpace:"pre-wrap"}}>
              {renderMathText(q.question,T)}
            </div>
          )}

          {q.has_diagram&&(
            (q.diagramUrls&&q.diagramUrls.length>1)?(
              <div style={{display:"flex",flexDirection:"column",gap:8,marginBottom:16}}>
                {q.diagramUrls.map((url,i)=>(
                  <button key={url} onClick={()=>setLightboxUrl(url)}
                    style={{width:"100%",padding:"12px 14px",background:"#FFFDF6",
                      border:"1.5px dashed #FAB008",borderRadius:14,cursor:"pointer",
                      display:"flex",alignItems:"center",gap:8,textAlign:"left"}}>
                    <Eye size={16} color="#0B4644" style={{flexShrink:0}}/>
                    <span style={{fontSize:13,color:"#0B4644",fontWeight:700}}>View diagram — page {i+1} of {q.diagramUrls.length}</span>
                  </button>
                ))}
              </div>
            ):q.diagramUrl?(
              <button onClick={()=>setLightboxUrl(q.diagramUrl)}
                style={{width:"100%",marginBottom:16,padding:"12px 14px",background:"#FFFDF6",
                  border:"1.5px dashed #FAB008",borderRadius:14,cursor:"pointer",
                  display:"flex",alignItems:"center",gap:8,textAlign:"left"}}>
                <Eye size={16} color="#0B4644" style={{flexShrink:0}}/>
                <span style={{fontSize:13,color:"#0B4644",fontWeight:700}}>This question includes a diagram — tap to view</span>
              </button>
            ):(
              <div style={{marginBottom:16,padding:"12px 14px",background:"#F4F6F3",border:"1px dashed #D5DDD8",borderRadius:14,fontSize:13,color:"#56645E",display:"flex",alignItems:"center",gap:8}}>
                <Eye size={15} color="#56645E"/> Diagram reference — answer from the text prompt or skip if needed.
              </div>
            )
          )}

          {(()=>{
            const allPartsForQuestion=sqs.length>0?sqs:[{part:"main",text:"",answer:q.answer,marks:q.totalMarks||10}];
            const drawerOpen=!!aiDrawerOpen[q.id]||!!gradedResults[q.id];
            const liveSelfTotals=allPartsForQuestion.reduce((acc,sq)=>{
              const m=sq.marks||1;
              acc.total+=m;
              const mv=qm[sq.part];
              if(mv==="got")acc.earned+=m;
              else if(mv==="partial")acc.earned+=m*0.5;
              if(mv)acc.marked++;
              return acc;
            },{earned:0,total:0,marked:0});

            return(
              <>
                {/* 4. Clean Exam Question Card */}
                <div style={{
                  background:"#FFFFFF",
                  border:"1.5px solid #E4E8E3",
                  borderRadius:22,
                  padding:"22px 20px",
                  marginBottom:18,
                  boxShadow:"var(--cq-shadow-card)",
                }}>
                  <div style={{display:"flex",flexDirection:"column"}}>
                    {allPartsForQuestion.map((sq,sqIdx)=>{
                      const mVal=qm[sq.part];
                      const pts=parseRubricPoints(sq.answer);
                      const partNum=formatExamPartLabel(sq.part);
                      const isLastPart=sqIdx===allPartsForQuestion.length-1;
                      const promptLines=splitQuestionSubItems(sq.text);
                      const textAlreadyHasMarks=/\[\s*\d+\s*marks?\s*\]/i.test(sq.text||"");
                      const partMarks=sq.marks||q.totalMarks||10;
                      return(
                        <div key={sq.part} style={{
                          paddingTop:sqIdx===0?0:18,
                          paddingBottom:isLastPart?0:18,
                          borderBottom:isLastPart?"none":"1px solid #EEF2EE",
                        }}>
                          {/* Sub-part header row: (a) on left, marks pill on right */}
                          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:8}}>
                            <span style={{
                              fontSize:13.5,
                              fontWeight:800,
                              color:"#16684A",
                              background:"#EEF7F1",
                              borderRadius:999,
                              padding:"3px 11px",
                            }}>
                              {partNum?`Part ${partNum}`:"Written Question"}
                            </span>
                            {!textAlreadyHasMarks&&(
                              <span style={{fontSize:12.5,fontWeight:700,color:"#56645E"}}>
                                {partMarks} {partMarks===1?"mark":"marks"}
                              </span>
                            )}
                          </div>

                          {/* Upright question lines (i., ii., iii. each on its own clean line!) */}
                          {promptLines.length>0&&(
                            <div style={{display:"flex",flexDirection:"column",gap:8}}>
                              {promptLines.map((ln,lIdx)=>(
                                <div key={lIdx} style={{fontSize:16,lineHeight:1.62,color:"#0B4644",fontWeight:500}}>
                                  <SubQuestionText text={ln} T={T}/>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Official Answer + Self-Score Pills (revealed in Stage 2) */}
                          {isRevealed&&pts.length>0&&(
                            <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
                              style={{
                                marginTop:14,
                                padding:"15px 16px",
                                borderRadius:16,
                                background:"#FFFDF6",
                                border:"1.5px solid #F2E2B6",
                              }}>
                              <div style={{fontSize:11,fontWeight:800,color:"#B47800",letterSpacing:"0.07em",marginBottom:8}}>
                                OFFICIAL ANSWER
                              </div>
                              <div style={{display:"flex",flexDirection:"column",gap:8}}>
                                {pts.map((pt,pIdx)=>(
                                  <div key={pIdx} style={{
                                    fontSize:14.5,
                                    lineHeight:1.6,
                                    color:"#0B4644",
                                    fontWeight:500,
                                  }}>
                                    {renderMathText(preprocessMathText(pt),T)}
                                  </div>
                                ))}
                              </div>

                              <div style={{display:"flex",gap:8,marginTop:14}}>
                                {["got","partial","missed"].map(mv=>(
                                  <button key={mv} type="button" className="btn-press" onClick={()=>setMark(q.id,sq.part,mv)}
                                    style={{
                                      flex:1,height:38,borderRadius:999,
                                      border:`1.5px solid ${mVal===mv?markColor[mv]:"#DCE5DF"}`,
                                      background:mVal===mv?markBg[mv]:"#FFFFFF",
                                      color:mVal===mv?markColor[mv]:"#56645E",
                                      cursor:"pointer",fontFamily:"'Onest',sans-serif",
                                      fontSize:12.5,fontWeight:mVal===mv?800:600,
                                    }}>
                                    {markLabel[mv]}
                                  </button>
                                ))}
                              </div>
                            </motion.div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Stage A (Writing in Notebook): Clean, zero-clutter single CTA */}
                {!isRevealed ? (
                  <div style={{marginTop:4}}>
                    <div style={{textAlign:"center",fontSize:13,fontWeight:600,color:"#56645E",marginBottom:12}}>
                      Write your answers in your notebook, then reveal the marking scheme.
                    </div>
                    <button type="button" className="btn-press" onClick={()=>toggleReveal(q.id)}
                      style={{width:"100%",height:54,borderRadius:16,border:"none",
                        background:"#0B4644",color:"#FFFCF3",cursor:"pointer",
                        display:"flex",alignItems:"center",justifyContent:"center",gap:8,
                        fontSize:15.5,fontWeight:800,fontFamily:"'Onest',sans-serif",
                        boxShadow:"0 10px 24px rgba(11,70,68,0.18)"}}>
                      <span>I’m Done — Mark My Work →</span>
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Live Self-Marked Score Strip */}
                    {liveSelfTotals.marked>0&&!gradedResults[q.id]&&(
                      <div style={{marginBottom:14,padding:"11px 15px",borderRadius:14,background:"#FFFFFF",border:"1.5px solid #DCE5DF",
                        display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                        <span style={{fontSize:13,fontWeight:700,color:"#56645E"}}>Your Score on Question {idx+1}</span>
                        <span style={{fontSize:15.5,fontWeight:800,color:"#0B4644"}}>{Math.round(liveSelfTotals.earned*10)/10} / {liveSelfTotals.total} marks</span>
                      </div>
                    )}

                    {/* Optional Pro AI Notebook Photo / Wording Marker (Collapsed by default) */}
                    <div style={{marginBottom:16,background:"#FFFFFF",border:"1.5px solid #E4E8E3",borderRadius:16,overflow:"hidden"}}>
                      <button type="button" onClick={()=>setAiDrawerOpen(prev=>({...prev,[q.id]:!drawerOpen}))}
                        style={{width:"100%",padding:"12px 15px",background:"none",border:"none",cursor:"pointer",
                          display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,textAlign:"left",fontFamily:"'Onest',sans-serif"}}>
                        <div style={{display:"flex",alignItems:"center",gap:8}}>
                          <BrandSparkIcon size={15} color="#16684A"/>
                          <span style={{fontSize:13,fontWeight:800,color:"#0B4644"}}>
                            {gradedResults[q.id]?"Q’s Examiner Breakdown Ready":"Want Q to mark your notebook photo?"}
                          </span>
                        </div>
                        <span style={{fontSize:11.5,fontWeight:800,color:"#16684A",whiteSpace:"nowrap"}}>
                          {user.isPremium?`${aiCreditsLeft} left`:drawerOpen?"Close":"CrediQ Pass"} {drawerOpen?"▴":"▾"}
                        </span>
                      </button>

                      {drawerOpen&&(
                        <div style={{padding:"4px 15px 15px",borderTop:"1px solid #EEF2EE"}}>
                          {canUseAI?(
                            <>
                              <textarea value={answerText[q.id]||""} onChange={e=>setAnswerText(prev=>({...prev,[q.id]:e.target.value}))}
                                placeholder="Type your written answer here…"
                                style={{width:"100%",minHeight:84,padding:"11px 13px",borderRadius:12,border:"1.5px solid #E4E8E3",
                                  background:"#FAFBF9",color:"#0B4644",fontSize:13.5,lineHeight:1.5,fontFamily:"'Onest',sans-serif",
                                  resize:"vertical",boxSizing:"border-box",outline:"none",margin:"8px 0 10px"}}/>
                              {/* Notebook Photo Upload — blurred Coming Soon placeholder */}
                              <div style={{position:"relative",marginBottom:10,borderRadius:12,overflow:"hidden"}}>
                                <div aria-hidden="true" style={{filter:"blur(2.2px)",opacity:0.55,pointerEvents:"none",userSelect:"none",width:"100%",padding:"12px",borderRadius:12,
                                  border:"1.5px dashed #C5D1CA",background:"#F9FAF8",color:"#0B4644",
                                  display:"flex",alignItems:"center",justifyContent:"center",gap:8,fontSize:13,fontWeight:700,fontFamily:"'Onest',sans-serif"}}>
                                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#16684A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
                                  <span>Snap or attach notebook photo</span>
                                </div>
                                <div style={{position:"absolute",inset:0,display:"flex",alignItems:"center",justifyContent:"center",background:"rgba(255,252,243,0.45)"}}>
                                  <span style={{padding:"4px 11px",borderRadius:999,background:"#0B4644",color:"#FAB008",fontSize:10.5,fontWeight:800,letterSpacing:"0.07em",textTransform:"uppercase"}}>
                                    Photo Marking · Coming Soon
                                  </span>
                                </div>
                              </div>

                              {gradedResults[q.id]?(()=>{
                                const graded=gradedResults[q.id];
                                const qColor=graded.totalAwarded>=graded.totalPossible*0.7?"#16684A":graded.totalAwarded>=graded.totalPossible*0.5?"#D97706":"#C93B2B";
                                return(
                                  <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
                                    style={{background:"#F9FAF8",border:"1px solid #E4E8E3",borderRadius:14,padding:"14px"}}>
                                    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
                                      <div style={{fontSize:11,fontWeight:800,color:"#16684A",letterSpacing:"0.06em"}}>Q’S EXAMINER BREAKDOWN</div>
                                      <div style={{fontSize:15,fontWeight:800,color:qColor}}>{graded.totalAwarded} / {graded.totalPossible} marks</div>
                                    </div>
                                    {(graded.parts||[]).map(p=>(
                                      <div key={p.part} style={{marginBottom:8,padding:"10px 12px",background:"#FFFFFF",border:"1px solid #E4E8E3",borderRadius:11}}>
                                        <div style={{display:"flex",justifyContent:"space-between",marginBottom:4}}>
                                          <span style={{fontSize:12,color:"#0B4644",fontWeight:800}}>{p.part==="main"?"Answer":formatExamPartLabel(p.part)}</span>
                                          <span style={{fontSize:12,fontWeight:800,color:p.awardedMarks>=p.maxMarks*0.6?"#16684A":"#D97706"}}>{p.awardedMarks}/{p.maxMarks}</span>
                                        </div>
                                        <div style={{fontSize:13,lineHeight:1.55,color:"#0B4644"}}>{renderMathText(p.feedback,T)}</div>
                                      </div>
                                    ))}
                                    <div style={{fontSize:13,lineHeight:1.55,color:"#56645E",marginBottom:followUpText[q.id]||!followUpUsed[q.id]?10:0}}>{renderMathText(graded.overallFeedback,T)}</div>
                                    {followUpText[q.id]?(
                                      <div style={{background:"#FFFDF6",border:"1px solid #F2D794",borderRadius:11,padding:"10px 12px"}}>
                                        <div style={{fontSize:10.5,fontWeight:800,color:"#D99B00",letterSpacing:"0.06em",marginBottom:4}}>Q’S CLARIFICATION</div>
                                        <div style={{fontSize:13,lineHeight:1.55,color:"#0B4644"}}>{renderMathText(followUpText[q.id],T)}</div>
                                      </div>
                                    ):!followUpUsed[q.id]&&(
                                      <button type="button" onClick={()=>askFollowUp(q)} disabled={followUpLoading}
                                        style={{width:"100%",padding:"9px",borderRadius:10,border:"1.5px solid #E4E8E3",
                                          background:"#FFFFFF",color:"#0B4644",cursor:followUpLoading?"wait":"pointer",
                                          fontSize:12.5,fontWeight:700,fontFamily:"'Onest',sans-serif"}}>
                                        {followUpLoading?"Asking Q…":"Explain why I lost marks →"}
                                      </button>
                                    )}
                                  </motion.div>
                                );
                              })():aiError[q.id]?(
                                <div style={{background:"#FDECEC",border:"1px solid #F3B7B2",borderRadius:12,padding:"12px",textAlign:"center"}}>
                                  <div style={{fontSize:13,color:"#C93B2B",fontWeight:600,marginBottom:8}}>
                                    {aiCreditsLeft<=0?"You have used your AI marking credits — use the Marking Scheme above!":"Couldn’t mark with Q right now — use the Marking Scheme above."}
                                  </div>
                                </div>
                              ):(
                                <BtnPrimary onClick={submitCurrentForGrading} disabled={!isAnswered||gradingCurrent} loading={gradingCurrent}>
                                  Mark My Answer with Q →
                                </BtnPrimary>
                              )}
                            </>
                          ):(
                            <div style={{paddingTop:10}}>
                              <div style={{fontSize:13,color:"#56645E",lineHeight:1.5,marginBottom:10}}>
                                Self-marking with the official JUPEB scheme above is always free. Unlock notebook photo grading with <strong>CrediQ Pass (₦790/mo)</strong>.
                              </div>
                              {onUpgrade&&(
                                <button type="button" onClick={()=>onUpgrade("theory_locked")}
                                  style={{width:"100%",padding:"11px",borderRadius:12,border:"1.5px solid #0B4644",background:"#FAB008",
                                    color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:13.5,fontWeight:800,cursor:"pointer"}}>
                                  Unlock Q Theory Marker · ₦790/mo →
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <button type="button" className="btn-press" onClick={handleNext} disabled={!canNext()}
                      style={{width:"100%",height:54,borderRadius:16,border:canNext()?"2px solid #0B4644":"none",
                        background:canNext()?"#FAB008":"#D5DDD8",
                        color:canNext()?"#0B4644":"#FFFFFF",
                        fontWeight:800,fontSize:16,cursor:canNext()?"pointer":"not-allowed",
                        fontFamily:"'Onest',sans-serif"}}>
                      {idx<questions.length-1?"Next Question →":"Finish Paper & See Grade →"}
                    </button>
                    {!canNext()&&(
                      <div style={{textAlign:"center",fontSize:12.5,color:"#56645E",marginTop:8}}>
                        Tap your score for each part above to continue
                      </div>
                    )}
                  </>
                )}
              </>
            );
          })()}
        </div>

        {lightboxUrl&&(
          <div onClick={()=>setLightboxUrl(null)}
            style={{position:"fixed",inset:0,background:"rgba(11,70,68,0.92)",zIndex:1000,
              display:"flex",alignItems:"center",justifyContent:"center",padding:16}}>
            <button onClick={()=>setLightboxUrl(null)}
              style={{position:"absolute",top:18,right:18,background:"#FFFFFF",
                border:"none",borderRadius:"50%",width:38,height:38,cursor:"pointer",color:"#0B4644",zIndex:1001,display:"inline-flex",alignItems:"center",justifyContent:"center"}}>
              <X size={20}/>
            </button>
            <img src={lightboxUrl} alt="Question diagram" onClick={e=>e.stopPropagation()}
              style={{maxWidth:"100%",maxHeight:"100%",objectFit:"contain",borderRadius:12}}/>
          </div>
        )}
      </div>
    );
  }

  // ── REVIEW ──
  if(phase==="review"){
    const answeredList=questions.filter(qn=>(answerText[qn.id]?.trim()||answerPhoto[qn.id]));
    return(
      <div style={{minHeight:"100dvh",background:"#FFFCF3",color:"#0B4644",padding:20,fontFamily:"'Onest',sans-serif"}}>
        <div style={{maxWidth:720,margin:"0 auto"}}>
          <button onClick={()=>{setIdx(questions.length-1);setPhase("practice");}} style={{background:"none",border:"none",color:"#0B4644",cursor:"pointer",fontSize:14,fontWeight:700,display:"inline-flex",alignItems:"center",gap:5,marginBottom:14}}>
            <ChevronLeft size={18}/> Back
          </button>
          <div style={{fontSize:24,fontWeight:800,marginBottom:16}}>{answeredList.length} of {questions.length} answered</div>
          <BtnPrimary onClick={runGradingBatch} disabled={answeredList.length===0}>Mark All Answers →</BtnPrimary>
        </div>
      </div>
    );
  }

  // ── GRADING ──
  if(phase==="grading"){
    return(
      <div style={{minHeight:"100dvh",background:"#FFFCF3",color:"#0B4644",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:20,fontFamily:"'Onest',sans-serif"}}>
        <motion.div animate={{rotate:360}} transition={{duration:1.2,repeat:Infinity,ease:"linear"}}
          style={{width:44,height:44,border:"3.5px solid #E4E8E3",borderTopColor:"#FAB008",borderRadius:"50%",marginBottom:20}}/>
        <div style={{fontSize:22,fontWeight:800,marginBottom:6}}>
          Marking {gradingProgress.current} of {gradingProgress.total}…
        </div>
        <div style={{fontSize:13.5,color:"#56645E",textAlign:"center",maxWidth:320}}>
          Checking each part carefully so your mark breakdown is accurate.
        </div>
      </div>
    );
  }

  // ── SUMMARY ──
  if(phase==="summary"&&result){
    const pct=result.pct;
    const grade=pct>=70?"A":pct>=60?"B":pct>=50?"C":pct>=45?"D":"F";
    const mins=Math.floor(result.duration/60),secs=result.duration%60;
    const pose=pct>=70?"celebration":pct>=50?"proud":"supportive";

    return(
      <div style={{minHeight:"100dvh",background:"#FFFCF3",color:"#0B4644",display:"flex",flexDirection:"column",fontFamily:"'Onest',sans-serif"}}>
        {showTheoryShare&&(
          <div style={{position:"fixed",inset:0,background:"rgba(6,22,21,0.72)",backdropFilter:"blur(6px)",zIndex:300,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:"20px",fontFamily:"'Onest',sans-serif"}} onClick={()=>setShowTheoryShare(false)}>
            <div onClick={e=>e.stopPropagation()} style={{width:"100%",maxWidth:400,background:"#FFFCF3",borderRadius:26,padding:16,border:"2px solid #0B4644",boxShadow:"0 24px 60px rgba(0,0,0,0.42)"}}>
              <div style={{width:"100%",marginBottom:14}}>
                <CrediQShareCard
                  grade={grade}
                  score={result.earnedMarks}
                  total={result.totalMarks}
                  subject={result.subject||subject||"JUPEB Theory"}
                  username={user?.name?.split(" ")[0]||"Scholar"}
                  isTheory={true}
                  metaSubtitle={`${result.questionCount} questions · ${mins}m ${String(secs).padStart(2,"0")}s`}
                  coachNote={pct>=70?"Strong JUPEB A-Level written structure — keep this pace!":pct>=50?"Solid theory marks — review the rubric notes to turn this into an A.":"Good showing up for written theory — every graded paper builds exam confidence."}
                />
              </div>
              <button onClick={()=>{
                exportCrediQReportCardPng({
                  grade,
                  score:result.earnedMarks,
                  total:result.totalMarks,
                  subject:result.subject||subject||"JUPEB Theory",
                  username:user?.name?.split(" ")[0]||"Scholar",
                  isTheory:true,
                  metaSubtitle:`${result.questionCount} questions · ${mins}m ${String(secs).padStart(2,"0")}s`,
                  coachNote:pct>=70?"Strong JUPEB A-Level written structure — keep this pace!":pct>=50?"Solid theory marks — review the rubric notes to turn this into an A.":"Good showing up for written theory — every graded paper builds exam confidence.",
                });
              }} style={{width:"100%",height:50,border:"1.5px solid #0B4644",borderRadius:14,background:"#FAB008",color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:15,fontWeight:800,cursor:"pointer",marginBottom:8,display:"flex",alignItems:"center",justifyContent:"center",gap:8}}>
                <MessageCircle size={16}/> Share Report Card
              </button>
              <button onClick={()=>setShowTheoryShare(false)} style={{width:"100%",height:44,border:"1px solid #E4E8E3",borderRadius:12,background:"#FFFFFF",color:"#56645E",fontFamily:"'Onest',sans-serif",fontSize:13.5,fontWeight:700,cursor:"pointer"}}>Close</button>
            </div>
          </div>
        )}
        <div style={{background:"#FFFFFF",padding:"16px 20px",borderBottom:"1px solid #E4E8E3"}}>
          <div style={{maxWidth:720,margin:"0 auto",display:"flex",alignItems:"center",justifyContent:"space-between",gap:8}}>
            <Logo size={20} onDark={false}/>
            <div style={{display:"flex",alignItems:"center",gap:8}}>
              <button onClick={()=>setShowTheoryShare(true)} style={{background:"#FAB008",border:"1.5px solid #0B4644",borderRadius:999,padding:"6px 14px",color:"#0B4644",fontSize:12.5,fontWeight:800,cursor:"pointer"}}>Share Card</button>
              <button onClick={onBack} style={{background:"#F4F6F3",border:"1px solid #E4E8E3",borderRadius:999,padding:"6px 14px",color:"#0B4644",fontSize:13,fontWeight:700,cursor:"pointer"}}>Done</button>
            </div>
          </div>
        </div>

        <div style={{flex:1,padding:"22px 18px 44px",maxWidth:720,margin:"0 auto",width:"100%",overflowY:"auto"}}>
          <motion.div initial={{opacity:0,y:14}} animate={{opacity:1,y:0}}
            style={{padding:"24px 20px",background:"linear-gradient(145deg,#0B4644 0%,#0E5651 100%)",color:"#FFFFFF",borderRadius:24,marginBottom:22,boxShadow:"0 14px 34px rgba(11,70,68,0.2)"}}>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:14}}>
              <div>
                <div style={{fontSize:11,fontWeight:800,color:"#FAB008",letterSpacing:"0.08em",marginBottom:4}}>THEORY PRACTICE COMPLETE</div>
                <div style={{fontSize:54,fontWeight:800,color:"#FAB008",lineHeight:1}}>{grade}</div>
                <div style={{fontSize:15,fontWeight:700,marginTop:6}}>{result.earnedMarks} / {result.totalMarks} marks · {pct}%</div>
                <div style={{fontSize:12.5,color:"rgba(255,252,243,0.78)",marginTop:4}}>{result.questionCount} questions · {mins}m {String(secs).padStart(2,"0")}s</div>
              </div>
              <div style={{width:90,height:90,flexShrink:0}}>
                <QMascotImage pose={pose} size={256} alt="Q" style={{width:"100%",height:"100%",objectFit:"contain"}}/>
              </div>
            </div>
          </motion.div>

          <div style={{fontSize:11.5,fontWeight:800,color:"#56645E",letterSpacing:"0.07em",marginBottom:10}}>QUESTION BREAKDOWN</div>
          <div style={{display:"flex",flexDirection:"column",gap:10,marginBottom:26}}>
            {questions.map((qn,i)=>{
              const graded=gradedResults[qn.id];
              const isExpanded=expandedSummaryQ===qn.id;

              if(graded){
                const qColor=graded.totalAwarded>=graded.totalPossible*0.7?"#16684A":graded.totalAwarded>=graded.totalPossible*0.5?"#D97706":"#C93B2B";
                return(
                  <div key={qn.id} style={{background:"#FFFFFF",border:"1.5px solid #E4E8E3",borderRadius:16,overflow:"hidden",boxShadow:"var(--cq-shadow-card)"}}>
                    <button onClick={()=>setExpandedSummaryQ(isExpanded?null:qn.id)}
                      style={{width:"100%",padding:"14px 16px",display:"flex",justifyContent:"space-between",alignItems:"center",
                        background:"none",border:"none",cursor:"pointer",textAlign:"left",fontFamily:"'Onest',sans-serif"}}>
                      <div>
                        <div style={{fontSize:14.5,fontWeight:700,color:"#0B4644",marginBottom:2}}>
                          Q{i+1}{qn.topic?` · ${qn.topic}`:""}
                        </div>
                        <div style={{fontSize:12,color:"#56645E"}}>{qn.year} · Paper {qn.paperNumber||1}</div>
                      </div>
                      <div style={{display:"flex",alignItems:"center",gap:8}}>
                        <div style={{fontSize:14,fontWeight:800,color:qColor}}>{graded.totalAwarded}/{graded.totalPossible}</div>
                        <ChevronRight size={16} color="#56645E" style={{transform:isExpanded?"rotate(90deg)":"none",transition:"transform 0.2s"}}/>
                      </div>
                    </button>
                    {isExpanded&&(
                      <div style={{padding:"0 16px 16px"}}>
                        {(graded.parts||[]).map(p=>(
                          <div key={p.part} style={{marginBottom:8,padding:"10px 12px",background:"#F9FAF8",border:"1px solid #E4E8E3",borderRadius:12}}>
                            <div style={{display:"flex",justifyContent:"space-between",marginBottom:3}}>
                              <span style={{fontSize:12,color:"#0B4644",fontWeight:800}}>{p.part==="main"?"Answer":`Part (${String(p.part).toUpperCase()})`}</span>
                              <span style={{fontSize:12,fontWeight:800,color:p.awardedMarks>=p.maxMarks*0.6?"#16684A":"#D97706"}}>{p.awardedMarks}/{p.maxMarks}</span>
                            </div>
                            <div style={{fontSize:13.5,lineHeight:1.55,color:"#0B4644"}}>{renderMathText(p.feedback,T)}</div>
                          </div>
                        ))}
                        <div style={{fontSize:13,lineHeight:1.55,color:"#56645E"}}>{renderMathText(graded.overallFeedback,T)}</div>
                      </div>
                    )}
                  </div>
                );
              }

              const qm=marks[qn.id]||{};
              const sqs=qn.subQuestions?.length?qn.subQuestions:[{part:"main",marks:qn.totalMarks||10}];
              let qEarned=0,qTotal=0;
              sqs.forEach(sq=>{
                const m=sq.marks||1;qTotal+=m;
                const mk=qm[sq.part];
                if(mk==="got")qEarned+=m;
                else if(mk==="partial")qEarned+=m*0.5;
              });
              const qPct=qTotal>0?Math.round((qEarned/qTotal)*100):null;
              const color=qPct===null?"#56645E":qPct>=70?"#16684A":qPct>=50?"#D97706":"#C93B2B";
              return(
                <div key={qn.id} style={{background:"#FFFFFF",border:"1.5px solid #E4E8E3",borderRadius:16,padding:"14px 16px",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                  <div>
                    <div style={{fontSize:14.5,fontWeight:700,color:"#0B4644",marginBottom:2}}>Q{i+1}{qn.topic?` · ${qn.topic}`:""}</div>
                    <div style={{fontSize:12,color:"#56645E"}}>{qn.year} · Paper {qn.paperNumber||1}</div>
                  </div>
                  {qPct!==null&&(
                    <div style={{fontSize:14,fontWeight:800,color}}>{Math.round(qEarned)}/{qTotal}</div>
                  )}
                </div>
              );
            })}
          </div>

          <div style={{display:"flex",flexDirection:"column",gap:10}}>
            <BtnPrimary onClick={()=>{setPhase("loading_direct");loadQs(subject,year,sessionSize);}}>Practise Another Paper →</BtnPrimary>
            <button onClick={onBack} className="btn-press"
              style={{width:"100%",height:52,borderRadius:16,border:"1.5px solid #E4E8E3",background:"#FFFFFF",color:"#0B4644",
                fontFamily:"'Onest',sans-serif",fontWeight:800,fontSize:14.5,cursor:"pointer"}}>
              Back to Tests
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}

// ─── PROFILE ──────────────────────────────────────────────────────────────────
function ProfileScreen({user,streak,onBack,onLogout,onNav,dark,setDark,T,showToast,onVerifyPayment}) {
  const pendingRef=localStorage.getItem("cq_pending_ref");
  const[ambAppStatus,setAmbAppStatus]=useState(user.isAmbassador?"approved":null);
  useEffect(()=>{
    if(user.isAmbassador){setAmbAppStatus("approved");return;}
    getDoc(doc(db,"ambassadorApplications",user.uid)).then(snap=>{
      if(snap.exists())setAmbAppStatus(snap.data().status||"pending");
    }).catch(()=>{});
  },[user.uid,user.isAmbassador]);

  // Referral unlock tiers
  const refCount=user.referralCount||0;
  const UNLOCK_TIERS=[
    {min:3,label:"7 Days Premium",color:"#B8973E",desc:"3 friends joined"},
    {min:10,label:"Permanent Premium 🔥",color:"#4ade80",desc:"10 friends joined"},
  ];
  const nextTier=UNLOCK_TIERS.find(t=>refCount<t.min);
  const pct=nextTier?Math.min(100,(refCount/nextTier.min)*100):100;
  const referralLink=`https://crediq.com.ng/?ref=${user.referralCode||""}`;
  const copyLink=()=>{navigator.clipboard.writeText(referralLink).then(()=>showToast("Referral link copied.","success")).catch(()=>showToast("Copy failed","error"));};

  return (
    <div className="screen-enter" style={{minHeight:"100dvh",background:T.bg,color:T.text,paddingBottom:80}}>
      <div style={{background:T.navBg,padding:"20px 20px 16px",borderBottom:`1px solid ${T.navBorder}`}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div><Logo size={18} onDark={true}/><div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"rgba(184,151,62,0.5)",letterSpacing:"0.15em",marginTop:4}}>PROFILE & SETTINGS</div></div>
          <ThemeBtn dark={dark} setDark={setDark} T={T}/>
        </div>
      </div>

      <div style={{padding:"18px",maxWidth:1000,margin:"0 auto",width:"100%"}}>

        {/* ── VERIFY PAYMENT BANNER ── */}
        {pendingRef&&!user?.isPremium&&(
          <div style={{background:"rgba(249,115,22,0.08)",border:"1px solid rgba(249,115,22,0.35)",borderRadius:12,padding:"14px 16px",marginBottom:16}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"#f97316",letterSpacing:"0.12em",marginBottom:6}}>PAYMENT PENDING ACTIVATION</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,marginBottom:10,lineHeight:1.7}}>Your payment went through but premium wasn't activated automatically. Tap below to retry.</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.muted}60`,marginBottom:10}}>Ref: {pendingRef}</div>
            <button onClick={()=>onVerifyPayment&&onVerifyPayment(pendingRef)}
              style={{width:"100%",padding:"12px",border:"none",borderRadius:8,background:"#f97316",color:"#fff",fontFamily:"'DM Mono',monospace",fontSize:10,cursor:"pointer",letterSpacing:"0.08em",fontWeight:700}}>
              Verify & Activate Premium →
            </button>
          </div>
        )}

        {/* ── USER CARD ── */}
        <div className="fi1" style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:12,padding:"20px 18px",marginBottom:20}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
            <div style={{flex:1,minWidth:0}}>
              <div style={{fontFamily:"'Playfair Display',serif",fontSize:22,fontWeight:900,color:T.text,marginBottom:2}}>{user.name}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,marginBottom:6}}>{user.email}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted}}>{getFuture(user.course)} track · {(user.subjects||[]).join(", ")}</div>
            </div>
            <div style={{display:"flex",flexDirection:"column",alignItems:"flex-end",gap:8,flexShrink:0,marginLeft:12}}>
              {user.isPremium?<div style={{background:"rgba(74,222,128,0.12)",border:"1px solid rgba(74,222,128,0.3)",borderRadius:20,padding:"4px 12px",fontFamily:"'DM Mono',monospace",fontSize:9,color:"#4ade80"}}>PREMIUM</div>:<div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:T.muted}}>FREE</div>}
              <button onClick={()=>onNav("editprofile")} style={{padding:"7px 14px",border:`1px solid ${T.border}`,borderRadius:8,background:"transparent",color:T.muted,fontFamily:"'DM Mono',monospace",fontSize:9,cursor:"pointer",letterSpacing:"0.06em"}}>Edit →</button>
            </div>
          </div>
          {streak.count>0&&(
            <div style={{marginTop:14,paddingTop:14,borderTop:`1px solid ${T.border}`,display:"flex",alignItems:"center",gap:8}}>
              <Flame size={16} color={streak.count>=7?"#f97316":"#B8973E"}/>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:streak.count>=7?"#f97316":T.gold}}>{streak.count}-day study streak</span>
              {streak.studiedToday&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:T.success}}>✓ studied today</span>}
            </div>
          )}
        </div>

        {/* ── REFERRAL UNLOCK ── */}
        {!user.isPremium&&(
          <div style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:12,padding:"18px",marginBottom:20}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.gold,letterSpacing:"0.16em",marginBottom:12}}>🔥 EARN PREMIUM FREE</div>
            <div style={{marginBottom:14}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:T.text,fontWeight:700}}>{refCount} friend{refCount!==1?"s":""} joined</div>
                {nextTier&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.gold}}>{nextTier.min-refCount} more → {nextTier.label}</div>}
                {!nextTier&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:"#4ade80"}}>All tiers unlocked 🎉</div>}
              </div>
              <div style={{height:6,background:"rgba(255,255,255,0.06)",borderRadius:3,overflow:"hidden"}}>
                <div style={{height:"100%",width:`${pct}%`,background:`linear-gradient(90deg,${T.gold},#4ade80)`,borderRadius:3,transition:"width 0.8s"}}/>
              </div>
            </div>
            <div style={{display:"flex",gap:8,marginBottom:14}}>
              {UNLOCK_TIERS.map(tier=>{
                const done=refCount>=tier.min;
                return(
                  <div key={tier.min} style={{flex:1,padding:"10px 12px",borderRadius:8,border:`1px solid ${done?tier.color:T.border}`,background:done?`${tier.color}10`:"transparent"}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:7,color:done?tier.color:T.muted,letterSpacing:"0.1em",marginBottom:3}}>{done?"✓ UNLOCKED":"LOCKED"}</div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:done?tier.color:T.muted,fontWeight:700}}>{tier.desc}</div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:done?tier.color:`${T.muted}60`,marginTop:2}}>{tier.label}</div>
                  </div>
                );
              })}
            </div>
            <div style={{background:"rgba(255,255,255,0.03)",border:`1px solid ${T.border}`,borderRadius:8,padding:"10px 12px",marginBottom:10}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${T.muted}60`,marginBottom:4,letterSpacing:"0.1em"}}>YOUR REFERRAL LINK</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:T.gold,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{referralLink}</div>
            </div>
            <div style={{display:"flex",gap:8}}>
              <button onClick={copyLink} style={{flex:1,padding:"11px 0",border:`1px solid ${T.border}`,borderRadius:8,background:"transparent",color:T.muted,fontFamily:"'DM Mono',monospace",fontSize:10,cursor:"pointer"}}>Copy Link</button>
              <a href={`https://wa.me/?text=I've been using CrediQ to prepare for JUPEB and it's 🔥 Try it free: ${encodeURIComponent(referralLink)}`} target="_blank" rel="noopener noreferrer"
                style={{flex:2,padding:"11px 0",border:"none",borderRadius:8,background:"#25D366",color:"#fff",fontFamily:"'DM Mono',monospace",fontSize:10,fontWeight:700,cursor:"pointer",textDecoration:"none",display:"flex",alignItems:"center",justifyContent:"center"}}>
                Share on WhatsApp 💬
              </a>
            </div>
          </div>
        )}
        <div className="fi2" style={{marginBottom:20}}>
          {[
            {icon:<Calendar size={18} color={T.gold}/>,label:"JUPEB 2026 Timetable",sub:"Official exam schedule with countdowns",action:()=>onNav("timetable"),accent:T.gold},
            {icon:<BookOpen size={18} color={T.gold}/>,label:"Study Notes",sub:"Full syllabus, deep AI-generated notes for every topic",action:()=>onNav("notes"),accent:T.gold},
            {icon:<Sigma size={18} color={T.gold}/>,label:"Formula Bank",sub:"Formulas, constants & tables — no AI needed",action:()=>onNav("formulabank"),accent:T.gold},
            {icon:<Brain size={18} color={T.gold}/>,label:"Intelligence Report",sub:"Your full readiness score, breakdown & next actions",action:()=>onNav("intelligence"),accent:T.gold},
            ...(ambAppStatus==="approved"||user.isAmbassador
              ?[{icon:<Award size={18} color="#B8973E"/>,label:"Campus Ambassador",sub:`${user.referralCount||0} students referred · ${AMBASSADOR_TIERS.find(t=>(user.referralCount||0)>=t.min&&(user.referralCount||0)<=t.max)?.name||"Bronze"} tier`,action:()=>onNav("ambassador"),accent:"#B8973E"}]
              :ambAppStatus==="pending"
                ?[{icon:<Clock size={18} color="#f97316"/>,label:"Ambassador Application",sub:"Pending review — we'll reach you within 24hrs",action:null,accent:"#f97316"}]
                :[{icon:<Award size={18} color="#B8973E"/>,label:"Become a Campus Ambassador",sub:"Apply to represent CrediQ on your campus",action:()=>onNav("apply-ambassador"),accent:"#B8973E"}]
            ),
            {icon:<Zap size={18} color={T.success}/>,label:"Why Premium?",sub:"See what unlocks when you upgrade",action:()=>onNav("whypremium"),accent:T.success},
            ...(isFounder(user)?[{icon:<BarChart2 size={18} color={T.gold}/>,label:"Founder Dashboard",sub:"Live analytics · students · conversion · growth",action:()=>onNav("founder"),accent:T.gold}]:[]),
          ].map((item,i)=>(
            <div key={i} className={item.action?"btn-press":""} onClick={item.action||undefined}
              style={{background:T.surface,border:`1px solid ${T.border}`,borderLeft:'none',
                borderRadius:10,padding:"16px 16px",marginBottom:8,cursor:"pointer",
                display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <div style={{display:"flex",alignItems:"center",gap:12,flex:1}}>
                <div style={{width:36,height:36,borderRadius:8,background:`${item.accent}15`,
                  display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                  {item.icon}
                </div>
                <div style={{flex:1}}>
                  <div style={{fontSize:14,color:T.text,fontWeight:600,marginBottom:2}}>{item.label}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:T.muted,lineHeight:1.4}}>{item.sub}</div>
                </div>
              </div>
              <ChevronRight size={16} color={T.muted} style={{flexShrink:0,marginLeft:8}}/>
            </div>
          ))}
        </div>

        {/* Support */}
        <div className="fi3" style={{marginBottom:20}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:T.muted,letterSpacing:"0.1em",marginBottom:10}}>SUPPORT</div>

          {/* WhatsApp */}
          <a href={WHATSAPP_LINK} target="_blank" rel="noopener noreferrer" style={{display:"flex",justifyContent:"space-between",alignItems:"center",background:"rgba(37,211,102,0.08)",border:"1px solid rgba(37,211,102,0.2)",borderRadius:10,padding:"14px 16px",textDecoration:"none",marginBottom:8}}>
            <div style={{display:"flex",alignItems:"center",gap:12}}>
              <MessageCircle size={16} color="#25D366"/>
              <div>
                <div style={{fontSize:13,color:T.text,fontWeight:500}}>WhatsApp Support</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:T.muted,marginTop:2}}>Chat with us directly — real humans</div>
              </div>
            </div>
            <ChevronRight size={14} color={T.muted}/>
          </a>

          {/* Privacy Policy */}
          <div className="btn-press" onClick={()=>window.open("https://crediq.com.ng/privacy.html","_blank")} style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:10,padding:"14px 16px",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:8}}>
            <div style={{display:"flex",alignItems:"center",gap:12}}>
              <Shield size={16} color={T.muted}/>
              <div>
                <div style={{fontSize:13,color:T.text,fontWeight:500}}>Privacy Policy</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:T.muted,marginTop:2}}>How we handle your data</div>
              </div>
            </div>
            <ChevronRight size={14} color={T.muted}/>
          </div>

          {/* Terms of Service */}
          <div className="btn-press" onClick={()=>window.open("https://crediq.com.ng/terms.html","_blank")} style={{background:T.surface,border:`1px solid ${T.border}`,borderRadius:10,padding:"14px 16px",cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
            <div style={{display:"flex",alignItems:"center",gap:12}}>
              <BookOpen size={16} color={T.muted}/>
              <div>
                <div style={{fontSize:13,color:T.text,fontWeight:500}}>Terms of Service</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:T.muted,marginTop:2}}>Rules and payment policy</div>
              </div>
            </div>
            <ChevronRight size={14} color={T.muted}/>
          </div>
        </div>

        {/* Referral code display */}
        <div className="fi4" style={{background:"rgba(184,151,62,0.07)",border:"1px solid rgba(184,151,62,0.2)",borderRadius:9,padding:"14px 16px",marginBottom:20}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:T.gold,letterSpacing:"0.12em",marginBottom:8}}>YOUR REFERRAL CODE</div>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <div style={{fontFamily:"'Playfair Display',serif",fontSize:24,fontWeight:900,color:T.gold}}>{user.referralCode||"CQ"+user.uid?.slice(0,6).toUpperCase()}</div>
            <button className="btn-press" onClick={()=>{navigator.clipboard?.writeText(user.referralCode);showToast&&showToast("Referral code copied!","success");}} style={{background:"rgba(184,151,62,0.15)",border:"1px solid rgba(184,151,62,0.3)",borderRadius:7,padding:"8px 12px",color:T.gold,fontFamily:"'DM Mono',monospace",fontSize:9,cursor:"pointer"}}>COPY</button>
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:T.muted,marginTop:8}}>Share this with JUPEB students. Every signup builds your ambassador rank.</div>
        </div>

        {/* Logout */}
        <button className="btn-press" onClick={onLogout} style={{width:"100%",padding:"12px 0",border:`1px solid ${T.border}`,borderRadius:10,background:"transparent",color:T.muted,fontFamily:"'DM Mono',monospace",fontSize:10,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",gap:8,letterSpacing:"0.08em"}}>
          <LogOut size={14}/> LOG OUT
        </button>
      </div>
    </div>
  );
}

// ─── APP ROOT ─────────────────────────────────────────────────────────────────
// ─── PWA INSTALL BANNER ───────────────────────────────────────────────────────
// Why this exists: Chrome only fires `beforeinstallprompt` once the site has a
// linked manifest + an active service worker — see /public/manifest.json and
// /public/sw.js. iOS Safari never fires that event at all, so it gets its own
// instructional banner. Both re-surface on a cooldown instead of disappearing
// forever on first dismiss, per the "keep nudging until installed" requirement.
const PWA_DISMISS_COOLDOWN_MS=3*24*60*60*1000; // 3 days

function isStandaloneInstalled(){
  if(typeof window==="undefined")return false;
  if(window.matchMedia&&window.matchMedia("(display-mode: standalone)").matches)return true;
  if(window.navigator.standalone===true)return true; // legacy iOS Safari flag
  return localStorage.getItem("cq_pwa_installed")==="1";
}

// ─── INSTALL BUTTON ────────────────────────────────────────────────────────
// A small, always-visible, manually-tappable alternative to the banner —
// doesn't wait for Chrome's own timing to decide to show anything. Vanishes
// the moment isStandaloneInstalled() is true, exactly once installed.
function InstallButton({T}){
  const[prompt,setPrompt]=useState(null);
  const[isInstalled,setIsInstalled]=useState(()=>isStandaloneInstalled());
  const[hint,setHint]=useState(null); // null | "ios" | "manual"
  const isIOS=useMemo(()=>/iphone|ipad|ipod/i.test(navigator.userAgent)&&!window.MSStream,[]);

  useEffect(()=>{
    if(isInstalled)return;
    const handler=e=>{e.preventDefault();setPrompt(e);};
    const onInstalled=()=>{localStorage.setItem("cq_pwa_installed","1");setIsInstalled(true);};
    window.addEventListener("beforeinstallprompt",handler);
    window.addEventListener("appinstalled",onInstalled);
    return()=>{window.removeEventListener("beforeinstallprompt",handler);window.removeEventListener("appinstalled",onInstalled);};
  },[isInstalled]);

  if(isInstalled)return null;

  const handleTap=async()=>{
    if(prompt){
      try{
        prompt.prompt();
        const{outcome}=await prompt.userChoice;
        if(outcome==="accepted"){localStorage.setItem("cq_pwa_installed","1");setIsInstalled(true);}
        setPrompt(null);
      }catch(e){
        // Native prompt can only be used once — if something else already
        // consumed it, this throws silently with no visible UI change.
        // Fall back to manual instructions instead of doing nothing.
        console.warn("Native install prompt failed, showing manual instructions:",e);
        setPrompt(null);
        setHint(isIOS?"ios":"manual");
      }
    }else if(isIOS){
      setHint("ios");
    }else{
      setHint("manual");
    }
  };

  return(
    <>
      <button onClick={handleTap} className="btn-press" style={{display:"inline-flex",alignItems:"center",gap:6,background:"#FFFDF6",border:"1.5px solid #FAB008",borderRadius:999,padding:"6px 13px",cursor:"pointer",fontFamily:"'Onest',sans-serif",fontSize:11.5,fontWeight:800,color:"#0B4644",letterSpacing:"0.03em",whiteSpace:"nowrap"}}>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#16684A" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>
        <span>INSTALL</span>
      </button>
      {hint&&(
        <div onClick={()=>setHint(null)} style={{position:"fixed",inset:0,zIndex:600,background:"rgba(11,70,68,0.48)",backdropFilter:"blur(4px)",display:"flex",alignItems:"flex-end",justifyContent:"center"}}>
          <div onClick={e=>e.stopPropagation()} style={{width:"100%",maxWidth:440,background:"#FFFCF3",border:"2px solid #0B4644",borderBottom:"none",borderRadius:"24px 24px 0 0",padding:"24px 20px 30px",fontFamily:"'Onest',sans-serif"}}>
            <div style={{fontSize:20,fontWeight:800,color:"#0B4644",marginBottom:8}}>
              {hint==="ios"?"Add CrediQ to your Home Screen":"Install CrediQ"}<span className="cq-gold-dot">.</span>
            </div>
            <div style={{fontSize:14,color:"#56645E",lineHeight:1.6}}>
              {hint==="ios"
                ?"Tap the Share icon in your browser toolbar, then choose \"Add to Home Screen\"."
                :"Open your browser menu (⋮ in the top corner), then choose \"Install app\" or \"Add to Home Screen\"."}
            </div>
            <button onClick={()=>setHint(null)} className="btn-press" style={{marginTop:18,width:"100%",height:50,border:"none",borderRadius:14,background:"#0B4644",color:"#FFFFFF",fontFamily:"'Onest',sans-serif",fontSize:15,fontWeight:800,cursor:"pointer"}}>
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}

const NOTIF_PROMPT_COOLDOWN_MS = 5 * 24 * 60 * 60 * 1000;
const QUICK_STUDY_HOURS = [
  { hour: 6, label: "6:00 AM" },
  { hour: 16, label: "4:00 PM" },
  { hour: 19, label: "7:00 PM" },
  { hour: 21, label: "9:00 PM" },
];

function StudyReminderPromptModal({ user, onClose, onEnabled, dark }) {
  const [selectedHour, setSelectedHour] = useState(19);
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState("");

  const surface = dark ? "#0C211F" : "#FFFDF8";
  const ink = dark ? "#FFFCF3" : "#0B4644";
  const muted = dark ? "rgba(255,252,243,0.72)" : "#56645E";
  const border = dark ? "rgba(255,252,243,0.14)" : "#E2EAE4";
  const chipBg = dark ? "rgba(255,252,243,0.06)" : "#F4F7F4";

  const handleEnable = async () => {
    setBusy(true);
    setErrMsg("");
    try {
      const res = await enableStudyNotifications(user?.uid, {
        studyHourWat: selectedHour,
        streakSaver: true,
      });
      if (res?.ok) {
        onEnabled?.(selectedHour);
      } else {
        setErrMsg(res?.message || "Please allow notifications in your browser prompt.");
      }
    } catch {
      setErrMsg("Could not enable reminders right now. You can turn them on anytime in Profile.");
    } finally {
      setBusy(false);
    }
  };

  const handleDismiss = () => {
    try {
      localStorage.setItem("cq_notif_prompt_dismissed_at", String(Date.now()));
    } catch {}
    onClose?.();
  };

  return (
    <div
      className="modal-overlay"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 520,
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
        padding: "16px 14px 24px",
        background: "rgba(6, 22, 21, 0.56)",
        fontFamily: "'Onest',sans-serif",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 430,
          background: surface,
          border: `1.5px solid ${border}`,
          borderRadius: 24,
          padding: "22px 20px 20px",
          boxShadow: "0 22px 54px rgba(6, 22, 21, 0.34)",
          position: "relative",
        }}
      >
        <button
          onClick={handleDismiss}
          aria-label="Close"
          style={{
            position: "absolute",
            top: 14,
            right: 14,
            width: 32,
            height: 32,
            borderRadius: "50%",
            border: `1px solid ${border}`,
            background: chipBg,
            color: muted,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: 800,
          }}
        >
          ✕
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 14 }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 18,
              background: dark ? "rgba(27,158,90,0.16)" : "#E9F5EE",
              border: `1.5px solid ${dark ? "rgba(27,158,90,0.34)" : "#C6E3D2"}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <img
              src="/images/q/256/q-helpful.webp"
              alt="Q Study Coach"
              width={46}
              height={46}
              style={{ objectFit: "contain" }}
            />
          </div>
          <div style={{ paddingRight: 22 }}>
            <div
              style={{
                fontSize: 10.5,
                fontWeight: 800,
                letterSpacing: "0.09em",
                color: dark ? "#FAB008" : "#16684A",
                marginBottom: 4,
              }}
            >
              DAILY STUDY COACH
            </div>
            <div style={{ fontSize: 19, fontWeight: 800, color: ink, lineHeight: 1.2 }}>
              Let Q keep you on track<span style={{ color: "#FAB008" }}>.</span>
            </div>
          </div>
        </div>

        <p style={{ margin: "0 0 14px", fontSize: 13.5, lineHeight: 1.55, color: muted }}>
          Pick when you study best. You’ll get <strong style={{ color: ink }}>one sharp nudge a day</strong> to protect your streak — never spam, quiet after 10 PM.
        </p>

        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: "0.07em", color: muted, marginBottom: 8 }}>
            CHOOSE YOUR STUDY HOUR (WAT)
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
            {QUICK_STUDY_HOURS.map((opt) => {
              const active = selectedHour === opt.hour;
              return (
                <button
                  key={opt.hour}
                  type="button"
                  onClick={() => setSelectedHour(opt.hour)}
                  style={{
                    padding: "10px 6px",
                    borderRadius: 12,
                    border: active ? "1.5px solid #0B4644" : `1.5px solid ${border}`,
                    background: active ? "#FAB008" : chipBg,
                    color: active ? "#0B4644" : ink,
                    fontFamily: "'Onest',sans-serif",
                    fontSize: 12,
                    fontWeight: 800,
                    cursor: "pointer",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {errMsg && (
          <div
            style={{
              marginBottom: 12,
              padding: "9px 12px",
              borderRadius: 12,
              background: "rgba(220, 38, 38, 0.1)",
              color: dark ? "#FCA5A5" : "#B91C1C",
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            {errMsg}
          </div>
        )}

        <button
          type="button"
          disabled={busy}
          onClick={handleEnable}
          className="btn-press"
          style={{
            width: "100%",
            height: 48,
            borderRadius: 14,
            background: "#FAB008",
            border: "1.5px solid #0B4644",
            color: "#0B4644",
            fontFamily: "'Onest',sans-serif",
            fontSize: 14.5,
            fontWeight: 800,
            cursor: busy ? "wait" : "pointer",
            marginBottom: 8,
            opacity: busy ? 0.75 : 1,
          }}
        >
          {busy ? "Activating Q Reminders..." : `Turn On ${formatWatHour(selectedHour)} Reminders`}
        </button>

        <button
          type="button"
          onClick={handleDismiss}
          style={{
            width: "100%",
            height: 40,
            borderRadius: 12,
            background: "transparent",
            border: "none",
            color: muted,
            fontFamily: "'Onest',sans-serif",
            fontSize: 13,
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          Not right now
        </button>
      </div>
    </div>
  );
}

function SubjectChangeFeeModal({ onPay, onClose, busy, dark }) {
  const surface = dark ? "#0C211F" : "#FFFDF8";
  const ink = dark ? "#FFFCF3" : "#0B4644";
  const muted = dark ? "rgba(255,252,243,0.74)" : "#56645E";
  const border = dark ? "rgba(255,252,243,0.14)" : "#E2EAE4";

  return (
    <div
      className="modal-overlay"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 530,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
        background: "rgba(6, 22, 21, 0.62)",
        fontFamily: "'Onest',sans-serif",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 400,
          background: surface,
          border: `1.5px solid ${border}`,
          borderRadius: 24,
          padding: "24px 20px 20px",
          boxShadow: "0 24px 56px rgba(6, 22, 21, 0.36)",
          textAlign: "center",
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "5px 12px",
            borderRadius: 999,
            background: dark ? "rgba(250,176,8,0.14)" : "#FDF3D7",
            color: dark ? "#FAB008" : "#8C5800",
            fontSize: 11,
            fontWeight: 800,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            marginBottom: 12,
          }}
        >
          SUBJECT CHANGE · ₦450
        </div>
        <h3 style={{ margin: "0 0 8px", fontSize: 21, fontWeight: 800, color: ink }}>
          Unlock Subject Change<span style={{ color: "#FAB008" }}>.</span>
        </h3>
        <p style={{ margin: "0 0 18px", fontSize: 13.5, lineHeight: 1.55, color: muted }}>
          Your first subject change was free. Additional subject changes cost{" "}
          <strong style={{ color: ink }}>₦450</strong> (one-time) to protect accounts from sharing and keep your study progress accurate.
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={onPay}
          className="btn-press"
          style={{
            width: "100%",
            height: 48,
            borderRadius: 14,
            background: "#FAB008",
            border: "1.5px solid #0B4644",
            color: "#0B4644",
            fontFamily: "'Onest',sans-serif",
            fontSize: 14.5,
            fontWeight: 800,
            cursor: busy ? "wait" : "pointer",
            marginBottom: 8,
            opacity: busy ? 0.75 : 1,
          }}
        >
          {busy ? "Opening Paystack..." : "Pay ₦450 & Change Subjects"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onClose}
          style={{
            width: "100%",
            height: 40,
            borderRadius: 12,
            background: "transparent",
            border: "none",
            color: muted,
            fontFamily: "'Onest',sans-serif",
            fontSize: 13,
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

function PWABanner({ dark }){
  const[prompt,setPrompt]=useState(null);
  const[justInstalled,setJustInstalled]=useState(false);
  const[isInstalled,setIsInstalled]=useState(()=>isStandaloneInstalled());
  const[visible,setVisible]=useState(()=>{
    const last=Number(localStorage.getItem("cq_pwa_last_dismissed")||0);
    return Date.now()-last>PWA_DISMISS_COOLDOWN_MS;
  });
  const isIOS=useMemo(()=>/iphone|ipad|ipod/i.test(navigator.userAgent)&&!window.MSStream,[]);

  useEffect(()=>{
    if(isInstalled)return;
    const handler=e=>{e.preventDefault();setPrompt(e);};
    const onInstalled=()=>{
      localStorage.setItem("cq_pwa_installed","1");
      setIsInstalled(true);setJustInstalled(true);
      setTimeout(()=>setJustInstalled(false),5000);
    };
    window.addEventListener("beforeinstallprompt",handler);
    window.addEventListener("appinstalled",onInstalled);
    return()=>{window.removeEventListener("beforeinstallprompt",handler);window.removeEventListener("appinstalled",onInstalled);};
  },[isInstalled]);

  if(isInstalled&&!justInstalled)return null;
  if(!visible&&!justInstalled)return null;
  if(!justInstalled&&!isIOS&&!prompt)return null;

  if(justInstalled){
    return(
      <div style={{position:"fixed",bottom:84,left:14,right:14,maxWidth:460,margin:"0 auto",zIndex:490,background:"#0B4644",border:"2px solid #0B4644",borderRadius:18,padding:"14px 18px",display:"flex",alignItems:"center",gap:12,boxShadow:"0 12px 32px rgba(11,70,68,0.28)",fontFamily:"'Onest',sans-serif"}}>
        <CheckCircle size={22} color="#FAB008" style={{flexShrink:0}}/>
        <div>
          <div style={{fontSize:15,fontWeight:800,color:"#FFFFFF"}}>CrediQ is now on your phone<span className="cq-gold-dot">.</span></div>
          <div style={{fontSize:12,color:"rgba(255,252,243,0.78)",marginTop:2}}>Open CrediQ directly from your Home Screen anytime.</div>
        </div>
      </div>
    );
  }

  const handleDismiss=()=>{setVisible(false);localStorage.setItem("cq_pwa_last_dismissed",String(Date.now()));};

  const cardBg = dark ? "#0C211F" : "#FFFFFF";
  const cardBorder = dark ? "rgba(255,252,243,0.14)" : "#E4E8E3";
  const cardInk = dark ? "#FFFCF3" : "#0B4644";
  const cardMuted = dark ? "rgba(255,252,243,0.72)" : "#56645E";

  if(isIOS){
    return(
      <div style={{position:"fixed",bottom:84,left:14,right:14,maxWidth:460,margin:"0 auto",zIndex:490,background:cardBg,border:`1.5px solid ${cardBorder}`,borderRadius:18,padding:"14px 16px",display:"flex",alignItems:"center",gap:12,boxShadow:"0 12px 32px rgba(11,70,68,0.18)",fontFamily:"'Onest',sans-serif"}}>
        <div style={{width:38,height:38,borderRadius:12,background:dark?"rgba(27,158,90,0.16)":"#E8F3EC",border:`1px solid ${dark?"rgba(27,158,90,0.34)":"#C8DFD1"}`,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={cardInk} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="2" width="12" height="20" rx="3"/><circle cx="12" cy="18" r="1"/></svg>
        </div>
        <div style={{flex:1,minWidth:0}}>
          <div style={{fontSize:14.5,fontWeight:800,color:cardInk}}>Add CrediQ to Home Screen</div>
          <div style={{fontSize:12,color:cardMuted,marginTop:2}}>Tap Share below, then "Add to Home Screen"</div>
        </div>
        <button onClick={handleDismiss} style={{flexShrink:0,background:"none",border:"none",cursor:"pointer",color:cardMuted,padding:4,lineHeight:1,fontWeight:800}}>✕</button>
      </div>
    );
  }

  const handleInstall=async()=>{
    if(!prompt)return;
    prompt.prompt();
    const{outcome}=await prompt.userChoice;
    setPrompt(null);
    if(outcome==="accepted"){
      localStorage.setItem("cq_pwa_installed","1");
      setIsInstalled(true);setJustInstalled(true);
      setTimeout(()=>setJustInstalled(false),5000);
    }else{
      handleDismiss();
    }
  };

  return(
    <div style={{position:"fixed",bottom:84,left:14,right:14,maxWidth:460,margin:"0 auto",zIndex:490,background:cardBg,border:`1.5px solid ${cardBorder}`,borderRadius:18,padding:"14px 16px",display:"flex",alignItems:"center",gap:12,boxShadow:"0 12px 32px rgba(11,70,68,0.18)",fontFamily:"'Onest',sans-serif"}}>
      <div style={{width:38,height:38,borderRadius:12,background:dark?"rgba(27,158,90,0.16)":"#E8F3EC",border:`1px solid ${dark?"rgba(27,158,90,0.34)":"#C8DFD1"}`,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={cardInk} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="2" width="12" height="20" rx="3"/><circle cx="12" cy="18" r="1"/></svg>
      </div>
      <div style={{flex:1,minWidth:0}}>
        <div style={{fontSize:14.5,fontWeight:800,color:cardInk}}>Install CrediQ App</div>
        <div style={{fontSize:12,color:cardMuted,marginTop:2}}>Faster access & offline study readiness</div>
      </div>
      <button onClick={handleInstall} className="btn-press" style={{flexShrink:0,padding:"9px 16px",background:"#FAB008",border:"1.5px solid #0B4644",borderRadius:11,color:"#0B4644",fontFamily:"'Onest',sans-serif",fontSize:12,fontWeight:800,cursor:"pointer"}}>Install</button>
      <button onClick={handleDismiss} style={{flexShrink:0,background:"none",border:"none",cursor:"pointer",color:cardMuted,padding:4,lineHeight:1,fontWeight:800}}>✕</button>
    </div>
  );
}

export default function App() {
  // INSTANT: read from cache synchronously (0ms) — no Firebase wait for returning users
  // Default guest preview profile when no user is signed in yet, so Home can be previewed directly
  const DEFAULT_GUEST_USER = useMemo(() => ({
    uid: "guest_preview",
    name: "",
    email: "",
    isGuest: true,
    onboarded: false,
    examTrack: "JAMB",
    examTracks: ["JAMB", "JUPEB"],
    preparationMode: "BOTH",
    subjects: ["Biology", "Chemistry", "Use of English", "Physics"],
    subjectsByTrack: {
      JAMB: ["Biology", "Chemistry", "Use of English", "Physics"],
      JUPEB: ["Physics", "Chemistry", "Biology"],
    },
  }), []);
  const cachedUser=useMemo(()=>UserCache.get(),[]);
  const isOAuthCallback=useMemo(()=>{
    try{
      const h=window.location.hash||"";
      const s=window.location.search||"";
      return h.includes("access_token=")||s.includes("code=");
    }catch{return false;}
  },[]);
  const hasDoneOnboarding=useMemo(()=>{
    try{
      return Boolean(cachedUser?.onboarded||localStorage.getItem("cq_onboarding_done")==="1");
    }catch{return Boolean(cachedUser?.onboarded);}
  },[cachedUser]);
  const [screen,setScreen]=useState(()=>{
    if(isOAuthCallback)return "loading";
    return hasDoneOnboarding?"dashboard":"onboard";
  });
  const [user,setUser]=useState(()=>cachedUser||DEFAULT_GUEST_USER);
  const [serverNotifications,setServerNotifications]=useState([]);
  const [history,setHistory]=useState([]);

  // Pull the durable notification inbox whenever the learner signs in, reconnects,
  // or returns to the app. Push delivery alone cannot guarantee offline catch-up.
  const refreshServerNotifications=useCallback(async()=>{
    if(!user?.uid||user?.isGuest||user.uid==="guest_preview"||!navigator.onLine)return;
    const {data,error}=await supabase
      .from("user_notifications")
      .select("id,user_id,title,body,url,tag,created_at,read_at")
      .eq("user_id",user.uid)
      .order("created_at",{ascending:false})
      .limit(500);
    if(!error&&Array.isArray(data))setServerNotifications(data);
  },[user?.uid,user?.isGuest]);

  useEffect(()=>{
    if(!user?.uid||user?.isGuest||user.uid==="guest_preview"){
      setServerNotifications([]);
      return;
    }
    refreshServerNotifications();
    const onOnline=()=>refreshServerNotifications();
    const onVisible=()=>{if(document.visibilityState==="visible")refreshServerNotifications();};
    window.addEventListener("online",onOnline);
    document.addEventListener("visibilitychange",onVisible);
    return()=>{
      window.removeEventListener("online",onOnline);
      document.removeEventListener("visibilitychange",onVisible);
    };
  },[refreshServerNotifications,user?.uid,user?.isGuest]);

  const markServerNotificationRead=useCallback(async(notificationId)=>{
    if(!user?.uid||!notificationId)return;
    const readAt=new Date().toISOString();
    const {error}=await supabase
      .from("user_notifications")
      .update({read_at:readAt})
      .eq("id",notificationId)
      .eq("user_id",user.uid);
    if(!error)setServerNotifications(prev=>prev.map(item=>item.id===notificationId?{...item,read_at:readAt}:item));
  },[user?.uid]);

  const markAllServerNotificationsRead=useCallback(async()=>{
    if(!user?.uid)return;
    const unreadIds=serverNotifications.filter(item=>!item.read_at).map(item=>item.id);
    if(unreadIds.length===0)return;
    const readAt=new Date().toISOString();
    const {error}=await supabase
      .from("user_notifications")
      .update({read_at:readAt})
      .eq("user_id",user.uid)
      .in("id",unreadIds);
    if(!error)setServerNotifications(prev=>prev.map(item=>unreadIds.includes(item.id)?{...item,read_at:readAt}:item));
  },[user?.uid,serverNotifications]);

  const openServerNotification=useCallback((item)=>{
    if(!item)return;
    markServerNotificationRead(item.id);
    try{
      const target=new URL(item.url||"/",window.location.origin);
      if(target.origin===window.location.origin){
        const tab=target.searchParams.get("tab");
        const screens={study:"notes",tests:"setup",progress:"analytics"};
        setScreen(screens[tab]||"dashboard");
        return;
      }
      window.location.assign(target.href);
    }catch{setScreen("dashboard");}
  },[markServerNotificationRead]);
  const [QB,setQB]=useState({});
  const [themeMode,setThemeMode]=useState(()=>{
    try{return localStorage.getItem("cq_theme_mode")||"light";}catch{return "light";}
  });
  const [systemPrefersDark,setSystemPrefersDark]=useState(()=>{
    try{return Boolean(window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches);}catch{return false;}
  });
  const lastTapRef=useRef({x:null,y:null});
  useEffect(()=>{
    const recordTap=e=>{
      if(e.clientX||e.clientY) lastTapRef.current={x:e.clientX,y:e.clientY};
    };
    window.addEventListener("pointerdown",recordTap,{passive:true,capture:true});
    window.addEventListener("click",recordTap,{passive:true,capture:true});
    return ()=>{
      window.removeEventListener("pointerdown",recordTap,{capture:true});
      window.removeEventListener("click",recordTap,{capture:true});
    };
  },[]);
  const dark=themeMode==="dark"||(themeMode==="system"&&systemPrefersDark);
  const setDark=next=>{
    const resolved=typeof next==="function"?next(dark):Boolean(next);
    const nextTheme=resolved?"dark":"light";
    runWithThemeCircleReveal(
      ()=>{
        document.documentElement.setAttribute("data-theme",nextTheme);
        flushSync(()=>setThemeMode(nextTheme));
      },
      lastTapRef.current.x,
      lastTapRef.current.y
    );
  };

  useEffect(()=>{
    try{localStorage.setItem("cq_theme_mode",themeMode);}catch{}
    const isDark=themeMode==="dark"||(themeMode==="system"&&systemPrefersDark);
    document.documentElement.setAttribute("data-theme",isDark?"dark":"light");
    const metaTheme=document.querySelector('meta[name="theme-color"]');
    if(metaTheme)metaTheme.setAttribute("content",isDark?"#071A19":"#FFFCF3");
  },[themeMode,systemPrefersDark]);

  useEffect(()=>{
    if(!window.matchMedia)return;
    const mq=window.matchMedia("(prefers-color-scheme: dark)");
    const onChange=e=>setSystemPrefersDark(e.matches);
    mq.addEventListener("change",onChange);
    return ()=>mq.removeEventListener("change",onChange);
  },[]);
  const [examConfig,setExamConfig]=useState(null);
  const [examInitial,setExamInitial]=useState(null); // {current,answers} for a resumed session
  const [resumeCandidate,setResumeCandidate]=useState(null); // validated interrupted-session snapshot, or null
  const [drillResume,setDrillResume]=useState(null); // {questions,subject,current,answers,startTime} for a resumed drill
  const [tutorResume,setTutorResume]=useState(null); // {questions,subject,idx,selectedOpt,revealed} for a resumed AI Tutor session
  const [tutorSubject,setTutorSubject]=useState(null);
  const [theoryConfig,setTheoryConfig]=useState(null);
  const [examResult,setExamResult]=useState(null);
  const [showPremiumGate,setShowPremiumGate]=useState(false);
  const [showSessionMismatch,setShowSessionMismatch]=useState(false);
  const [showReminderPrompt,setShowReminderPrompt]=useState(false);
  const [showSubjectFeeModal,setShowSubjectFeeModal]=useState(false);
  const [subjectFeeBusy,setSubjectFeeBusy]=useState(false);
  const isSubjectEditFlowRef=useRef(false);

  // ── SINGLE-DEVICE ANTI-ACCOUNT-SHARING LOCK ──
  // Claims the active session token in Supabase Auth user_metadata on login or device takeover.
  // Any second device signed into the same account is immediately locked by SessionMismatchModal.
  const claimActiveDeviceSession=useCallback(async()=>{
    try{
      const token=Session.generate();
      await supabase.auth.updateUser({data:{active_session_token:token}});
    }catch{}
  },[]);

  const verifyActiveDeviceSession=useCallback(async()=>{
    try{
      const localToken=Session.get();
      const {data:{user:authUser}}=await supabase.auth.getUser();
      if(!authUser)return;
      const remoteToken=authUser.user_metadata?.active_session_token;
      if(!remoteToken){
        // First time enforcing single-device on this account: claim it cleanly
        const token=localToken||Session.generate();
        await supabase.auth.updateUser({data:{active_session_token:token}});
        return;
      }
      if(!localToken){
        // Existing signed-in browser before lock was deployed: adopt remote token once on cold boot
        try{localStorage.setItem("cq_session_token",remoteToken);}catch{}
        return;
      }
      if(remoteToken!==localToken){
        setShowSessionMismatch(true);
      }
    }catch{}
  },[]);

  // ── FORCE FRESH APP VERSION ──
  const screenRef=useRef(screen);
  useEffect(()=>{screenRef.current=screen;},[screen]);

  // ── SAFE APP UPDATE CHECK (Zero First-Install or Welcome-Screen Reload Loops!) ──
  // Only reloads when a REAL update replaces an ALREADY-ACTIVE service worker controller,
  // never on first install, never during Google OAuth callbacks, never mid-exam/onboarding,
  // and at most once per browser session.
  useEffect(()=>{
    if(!("serviceWorker" in navigator))return;
    const hadControllerOnMount=Boolean(navigator.serviceWorker.controller);
    let reloaded=false;
    const forceReloadOnNewVersion=()=>{
      if(reloaded||!hadControllerOnMount)return;
      try{
        if(sessionStorage.getItem("cq_sw_reloaded_once")==="1")return;
        const h=window.location.hash||"";
        const s=window.location.search||"";
        if(h.includes("access_token=")||s.includes("code=")||s.includes("trxref=")||s.includes("reference="))return;
      }catch{}
      const cur=screenRef.current;
      if(["exam","theory","auth","onboard","loading"].includes(cur))return;
      reloaded=true;
      try{sessionStorage.setItem("cq_sw_reloaded_once","1");}catch{}
      window.location.reload();
    };
    navigator.serviceWorker.getRegistration().then(reg=>{
      if(!reg)return;
      reg.update().catch(()=>{});
    }).catch(()=>{});
    navigator.serviceWorker.addEventListener("controllerchange",forceReloadOnNewVersion);
    const onVisible=()=>{
      if(document.visibilityState==="visible"){
        navigator.serviceWorker.getRegistration().then(reg=>reg?.update().catch(()=>{})).catch(()=>{});
      }
    };
    document.addEventListener("visibilitychange",onVisible);
    return()=>{
      navigator.serviceWorker.removeEventListener("controllerchange",forceReloadOnNewVersion);
      document.removeEventListener("visibilitychange",onVisible);
    };
  },[]);

  const [historyLoaded,setHistoryLoaded]=useState(true);
  const [streak,setStreak]=useState({count:0,studiedToday:false});
  const {toasts,show}=useToast();

  // Always reset scroll to top on every screen change (e.g., Onboarding -> Home)
  useEffect(()=>{
    window.scrollTo({top:0,left:0,behavior:"instant"});
  },[screen]);
  const T=dark?DARK:LIGHT;
  const userDocUnsub=useRef(null);

  const attachUserListener=uid=>{
    if(userDocUnsub.current)clearInterval(userDocUnsub.current);
    userDocUnsub.current=setInterval(async()=>{
      if(typeof document!=="undefined"&&document.visibilityState==="hidden")return;
      if(typeof navigator!=="undefined"&&navigator.onLine===false)return;
      try{
        const {data:{session}}=await supabase.auth.getSession();
        if(!session?.user||session.user.id!==uid)return;
        verifyActiveDeviceSession();
        const fresh=await loadLearnerFullState(session.user);
        if(!fresh)return;
        setUser(prev=>{
          if(prev?.isPremium===fresh.isPremium&&prev?.premiumExpiry===fresh.premiumExpiry)return prev;
          UserCache.set(fresh);
          const prevExpMs=prev?.premiumExpiry?new Date(prev.premiumExpiry).getTime():0;
          const freshExpMs=fresh?.premiumExpiry?new Date(fresh.premiumExpiry).getTime():0;
          if(!prev?.isPremium&&fresh.isPremium){
            setShowPremiumGate(false);
            triggerPassCelebration(false,fresh.premiumExpiry);
          }else if(prev?.isPremium&&fresh.isPremium&&freshExpMs>prevExpMs+86400000){
            setShowPremiumGate(false);
            triggerPassCelebration(true,fresh.premiumExpiry);
          }
          return fresh;
        });
      }catch{}
    },90000);
  };

  useEffect(()=>{
    const params=new URLSearchParams(window.location.search);
    const ref=params.get("ref");
    if(ref){
      const code=ref.trim().toUpperCase().replace(/[^A-Z0-9_-]/g,"").slice(0,40);
      if(code){
        localStorage.setItem("cq_ref",code);
        try{
          const clickKey=`cq_ref_clicked_${code}`;
          if(!sessionStorage.getItem(clickKey)){
            sessionStorage.setItem(clickKey,"1");
            supabase.rpc("increment_referral_click_v1",{p_referral_code:code}).catch(()=>{});
          }
        }catch{}
      }
    }
  },[]);

  useEffect(()=>setStreak(Streak.get()),[]);

  const withTimeout=(promise,ms,label)=>Promise.race([
    promise,
    new Promise((_,reject)=>setTimeout(()=>reject(new Error(`${label||"operation"} timed out after ${ms}ms`)),ms)),
  ]);

  const resyncPendingSessions=async uid=>{
    const pending=PendingSessions.getAll().filter(p=>p.uid===uid);
    if(!pending.length)return;
    const results=await Promise.allSettled(
      pending.map(p=>withTimeout(saveSession(uid,p.data),10000,"Resync pending session"))
    );
    let anySynced=false;
    results.forEach((r,i)=>{
      if(r.status==="fulfilled"){PendingSessions.remove(pending[i].id);anySynced=true;}
      else console.warn("Pending sync failed — will retry next load:",r.reason);
    });
    if(anySynced){
      loadHistory(uid).catch(()=>{});
    }
  };

  const normalizeSessionForUi=s=>{
    const p=s.provenance||s;
    const score=Number(p.score??p.correct??0);
    const total=Number(p.total??0);
    const pct=Number(p.pct??(total>0?Math.round((score/total)*100):0));
    return{
      id:s.id,
      examTrack:p.examTrack||p.examCode||"JUPEB",
      learningPathId:p.learningPathId||null,
      subject:p.subject||"Practice",
      year:p.year||"mixed",
      mode:p.mode||"practice",
      score,
      correct:score,
      total,
      pct,
      grade:p.grade||numToGrade(pct),
      wrongTopics:p.wrongTopics||[],
      questionResults:p.questionResults||[],
      topicBreakdown:p.topicBreakdown||{},
      duration:Number(p.duration||0),
      date:s.ended_at||s.started_at||s.date||new Date().toISOString(),
      isDrill:(p.mode==="Drill"||p.isDrill),
    };
  };

  const loadHistory=async (uid,trackOverride=null)=>{
    setHistoryLoaded(false);
    const activeTrack=trackOverride||user?.examTrack||getStoredActiveTrack()||"JUPEB";
    try{
      const {data:rows,error}=await withTimeout(
        supabase.from("learning_sessions").select("*").eq("learner_id",uid).order("started_at",{ascending:true}).limit(250),
        10000,
        "Load history"
      );
      if(error)throw new Error(error.message);
      const allNorm=(rows||[])
        .filter(r=>r.status==="completed"||(r.provenance&&(typeof r.provenance.score==="number"||r.provenance.mode==="Theory")))
        .map(normalizeSessionForUi);
      const trackSessions=filterHistoryForTrack(allNorm,activeTrack);
      setHistory(trackSessions);
      HistoryCache.set(`${uid}_${activeTrack}`,trackSessions);
      resyncPendingSessions(uid).catch(()=>{});
    }catch(e){
      console.error("Load history — falling back to cache:",e);
      const cached=HistoryCache.get(`${uid}_${activeTrack}`)||HistoryCache.get(uid);
      if(cached&&cached.length){
        setHistory(cached);
        show("Slow connection — showing your last saved data.","info");
      }
    }
    finally{setHistoryLoaded(true);}
  };

  // Switch between JUPEB and JAMB tracks under the same account
  // If the selected track is not yet configured, route to onboarding to set it up
  // without overwriting or deleting existing tracks or progress.
  const handleSwitchExamTrack=async nextTrack=>{
    if(!user||nextTrack===user.examTrack)return;
    const isConfigured=(user.subjectsByTrack?.[nextTrack]?.length>0)||Boolean(user.learningPathIds?.[nextTrack]);
    if(!isConfigured){
      const updatedUser={
        ...user,
        preparationMode:"BOTH",
        examTrack:nextTrack,
      };
      setUser(updatedUser);
      setScreen("onboard");
      show(`Let's set up your ${nextTrack} subjects`,"info");
      return;
    }
    setStoredActiveTrack(nextTrack);
    const trackSubjects=user.subjectsByTrack?.[nextTrack]?.length
      ?user.subjectsByTrack[nextTrack]
      :(nextTrack==="JAMB"?["Use of English","Mathematics","Physics","Chemistry"]:user.subjects||[]);
    const updatedUser={
      ...user,
      examTrack:nextTrack,
      subjects:trackSubjects,
      mastery:user.masteryByTrack?.[nextTrack]||{},
    };
    setUser(updatedUser);
    UserCache.set(updatedUser);
    setQB({});
    await loadHistory(user.uid,nextTrack);
    if(trackSubjects.length)loadQuestions(trackSubjects,nextTrack);
    show(`Switched to ${nextTrack} track ✓`,"info");
  };

  // Auth state via Supabase
  useEffect(()=>{
    // Track notification open (?from_notif=<tag>) and clean query param
    try{
      const p=new URLSearchParams(window.location.search||"");
      const notifTag=p.get("from_notif");
      if(notifTag){
        window.sessionStorage?.setItem("cq_from_notif",notifTag);
        track("notification_opened",{tag:notifTag,tab:p.get("tab")||"home"});
        p.delete("from_notif");
        const cleanQs=p.toString();
        window.history.replaceState(null,"",window.location.pathname+(cleanQs?`?${cleanQs}`:"")+window.location.hash);
      }
    }catch{}
    const safetyTimer=setTimeout(()=>setScreen(s=>s==="loading"?"landing":s),6000);
    const {data:{subscription}}=supabase.auth.onAuthStateChange(async (event,session)=>{
      // Immediately strip any OAuth #access_token=... hash from the URL bar
      try{
        if(window.location.hash&&window.location.hash.includes("access_token=")){
          window.history.replaceState(null,"",window.location.pathname+window.location.search);
        }
      }catch{}
      const sbUser=session?.user;
      if(sbUser){
        // Instant cached boot (<50ms): if cached profile matches this user, enter dashboard immediately and refresh in background
        const cachedMatch=UserCache.get();
        if(cachedMatch&&cachedMatch.uid===sbUser.id&&cachedMatch.onboarded){
          clearTimeout(safetyTimer);
          setUser({...cachedMatch,isGuest:false});
          setScreen("dashboard");
        }
        try{
          let userData=await Promise.race([
            loadLearnerFullState(sbUser),
            new Promise(resolve=>setTimeout(()=>resolve(cachedMatch||null),3500)),
          ]);
          clearTimeout(safetyTimer);
          if(!userData){
            const referredBy=localStorage.getItem("cq_ref")||null;
            userData=await createLearnerProfileInSupabase(sbUser,sbUser.user_metadata?.full_name||"",(n,id)=>makeRef(id||sbUser.id),referredBy);
            if(referredBy)localStorage.removeItem("cq_ref");
          }
          if(userData){
            let mergedUser={...userData,isGuest:false};
            try{
              const pendingRaw=localStorage.getItem("cq_pending_guest_plan");
              if(pendingRaw){
                const pendingPlan=JSON.parse(pendingRaw);
                if(!mergedUser.onboarded&&(pendingPlan?.jambSubjects?.length||pendingPlan?.jupebSubjects?.length)){
                  const synced=await saveLearnerOnboardingAndPaths(sbUser.id,pendingPlan);
                  if(synced){
                    mergedUser={...mergedUser,...synced,name:pendingPlan.name||mergedUser.name,isGuest:false,onboarded:true};
                  }
                }
                localStorage.removeItem("cq_pending_guest_plan");
              }
            }catch{}
            setUser(mergedUser);
            UserCache.set(mergedUser);
            localStorage.setItem("cq_current_uid",mergedUser.uid);
            setShowSavePlanPrompt(false);
            setAuthGateMessage("");
            if(!mergedUser.onboarded){
              setOnboardStartWithWelcome(false);
              setScreen("onboard");
            }else{
              try{localStorage.setItem("cq_onboarding_done","1");}catch{}
              setScreen("dashboard");
            }
            if(event==="SIGNED_IN")claimActiveDeviceSession();
            loadHistory(mergedUser.uid,mergedUser.examTrack);
            attachUserListener(mergedUser.uid);
          }else{
            const fallbackUser={
              ...DEFAULT_GUEST_USER,
              uid:sbUser.id,
              email:sbUser.email||"",
              name:sbUser.user_metadata?.full_name||sbUser.user_metadata?.name||(sbUser.email?sbUser.email.split("@")[0]:"Scholar"),
              isGuest:false,
              onboarded:true,
            };
            setUser(fallbackUser);
            UserCache.set(fallbackUser);
            setScreen("dashboard");
          }
        }catch(authErr){
          console.error("[CrediQ] onAuthStateChange error:",authErr);
          const fallbackUser={
            ...DEFAULT_GUEST_USER,
            uid:sbUser.id,
            email:sbUser.email||"",
            name:sbUser.user_metadata?.full_name||sbUser.user_metadata?.name||(sbUser.email?sbUser.email.split("@")[0]:"Scholar"),
            isGuest:false,
            onboarded:true,
          };
          setUser(fallbackUser);
          UserCache.set(fallbackUser);
          try{localStorage.setItem("cq_onboarding_done","1");}catch{}
          setScreen("dashboard");
        }
      }else{
        const existingCache=UserCache.get();
        const doneFlag=(()=>{try{return localStorage.getItem("cq_onboarding_done")==="1";}catch{return false;}})();
        if(existingCache&&(existingCache.isGuest||existingCache.onboarded)){
          const preservedGuest={...existingCache,isGuest:true,onboarded:Boolean(existingCache.onboarded||doneFlag)};
          setUser(preservedGuest);
          UserCache.set(preservedGuest);
          if(preservedGuest.onboarded){
            setScreen(prev=>(prev==="onboard"?"dashboard":prev));
          }
        }else if(doneFlag){
          const preserved={...DEFAULT_GUEST_USER,onboarded:true};
          setUser(preserved);
          setScreen(prev=>(prev==="onboard"?"dashboard":prev));
        }else{
          setUser(DEFAULT_GUEST_USER);
        }
        setHistory([]);setQB({});
        if(userDocUnsub.current){clearInterval(userDocUnsub.current);userDocUnsub.current=null;}
      }
    });
    return ()=>{clearTimeout(safetyTimer);subscription.unsubscribe();if(userDocUnsub.current)clearInterval(userDocUnsub.current);};
  },[]);

  // LAZY LOADING — questions load in parallel from Supabase RPC (cached in IndexedDB per examTrack + subject)
  const loadQuestions=async (subjects,trackOverride=null)=>{
    if(!subjects?.length)return;
    const activeTrack=trackOverride||user?.examTrack||getStoredActiveTrack()||"JUPEB";
    try{
      const qb={};
      await Promise.all(subjects.map(async subject=>{
        const cacheKey=`questions_v3_${activeTrack}_${subject}`;
        const CACHE_TTL_MS=24*60*60*1000; // 24h TTL so question bank updates always propagate
        let stalePayload=null;
        try{
          const cached=await IDB.get(cacheKey);
          const payload=cached&&cached.__v3?cached.data:null;
          const isFresh=cached&&cached.__v3&&(Date.now()-(cached.cachedAt||0)<CACHE_TTL_MS);
          if(payload&&Object.keys(payload).length>0){
            if(isFresh){qb[subject]=payload;return;}
            stalePayload=payload;
          }
        }catch{}
        const startedAt=Date.now();
        reportAppEvent({eventName:"question_load_started",severity:"info",feature:"question_bank",examTrack:activeTrack,subjectCode:subject});
        let list=[];
        try{
          list=await withTimeout(fetchQuestionsFromSupabase(subject,activeTrack),20000,`QB fetch (${activeTrack} ${subject})`);
        }catch(fetchErr){
          console.error(`QB fetch failed for ${activeTrack} ${subject}:`,fetchErr);
          if(stalePayload){qb[subject]=stalePayload;return;}
          const isTransientOffline=(typeof navigator!=="undefined"&&navigator.onLine===false)||(typeof document!=="undefined"&&document.visibilityState==="hidden");
          if(!isTransientOffline){
            reportAppEvent({
              eventName:"question_load_failed",
              severity:"error",
              feature:"question_bank",
              examTrack:activeTrack,
              subjectCode:subject,
              errorCode:fetchErr?.code||fetchErr?.name||"FETCH_ERROR",
              errorMessage:fetchErr?.message||"Question fetch failed",
              metadata:{
                duration_ms:Date.now()-startedAt,
                canonical_subject_code:fetchErr?.subjectCode||null,
                raw_count:Number.isFinite(fetchErr?.rawCount)?fetchErr.rawCount:null,
                rejected_count:Number.isFinite(fetchErr?.rejectedCount)?fetchErr.rejectedCount:null,
                response_type:fetchErr?.responseType||null,
                response_keys:Array.isArray(fetchErr?.responseKeys)?fetchErr.responseKeys:null,
                rpc_error_code:fetchErr?.code||null,
              }
            });
          }
          return;
        }
        if(!Array.isArray(list)||list.length===0){
          reportAppEvent({
            eventName:"question_load_failed",
            severity:"error",
            feature:"question_bank",
            examTrack:activeTrack,
            subjectCode:subject,
            errorCode:"EMPTY_QUESTION_RESULT",
            errorMessage:"Question RPC returned no objective questions",
            metadata:{duration_ms:Date.now()-startedAt,normalized_count:0,canonical_subject_code:null}
          });
          return;
        }
        const objOnly=(list||[]).filter(q=>q.examType!=="THEORY"&&q.type!=="theory");
        const byYear={};
        objOnly.forEach(data=>{
          const year=String(data.year||2024);
          if(!byYear[year])byYear[year]=[];
          byYear[year].push(data);
        });
        if(Object.keys(byYear).length>0){
          qb[subject]=byYear;
          reportAppEvent({eventName:"question_load_succeeded",severity:"info",feature:"question_bank",examTrack:activeTrack,subjectCode:subject,metadata:{question_count:objOnly.length,duration_ms:Date.now()-startedAt}});
          try{await IDB.set(cacheKey,{__v3:true,cachedAt:Date.now(),data:byYear});}catch{}
        }else{
          reportAppEvent({eventName:"question_load_failed",severity:"error",feature:"question_bank",examTrack:activeTrack,subjectCode:subject,errorCode:"NO_OBJECTIVE_QUESTIONS",errorMessage:"No objective questions available after filtering",metadata:{fetched_count:Array.isArray(list)?list.length:0,duration_ms:Date.now()-startedAt}});
        }
      }));
      if(Object.keys(qb).length>0){
        setQB(qb);
      }else{
        show("Couldn't load questions. Please check your internet connection and try again.","error");
      }
    }catch(e){
      console.error("Load questions:",e);
      show("Couldn't load questions. Check your internet connection.","error");
    }
  };

  const [onboardComplete,setOnboardComplete]=useState(false);
  const [studyFocus,setStudyFocus]=useState({subject:null,topic:null});
  const [inStudyLesson,setInStudyLesson]=useState(false);
  const [onboardStartWithWelcome,setOnboardStartWithWelcome]=useState(true);
  const [authInitialMode,setAuthInitialMode]=useState("signup");
  const [authGateMessage,setAuthGateMessage]=useState("");
  const [showSavePlanPrompt,setShowSavePlanPrompt]=useState(false);

  const isGuestAccount=u=>!u||Boolean(u.isGuest)||!u.uid||u.uid==="guest_preview";

  const openAuthFlow=(mode="signup",gateMsg="")=>{
    setAuthInitialMode(mode);
    setAuthGateMessage(gateMsg);
    setScreen("auth");
  };

  const handleAuth=userData=>{
    localStorage.setItem("cq_current_uid",userData.uid||"anon");
    setUser(userData);
    UserCache.set(userData);
    setShowSavePlanPrompt(false);
    setAuthGateMessage("");
    if(userData.onboarded){
      setScreen("dashboard");
    }else{
      setOnboardStartWithWelcome(false);
      setScreen("onboard");
    }
    if("Notification" in window && Notification.permission==="granted"){
      setupNotifications(userData);
    }
    claimActiveDeviceSession();
    if(userData.uid)loadHistory(userData.uid,userData.examTrack);
  };

  // Re-verify single-device lock immediately whenever the student switches back to the app
  useEffect(()=>{
    if(!user||isGuestAccount(user))return;
    verifyActiveDeviceSession();
    const onVisible=()=>{
      if(document.visibilityState==="visible")verifyActiveDeviceSession();
    };
    document.addEventListener("visibilitychange",onVisible);
    return ()=>document.removeEventListener("visibilitychange",onVisible);
  },[user?.uid,verifyActiveDeviceSession]);

  // ── SUBJECT CHANGE GATE (1st change FREE, 2nd+ change costs ₦450 via Paystack) ──
  const handleRequestSubjectChange=async(withWelcome=false)=>{
    if(isGuestAccount(user)||!user?.onboarded){
      isSubjectEditFlowRef.current=false;
      setOnboardStartWithWelcome(Boolean(withWelcome));
      setScreen("onboard");
      return;
    }
    try{
      const {data:{user:authUser}}=await supabase.auth.getUser();
      const meta=authUser?.user_metadata||{};
      const changeCount=Number(meta.subject_change_count||0);
      const hasPaidCredit=Boolean(meta.subject_change_credit);
      if(changeCount===0||hasPaidCredit){
        isSubjectEditFlowRef.current=true;
        setOnboardStartWithWelcome(false);
        setScreen("onboard");
        if(changeCount===0){
          show("First subject change is free. Future changes cost ₦450.","info");
        }
        return;
      }
      setShowSubjectFeeModal(true);
    }catch{
      setShowSubjectFeeModal(true);
    }
  };

  const handlePaySubjectChangeFee=async()=>{
    if(!user||isGuestAccount(user))return;
    setSubjectFeeBusy(true);
    try{
      const {data:{session}}=await supabase.auth.getSession();
      const accessToken=session?.access_token;
      if(!accessToken){
        show("Please sign in again to continue.","error");
        setSubjectFeeBusy(false);
        return;
      }
      const res=await fetch("/api/create-subscription",{
        method:"POST",
        headers:{
          "Content-Type":"application/json",
          Authorization:`Bearer ${accessToken}`,
        },
        body:JSON.stringify({
          purpose:"subject_change",
          examTrack:user.examTrack||"JUPEB",
          callbackUrl:`${window.location.origin}/?purpose=subject_change`,
        }),
      });
      const data=await res.json();
      if(!res.ok||!data?.authorizationUrl){
        show(data?.error||"Could not open Paystack checkout. Please try again.","error");
        setSubjectFeeBusy(false);
        return;
      }
      if(data.reference)localStorage.setItem("cq_pending_ref",data.reference);
      localStorage.setItem("cq_pending_purpose","subject_change");
      window.location.href=data.authorizationUrl;
    }catch{
      show("Network error opening Paystack. Check your connection and try again.","error");
      setSubjectFeeBusy(false);
    }
  };

  const handleOnboard=async updatedUser=>{
    setUser(updatedUser);
    UserCache.set(updatedUser);
    setOnboardStartWithWelcome(false);
    if(isSubjectEditFlowRef.current&&!isGuestAccount(updatedUser)){
      isSubjectEditFlowRef.current=false;
      try{
        const {data:{user:authUser}}=await supabase.auth.getUser();
        const prevCount=Number(authUser?.user_metadata?.subject_change_count||0);
        await supabase.auth.updateUser({
          data:{
            subject_change_count:prevCount+1,
            subject_change_credit:false,
          },
        });
      }catch{}
    }
    try{localStorage.setItem("cq_onboarding_done","1");}catch{}
    setScreen("dashboard");
    if(updatedUser?.subjects?.length){
      loadQuestions(updatedUser.subjects,updatedUser.examTrack);
    }
  };

  const handleTheoryEnd=async result=>{
    if(result?.subject){
      import("./services/nbsEngine").then(({clearStudiedAwaitingPractice})=>clearStudiedAwaitingPractice(result.subject,"JUPEB")).catch(()=>{});
    }
    if(user?.uid){
      try{
        const newStreak=Streak.bump();setStreak({count:newStreak,studiedToday:true});
        updateLearnerProfileFields(user.uid,{streak:newStreak,lastSessionDate:new Date().toISOString().split("T")[0]}).catch(()=>{});
        track("theory_session",{uid:user.uid,subject:result.subject,year:result.year,pct:result.pct});

        const lightSession={
          userId:user.uid,
          examTrack:"JUPEB",
          learningPathId:user.learningPathIds?.JUPEB||null,
          subject:result.subject,
          mode:"Theory",
          score:result.earnedMarks||0,
          total:result.totalMarks||0,
          pct:result.pct||0,
          wrongTopics:result.wrongTopics||[],
          duration:result.duration||0,
          date:result.date||new Date().toISOString(),
        };
        if((result.wrongTopics||[]).length){
          setHistory(h=>[...h,lightSession]);
        }
        await saveSession(user.uid,lightSession).catch(()=>{});
      }catch(e){console.error("[CrediQ] theory save:",e);}
    }
  };

  const handleExamEnd=async result=>{
    const activeTrack=user?.examTrack||getStoredActiveTrack()||"JUPEB";
    if(result?.subject){
      import("./services/nbsEngine").then(({clearStudiedAwaitingPractice})=>clearStudiedAwaitingPractice(result.subject,activeTrack)).catch(()=>{});
    }
    const computeProjectedSnapshot=(histList,track)=>{
      const trackSubs=(user?.subjectsByTrack?.[track]?.length?user.subjectsByTrack[track]:user?.subjects)||(track==="JAMB"?["Use of English","Physics","Chemistry","Biology"]:["Physics","Chemistry","Biology"]);
      const trHist=filterHistoryForTrack(histList,track).filter(h=>h.subject && h.mode!=="Theory");
      if(!trHist.length) return 0;
      const getW=(s)=>{const m=String(s?.mode||"").toLowerCase(),t=Number(s?.total||0);return m==="theory"?0.9:(m==="full"||t>=20)?1.0:(m==="drill"||s?.isDrill||t>=10)?0.65:(m==="tutor"||m==="guided")?0.3:0.55;};
      const subHonest=trackSubs.slice(0,track==="JAMB"?4:3).map(sub=>{
        const ss=trHist.filter(h=>h.subject===sub);
        if(!ss.length) return {subject:sub,accuracy:35};
        const rec=ss.slice(-8);
        const wSum=rec.reduce((a,x)=>a+getW(x),0);
        const wAcc=wSum>0?rec.reduce((a,x)=>a+(Number(x.pct)||0)*getW(x),0)/wSum:0;
        const qCnt=ss.reduce((a,x)=>a+(Number(x.total)||0),0);
        const conf=Math.min(1,qCnt/15);
        return {subject:sub,accuracy:Math.round(wAcc*conf+45*(1-conf))};
      });
      if(track==="JAMB") return calcJambProjectedScore(trackSubs,subHonest);
      const pts=subHonest.map(s=>s.accuracy>=70?5:s.accuracy>=60?4:s.accuracy>=50?3:s.accuracy>=45?2:s.accuracy>=40?1:0);
      const bonus=pts.length===3&&pts.every(p=>p>0)?1:0;
      return pts.reduce((a,b)=>a+b,0)+bonus;
    };
    const preReadiness=Math.round(calcReadiness(history)||0);
    const preProjected=computeProjectedSnapshot(history,activeTrack);
    const taggedResult={...result,examTrack:activeTrack,learningPathId:user?.learningPathIds?.[activeTrack]||null};
    const newHist=[...history,taggedResult];
    const postReadiness=Math.round(calcReadiness(newHist)||0);
    const postProjected=computeProjectedSnapshot(newHist,activeTrack);
    setHistory(newHist);
    setExamResult({...taggedResult,preReadiness,postReadiness,preProjected,postProjected,projectedScale:activeTrack==="JAMB"?400:16});
    setScreen("results");
    const newStreak=Streak.bump();setStreak({count:newStreak,studiedToday:true});
    if(user?.uid){
      updateLearnerProfileFields(user.uid,{streak:newStreak,lastSessionDate:new Date().toISOString().split("T")[0]}).catch(()=>{});
    }
    if(user?.uid){
      try{
        const timeOfDay=getTimeOfDay();
        const dayOfWeek=getDayOfWeek();
        const daysToExam=getDaysToExam(activeTrack);
        const qResults=result.questionResults||[];
        const courseUnit=getCourseUnit(result.subject,result.wrongTopics?.[0]||"");
        const wrongQ=qResults.filter(q=>!q.correct);
        const rightQ=qResults.filter(q=>q.correct);
        const avgTimeWrong=wrongQ.length&&wrongQ.some(q=>q.timeSpent)?Math.round(wrongQ.reduce((s,q)=>s+(q.timeSpent||0),0)/wrongQ.length):0;
        const avgTimeRight=rightQ.length&&rightQ.some(q=>q.timeSpent)?Math.round(rightQ.reduce((s,q)=>s+(q.timeSpent||0),0)/rightQ.length):0;

        const sessionPayload={
          examTrack:activeTrack,
          learningPathId:user?.learningPathIds?.[activeTrack]||null,
          subject:result.subject,year:result.year,mode:result.mode,
          score:result.correct,total:result.total,pct:result.pct,grade:result.grade,
          wrongTopics:result.wrongTopics||[],questionResults:qResults,
          duration:result.duration,date:result.date,isDrill:result.mode==="Drill",abandoned:false,
          courseUnit,daysToExam,timeOfDay,dayOfWeek,
          completionRate:100,
          averageTimeOnWrongAnswers:avgTimeWrong,
          averageTimeOnCorrectAnswers:avgTimeRight,
          timePerQuestion:qResults.map(q=>q.timeSpent||0),
          answerChanges:result.answerChanges||[],
          abandonedAtQuestion:null,
          targetUniversity:user.targetUniversity||"",
          targetCourse:user.course||"",
        };
        const backupId=Date.now();
        PendingSessions.push(user.uid,{...sessionPayload,backupId});

        const sessionRef=await saveSession(user.uid,sessionPayload);
        if(sessionRef?.id)setExamResult(prev=>prev?{...prev,sessionId:sessionRef.id}:prev);
        PendingSessions.remove(backupId);

        if(!user.isPremium){
          const newQToday=(user.questionsToday||0)+result.total;
          const today=new Date().toDateString();
          await updateLearnerProfileFields(user.uid,{questionsToday:newQToday,lastActiveDate:today});
          const updatedUser={...user,questionsToday:newQToday,lastActiveDate:today};
          setUser(updatedUser);
          UserCache.set(updatedUser);
        }

        const allWeak=calcWeakTopics(newHist);
        const prevGradeHistory=user.gradeHistory||[];
        const newGradeHistory=[...prevGradeHistory,result.grade].slice(-10);
        const avgGrade=numToGrade(Math.round(newGradeHistory.reduce((s,g)=>s+gradeToNum(g),0)/newGradeHistory.length));
        const strongFromSession=qResults.reduce((acc,q)=>{
          if(q.correct&&q.topic&&!acc.includes(q.topic))acc.push(q.topic);
          return acc;
        },[]).slice(0,10);

        await updateLearnerProfileFields(user.uid,{
          weakTopics:allWeak,
          gradeHistory:newGradeHistory,
          averageGrade:avgGrade,
          studyPattern:timeOfDay,
          consistencyScore:Math.min(100,Math.round((newStreak/30)*100)),
          lastSessionDate:new Date().toISOString().split("T")[0],
          strongTopics:strongFromSession,
        });
        if(result.subject&&result.subject!=="mixed"){
          await upsertSubjectMasteryInSupabase(user.uid,result.subject,result.correct,result.total,calcMastery,user.mastery||{},activeTrack).catch(()=>{});
        }
        setUser(u=>({...u,weakTopics:allWeak,gradeHistory:newGradeHistory,averageGrade:avgGrade}));
      }catch(e){
        console.error("Save session:",e);
        show("Your result is saved. We'll sync it when your connection is back.","info");
      }
    }
  };

  const handleStartExam=async cfg=>{
    if(isGuestAccount(user)){
      openAuthFlow("signup","Create a free account or log in to start this test and save your scores.");
      return;
    }
    // No daily limit gate — free users can always do a full diagnostic (mock exam)
    // The only premium gate is drills (handled in DrillScreen/handleNav)
    if(!Object.keys(QB).length&&user?.subjects){
      await loadQuestions(user.subjects);
    }
    setExamInitial(null); // starting fresh — don't carry over a previous resume position
    setExamConfig(cfg);setScreen("exam");
  };

  // applyResumeCandidate is the single place that actually re-enters a saved
  // session — used both for the silent auto-resume path (quick app-switch,
  // background reload) and the manual banner tap (older session, user's choice).
  const applyResumeCandidate=candidate=>{
    const{questions,subject,year,mode,timeLimit,startTime,current,answers}=candidate;
    if(mode==="tutor"){
      setTutorResume({questions,subject,idx:current,selectedOpt:candidate.selectedOpt,revealed:candidate.revealed});
      setScreen("tutor");
    }else if(mode==="drill"){
      // Route through DrillScreen itself so drill_completed tracking and the
      // mode:"Drill" result tag still happen the same way a normal drill does —
      // duplicating that logic here would drift out of sync over time.
      setDrillResume({questions,subject,current,answers,startTime});
      setScreen("drill");
    }else{
      setExamInitial({current:current||0,answers:answers||{}});
      setExamConfig({questions,subject,year,mode,timeLimit,startTime});
      setScreen("exam");
    }
    setResumeCandidate(null);
  };

  // Detect an interrupted session left over from before the app was last closed —
  // most commonly the phone reclaiming memory from a backgrounded tab (switching
  // to WhatsApp and back), which silently reloads the page. Only needs QB loaded
  // (to rebuild the actual question objects from stored ids) and a matching user.
  // autoResumeAttemptedRef ensures this only ever fires once per app load, so it
  // can't repeatedly yank the student back to an old session while they're
  // deliberately browsing the dashboard after a real resume/discard.
  const autoResumeAttemptedRef=useRef(false);
  useEffect(()=>{
    if(!user?.uid||!Object.keys(QB).length||autoResumeAttemptedRef.current)return;
    const snap=loadResumeSnapshot();
    if(!snap||snap.uid!==user.uid)return;
    const age=Date.now()-(snap.savedAt||0);
    if(age>RESUME_SESSION_MAX_AGE_MS){clearResumeSnapshot();return;}
    const qs=findQuestionsByIds(QB,snap.questionIds||[]);
    if(!qs.length){clearResumeSnapshot();return;}
    autoResumeAttemptedRef.current=true;
    const candidate={...snap,questions:qs};
    if(age<=RESUME_AUTO_THRESHOLD_MS){
      // Recent enough this was almost certainly just a quick app-switch —
      // go straight back in, no banner, no extra tap.
      track("session_resumed",{uid:user?.uid,mode:snap.mode,subject:snap.subject,auto:true});
      applyResumeCandidate(candidate);
    }else{
      // Old enough the student may have moved on deliberately — ask first.
      setResumeCandidate(candidate);
    }
  },[user?.uid,QB]);

  const handleResumeSession=()=>{
    if(!resumeCandidate)return;
    applyResumeCandidate(resumeCandidate);
  };
  const handleDiscardSession=()=>{
    clearResumeSnapshot();
    setResumeCandidate(null);
  };

  // ── Q Milestone Celebration State (Pro Upgrade, Monthly Renewal, Streaks & First Win) ──
  const [qCelebration,setQCelebration]=useState(null);
  const triggerPassCelebration=useCallback((isRenewalHint=false,expiryIso=null)=>{
    let hadBefore=Boolean(isRenewalHint);
    try{
      if(localStorage.getItem("cq_had_pro_before")==="1")hadBefore=true;
      localStorage.setItem("cq_had_pro_before","1");
    }catch{}
    setQCelebration({
      type:hadBefore?"pro_renewal":"pro_upgrade",
      expiryIso:expiryIso||null,
    });
  },[]);

  // Celebrate First Session & Streak Milestones (3, 7, 14, 30 days) once per milestone
  useEffect(()=>{
    if(!user||user.isGuest)return;
    const uidKey=user.uid||"anon";
    const totalRes=Array.isArray(history)?history.length:0;
    const sc=Number(streak?.count||0);
    try{
      if(totalRes===1&&!localStorage.getItem(`cq_cel_first_${uidKey}`)){
        localStorage.setItem(`cq_cel_first_${uidKey}`,"1");
        setQCelebration({type:"first_win"});
        return;
      }
      const milestone=[30,14,7,3].find(m=>sc>=m&&!localStorage.getItem(`cq_cel_streak_${m}_${uidKey}`));
      if(milestone){
        localStorage.setItem(`cq_cel_streak_${milestone}_${uidKey}`,"1");
        setQCelebration({
          type:"streak_milestone",
          title:`${milestone} days straight.`,
          badgeText:`${milestone}-day study streak unlocked`,
        });
      }
    }catch{}
  },[history?.length,streak?.count,user?.uid,user?.isGuest]);

  // ── Fail-Closed Server-Side Paystack Verification & Entitlement Grant ─────
  const verifyAndActivatePremium=async(reference,purposeOverride="premium_upgrade")=>{
    if(!reference||reference==="unknown"||reference==="null"){
      return{success:false,error:"no-ref",retryable:false};
    }
    try{
      const {data:{session}}=await supabase.auth.getSession();
      const token=session?.access_token||"";
      if(!token)return{success:false,error:"authentication-required",retryable:false};
      const res=await fetch("/api/verify-payment",{
        method:"POST",
        headers:{
          "Content-Type":"application/json",
          "Authorization":`Bearer ${token}`,
        },
        body:JSON.stringify({
          reference,
          purpose:purposeOverride||"premium_upgrade",
          examTrack:user?.examTrack||"JUPEB",
        })
      });
      const data=await res.json().catch(()=>({}));
      if(res.ok&&data?.verified){
        return{success:true,premiumExpiry:data.premiumExpiry};
      }
      const error=data?.code||data?.error||"payment-not-confirmed";
      // A missing server secret is a deployment configuration issue, not a
      // transient payment state. Retrying cannot fix it and can trip the limiter.
      const configurationError=data?.code==="SUPABASE_SERVICE_ROLE_KEY_MISSING";
      // A 429 is an explicit instruction to stop. Do not retry it automatically.
      const retryable=!configurationError&&(res.status===202||res.status===408||res.status>=500);
      return{success:false,error,retryable};
    }catch(e){
      console.error("API verify request failed:",e);
      return{success:false,error:"verification-unavailable",retryable:true};
    }
  };

  // ── Layer 3: manual verify from Profile screen ─────────────────────────────
  const handleManualVerify=async(reference)=>{
    if(!reference||reference==="unknown"){
      show("No payment reference found. Contact support on WhatsApp.","error");
      return;
    }
    let savedPurpose="premium_standard_single";
    try{savedPurpose=localStorage.getItem("cq_pending_purpose")||savedPurpose;}catch{}
    show("Verifying payment…","info");
    const result=await verifyAndActivatePremium(reference,savedPurpose);
    if(result.success){
      if(savedPurpose==="subject_change"){
        try{await supabase.auth.updateUser({data:{subject_change_credit:true}});}catch{}
        localStorage.removeItem("cq_pending_ref");
        localStorage.removeItem("cq_pending_purpose");
        setShowSubjectFeeModal(false);
        isSubjectEditFlowRef.current=true;
        setOnboardStartWithWelcome(false);
        setScreen("onboard");
        show("₦450 confirmed! Choose your new subjects now.","success");
        return;
      }
      const wasPro=Boolean(user?.isPremium);
      try{
        const {data:{session}}=await supabase.auth.getSession();
        const freshUser=session?.user?await loadLearnerFullState(session.user):null;
        const nextUser=freshUser||{...user,isPremium:true,premiumExpiry:result.premiumExpiry};
        setUser(nextUser);UserCache.set(nextUser);
      }catch{setUser(u=>({...u,isPremium:true}));}
      localStorage.removeItem("cq_pending_ref");
      localStorage.removeItem("cq_pending_purpose");
      triggerPassCelebration(wasPro,result.premiumExpiry);
    }else if(result.error==="payment-not-confirmed"){
      show("Paystack has not confirmed this payment as successful yet. Your reference is saved; please check again shortly.","error");
    }else if(result.error==="Too many verification attempts. Please wait a few minutes."||result.error?.toLowerCase().includes("too many verification")){
      // Preserve the pending reference. A 429 is a rate-limit response, not proof
      // that payment or entitlement activation failed.
      localStorage.setItem("cq_pending_ref",reference);
      show("CrediQ has temporarily paused payment checks to protect your account. Your reference is saved. Please wait a few minutes before checking again.","info",8000);
    }else if(result.retryable){
      localStorage.setItem("cq_pending_ref",reference);
      show("Your payment is still being confirmed. Your reference is saved; CrediQ will retry when verification is available.","info",8000);
    }else{
      localStorage.setItem("cq_pending_ref",reference);
      console.error("[payment] Manual verification needs investigation:",result.error,reference);
      show("We couldn't activate your Pass yet. Your payment reference is saved. Please contact support if this continues.","error",8000);
    }
  };

  // Auto-verify Paystack redirect callback (?trxref=... or ?reference=...)
  useEffect(()=>{
    if(!user||user.isGuest)return;
    try{
      const params=new URLSearchParams(window.location.search);
      const cbRef=params.get("trxref")||params.get("reference");
      if(!cbRef)return;
      const savedPurpose=params.get("purpose")||localStorage.getItem("cq_pending_purpose")||"premium_standard_single";
      // Mark callback ownership before cleaning the URL. The recovery effect
      // runs after this effect and must not race the first verification request.
      try{localStorage.setItem("cq_payment_callback_active",String(Date.now()));}catch{}
      // Clean URL immediately so refresh doesn't re-trigger
      const cleanUrl=window.location.pathname+(window.location.hash||"");
      window.history.replaceState({},document.title,cleanUrl);
      (async()=>{
        show("Confirming your Paystack payment…","info");
        const result=await verifyAndActivatePremium(cbRef,savedPurpose);
        try{localStorage.removeItem("cq_payment_callback_active");}catch{};
        if(result.success){
          localStorage.removeItem("cq_pending_ref");
          localStorage.removeItem("cq_pending_purpose");
          if(savedPurpose==="subject_change"){
            try{await supabase.auth.updateUser({data:{subject_change_credit:true}});}catch{}
            setShowSubjectFeeModal(false);
            isSubjectEditFlowRef.current=true;
            setOnboardStartWithWelcome(false);
            setScreen("onboard");
            show("₦450 confirmed! Choose your new subjects now.","success");
            return;
          }
          const wasPro=Boolean(user?.isPremium);
          try{
            const {data:{session}}=await supabase.auth.getSession();
            const freshUser=session?.user?await loadLearnerFullState(session.user):null;
            const nextUser=freshUser||{...user,isPremium:true,premiumExpiry:result.premiumExpiry};
            setUser(nextUser);UserCache.set(nextUser);
          }catch{setUser(u=>({...u,isPremium:true}));}
          setShowPremiumGate(false);
          triggerPassCelebration(wasPro,result.premiumExpiry);
        }else{
          localStorage.setItem("cq_pending_ref",cbRef);
          if(result.retryable){
            show("Your payment is still being confirmed. CrediQ will keep checking and unlock your Pass automatically once verification completes.","info",7000);
          }else{
            console.error("[payment] Automatic activation needs attention:",result.error,cbRef);
            show("We couldn't finish activating your CrediQ Pass automatically. Your reference has been saved; please contact support if this doesn't resolve shortly.","error",7000);
          }
        }
      })();
    }catch{}
  },[user?.uid]);

  // Low-RAM Android / OPay Bank-Transfer Auto-Recovery + Bad-Network Reconnect Hook:
  // If Android killed the app while the student switched to their bank app (OPay/PalmPay/GTWorld)
  // OR if network dropped mid-checkout, silently check cq_pending_ref on boot, tab return, & reconnect!
  useEffect(()=>{
    if(!user||user.isGuest||user.isPremium)return;
    // The callback handler owns the first verification when Paystack returns with
    // trxref/reference. Do not race it with the cold-boot recovery effect.
    const callbackParams=new URLSearchParams(window.location.search);
    if(callbackParams.get("trxref")||callbackParams.get("reference"))return;
    // Callback effect may already have cleaned the URL in this same render.
    try{
      const callbackStarted=Number(localStorage.getItem("cq_payment_callback_active")||0);
      if(callbackStarted&&Date.now()-callbackStarted<120000)return;
      if(callbackStarted)localStorage.removeItem("cq_payment_callback_active");
    }catch{}
    let inFlight=false;
    let recoveryAttempts=0;
    let retryTimer=null;
    const checkPendingTransfer=async()=>{
      if(inFlight||!navigator.onLine||recoveryAttempts>=3)return;
      let pendingRef="";
      try{pendingRef=localStorage.getItem("cq_pending_ref")||"";}catch{}
      if(!pendingRef)return;
      inFlight=true;
      recoveryAttempts++;
      try{
        const savedPurpose=localStorage.getItem("cq_pending_purpose")||"premium_standard_single";
        const result=await verifyAndActivatePremium(pendingRef,savedPurpose);
        if(result.success){
          if(retryTimer)clearInterval(retryTimer);
          if(savedPurpose==="subject_change"){
            try{await supabase.auth.updateUser({data:{subject_change_credit:true}});}catch{}
            localStorage.removeItem("cq_pending_ref");
            localStorage.removeItem("cq_pending_purpose");
            setShowSubjectFeeModal(false);
            isSubjectEditFlowRef.current=true;
            setOnboardStartWithWelcome(false);
            setScreen("onboard");
            show("₦450 confirmed! Choose your new subjects now.","success");
            return;
          }
          const wasPro=Boolean(user?.isPremium);
          const {data:{session}}=await supabase.auth.getSession();
          const freshUser=session?.user?await loadLearnerFullState(session.user):null;
          const nextUser=freshUser||{...user,isPremium:true,premiumExpiry:result.premiumExpiry};
          setUser(nextUser);UserCache.set(nextUser);
          localStorage.removeItem("cq_pending_ref");
          localStorage.removeItem("cq_pending_purpose");
          setShowPremiumGate(false);
          triggerPassCelebration(wasPro,result.premiumExpiry);
        }else if(!result.retryable&&retryTimer){
          clearInterval(retryTimer);
        }
      }catch{}finally{inFlight=false;}
    };

    // Check once on cold boot (in case Android killed & restarted the PWA after OPay)
    const bootTimer=setTimeout(checkPendingTransfer,1800);
    // Retry temporary failures for a bounded period; never poll forever.
    retryTimer=setInterval(checkPendingTransfer,120000);
    const onVisible=()=>{if(document.visibilityState==="visible")checkPendingTransfer();};
    const onOnline=()=>{checkPendingTransfer();};
    document.addEventListener("visibilitychange",onVisible);
    window.addEventListener("online",onOnline);
    return ()=>{
      clearTimeout(bootTimer);
      clearInterval(retryTimer);
      document.removeEventListener("visibilitychange",onVisible);
      window.removeEventListener("online",onOnline);
    };
  },[user?.uid,user?.isPremium]);

  const handleUpgradeToPremium=async(planOpts={})=>{
    if(!user)return;
    if(user.isGuest||!user.email){
      show("Please sign in or save your progress first so your CrediQ Pass links to your account.","info");
      setScreen("auth");
      return;
    }
    const isDual=(user?.examTracks||[]).length>1||user?.preparationMode==="BOTH";
    const amountKobo=Number(planOpts?.amountKobo)||(isDual?90400:70100);
    const purpose=planOpts?.purpose||(amountKobo>=90000?"premium_standard_combo":"premium_standard_single");
    localStorage.setItem("cq_pending_purpose",purpose);

    // Server-initialized Paystack Hosted Checkout (100% Cloudflare + Vercel + Mobile + TWA compatible)
    try{
      show("Opening secure Paystack checkout…","info");
      const {data:{session}}=await supabase.auth.getSession();
      const token=session?.access_token;
      if(!token){show("Please sign in again to continue.","error");return;}
      const res=await fetch("/api/create-subscription",{
        method:"POST",
        headers:{
          "Content-Type":"application/json",
          Authorization:`Bearer ${token}`
        },
        body:JSON.stringify({
          purpose,
          examTrack:user.examTrack||"JUPEB",
          callbackUrl:window.location.origin+"/"
        })
      });
      const data=await res.json().catch(()=>({}));
      if(!res.ok||!data?.authorizationUrl){
        show(data?.error||"Could not start Paystack checkout. Please try again.","error");
        return;
      }
      if(data.reference)localStorage.setItem("cq_pending_ref",data.reference);
      window.location.href=data.authorizationUrl;
    }catch{
      show("Network error starting checkout. Please check your connection and try again.","error");
    }
  };

  const handleLogout=async()=>{
    try{await supabase.auth.signOut();}catch{}
    Session.clear();UserCache.clear();setUser(null);setHistory([]);setQB({});setScreen("auth");
  };

  // Native-feeling Android Back Button & Edge-Swipe Navigation Guard:
  // Prevents accidental app exits — navigates back through CrediQ screens first,
  // then requires a double-back press on Home ("Press back again to exit CrediQ").
  const screenHistoryRef=useRef([]);
  const lastBackPressRef=useRef(0);
  const skipPushRef=useRef(false);

  useEffect(()=>{
    try{
      if(!window.history.state||!window.history.state.cqGuard){
        window.history.pushState({cqGuard:true,cqScreen:screen},"",window.location.href);
      }
    }catch{}
  },[]);

  useEffect(()=>{
    if(skipPushRef.current){
      skipPushRef.current=false;
      return;
    }
    const stack=screenHistoryRef.current;
    if(stack[stack.length-1]!==screen){
      stack.push(screen);
      if(stack.length>20)stack.shift();
      try{
        window.history.pushState({cqGuard:true,cqScreen:screen},"",window.location.href);
      }catch{}
    }
  },[screen]);

  // ── SMART STUDY REMINDER POPUP (high-conversion, zero-spam) ──
  // Triggers cleanly on Home for signed-in students who haven't enabled notifications yet,
  // prioritizing post-first-session momentum (1.5s) or post-signup arrival (5.5s).
  // Respects a 5-day snooze and never overlaps with Paywall, SessionMismatch, or Onboarding.
  useEffect(()=>{
    if(screen!=="dashboard"||!user||isGuestAccount(user))return;
    if(showPremiumGate||showSessionMismatch||onboardComplete||showSavePlanPrompt)return;
    if(!isPushSupported())return;
    try{
      if(Notification.permission!=="default")return;
      if(readNotificationPrefs().enabled)return;
      const lastDismissed=Number(localStorage.getItem("cq_notif_prompt_dismissed_at")||0);
      if(Date.now()-lastDismissed<NOTIF_PROMPT_COOLDOWN_MS)return;
    }catch{return;}

    const delayMs=history.length>0?1500:5500;
    const timer=setTimeout(()=>{
      setShowReminderPrompt(true);
    },delayMs);
    return ()=>clearTimeout(timer);
  },[screen,user?.uid,history.length,showPremiumGate,showSessionMismatch,onboardComplete,showSavePlanPrompt]);

  useEffect(()=>{
    const onPopState=()=>{
      // 0. Close open Study Reminder modal first if visible
      if(showReminderPrompt){
        setShowReminderPrompt(false);
        try{localStorage.setItem("cq_notif_prompt_dismissed_at",String(Date.now()));}catch{}
        try{window.history.pushState({cqGuard:true,cqScreen:screen},"",window.location.href);}catch{}
        return;
      }
      // 1. Close open paywall modal first if visible
      if(showPremiumGate){
        setShowPremiumGate(false);
        try{window.history.pushState({cqGuard:true,cqScreen:screen},"",window.location.href);}catch{}
        return;
      }
      // 2. If inside a sub-screen, pop back to the previous screen (or Home dashboard)
      if(screen!=="dashboard"&&screen!=="onboard"){
        const stack=screenHistoryRef.current;
        if(stack.length>1)stack.pop(); // drop current
        const prevScreen=stack[stack.length-1]||"dashboard";
        skipPushRef.current=true;
        setScreen(prevScreen===screen?"dashboard":prevScreen);
        try{window.history.pushState({cqGuard:true,cqScreen:prevScreen},"",window.location.href);}catch{}
        return;
      }
      // 3. On Home screen: native double-back guard so one accidental swipe doesn't close CrediQ
      const now=Date.now();
      if(now-lastBackPressRef.current<2500){
        return; // allow second back press to exit cleanly
      }
      lastBackPressRef.current=now;
      show("Press back again to exit CrediQ","info");
      try{window.history.pushState({cqGuard:true,cqScreen:"dashboard"},"",window.location.href);}catch{}
    };
    window.addEventListener("popstate",onPopState);
    return ()=>window.removeEventListener("popstate",onPopState);
  },[screen,showPremiumGate,showReminderPrompt]);

  const handleNav=s=>{
    // AI Tutor and Drill are both free to enter — their own internal logic
    // (weekly cap for Drill, per-tap check for AI Tutor) gates the actual action
    if(s==="editprofile"){setScreen("editprofile");return;}
    if(s==="drill")setDrillResume(null); // deliberate fresh start — don't let a leftover resume leak in
    if(s==="tutor"){setTutorResume(null);setTutorSubject(null);}
    // Lazy load questions when Practice or Drill is tapped
    if((s==="setup"||s==="drill"||s==="tutor")&&!Object.keys(QB).length&&user?.subjects){
      loadQuestions(user.subjects);
    }
    setScreen(s);
  };

  const css=useMemo(()=>buildCSS(T),[dark]); // only recompute when dark/light switches
  // Sidebar & BottomNav hide during active sessions (exam, drill, tutor, theory, or inside a Study lesson/class)
  const inActiveClass = screen === "notes" && inStudyLesson;
  const showSidebar=!!user&&!["landing","auth","onboard","loading","exam","drill","tutor","theory"].includes(screen)&&!inActiveClass;
  const isMain=["dashboard","notes","setup","analytics","profile"].includes(screen)&&!inActiveClass;
  const navChange=s=>{if(s==="setup")handleNav("setup");else handleNav(s);};

  if(screen==="loading")return <><style>{css}</style><LoadingScreen dark={dark}/></>;

  return (
    <>
      <style>{css}</style>
      <OfflineBanner/>
      <ToastContainer toasts={toasts}/>
      {user&&isMain&&!showReminderPrompt&&<PWABanner dark={dark}/>}
      <div id="paystack-container" style={{position:"fixed",zIndex:99999,top:0,left:0,width:"100%",height:"100%",pointerEvents:"none"}}/>

      {showReminderPrompt&&user&&!isGuestAccount(user)&&(
        <StudyReminderPromptModal
          user={user}
          dark={dark}
          onClose={()=>setShowReminderPrompt(false)}
          onEnabled={(hour)=>{
            setShowReminderPrompt(false);
            show(`Q reminders active for ${formatWatHour(hour)} WAT`,"success");
          }}
        />
      )}

      {showPremiumGate&&user&&<PremiumGate user={user} reason={showPremiumGate} onClose={()=>setShowPremiumGate(false)} onGoToWhyPremium={()=>{setShowPremiumGate(false);setScreen("whypremium");}} onUpgrade={handleUpgradeToPremium} onRestore={ref=>handleManualVerify(ref||localStorage.getItem("cq_pending_ref"))} T={T}/>}

      {/* ── ONBOARD COMPLETE TRANSITION ── */}
      {onboardComplete&&(
        <div style={{position:"fixed",inset:0,background:"#FFFCF3",zIndex:600,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:18,fontFamily:"'Onest',sans-serif"}}>
          <QMascotImage size={78}/>
          <div style={{textAlign:"center"}}>
            <div style={{fontSize:28,fontWeight:800,color:"#0B4644",marginBottom:6}}>Your plan is set<span className="cq-gold-dot">.</span></div>
            <div style={{fontSize:13,fontWeight:800,color:"#16684A",letterSpacing:"0.08em"}}>LET'S GET STARTED</div>
          </div>
        </div>
      )}
      {showSubjectFeeModal&&user&&!isGuestAccount(user)&&(
        <SubjectChangeFeeModal
          dark={dark}
          busy={subjectFeeBusy}
          onPay={handlePaySubjectChangeFee}
          onClose={()=>setShowSubjectFeeModal(false)}
        />
      )}

      {showSessionMismatch&&<SessionMismatchModal onContinue={()=>{
        claimActiveDeviceSession();
        setShowSessionMismatch(false);
      }} onLogout={handleLogout} T={T}/>}

      <OfflineStatusPill/>
      {/* Desktop sidebar — all authenticated non-exam screens */}
      {showSidebar&&<SideNav active={screen} onChange={navChange} user={user} dark={dark} setDark={setDark} T={T} onUpgrade={()=>setShowPremiumGate(true)} onLogout={handleLogout} onProfile={()=>setScreen("profile")} onSwitchTrack={handleSwitchExamTrack}/>}

      {/* Main content — always fills available width */}
      <div className={showSidebar?"cq-main":""} style={{flex:1,width:"100%",minWidth:0}}>
        <div className="cq-content-wrap" style={{background:T.bg,minHeight:"100dvh"}}>
          <Suspense fallback={<div style={{minHeight:"100dvh",background:"#FFFCF3"}}/>}>

          {screen==="landing"&&(
            <WelcomeScreen
              onContinue={()=>{setOnboardStartWithWelcome(false);setScreen("onboard");}}
              onSignIn={()=>openAuthFlow("login","")}
              showSignIn={true}
            />
          )}
          {screen==="auth"&&(
            <AuthNewScreen
              user={user}
              onAuth={handleAuth}
              onBack={()=>{setAuthGateMessage("");setScreen(user?.onboarded?"dashboard":"onboard");}}
              initialMode={authInitialMode}
              gateMessage={authGateMessage}
            />
          )}
          {screen==="onboard"&&(
            <OnboardingFlowScreen
              user={user||DEFAULT_GUEST_USER}
              onDone={handleOnboard}
              onBackToHome={()=>setScreen("dashboard")}
              initialShowWelcome={onboardStartWithWelcome}
              onSignIn={()=>openAuthFlow("login","")}
            />
          )}
          {screen==="postonboard"&&user&&<PostOnboardingHookScreen user={user} T={T}
            onStart={()=>{if(user.subjects)loadQuestions(user.subjects);setScreen("setup");}}
            onLater={()=>setScreen("dashboard")}/>}
          {screen==="apply-ambassador"&&user&&<AmbassadorApplicationScreen user={user} T={T} onBack={()=>setScreen("profile")} showToast={show}/>}
          {screen==="intelligence"&&user&&<IntelligenceScreen user={user} history={history} T={T} onBack={()=>setScreen("profile")} onNav={handleNav} onUpgrade={()=>setShowPremiumGate(true)}/>}

          {screen==="dashboard"&&user&&(
            <HomeScreen
              user={user}
              history={history}
              resumeSession={resumeCandidate}
              onResumeSession={handleResumeSession}
              onNav={handleNav}
              onSelectSubject={(sub, opts) => {
                if (isGuestAccount(user)) {
                  openAuthFlow("signup", "Create a free account or log in to unlock your study room & tests and save your plan.");
                  return;
                }
                if (opts?.exam && opts.exam !== user.examTrack) {
                  handleSwitchExamTrack(opts.exam);
                }
                if (opts?.mode === "theory") {
                  setTheoryConfig({ subject: sub || user.subjects?.[0] || "Physics", sessionSize: 2, year: "all" });
                  handleNav("theory");
                } else if (opts?.mode === "practice") {
                  if (!Object.keys(QB).length && user?.subjects) loadQuestions(user.subjects);
                  setTutorResume(null);
                  setTutorSubject(sub || user.subjects?.[0] || "Physics");
                  setScreen("tutor");
                } else if (opts?.mode === "quick") {
                  handleNav("setup");
                } else {
                  setStudyFocus({ subject: sub, topic: opts?.topic || null, autoOpen: Boolean(opts?.topic), slideIdx: opts?.slideIdx ?? null });
                  handleNav("notes");
                }
              }}
              onSwitchTrack={handleSwitchExamTrack}
              onEditSetup={() => handleRequestSubjectChange(false)}
              onSaveProgress={(preferredMode) => openAuthFlow(preferredMode || "signup", "Save your study plan so your subjects and scores stay synced.")}
              showSavePlanPrompt={showSavePlanPrompt}
              onDismissSavePlan={() => setShowSavePlanPrompt(false)}
              dark={dark}
              onToggleDark={() => setThemeMode(dark ? "light" : "dark")}
              serverNotifications={serverNotifications}
              onMarkServerNotificationRead={markServerNotificationRead}
              onMarkAllServerNotificationsRead={markAllServerNotificationsRead}
              onOpenServerNotification={openServerNotification}
              onOpenNotifications={() => show("Q daily study reminders are active on this device.", "success")}
            />
          )}

          {screen==="analytics"&&user&&(
            <ProgressScreen
              user={user}
              history={history}
              onSwitchTrack={handleSwitchExamTrack}
              onReviewMistakes={()=>setScreen("mistakes")}
              onPracticeSubject={(sub)=>{
                if(!Object.keys(QB).length&&user?.subjects)loadQuestions(user.subjects);
                setScreen("setup");
              }}
              onOpenStudyTopic={(sub,top)=>{
                track("learning_activity_started",{uid:user?.uid,type:"study_topic",subject:sub,topic:top});
                setStudyFocus({subject:sub,topic:top});
                setScreen("notes");
              }}
            />
          )}
          {screen==="mistakes"&&user&&<MistakesScreen history={history} user={user} T={T} dark={dark} setDark={setDark} onDrill={()=>setScreen("drill")} onBack={()=>setScreen("analytics")}/>}
          {screen==="setup"&&user&&(
            <TestsScreen
              user={user}
              QB={QB}
              onStartExam={handleStartExam}
              onStartGuidedPractice={({subject:gSub})=>{
                if(isGuestAccount(user)){
                  openAuthFlow("signup","Create a free account to keep your setup, Guided Practice history, and weak-topic progress saved across devices.");
                  return;
                }
                track("learning_activity_started",{uid:user?.uid,type:"guided_practice",subject:gSub});
                if(!Object.keys(QB).length&&user?.subjects)loadQuestions(user.subjects);
                setTutorResume(null);
                setTutorSubject(gSub||null);
                setScreen("tutor");
              }}
              onStartDrill={()=>{
                if(isGuestAccount(user)){
                  openAuthFlow("signup","Create a free account to start practice drills and keep your progress saved across devices.");
                  return;
                }
                track("learning_activity_started",{uid:user?.uid,type:"drill"});
                handleNav("drill");
              }}
              onOpenTheory={(cfg)=>{
                if(isGuestAccount(user)){
                  openAuthFlow("signup","Create a free account to start Written Theory practice and save your rubric feedback across devices.");
                  return;
                }
                track("learning_activity_started",{uid:user?.uid,type:"theory"});
                setTheoryConfig(typeof cfg==="string"?{subject:cfg,sessionSize:2,year:"all"}:cfg);
                setScreen("theory");
              }}
              onRetryLoad={()=>loadQuestions(user.subjects)}
              onSwitchTrack={handleSwitchExamTrack}
            />
          )}
          {screen==="drill"&&user&&<DrillScreen user={user} history={history} QB={QB} onEnd={handleExamEnd} onBack={()=>setScreen("setup")} dark={dark} setDark={setDark} T={T} showToast={show} onUpgrade={()=>setShowPremiumGate(true)} resumeSession={drillResume} onResumeConsumed={()=>setDrillResume(null)}/>}
          {screen==="tutor"&&user&&<TutorScreen user={user} QB={QB} initialSubject={tutorSubject} onBack={()=>{if(tutorSubject){import("./services/nbsEngine").then(({clearStudiedAwaitingPractice})=>clearStudiedAwaitingPractice(tutorSubject,user?.examTrack||"JUPEB")).catch(()=>{});}setTutorSubject(null);setScreen("setup");}} onOpenStudy={(sub,top)=>{setStudyFocus({subject:sub,topic:top});setScreen("notes");}} dark={dark} setDark={setDark} T={T} onUpgrade={reason=>setShowPremiumGate(reason||true)} resumeSession={tutorResume} onResumeConsumed={()=>setTutorResume(null)}/>}
          {screen==="formulabank"&&user&&<ReferenceBankScreen user={user} onBack={()=>setScreen("tutor")} dark={dark} setDark={setDark} T={T}/>}
          {screen==="notes"&&user&&(
            <StudyScreen
              user={user}
              history={history}
              initialSubject={studyFocus.subject}
              initialTopic={studyFocus.topic}
              onSwitchTrack={handleSwitchExamTrack}
              onLessonActiveChange={setInStudyLesson}
              onStartGuidedPractice={({subject:gSub})=>{
                if(isGuestAccount(user)){
                  openAuthFlow("signup","Create a free account or log in to start Guided Practice and save your progress.");
                  return;
                }
                if(!Object.keys(QB).length&&user?.subjects)loadQuestions(user.subjects);
                setTutorResume(null);
                setTutorSubject(gSub||null);
                setScreen("tutor");
              }}
              onRequireAuth={(msg)=>openAuthFlow("signup",msg)}
              onUpgrade={(reason)=>setShowPremiumGate(reason||true)}
              fetchTopicNotes={(opts)=>getTopicNotes({user,...opts})}
            />
          )}
          {screen==="exam"&&examConfig&&user&&<ExamScreen config={examConfig} user={user} onEnd={handleExamEnd} onQuit={()=>setScreen("dashboard")} onLimitHit={async partialResult=>{if(partialResult){await handleExamEnd(partialResult);}else{setScreen("dashboard");}}} dark={dark} setDark={setDark} T={T} initialCurrent={examInitial?.current||0} initialAnswers={examInitial?.answers||{}}/>}
          {screen==="results"&&examResult&&<ResultsScreen result={examResult} user={user} history={history} onHome={()=>setScreen("dashboard")} onRetry={()=>setScreen("setup")} onDrill={()=>setScreen("drill")} dark={dark} setDark={setDark} T={T} onUpgrade={()=>setShowPremiumGate(true)} onUpdateUser={updated=>{setUser(updated);UserCache.set(updated);}}/>}
          {screen==="theory"&&user&&<TheoryScreen user={user} initialConfig={theoryConfig} T={T} onEnd={handleTheoryEnd} onBack={()=>{setTheoryConfig(null);setScreen("setup");}} onUpgrade={reason=>setShowPremiumGate(reason||true)}/>}
          {screen==="timetable"&&user&&<TimetableScreen user={user} onBack={()=>setScreen("profile")} T={T}/>}
          {screen==="ambassador"&&user&&<AmbassadorScreen user={user} onBack={()=>setScreen("profile")} T={T}/>}
          {/* WhyPremium: redirect premium users to dashboard */}
          {screen==="whypremium"&&(user?.isPremium
            ?<div style={{padding:"48px 24px",textAlign:"center",color:"#0B4644",fontFamily:"'Onest',sans-serif"}}>
               <div style={{display:"inline-flex",marginBottom:12}}><GoldStarIcon size={30}/></div>
               <div style={{fontSize:20,fontWeight:800,color:"#0B4644",marginBottom:6}}>Your CrediQ Pass is active<span className="cq-gold-dot">.</span></div>
               <div style={{fontSize:14,color:"#56645E",marginBottom:22}}>Full access is unlocked across your active exam tracks.</div>
               <button onClick={()=>setScreen("dashboard")} className="btn-press" style={{background:"#0B4644",border:"none",borderRadius:14,height:48,padding:"0 24px",color:"#FFFFFF",cursor:"pointer",fontFamily:"'Onest',sans-serif",fontSize:14,fontWeight:800}}>← Back to Home</button>
             </div>
            :<WhyPremiumScreen user={user} onBack={()=>setScreen("profile")} onUpgrade={()=>setShowPremiumGate(true)} T={T}/>
          )}
          {screen==="profile"&&user&&(
            <ProfileNewScreen
              user={user}
              streak={streak}
              onEditExamSetup={()=>handleRequestSubjectChange(false)}
              onPreviewWelcome={()=>{setOnboardStartWithWelcome(true);setScreen("onboard");}}
              onSignIn={()=>setScreen("auth")}
              onLogout={handleLogout}
              onEditProfile={()=>setScreen("editprofile")}
              onOpenTimetable={()=>setScreen("timetable")}
              onOpenAdmissions={()=>setScreen("intelligence")}
              onUpgradePremium={opts=>handleUpgradeToPremium(opts)}
              onManualVerifyPayment={ref=>handleManualVerify(ref)}
              onSwitchTrack={handleSwitchExamTrack}
              themeMode={themeMode}
              onChangeThemeMode={setThemeMode}
              onToggleDevTier={(nextPro)=>{
                const updated={...user,isPremium:Boolean(nextPro)};
                setUser(updated);
                UserCache.set(updated);
                show(nextPro?"Switched to Pro (CrediQ Pass) view":"Switched to Free Tier testing view","info");
              }}
            />
          )}
          {screen==="editprofile"&&user&&<EditProfileScreen user={user} onBack={()=>setScreen("profile")} onSave={updated=>{setUser(updated);UserCache.set(updated);setScreen("profile");}} dark={dark} setDark={setDark} T={T} showToast={show}/>}
          {screen==="founder"&&user&&isFounder(user)&&<FounderDashboardScreen onBack={()=>setScreen("profile")} T={T} showToast={show}/>}
          </Suspense>
        </div>
      </div>

      {screen==="profile"&&(
        <a
          href="https://wa.me/2348028278538"
          target="_blank"
          rel="noopener noreferrer"
          title="Need help? Message Taiwo on WhatsApp"
          aria-label="Need help? Message Taiwo on WhatsApp"
          style={{
            position:"fixed",
            top:14,
            right:16,
            zIndex:80,
            width:34,
            height:34,
            borderRadius:"50%",
            background:dark?"rgba(255,252,243,0.08)":"rgba(11,70,68,0.07)",
            border:dark?"1px solid rgba(255,252,243,0.14)":"1px solid rgba(11,70,68,0.14)",
            color:dark?"#FFFCF3":"#0B4644",
            display:"flex",
            alignItems:"center",
            justifyContent:"center",
            textDecoration:"none",
          }}
        >
          <MessageCircle size={16} strokeWidth={2.2}/>
        </a>
      )}

      {isMain&&<BottomNav active={screen} onChange={navChange} T={T}/>}
      <QCelebrationModal celebration={qCelebration} onClose={()=>setQCelebration(null)}/>
    </>
  );
}
