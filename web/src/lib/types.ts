export type CategoryId =
  | "ai-ml"
  | "software-dev"
  | "data-science"
  | "design-ux"
  | "devops-cloud"
  | "computer-science"
  | "business-marketing";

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

export interface TranscriptSegment {
  startSeconds: number;
  durationSeconds: number;
  timeLabel: string;
  text: string;
}

export interface Lesson {
  id: string;
  title: string;
  durationMinutes: number;
  youtubeId: string;
  startSeconds?: number;
  endSeconds?: number;
  authorName?: string;
  authorUrl?: string;
  authorAvatarUrl?: string;
  sourceVideoUrl?: string;
  summary: string;
  chapters: ChapterTimestamp[];
  quiz: QuizQuestion[];
  transcriptSegments?: TranscriptSegment[];
  defensePrompt?: string;
}

export interface Module {
  id: string;
  title: string;
  summary: string;
  lessons: Lesson[];
}

export interface CreatorBadge {
  name: string;
  avatarUrl?: string;
  channelUrl?: string;
}

export interface CourseEduGateSummary {
  verdict: "approved" | "blocked";
  score: number;
  certificateFitScore?: number;
  matchedKeywords?: string[];
  contentType:
    | "course"
    | "tutorial"
    | "lecture"
    | "music"
    | "movie"
    | "podcast"
    | "interview"
    | "talk"
    | "motivation"
    | "review"
    | "documentary"
    | "entertainment"
    | "gaming"
    | "vlog"
    | "comedy"
    | "sports"
    | "news"
    | "short"
    | "unknown";
  source: "youtube-api+rules" | "watch-meta+rules" | "llm-verified" | "metadata-rules";
  reason: string;
  checkedAt: string;
}

export interface CourseAutoDetectedMeta {
  topicConfidence: number;
  languageSource: string;
  levelSource: string;
  durationSource:
    | "youtube-api"
    | "playlist-json"
    | "player-json"
    | "watch-html"
    | "cache"
    | "estimated";
  skippedNonEduCount?: number;
}

export interface Course {
  slug: string;
  title: string;
  certificateTitle?: string;
  subtitle: string;
  category: CategoryId;
  categoryLabel: string;
  instructor: string;
  creatorNames?: string[];
  creatorProfiles?: CreatorBadge[];
  creatorHandle: string;
  creatorAvatarUrl?: string;
  partnerBadge: string;
  level: DifficultyLevel;
  format: CourseFormat;
  durationHours: number;
  totalMinutes?: number;
  language?: string;
  languageCode?: string;
  sourceKey?: string;
  sourceType?: "playlist" | "long-video" | "single-video" | "multi-creator";
  includedVideoIds?: string[];
  autoDetected?: CourseAutoDetectedMeta;
  thumbnailUrl: string;
  coverThumbnailUrl?: string;
  primaryYoutubeId: string;
  skills: string[];
  outcomes: string[];
  prerequisites: string[];
  salaryTrackRole?: string;
  modules: Module[];
  isCustomImported?: boolean;
  isMultiCreator?: boolean;
  creatorCount?: number;
  verifiedYoutubeUrl?: string;
  ownerUid?: string;
  ownerTokenHash?: string;
  status?: "active" | "deleted";
  deletedAt?: string;
  certEligible?: boolean;
  eduGate?: CourseEduGateSummary;
}

export interface CareerTrack {
  id: string;
  title: string;
  roleCategory: string;
  summary: string;
  hoursRequired: number;
  skills: string[];
  courseSlugs: string[];
}

export interface ConceptDefenseRecord {
  prompt: string;
  responseText: string;
  score: number;
  passed: boolean;
  feedback: string;
  matchedConcepts: string[];
  evaluatedAt: string;
}

export interface CourseProgress {
  completedLessonIds: string[];
  quizScores: Record<string, number>;
  defenseByLesson?: Record<string, ConceptDefenseRecord>;
  notesByLesson: Record<string, string>;
  lastLessonId?: string;
  updatedAt: string;
}

export interface IssuedCertificate {
  certId: string;
  shortCode?: string;
  sha256Hash: string;
  courseSlug: string;
  courseTitle: string;
  certificateTitle?: string;
  instructor: string;
  learnerName: string;
  issuedAt: string;
  averageScore: number;
  totalHours: number;
  skills: string[];
  verifyPath: string;
  assessmentMethod?: "checkpoints-plus-defense" | "checkpoints";
  ownerUid?: string;
}

export interface TutorMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: string[];
  followUps?: string[];
  timestamp: string;
}

export interface VeyskillUser {
  uid: string;
  email: string;
  displayName: string;
  photoUrl?: string;
  provider: "google-oauth" | "email";
  needsNameConfirmation?: boolean;
  certNameConfirmed?: boolean;
}

export type CompanionPreference = "girl" | "boy" | "hidden";

export interface StreakState {
  currentDays: number;
  longestDays: number;
  lastActiveDate: string | null;
  activeDays: string[];
  activityCountsByDay?: Record<string, number>;
  focusMinutesByDay?: Record<string, number>;
  freezesRemaining: number;
  updatedAt: string;
}

export interface StudentRankingEntry {
  uid: string;
  displayName: string;
  photoUrl?: string;
  anonymousRank?: boolean;
  totalXp: number;
  completedLessons: number;
  passedQuizzes: number;
  defensesPassed: number;
  certificatesCount: number;
  currentStreakDays: number;
  longestStreakDays: number;
  lastActiveDate: string | null;
  updatedAt: string;
}

export interface CourseReview {
  uid: string;
  displayName: string;
  photoUrl?: string;
  rating: number;
  comment: string;
  completedLessons: number;
  verifiedCompletion: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RealCourseTelemetry {
  activeLearners: number;
  enrolledCount: number;
  reviewCount: number;
  averageRating: number | null;
}

export interface TeamPathway {
  teamId: string;
  teamName: string;
  organizationDomain?: string;
  leadName: string;
  ownerUid?: string;
  inviteCode?: string;
  plan?: "starter" | "pro" | "enterprise";
  seatLimit?: number;
  dueDate?: string;
  showPeerScores?: boolean;
  status?: "active" | "archived";
  courseSlugs: string[];
  targetScore: number;
  createdAt: string;
  updatedAt: string;
}

export interface TeamMemberProgress {
  memberId: string;
  uid?: string;
  role?: "owner" | "member";
  name: string;
  email?: string;
  completedSlugs: string[];
  completedLessons?: number;
  totalLessons?: number;
  percentComplete?: number;
  averageScore: number | null;
  verifiedByServer?: boolean;
  removed?: boolean;
  lastActiveAt: string;
}

export interface TeamLeadRequest {
  ticketId: string;
  workEmail: string;
  organizationName?: string;
  seats: number;
  currency: "USD" | "INR";
  estimatedAnnualValue: number;
  creatorPoolEstimate: number;
  priorityTrack?: string;
  createdAt: string;
}

export interface CreatorPartnerRequest {
  ticketId: string;
  channelUrl: string;
  contactEmail: string;
  requestType: "opt-out" | "dmca" | "attribution-update" | "partner-join";
  details: string;
  status: "queued" | "verified";
  createdAt: string;
}
