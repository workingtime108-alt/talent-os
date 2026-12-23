import { sql, transaction, type Query } from "./db";
import { buildKit, evaluate } from "./engine/interview";
import { matchResume } from "./engine/match";
import { collegeTier, parseResume } from "./engine/parse";
import { writeOutreach } from "./engine/outreach";
import { insert } from "./server";
import type { Channel, Decision, OutreachStage, Role, RoleDraft, Round, Stage, Tone } from "./types";

const ROLES: (RoleDraft & { id: string })[] = [
  { id: "sample-backend", title: "Senior Backend Engineer", level: "Senior", team: "Payments Platform", location: "Bengaluru", track: "lateral", ctc: "₹32–45 LPA", min_exp: 5, max_exp: 9, education: "BTech/BE or equivalent",
    overview: "We are hiring a Senior Backend Engineer for the Payments Platform team in Bengaluru. You will design and run the services that move money for millions of merchants, and keep them fast and correct as volume grows.",
    responsibilities: ["Design and run high-throughput payment services in Java", "Own reliability targets and lead incident reviews", "Break down large features and guide two or three engineers through delivery", "Improve latency, cost and test coverage of core services", "Work with product and risk teams on new payment flows"],
    must_have: ["Java", "Spring Boot", "Microservices", "PostgreSQL", "Kafka", "System Design"], good_to_have: ["AWS", "Kubernetes", "Redis", "Payments"] },
  { id: "sample-datasci", title: "Data Scientist", level: "Mid", team: "Growth Analytics", location: "Hyderabad", track: "lateral", ctc: "₹22–32 LPA", min_exp: 3, max_exp: 6, education: "BTech/BE, MTech or MSc in a quantitative field",
    overview: "We are hiring a Data Scientist for the Growth Analytics team in Hyderabad. You will build models that improve how our e-commerce marketplace ranks, recommends and prices.",
    responsibilities: ["Build and deploy ranking and recommendation models", "Design experiments and explain results to product teams", "Turn open business questions into measurable modelling problems", "Monitor models in production and fix drift"],
    must_have: ["Python", "Machine Learning", "SQL", "Statistics", "A/B Testing"], good_to_have: ["Deep Learning", "Spark", "MLOps", "NLP"] },
  { id: "sample-pm", title: "Product Manager", level: "Mid-Senior", team: "Consumer App", location: "Delhi NCR", track: "lateral", ctc: "₹28–40 LPA", min_exp: 4, max_exp: 8, education: "BTech/BE or MBA",
    overview: "We are hiring a Product Manager for the Consumer App team in Gurugram. You will own onboarding and activation for a fintech app used by more than 10 million people.",
    responsibilities: ["Own the onboarding and activation roadmap", "Interview customers every month and turn findings into requirements", "Work with design and engineering from idea to launch", "Define success metrics and run experiments"],
    must_have: ["Product Management", "Roadmapping", "User Research", "Product Analytics", "Stakeholder Management"], good_to_have: ["SQL", "A/B Testing", "Wireframing", "Payments"] },
  { id: "sample-sales", title: "Enterprise Sales Manager", level: "Manager", team: "North Region", location: "Delhi NCR", track: "lateral", ctc: "₹20–30 LPA + incentives", min_exp: 6, max_exp: 11, education: "Any graduate, MBA preferred",
    overview: "We are hiring an Enterprise Sales Manager for the North Region in Delhi NCR. You will win and grow large SaaS accounts with CXO-level buyers.",
    responsibilities: ["Own an annual revenue target of ₹12 Cr", "Build pipeline across BFSI and manufacturing accounts", "Lead discovery, proposals and commercial negotiation", "Keep the forecast accurate in the CRM"],
    must_have: ["B2B Sales", "SaaS Sales", "Negotiation", "Account Management", "CRM"], good_to_have: ["Solution Selling", "Pipeline Management", "Presentation Skills"] },
  { id: "sample-hrbp", title: "HR Business Partner", level: "Manager", team: "People Team", location: "Mumbai", track: "lateral", ctc: "₹18–26 LPA", min_exp: 5, max_exp: 10, education: "MBA in HR or equivalent",
    overview: "We are hiring an HR Business Partner for the People Team in Mumbai. You will support 400 employees across technology and operations.",
    responsibilities: ["Partner with business heads on workforce planning", "Run performance and talent review cycles", "Resolve employee relations cases fairly and promptly", "Use attrition data to spot and act on risks"],
    must_have: ["HR Business Partnering", "Employee Relations", "Performance Management", "HR Analytics", "Stakeholder Management"], good_to_have: ["Labour Law", "HRMS", "Learning & Development"] },
  { id: "sample-get", title: "Graduate Engineer Trainee", level: "Entry", team: "Engineering", location: "Pune", track: "campus", ctc: "₹8–12 LPA", min_exp: 0, max_exp: 1, education: "BTech/BE from premier and Tier 1–3 colleges",
    overview: "We are hiring Graduate Engineer Trainees for our Pune engineering centre. You will rotate across design, manufacturing and digital teams for 12 months before a permanent role.",
    responsibilities: ["Complete four rotations across engineering functions", "Deliver one live improvement project with a mentor", "Analyse production and test data", "Present project outcomes to leadership"],
    must_have: ["Problem Solving", "Python", "CAD", "Data Analysis", "Communication"], good_to_have: ["MATLAB", "Lean Six Sigma", "IoT", "SolidWorks"] },
  { id: "sample-mt", title: "Management Trainee", level: "Entry", team: "Leadership Program", location: "Mumbai", track: "campus", ctc: "₹18–26 LPA", min_exp: 0, max_exp: 2, education: "MBA/PGDM from IIMs and Tier 1–2 colleges",
    overview: "We are hiring Management Trainees for our 18-month Leadership Program in Mumbai. You will rotate across sales, operations and strategy.",
    responsibilities: ["Own one business project in each rotation", "Analyse market and performance data to recommend actions", "Work with cross-functional teams to put changes in place", "Present findings to senior leadership"],
    must_have: ["Problem Solving", "Excel", "Presentation Skills", "Market Research", "Communication"], good_to_have: ["Power BI", "Financial Modelling", "Case Competitions", "Leadership"] },
];

