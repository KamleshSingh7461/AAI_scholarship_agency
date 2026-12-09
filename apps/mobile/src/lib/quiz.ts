import AsyncStorage from '@react-native-async-storage/async-storage';
import { sportEligible } from '@aci/contracts';
import type { CatalogProgram } from './types';

/** The start quiz's answers (same three questions as the website's /start): who, sport, age. */
export interface QuizAnswers {
  who: 'self' | 'son' | 'daughter';
  gender: 'MALE' | 'FEMALE';
  sport: string;
  age: number;
  matches: number;
}

const KEY = 'aci.quiz.v1';
let current: QuizAnswers | null = null;

// Loaded once at start-up so the profile forms can read it synchronously for their first values.
void AsyncStorage.getItem(KEY)
  .then((v) => {
    if (v && !current) current = JSON.parse(v) as QuizAnswers;
  })
  .catch(() => undefined);

export function getQuiz(): QuizAnswers | null {
  return current;
}

export async function saveQuiz(a: QuizAnswers): Promise<void> {
  current = a;
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(a));
  } catch {
    // only used to pre-fill the profile; fine to lose
  }
}

/** Open scholarships the answers fit: sport (none listed = any sport), age range and gender. */
export function matchPrograms(programs: CatalogProgram[], sport: string, age: number, gender: 'MALE' | 'FEMALE'): CatalogProgram[] {
  return programs.filter(
    (p) =>
      p.isOpen &&
      (p.eligibleSports.length === 0 || sportEligible(sport, p.eligibleSports)) &&
      (p.minAge == null || age >= p.minAge) &&
      (p.maxAge == null || age <= p.maxAge) &&
      (!p.genderEligibility || p.genderEligibility === 'ANY' || p.genderEligibility === gender),
  );
}
