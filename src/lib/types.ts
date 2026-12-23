export const STAGES = ["Applied", "Assessment", "Shortlisted", "Interview Rounds", "Offered", "Accepted", "Joined"] as const;
export type Stage = (typeof STAGES)[number];
export const DECISIONS = ["New", "Shortlisted", "Hold", "Rejected"] as const;
export type Decision = (typeof DECISIONS)[number];
export const TRACKS = ["lateral", "campus"] as const;
export type Track = (typeof TRACKS)[number];
export const TIERS = ["IIT", "IIM", "Tier 1", "Tier 2", "Tier 3"] as const;
export const SOURCES = ["LinkedIn", "Naukri", "GitHub", "Referral", "Career Site", "Campus Drive", "Agency", "Resume Upload", "Other"] as const;
export const CHANNELS = ["Email", "LinkedIn InMail", "WhatsApp"] as const;
export type Channel = (typeof CHANNELS)[number];
export const OUTREACH_STAGES = ["Initial Outreach", "Interview Invite", "Follow-up", "Shortlist Update", "Offer Nudge"] as const;
export type OutreachStage = (typeof OUTREACH_STAGES)[number];
export const TONES = ["Warm", "Crisp", "Executive"] as const;
export type Tone = (typeof TONES)[number];
export const ROUNDS = ["HR Screening", "Technical / Functional", "Hiring Manager", "Campus / Fresher"] as const;
export type Round = (typeof ROUNDS)[number];
export const INTERVIEW_STATUSES = ["Scheduled", "Rescheduled", "Completed", "No-show", "Cancelled"] as const;
export const ROLE_STATUSES = ["Open", "On hold", "Closed"] as const;

export type EngineName = "builtin" | "llm";

export type Role = {
  id: string; title: string; level: string; team: string; location: string; track: Track; ctc: string;
  min_exp: number; max_exp: number; education: string; overview: string; responsibilities: string[];
  must_have: string[]; good_to_have: string[]; status: string; is_sample: boolean; created_at: string;
};
export type RoleDraft = Omit<Role, "id" | "status" | "is_sample" | "created_at">;

export type SkillHit = { skill: string; note: string };
export type Analysis = {
  score: number;
  verdict: "Strong match" | "Good match" | "Partial match" | "Weak match";
  breakdown: { key: "must" | "good" | "experience" | "education"; label: string; score: number; weight: number; detail: string }[];
  matched: SkillHit[]; partial: SkillHit[]; missing: string[];
  goodMatched: string[]; goodMissing: string[];
  strengths: string[]; gaps: string[]; flags: string[]; highlights: string[];
  summary: string; engine: EngineName;
};

export type Candidate = {
  id: string; name: string; email: string; phone: string; role_id: string | null; track: Track;
  college: string; college_tier: string; source: string; origin: string; in_pipeline: boolean;
  stage: Stage; decision: Decision; current_company: string; current_title: string; experience: number;
  ctc: string; expected_ctc: string; notice_period: string; location: string; skills: string[];
  profile_url: string; resume_url: string; notes: string; score: number | null; analysis: Analysis | null;
  has_file: boolean; has_text: boolean; is_sample: boolean; created_at: string; updated_at: string;
};

export type Outreach = {
  id: string; candidate_id: string | null; role_id: string | null; candidate_name: string; role_title: string;
  channel: Channel; stage: OutreachStage; tone: Tone; subject: string; body: string; is_sample: boolean; created_at: string;
};

export type Competency = { name: string; weight: number; anchors: { 1: string; 3: string; 5: string } };
export type Question = { competency: string; question: string; good: string; why?: string };
export type InterviewKit = { questions: Question[]; competencies: Competency[]; engine: EngineName };
export type Recommendation = "Strong Hire" | "Hire" | "No Hire";
export type Scorecard = {
  id: string; candidate_id: string | null; role_id: string | null; candidate_name: string; role_title: string;
  round: Round; interviewer: string; kit: InterviewKit; ratings: Record<string, { score: number; note: string }>;
  notes: string; overall: number; recommendation: Recommendation; is_sample: boolean; created_at: string;
};

export type Interview = {
  id: string; candidate_id: string | null; role_id: string | null; round: string; starts_at: string; duration: number;
  interviewer: string; meeting_link: string; resume_link: string; status: string; notes: string;
  is_sample: boolean; created_at: string;
};

export type Brief = { headline: string; facts: { label: string; value: string }[]; highlights: string[]; focus: string[]; flags: string[]; questions: string[]; engine: EngineName };
export type SearchString = { platform: "LinkedIn" | "Naukri" | "Google X-Ray" | "GitHub"; name: string; query: string; hint: string; url: string };
export type SourcingResult = { strings: SearchString[]; filters: { label: string; value: string }[]; titles: string[]; engine: EngineName };

export type UserRole = "admin" | "recruiter" | "viewer";
export type CurrentUser = { id: string; username: string; name: string; email: string; role: UserRole };
export type TeamUser = {
  id: string; username: string; display_name: string; email: string;
  role: UserRole; is_active: boolean; created_at: string; last_login_at: string | null;
};

export type Workspace = {
  roles: Role[]; candidates: Candidate[]; outreach: Outreach[]; scorecards: Scorecard[]; interviews: Interview[];
  settings: { company: string; recruiter: string }; viewer: string;
  currentUser: CurrentUser;
  engine: { live: boolean; provider: string; model: string };
};

export type CandidatePatch = Partial<Pick<Candidate, "stage" | "decision" | "in_pipeline">>;
export type DraftSpec = { candidateId: string; channel: Channel; stage: OutreachStage; tone: Tone; variant: number; when: string };
export type CopilotBlock =
  | { type: "candidates"; ids: string[] }
  | { type: "interviews"; ids: string[] }
  | { type: "table"; columns: string[]; rows: (string | number)[][] }
  | { type: "draft"; spec: DraftSpec; subject: string; body: string }
  | { type: "searches"; strings: SearchString[] }
  | { type: "questions"; items: { question: string; good: string }[] }
  | { type: "text"; title: string; text: string }
  | { type: "jd"; role: RoleDraft }
  | { type: "change"; label: string; changes: { id: string; patch: CandidatePatch }[] }
  | { type: "link"; href: string; label: string };
/** What the last answer was about, so "make it shorter" or "what about Rohit?" can be understood. */
export type CopilotContext = { candidateIds: string[]; roleId: string | null; intent: string; draft: DraftSpec | null };
export type CopilotAnswer = { text: string; blocks: CopilotBlock[]; suggestions: string[]; context: CopilotContext; engine: EngineName };