type Lateral = { n: string; r: string; stage: Stage; src: string; loc: string; jobs: [string, string, number, string[]][]; skills: string; edu: string; ctc: string; exp: string; notice: string; pipe?: boolean; dec?: Decision; ago: number };
const LATERAL: Lateral[] = [
  { n: "Ananya Krishnan", r: "backend", stage: "Interview Rounds", src: "LinkedIn", loc: "Bengaluru", ago: 24, ctc: "29", exp: "40", notice: "60 days", edu: "B.Tech in Computer Science, NIT Trichy, 2018",
    skills: "Java, Spring Boot, PostgreSQL, Kafka, Redis, AWS, Docker, Microservices",
    jobs: [["Senior Software Engineer", "Razorpay", 40, ["Led the redesign of the settlement service in Java and Spring Boot, cutting payout delays by 62%", "Designed Kafka-based event processing for 4 million UPI payments a day", "Mentored 3 engineers and led system design reviews"]], ["Software Engineer", "Freshworks", 44, ["Built REST APIs and microservices used by 12,000 customers", "Reduced PostgreSQL query times by 45% through indexing and partitioning"]]] },
  { n: "Rohit Malhotra", r: "backend", stage: "Offered", src: "Referral", loc: "Bengaluru", ago: 38, ctc: "34", exp: "44", notice: "30 days", edu: "B.Tech in Information Technology, DTU, 2017",
    skills: "Java, Spring Boot, Kafka, PostgreSQL, Kubernetes, AWS, System Design, Microservices",
    jobs: [["Staff Backend Engineer", "PhonePe", 34, ["Architected a microservices ledger platform handling 9,000 transactions per second", "Cut AWS cost by 28% by moving workloads to Kubernetes with autoscaling", "Owned high level design for the merchant payments platform"]], ["Backend Engineer", "Flipkart", 60, ["Built order services in Java and Spring Boot on PostgreSQL", "Migrated batch jobs to Kafka, reducing processing time from 6 hours to 40 minutes"]]] },
  { n: "Sandeep Yadav", r: "backend", stage: "Assessment", src: "Naukri", loc: "Pune", ago: 9, ctc: "18", exp: "28", notice: "90 days", edu: "B.E. in Computer Engineering, Pune University, 2019",
    skills: "Java, Hibernate, MySQL, RabbitMQ, REST APIs, Git",
    jobs: [["Software Engineer", "Infosys", 76, ["Developed REST APIs in Java for a banking client", "Maintained MySQL databases and fixed production issues"]]] },
  { n: "Meera Pillai", r: "backend", stage: "Shortlisted", src: "GitHub", loc: "Kochi", ago: 12, ctc: "24", exp: "36", notice: "45 days", edu: "B.Tech in Computer Science, College of Engineering Trivandrum, 2018",
    skills: "Kotlin, Java, Spring Boot, PostgreSQL, Docker, Redis, Microservices",
    jobs: [["Senior Backend Engineer", "Zeta", 31, ["Built card authorisation services in Kotlin and Spring Boot with 99.98% uptime", "Reduced p95 latency from 420 ms to 130 ms with Redis caching"]], ["Software Engineer", "UST", 46, ["Delivered microservices in Java and PostgreSQL for a US healthcare client"]]] },
  { n: "Vikram Chauhan", r: "backend", stage: "Applied", src: "Career Site", loc: "Noida", ago: 3, ctc: "14", exp: "24", notice: "Immediate", dec: "Rejected", edu: "MCA, Amity University, 2020",
    skills: "PHP, JavaScript, MySQL, HTML, CSS", jobs: [["Web Developer", "Netsmartz", 14, ["Built websites in PHP and MySQL"]], ["Junior Developer", "Webguru", 12, ["Maintained client websites"]]] },
  { n: "Ishita Banerjee", r: "datasci", stage: "Accepted", src: "LinkedIn", loc: "Hyderabad", ago: 45, ctc: "21", exp: "30", notice: "30 days", edu: "M.Tech in Data Science, IIT Kharagpur, 2021",
    skills: "Python, Machine Learning, SQL, Statistics, XGBoost, PyTorch, Airflow, A/B Testing",
    jobs: [["Data Scientist", "Swiggy", 38, ["Built restaurant ranking models in Python that increased conversion by 7.4%", "Designed 20+ A/B tests and defined statistical guardrails with product teams"]], ["Data Analyst", "Mu Sigma", 16, ["Created SQL pipelines and dashboards for a retail client"]]] },
  { n: "Karthik Reddy", r: "datasci", stage: "Interview Rounds", src: "Naukri", loc: "Hyderabad", ago: 18, ctc: "19", exp: "27", notice: "60 days", edu: "B.Tech in Electronics, IIIT Hyderabad, 2020",
    skills: "Python, SQL, Machine Learning, NLP, Spark, Statistics",
    jobs: [["Machine Learning Engineer", "Tech Mahindra", 50, ["Deployed NLP models that automated 35% of support ticket routing", "Built Spark pipelines over 2 TB of e-commerce events"]]] },
  { n: "Pooja Deshmukh", r: "datasci", stage: "Applied", src: "Career Site", loc: "Pune", ago: 4, ctc: "11", exp: "18", notice: "30 days", edu: "M.Sc in Statistics, Pune University, 2022",
    skills: "R programming, Statistics, SQL, Tableau, Excel", jobs: [["Data Analyst", "Fractal", 28, ["Built Tableau dashboards used by 40 brand managers", "Ran hypothesis testing on campaign data for an FMCG client"]]] },
  { n: "Arjun Mehta", r: "pm", stage: "Interview Rounds", src: "LinkedIn", loc: "Gurugram", ago: 21, ctc: "31", exp: "40", notice: "60 days", edu: "MBA, IIM Lucknow, 2019",
    skills: "Product Management, Roadmapping, User Research, Mixpanel, SQL, A/B Testing, Figma",
    jobs: [["Product Manager", "Paytm", 44, ["Owned the onboarding roadmap and increased KYC completion from 58% to 74%", "Ran 60 user interviews and wrote PRDs for the UPI Lite launch", "Aligned cross-functional teams across risk, design and engineering"]], ["Associate Product Manager", "Policybazaar", 32, ["Launched a renewal flow that raised retention by 11%"]]] },
  { n: "Sneha Iyer", r: "pm", stage: "Shortlisted", src: "Referral", loc: "Noida", ago: 10, ctc: "26", exp: "34", notice: "30 days", edu: "B.Tech in Mechanical Engineering, BITS Pilani, 2018",
    skills: "Product Management, Product Roadmap, Amplitude, User Research, Stakeholder Management, Wireframing",
    jobs: [["Senior Product Manager", "Urban Company", 25, ["Grew repeat bookings by 19% by rebuilding the home page around customer interviews"]], ["Product Manager", "Practo", 48, ["Managed the doctor app roadmap for 100,000 clinics", "Set up product analytics in Amplitude"]]] },
  { n: "Nikhil Bansal", r: "pm", stage: "Joined", src: "Agency", loc: "Delhi", ago: 70, ctc: "28", exp: "36", notice: "30 days", edu: "MBA, ISB Hyderabad, 2018",
    skills: "Product Management, Roadmapping, User Research, Google Analytics, Stakeholder Management, SQL, Payments",
    jobs: [["Product Manager", "MobiKwik", 52, ["Launched a wallet onboarding flow that cut drop-off by 33%", "Owned product analytics and quarterly roadmaps for payments"]], ["Business Analyst", "EY", 34, ["Prepared business cases and requirements for BFSI clients"]]] },
  { n: "Gaurav Sethi", r: "sales", stage: "Offered", src: "LinkedIn", loc: "Delhi", ago: 33, ctc: "22", exp: "30", notice: "60 days", edu: "MBA in Marketing, Symbiosis Pune, 2015",
    skills: "B2B Sales, SaaS, Salesforce, Negotiation, Key Account Management, Solution Selling",
    jobs: [["Regional Sales Manager", "Zoho", 58, ["Closed ₹14 Cr in new enterprise SaaS contracts across banking and manufacturing", "Managed 22 key accounts with 118% net revenue retention", "Led contract negotiation with CXO buyers"]], ["Business Development Manager", "IndiaMART", 62, ["Achieved 125% of quota for three years in a row"]]] },
  { n: "Farhan Qureshi", r: "sales", stage: "Assessment", src: "Naukri", loc: "Gurugram", ago: 8, ctc: "15", exp: "22", notice: "Immediate", edu: "BBA, Amity University, 2016",
    skills: "Corporate Sales, Lead Generation, Zoho CRM, Presentations", jobs: [["Area Sales Manager", "Airtel Business", 49, ["Sold B2B connectivity plans to 80 mid-market clients", "Built a lead generation process that doubled monthly pipeline"]], ["Sales Executive", "Justdial", 52, ["Achieved monthly sales targets through cold calling"]]] },
  { n: "Ritika Kapoor", r: "hrbp", stage: "Interview Rounds", src: "LinkedIn", loc: "Mumbai", ago: 16, ctc: "17", exp: "24", notice: "60 days", edu: "MBA in HR, TISS Mumbai, 2018",
    skills: "HR Business Partner, Employee Relations, Performance Management, People Analytics, Darwinbox, Stakeholder Management",
    jobs: [["HR Business Partner", "Tata AIG", 45, ["Supported 350 employees and reduced attrition from 24% to 16%", "Ran annual performance reviews and talent calibration for 4 business units"]], ["HR Generalist", "Godrej", 42, ["Handled grievance cases and onboarding for a 200-person plant"]]] },
  { n: "Deepak Nair", r: "hrbp", stage: "Applied", src: "Naukri", loc: "Navi Mumbai", ago: 5, ctc: "12", exp: "18", notice: "30 days", edu: "MBA in HR, Pune University, 2017",
    skills: "Recruitment, HR Operations, Payroll, Excel, Employee Engagement", jobs: [["Senior HR Executive", "WNS", 88, ["Managed payroll and onboarding for 1,200 employees", "Organised employee engagement programs across 3 sites"]]] },
  { n: "Aditya Kulkarni", r: "backend", stage: "Applied", src: "LinkedIn", loc: "Pune", ago: 2, pipe: false, ctc: "27", exp: "", notice: "60 days", edu: "B.Tech in Computer Science, VJTI Mumbai, 2018", skills: "Java, Spring Boot, Kafka, MongoDB, AWS",
    jobs: [["Senior Software Engineer", "Barclays", 50, ["Built trade reporting services in Java and Kafka processing 3 million messages a day"]], ["Software Engineer", "Persistent Systems", 38, ["Developed Spring Boot microservices for insurance clients"]]] },
  { n: "Tanvi Joshi", r: "datasci", stage: "Applied", src: "GitHub", loc: "Bengaluru", ago: 1, pipe: false, ctc: "", exp: "", notice: "", edu: "B.Tech in Mathematics and Computing, IIT Guwahati, 2021", skills: "Python, PyTorch, NLP, SQL",
    jobs: [["Applied Scientist", "Sharechat", 41, ["Trained recommendation models in Python that improved session time by 9%"]]] },
];

