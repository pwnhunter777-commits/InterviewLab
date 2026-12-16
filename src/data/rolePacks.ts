import { DifficultyTier, InterviewerPersonality, InterviewMode } from '../types/interview';

export interface RolePack {
  id: string;
  name: string;
  targetRole: string;
  description: string;
  defaultMode: InterviewMode;
  categoryId: string;
  difficultyFocus: string;
  questionIds: string[];
}

export interface CompanyStylePack {
  id: string;
  companyName: string;
  styleLabel: string;
  targetRole: string;
  categoryId: string;
  recommendedPersonality: InterviewerPersonality;
  defaultTier: DifficultyTier;
  focusAreas: string[];
  formatSummary: string;
  disclaimer: string;
  questionIds: string[];
}

export interface PersonalityOption {
  id: InterviewerPersonality;
  label: string;
  tagline: string;
  toneInstruction: string;
}

export const INTERVIEWER_PERSONALITIES: PersonalityOption[] = [
  {
    id: 'hr',
    label: 'HR Interviewer',
    tagline: 'Focuses on STAR stories, culture alignment, motivation, and clarity.',
    toneInstruction: 'Act as a structured HR interviewer probing ownership, communication, teamwork, and career goals.',
  },
  {
    id: 'technical',
    label: 'Technical Interviewer',
    tagline: 'Probes internals, architecture, edge cases, and precision.',
    toneInstruction: 'Act as a sharp technical interviewer focused on algorithmic correctness, internals, trade-offs, and system design.',
  },
  {
    id: 'friendly',
    label: 'Friendly Interviewer',
    tagline: 'Encouraging mentor style that builds confidence cleanly.',
    toneInstruction: 'Act as a warm, supportive interviewer who gives encouraging constructive feedback while keeping grading accurate.',
  },
  {
    id: 'strict',
    label: 'Strict Interviewer',
    tagline: 'High-bar screening that challenges vague claims rigorously.',
    toneInstruction: 'Act as a rigorous high-bar interviewer who scrutinizes vague generalizations and expects concrete metrics and precision.',
  },
  {
    id: 'senior_manager',
    label: 'Senior Manager',
    tagline: 'Evaluates product ownership, business impact, and leadership scope.',
    toneInstruction: 'Act as a Senior Engineering Manager evaluating stakeholder impact, trade-offs, execution ownership, and scalability.',
  },
];

export const ROLE_PACKS: RolePack[] = [
  {
    id: 'pack_swe_fresher',
    name: 'Software Developer Fresher',
    targetRole: 'Software Developer Fresher',
    description: 'Core DSA, clean coding, web fundamentals, and fresher behavioral readiness.',
    defaultMode: 'pro',
    categoryId: 'cat_dsa',
    difficultyFocus: 'Easy to Medium',
    questionIds: ['q_dsa_1', 'q_dsa_3', 'q_py_1', 'q_web_1', 'q_beh_1'],
  },
  {
    id: 'pack_python_dev',
    name: 'Python Developer',
    targetRole: 'Backend Python Developer',
    description: 'Python internals, REST APIs, SQL indexing, and practical coding.',
    defaultMode: 'pro',
    categoryId: 'cat_swe_python',
    difficultyFocus: 'Medium to Hard',
    questionIds: ['q_py_1', 'q_py_2', 'q_py_3', 'q_py_4', 'q_py_5'],
  },
  {
    id: 'pack_data_analyst',
    name: 'Data Analyst',
    targetRole: 'Data Analyst',
    description: 'SQL trade-offs, metrics evaluation, data leakage prevention, and stakeholder stories.',
    defaultMode: 'pro',
    categoryId: 'cat_ai_ml',
    difficultyFocus: 'Easy to Medium',
    questionIds: ['q_ai_1', 'q_ai_2', 'q_ai_5', 'q_py_2', 'q_beh_3'],
  },
  {
    id: 'pack_service_hr',
    name: 'Service-Company Fresher HR',
    targetRole: 'Associate Software Engineer',
    description: 'Structured STAR communication, teamwork, adaptability, and career motivation.',
    defaultMode: 'pro',
    categoryId: 'cat_behavioral',
    difficultyFocus: 'Foundational',
    questionIds: ['q_beh_1', 'q_beh_2', 'q_beh_3', 'q_beh_4', 'q_beh_5'],
  },
  {
    id: 'pack_frontend_react',
    name: 'Frontend React Developer',
    targetRole: 'Frontend React Developer',
    description: 'React reconciliation, browser rendering, web security, and UI performance.',
    defaultMode: 'pro',
    categoryId: 'cat_web_frontend',
    difficultyFocus: 'Medium',
    questionIds: ['q_web_1', 'q_web_2', 'q_web_3', 'q_web_4', 'q_web_5'],
  },
];

