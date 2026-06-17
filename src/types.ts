export interface StudyDocument {
  id: string;
  name: string;
  content: string;
  summary: string;
  userId: string;
  createdAt: string; // ISO String
}

export interface Flashcard {
  id: string;
  userId: string;
  documentId: string; // Can be empty if decoupled
  front: string;
  back: string;
  easiness: number; // SM-2 factor (initially 2.5)
  interval: number; // Interval in days (0 initially, then 1, 6, etc)
  repetitions: number; // Consecutive correct reviews
  nextReview: string; // ISO Timestamp string when due
  createdAt: string; // ISO Timestamp string
  updatedAt: string; // ISO Timestamp string
  synced?: boolean; // Offline flag
}

export type ReviewRating = "again" | "hard" | "good" | "easy";

export interface DashboardStats {
  totalDocs: number;
  totalCards: number;
  dueCardsCount: number;
  masteryPercentage: number; // Cards with interval > 15
}