type Campus = [name: string, role: "get" | "mt", college: string, stage: Stage, kind: number, cgpa: string, decision?: Decision];
const CAMPUS: Campus[] = [
  ["Aarav Sharma", "get", "IIT Bombay", "Joined", 0, "8.9"], ["Diya Nambiar", "get", "IIT Bombay", "Offered", 1, "8.4"], ["Kabir Saxena", "get", "IIT Delhi", "Accepted", 1, "8.7"],
  ["Riya Agarwal", "get", "IIT Delhi", "Interview Rounds", 0, "8.1"], ["Harsh Vardhan", "get", "IIT Madras", "Shortlisted", 2, "7.9"], ["Lakshmi Subramanian", "get", "IIT Madras", "Accepted", 0, "9.1"],
  ["Yash Patil", "get", "COEP Pune", "Interview Rounds", 2, "8.2"], ["Nandini Rao", "get", "NIT Surathkal", "Offered", 0, "8.8"], ["Mohit Rawat", "get", "NIT Warangal", "Assessment", 3, "7.4"],
  ["Shreya Ghosh", "get", "Jadavpur University", "Shortlisted", 1, "8.3"], ["Varun Tiwari", "get", "VIT Vellore", "Interview Rounds", 0, "8.6"], ["Pallavi Menon", "get", "VIT Vellore", "Assessment", 3, "7.8"],
  ["Imran Shaikh", "get", "PICT Pune", "Shortlisted", 2, "8.0"], ["Kavya Reddy", "get", "SRM Chennai", "Applied", 3, "7.2"], ["Siddharth Jain", "get", "MIT Aurangabad College", "Assessment", 3, "7.6", "Rejected"],
  ["Tanya Bhatt", "get", "Government Engineering College Rajkot", "Applied", 2, "8.1"],
  ["Rahul Khanna", "mt", "IIM Ahmedabad", "Accepted", 4, "3.6"], ["Aishwarya Menon", "mt", "IIM Ahmedabad", "Interview Rounds", 5, "3.4"], ["Dev Oberoi", "mt", "IIM Bangalore", "Offered", 4, "3.5"],
  ["Simran Gill", "mt", "IIM Calcutta", "Joined", 5, "3.7"], ["Abhishek Mishra", "mt", "IIM Lucknow", "Shortlisted", 5, "3.2"], ["Neha Chopra", "mt", "XLRI Jamshedpur", "Interview Rounds", 4, "3.3"],
  ["Pranav Shetty", "mt", "SPJIMR Mumbai", "Shortlisted", 5, "3.4"], ["Zoya Ahmed", "mt", "IMT Ghaziabad", "Assessment", 6, "3.0"], ["Manish Soni", "mt", "Great Lakes Chennai", "Applied", 6, "2.9"],
  ["Ankita Das", "mt", "XIM Bhubaneswar", "Assessment", 5, "3.1", "Hold"],
];
const PROFILES = [
  { d: "B.Tech in Mechanical Engineering", s: "Python, SolidWorks, MATLAB, Data Analysis, IoT", i: ["Engineering Intern", "Bosch", "Built an IoT vibration monitor that predicted 85% of spindle failures", "Analysed 6 months of machine data in Python"], p: "Designed a formula student suspension in SolidWorks, reducing weight by 14%", a: "Captain of the formula student team; won a problem-solving hackathon with 40 teams" },
  { d: "B.Tech in Electrical Engineering", s: "Python, MATLAB, AutoCAD, Data Analytics, PLC", i: ["Summer Intern", "Siemens", "Automated a test bench in Python, saving 10 hours a week", "Prepared AutoCAD layouts for a control panel"], p: "Built a solar tracker that improved output by 21%", a: "Coordinator of the robotics club; strong communication skills from college debating" },
  { d: "B.E. in Production Engineering", s: "CAD modelling, Lean manufacturing, Excel, Problem solving", i: ["Production Intern", "Bajaj Auto", "Mapped a production line and reduced changeover time by 18%", "Collected shop floor data for a kaizen project"], p: "Designed a low-cost fixture in SolidWorks for a local workshop", a: "Core team member of the college technical festival" },
  { d: "B.Tech in Computer Science", s: "Python, C++, SQL, HTML", i: null, p: "Built a college bus tracking app used by 600 students", a: "Volunteer teacher with a local NGO" },
  { d: "MBA", s: "Excel, Power BI, Market research, Presentations, Financial modelling", i: ["Summer Intern", "Hindustan Unilever", "Led market research across 120 stores and identified a ₹3 Cr distribution gap", "Presented recommendations to the regional leadership team"], p: "Built a financial model for a rural retail expansion", a: "National finalist in 2 case competitions; president of the consulting club; strong problem solving and communication skills" },
  { d: "MBA", s: "Excel, Data analysis, Competitor analysis, Presentations, Communication", i: ["Summer Intern", "Asian Paints", "Analysed dealer sales data and proposed a scheme that raised orders by 12%", "Carried out competitor analysis in 5 cities"], p: "Prepared a go-to-market plan for an electric scooter brand", a: "Placement committee coordinator; analytical thinking recognised with a dean's award" },
  { d: "PGDM", s: "MS Excel, Digital marketing, Teamwork", i: ["Marketing Intern", "Nykaa", "Managed social media campaigns reaching 200,000 users", "Tracked campaign results in advanced Excel"], p: "Studied consumer behaviour in quick commerce", a: "Member of the college marketing club" },
];