export const COMPANY_STYLE_PACKS: CompanyStylePack[] = [
  {
    id: 'comp_google',
    companyName: 'Google-Style',
    styleLabel: 'DSA + Scale & Structured Thinking',
    targetRole: 'Software Engineer',
    categoryId: 'cat_dsa',
    recommendedPersonality: 'technical',
    defaultTier: 'Advanced',
    focusAreas: ['Algorithmic Complexity', 'Edge-Case Rigor', 'Clean Code', 'Collaboration'],
    formatSummary:
      'Focuses on optimal time/space trade-offs, structured clarification before coding, and open-ended scale reasoning.',
    disclaimer:
      'Practice simulation based on publicly known interview formats and engineering rubrics—not confidential actual company questions.',
    questionIds: ['q_dsa_1', 'q_dsa_4', 'q_dsa_5', 'q_beh_2'],
  },
  {
    id: 'comp_microsoft',
    companyName: 'Microsoft-Style',
    styleLabel: 'Design + Debugging & Growth Mindset',
    targetRole: 'Software Engineer',
    categoryId: 'cat_web_frontend',
    recommendedPersonality: 'senior_manager',
    defaultTier: 'Intermediate',
    focusAreas: ['API & Architecture Design', 'Debugging Depth', 'Code Maintainability', 'Growth Mindset'],
    formatSummary:
      'Blends clean system architecture discussion with debugging walkthroughs and collaborative trade-off reasoning.',
    disclaimer:
      'Practice simulation based on publicly known interview formats and engineering rubrics—not confidential actual company questions.',
    questionIds: ['q_dsa_2', 'q_py_4', 'q_web_4', 'q_beh_4'],
  },
  {
    id: 'comp_amazon',
    companyName: 'Amazon-Style',
    styleLabel: 'Leadership Principles + Backend Scale',
    targetRole: 'SDE / Backend Engineer',
    categoryId: 'cat_behavioral',
    recommendedPersonality: 'strict',
    defaultTier: 'Intermediate',
    focusAreas: ['STAR Ownership Metrics', 'Dive Deep', 'Resilient APIs', 'Scalable Storage'],
    formatSummary:
      'Pairs metrics-heavy behavioral STAR probing (Ownership & Dive Deep) with backend reliability and data structure problems.',
    disclaimer:
      'Practice simulation based on publicly known interview formats and engineering rubrics—not confidential actual company questions.',
    questionIds: ['q_beh_1', 'q_beh_2', 'q_py_2', 'q_dsa_5'],
  },
  {
    id: 'comp_infosys',
    companyName: 'Infosys-Style',
    styleLabel: 'Core Programming + Project & HR',
    targetRole: 'Systems Engineer',
    categoryId: 'cat_swe_python',
    recommendedPersonality: 'hr',
    defaultTier: 'Beginner',
    focusAreas: ['Language Fundamentals', 'SQL & DBMS Basics', 'Academic Project Defense', 'Clarity'],
    formatSummary:
      'Evaluates solid foundational programming concepts, DBMS queries, academic project ownership, and clear communication.',
    disclaimer:
      'Practice simulation based on publicly known interview formats and fresher hiring patterns—not confidential actual company questions.',
    questionIds: ['q_py_1', 'q_py_2', 'q_dsa_3', 'q_beh_3', 'q_beh_5'],
  },
  {
    id: 'comp_tcs',
    companyName: 'TCS-Style',
    styleLabel: 'CS Fundamentals + Adaptability',
    targetRole: 'Software Developer',
    categoryId: 'cat_behavioral',
    recommendedPersonality: 'friendly',
    defaultTier: 'Beginner',
    focusAreas: ['Core CS Logic', 'Web & Auth Basics', 'Learning Agility', 'Team Communication'],
    formatSummary:
      'Checks fundamental web/software concepts alongside project walkthroughs and steady, confident verbal delivery.',
    disclaimer:
      'Practice simulation based on publicly known interview formats and campus hiring patterns—not confidential actual company questions.',
    questionIds: ['q_web_5', 'q_py_1', 'q_dsa_3', 'q_beh_1', 'q_beh_5'],
  },
  {
    id: 'comp_wipro',
    companyName: 'Wipro-Style',
    styleLabel: 'Syntax + SDLC & Fresher Readiness',
    targetRole: 'Project Engineer',
    categoryId: 'cat_swe_python',
    recommendedPersonality: 'hr',
    defaultTier: 'Beginner',
    focusAreas: ['Clean Syntax', 'API & Validation Basics', 'Deadline Accountability', 'Teamwork'],
    formatSummary:
      'Focuses on clean foundational logic, practical REST/web knowledge, accountability stories, and workplace readiness.',
    disclaimer:
      'Practice simulation based on publicly known interview formats and campus hiring patterns—not confidential actual company questions.',
    questionIds: ['q_py_4', 'q_web_1', 'q_beh_3', 'q_beh_4', 'q_beh_5'],
  },
];
