import { InterviewLanguage } from '../types/interview';

export interface UiDictionary {
  appName: string;
  navDashboard: string;
  navSetup: string;
  navGdArena: string;
  navCoding: string;
  navQuest: string;
  navResumeAts: string;
  navRoadmap: string;
  navCoach: string;
  navQuestions: string;
  navHistory: string;
  navReadiness: string;
  navCertificates: string;
  navSettings: string;
  newInterview: string;
  signOut: string;
  lightMode: string;
  darkMode: string;
}

const EN_DICT: UiDictionary = {
  appName: 'InterviewLab',
  navDashboard: 'Dashboard',
  navSetup: 'AI Mock Interview',
  navGdArena: 'Group Discussion',
  navCoding: 'Coding Studio',
  navQuest: 'Interview Quest',
  navResumeAts: 'Resume ATS',
  navRoadmap: 'Career Roadmap',
  navCoach: 'Answer Coach',
  navQuestions: 'Question Bank',
  navHistory: 'History',
  navReadiness: 'Readiness & XP',
  navCertificates: 'Certificates',
  navSettings: 'Profile & Settings',
  newInterview: 'New Interview',
  signOut: 'Sign Out',
  lightMode: 'Light Mode',
  darkMode: 'Dark Mode',
};

const TA_DICT: UiDictionary = {
  appName: 'InterviewLab',
  navDashboard: 'முகப்பு (Dashboard)',
  navSetup: 'AI நேர்காணல் பயிற்சி',
  navGdArena: 'குழு விவாதம் (GD)',
  navCoding: 'குறியீட்டு பயிற்சி',
  navQuest: 'Interview Quest',
  navResumeAts: 'Resume ATS பகுப்பாய்வு',
  navRoadmap: 'தொழில் வழிகாட்டி',
  navCoach: 'பதில் மேம்பாட்டாளர்',
  navQuestions: 'கேள்வி வங்கி',
  navHistory: 'வரலாறு (History)',
  navReadiness: 'தயார்நிலை & XP',
  navCertificates: 'சான்றிதழ்கள்',
  navSettings: 'சுயவிவரம் & அமைப்புகள்',
  newInterview: 'புதிய நேர்காணல்',
  signOut: 'வெளியேறு',
  lightMode: 'வெளிச்சம்',
  darkMode: 'இருள்',
};

export function getUiDict(lang: InterviewLanguage = 'en'): UiDictionary {
  return lang === 'ta' ? TA_DICT : EN_DICT;
}