const slug = (n: string) => n.toLowerCase().replace(/[^a-z]+/g, ".");
const MON = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
function monthsBack(n: number) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - n); return `${MON[d.getMonth()]} ${d.getFullYear()}`; }

function lateralResume(c: Lateral, i: number): string {
  let back = 0;
  const jobs = c.jobs.map(([title, company, months, bullets], k) => {
    const end = k === 0 ? "Present" : monthsBack(back);
    back += months;
    const line = `${title}, ${company} | ${monthsBack(back - (k === 0 ? 1 : 0))} - ${end}\n${bullets.map((b) => `• ${b}`).join("\n")}`;
    back += 1;
    return line;
  });
  return [c.n, `${slug(c.n)}@example.com | +91 90000 ${String(10000 + i * 37)} | ${c.loc}`, "", "EXPERIENCE", ...jobs, "", "SKILLS", c.skills, "", "EDUCATION", c.edu, "",
    c.ctc ? `Current CTC: ${c.ctc} LPA` : "", c.exp ? `Expected CTC: ${c.exp} LPA` : "", c.notice ? `Notice period: ${c.notice}` : ""].filter((l, k, a) => l || a[k - 1]).join("\n");
}
function campusResume([name, , college, , kind, cgpa]: Campus, i: number): string {
  const p = PROFILES[kind], year = new Date().getFullYear() + 1;
  return [name, `${slug(name)}@example.com | +91 90000 ${String(20000 + i * 41)}`, "", "EDUCATION", `${p.d}, ${college}, ${year}`, `CGPA: ${cgpa}/${kind >= 4 ? 4 : 10}`, "",
    ...(p.i ? ["INTERNSHIPS", `${p.i[0]}, ${p.i[1]} | ${monthsBack(8)} - ${monthsBack(6)}`, `• ${p.i[2]}`, `• ${p.i[3]}`, ""] : []), "PROJECTS", `• ${p.p}`, "", "SKILLS", p.s, "", "ACHIEVEMENTS", `• ${p.a}`].join("\n");
}

