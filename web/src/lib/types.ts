export type CategoryId =
  | "ai-ml"
  | "software-dev"
  | "data-science"
  | "design-ux"
  | "devops-cloud"
  | "computer-science";

export type DifficultyLevel = "Beginner" | "Intermediate" | "Advanced";

export type CourseFormat =
  | "Full Course"
  | "Specialization Track"
  | "Deep Dive Lecture";

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  timestampRef?: string;
}

export interface ChapterTimestamp {
  label: string;
  timeLabel: string;
  seconds: number;
  takeaway: string;
}

export interface Lesson {
  id: string;
  title: string;
  durationMinutes: number;
  youtubeId: string;
  startSeconds?: number;
  endSeconds?: number;
  summary: string;
  chapters: ChapterTimestamp[];
  quiz: QuizQuestion[];
}

export interface Module {
  id: string;
  title: string;
  summary: string;
  lessons: Lesson[];
}

export interface Course {
  slug: string;
  title: string;
  subtitle: string;
  category: CategoryId;
  categoryLabel: string;
  instructor: string;
  creatorHandle: string;
  creatorAvatarUrl?: string;
  partnerBadge: string;
  level: DifficultyLevel;
  format: CourseFormat;
  durationHours: number;
  rating: number;
  reviewCount: number;
  learnersCount: string;
  thumbnailUrl: string;
  primaryYoutubeId: string;
  skills: string[];
  outcomes: string[];
  prerequisites: string[];
  salaryTrackRole?: string;
  modules: Module[];
  isCustomImported?: boolean;
  verifiedYoutubeUrl?: string;
}

export interface CareerTrack {
  id: string;
  title: string;
  roleCategory: string;
  summary: string;
  medianSalaryUsd: number;
  openJobsCount: string;
  hoursRequired: number;
  skills: string[];
  courseSlugs: string[];
}

export interface CourseProgress {
  completedLessonIds: string[];
  quizScores: Record<string, number>;
  notesByLesson: Record<string, string>;
  lastLessonId?: string;
  updatedAt: string;
}

export interface IssuedCertificate {
  certId: string;
  sha256Hash: string;
  courseSlug: string;
  courseTitle: string;
  instructor: string;
  learnerName: string;
  issuedAt: string;
  averageScore: number;
  totalHours: number;
  skills: string[];
  verifyPath: string;
}

export interface TutorMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: string[];
  timestamp: string;
}
