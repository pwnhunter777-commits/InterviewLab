import { InterviewLanguage } from '../types/interview';

export interface LanguageConfig {
  code: InterviewLanguage;
  label: string;
  nativeLabel: string;
  bcp47: string;
  geminiPromptName: string;
}

export const SUPPORTED_LANGUAGES: Record<InterviewLanguage, LanguageConfig> = {
  en: {
    code: 'en',
    label: 'English',
    nativeLabel: 'English',
    bcp47: 'en-US',
    geminiPromptName: 'English',
  },
  ta: {
    code: 'ta',
    label: 'Tamil',
    nativeLabel: 'தமிழ் (Tamil)',
    bcp47: 'ta-IN',
    geminiPromptName: 'Tamil (with standard technical terms in English where natural)',
  },
};

export const LANGUAGE_LIST: LanguageConfig[] = Object.values(SUPPORTED_LANGUAGES);