export async function insertSample(q: Query) {
  await insert("roles", ROLES.map((r, i) => ({ ...r, status: "Open", is_sample: true, created_at: ago(60 + i) })), q);
  const roles = new Map(ROLES.map((r) => [r.id, r as unknown as Role]));
  const rows = [
    ...LATERAL.map((c, i) => ({ id: `sample-c${i}`, name: c.n, role: `sample-${c.r}`, stage: c.stage, src: c.src, text: lateralResume(c, i), pipe: c.pipe !== false, dec: c.dec, at: c.ago, college: undefined as string | undefined })),
    ...CAMPUS.map((c, i) => ({ id: `sample-s${i}`, name: c[0], role: `sample-${c[1]}`, stage: c[3], src: "Campus Drive", text: campusResume(c, i), pipe: true, dec: c[6], at: 14 + (i % 9) * 3, college: c[2] })),
  ].map((c) => {
    const role = roles.get(c.role)!, r = parseResume(c.text);
    const analysis = matchResume(role, r), college = c.college ?? r.college;
    return {
      id: c.id, name: c.name, email: r.email, phone: r.phone, role_id: c.role, track: role.track, college, college_tier: collegeTier(college), source: c.src,
      origin: c.pipe ? "manual" : "sourced", in_pipeline: c.pipe, stage: c.stage, decision: c.dec ?? (c.stage === "Applied" || c.stage === "Assessment" ? "New" : "Shortlisted"),
      current_company: role.track === "campus" ? "" : (r.jobs[0]?.company ?? ""), current_title: role.track === "campus" ? "" : (r.jobs[0]?.title ?? ""),
      experience: r.experience, ctc: r.ctc, expected_ctc: r.expectedCtc, notice_period: r.notice, location: r.location, skills: r.skills, resume_text: c.text,
      notes: c.pipe ? "" : "Strong profile. Contact this week.", score: c.pipe ? analysis.score : null, analysis: c.pipe ? analysis : null, is_sample: true, created_at: ago(c.at),
    };
  });
  await insert("candidates", rows, q);
  const by = new Map(rows.map((r) => [r.name, r]));

  const messages: [string, Channel, OutreachStage, Tone, number][] = [["Ananya Krishnan", "LinkedIn InMail", "Initial Outreach", "Warm", 23], ["Ananya Krishnan", "Email", "Interview Invite", "Warm", 6], ["Rohit Malhotra", "WhatsApp", "Offer Nudge", "Warm", 2], ["Sneha Iyer", "Email", "Shortlist Update", "Crisp", 4]];
  await insert("outreach", messages.map(([name, channel, stage, tone, d], i) => {
    const c = by.get(name)!, role = roles.get(c.role_id)!;
    return { candidate_id: c.id, role_id: role.id, candidate_name: name, role_title: role.title, channel, stage, tone, is_sample: true, created_at: ago(d),
      ...writeOutreach({ name, company: c.current_company, title: c.current_title, experience: c.experience, college: c.college, skills: c.skills, highlight: c.analysis?.highlights[0] ?? "", role, channel, stage, tone, when: "", meetingLink: "", hiringCompany: "", recruiter: "", note: "", variant: i }) };
  }), q);

  const cards: [string, Round, string, number[], string][] = [
    ["Rohit Malhotra", "Technical / Functional", "Priya Venkatesh", [5, 4, 5, 4], "Very strong on ledger design and failure handling. Clear about trade-offs."],
    ["Ananya Krishnan", "HR Screening", "Sahil Arora", [4, 5, 4, 3], "Motivated by payments work. Expected CTC is near the top of the band."],
    ["Dev Oberoi", "Campus / Fresher", "Neeraj Bhalla", [4, 4, 5, 4, 5], "Structured thinker with a strong internship project."],
    ["Karthik Reddy", "Technical / Functional", "Lavanya Rao", [3, 3, 4, 4], "Good on pipelines. Statistics needs a second look in the next round."],
  ];
  await insert("scorecards", cards.map(([name, round, interviewer, scores, notes], i) => {
    const c = by.get(name)!, role = roles.get(c.role_id)!, kit = buildKit(role, round, c);
    const ratings = Object.fromEntries(kit.competencies.map((k, n) => [k.name, { score: scores[n], note: "" }]));
    const { overall, recommendation } = evaluate(kit.competencies, ratings);
    return { candidate_id: c.id, role_id: role.id, candidate_name: name, role_title: role.title, round, interviewer, kit, ratings, notes, overall, recommendation, is_sample: true, created_at: ago(3 + i * 2) };
  }), q);

  const slots: [string, string, number, number, string, string][] = [
    ["Ananya Krishnan", "Technical / Functional", 1, 11, "Priya Venkatesh", "Scheduled"], ["Arjun Mehta", "Hiring Manager", 1, 15.5, "Kunal Bose", "Scheduled"], ["Varun Tiwari", "Campus / Fresher", 2, 10, "Neeraj Bhalla", "Scheduled"],
    ["Ritika Kapoor", "Hiring Manager", 3, 16, "Shalini Dutta", "Rescheduled"], ["Aishwarya Menon", "Campus / Fresher", 5, 12, "Neeraj Bhalla", "Scheduled"], ["Karthik Reddy", "Technical / Functional", -3, 14, "Lavanya Rao", "Completed"],
  ];
  await insert("interviews", slots.map(([name, round, days, hour, interviewer, status], i) => {
    const c = by.get(name)!;
    const ist = new Date(Date.now() + 5.5 * 3_600_000);
    const starts_at = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + days) + (hour - 5.5) * 3_600_000).toISOString();
    return { candidate_id: c.id, role_id: c.role_id, round, starts_at, duration: 45, interviewer, meeting_link: `https://meet.example.com/round-${i + 1}`, status, is_sample: true };
  }), q);
}

const state = globalThis as unknown as { seeded?: Promise<void> };
/** Fills a brand-new workspace once. The settings row makes sure cleared sample data never comes back by itself. */
export function seedOnce(): Promise<void> {
  return (state.seeded ??= transaction(async (q) => {
    const claimed = await q("insert into settings (key, value) values ('seeded', '1') on conflict (key) do nothing returning key");
    if (claimed.length) await insertSample(q);
  }).catch((error) => { state.seeded = undefined; throw error; }));
}

export async function clearSample(q: Query = sql) {
  for (const t of ["interviews", "scorecards", "outreach", "candidates"]) await q(`delete from ${t} where is_sample`);
  // A sample role the user has attached real candidates to is now theirs.
  await q("update roles r set is_sample = false where is_sample and exists (select 1 from candidates c where c.role_id = r.id)");
  await q("delete from roles where is_sample");
}
