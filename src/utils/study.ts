import { Flashcard, ReviewRating } from "../types";

/**
 * Calculates spaced repetition details using the SM-2 algorithm.
 */
export function calculateSM2(
  rating: ReviewRating,
  prevInterval: number,
  prevRepetitions: number,
  prevEasiness: number
): { interval: number; repetitions: number; easiness: number; nextReview: string } {
  let score = 4; // Map "good" to 4
  if (rating === "again") score = 1;
  else if (rating === "hard") score = 3;
  else if (rating === "good") score = 4;
  else if (rating === "easy") score = 5;

  let easiness = Number(prevEasiness) || 2.5;
  let repetitions = Number(prevRepetitions) || 0;
  let interval = Number(prevInterval) || 0;

  // If correct/successful study event
  if (score >= 3) {
    if (repetitions === 0) {
      interval = 1;
    } else if (repetitions === 1) {
      interval = 6;
    } else {
      interval = Math.round(interval * easiness);
    }
    repetitions = repetitions + 1;
  } else {
    // If incorrect, prompt immediately after 1 day and reset repetitions
    repetitions = 0;
    interval = 1;
  }

  // Adjust the E-Factor (easiness)
  // formula: EF' = EF + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
  easiness = easiness + (0.1 - (5 - score) * (0.08 + (5 - score) * 0.02));
  if (easiness < 1.3) easiness = 1.3;
  if (easiness > 3.0) easiness = 3.0; // cap at 3.0 for safe spaced repetition spacing

  // Calculate next review date-time
  const nextDate = new Date();
  
  // For 'again', let's schedule in minutes (e.g. 10 mins) inside the app, 
  // but as a fallback, store as 1-day interval in DB.
  nextDate.setDate(nextDate.getDate() + interval);

  return {
    interval,
    repetitions,
    easiness: parseFloat(easiness.toFixed(2)),
    nextReview: nextDate.toISOString()
  };
}

/**
 * Filter double cards or get study status
 */
export function isCardDue(card: Flashcard, curDate: Date = new Date()): boolean {
  const nextReviewDate = new Date(card.nextReview);
  return nextReviewDate <= curDate;
}

/**
 * Save offline documents queue and cards queue to LocalStorage
 */
export const LocalCache = {
  getDocuments(): any[] {
    const data = localStorage.getItem("mnemocard_docs");
    return data ? JSON.parse(data) : [];
  },
  saveDocuments(docs: any[]) {
    localStorage.setItem("mnemocard_docs", JSON.stringify(docs));
  },
  getCards(): any[] {
    const data = localStorage.getItem("mnemocard_cards");
    return data ? JSON.parse(data) : [];
  },
  saveCards(cards: any[]) {
    localStorage.setItem("mnemocard_cards", JSON.stringify(cards));
  }
};
