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

export type QuizQuestionType = "single" | "multi" | "scenario";

export type QuizBloomLevel = "remember" | "apply" | "analyze";

export interface QuizQuestion {
  id: string;
  type?: QuizQuestionType;
  prompt: string;
  options: string[];
  correctIndex: number;
  correctIndices?: number[];
  selectCount?: number;
  codeSnippet?: string;
  scenarioLabel?: string;
  conceptTag?: string;
  bloomLevel?: QuizBloomLevel;
  hint?: string;
  groundingQuote?: string;
  explanation: string;
  timestampRef?: string;
  lessonId?: string;
  lessonTitle?: string;
}

export interface SanitizedQuizQuestion {
  id: string;
  type: QuizQuestionType;
  prompt: string;
  options: string[];
  selectCount: number;
  codeSnippet?: string;
  scenarioLabel?: string;
  conceptTag: string;
  bloomLevel: QuizBloomLevel;
  timestampRef?: string;
  lessonId?: string;
  lessonTitle?: string;
}

export interface QuizBankRecord {
  bankId: string;
  courseSlug: string;
  moduleId: string;
  moduleTitle: string;
  version: number;
  groundingSource: "transcript-ai" | "chapters-ai" | "curated-bank" | "chapters-fallback";
  modelUsed?: string;
  passThreshold: number;
  questions: QuizQuestion[];
  generatedAt: string;
  updatedAt: string;
}

export interface QuizAttemptSummary {
  attemptId: string;
  attemptNumber: number;
  scorePercent: number;
  correctCount: number;
  totalCount: number;
  passed: boolean;
  submittedAt: string;
  timeSpentSeconds?: number;
  missedConcepts: string[];
}

export interface QuizMasteryBreakdown {
  concept: string;
  correct: number;
  total: number;
  percent: number;
}

export interface QuizStartResponse {
  ok: true;
  mode: "verified" | "practice";
  attemptId: string;
  attemptNumber: number;
  courseSlug: string;
  moduleId: string;
  moduleTitle: string;
  passThreshold: number;
  estimatedMinutes: number;
  groundingSource: QuizBankRecord["groundingSource"];
  questionTypes: QuizQuestionType[];
  questions: SanitizedQuizQuestion[];
  attemptHistory: QuizAttemptSummary[];
  bestScore: number | null;
  poolSize: number;
  expiresAt: string;
  cooldownSeconds?: number;
}

export interface QuizQuestionOutcome {
  questionId: string;
  prompt: string;
  type: QuizQuestionType;
  conceptTag: string;
  bloomLevel: QuizBloomLevel;
  selectedIndices: number[];
  selectedTexts: string[];
  isCorrect: boolean;
  hint?: string;
  explanation?: string;
  correctOptions?: string[];
  timestampRef?: string;
  lessonId?: string;
  lessonTitle?: string;
}

export interface QuizSubmitResponse {
  ok: true;
  mode: "verified" | "practice";
  attemptId: string;
  attemptNumber: number;
  correctCount: number;
  totalCount: number;
  scorePercent: number;
  passed: boolean;
  passThreshold: number;
  previousBest: number | null;
  masteryBreakdown: QuizMasteryBreakdown[];
  weakestConcepts: { concept: string; timestampRef?: string; lessonId?: string }[];
  outcomes: QuizQuestionOutcome[];
  attemptHistory: QuizAttemptSummary[];
  progress?: CourseProgress;
  streakState?: StreakState;
  standings?: {
    myRank: number | null;
    totalLearners: number;
    percentile: number | null;
    xpToNextRank: number | null;
  };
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
  moduleAttemptCounts?: Record<string, number>;
  lastModuleScoreById?: Record<string, number>;
  recentIdempotencyKeys?: string[];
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
  institutionId?: string;
  institutionName?: string;
  universityId?: string;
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
  emailVerified?: boolean;
  needsNameConfirmation?: boolean;
  certNameConfirmed?: boolean;
  userGender?: "male" | "female";
  genderConfirmed?: boolean;
  companionChoice?: CompanionChoice;
}

export type InstitutionType = "college" | "university" | "coaching";

export type InstitutionStatus =
  | "pending_verification"
  | "active"
  | "suspended"
  | "archived";

export type InstitutionVerificationBadge = "domain-verified" | "email-verified";

export interface InstitutionCourseSummary {
  slug: string;
  title: string;
  instructor: string;
  categoryLabel: string;
  durationHours: number;
  thumbnailUrl: string;
  primaryYoutubeId: string;
  creatorAvatarUrl?: string;
  creatorHandle: string;
  creatorProfiles?: CreatorBadge[];
  totalLessons: number;
}

export interface InstitutionRecord {
  institutionId: string;
  type: InstitutionType;
  name: string;
  officialEmail: string;
  officialDomain: string;
  verificationBadge: InstitutionVerificationBadge;
  coordinatorUid: string;
  coordinatorName: string;
  coordinatorRole: string;
  city: string;
  state: string;
  country: string;
  websiteUrl?: string;
  estimatedStudents?: number;
  status: InstitutionStatus;
  courseSlugs: string[];
  joinCode: string;
  parentUniversityId?: string;
  parentUniversityName?: string;
  requireDomainMatchForStudents: boolean;
  shareStudentContactsWithUniversity: boolean;
  seatLimit: number;
  targetScore: number;
  createdAt: string;
  updatedAt: string;
  verifiedAt?: string;
}

export interface InstitutionCourseProgressItem {
  completedLessons: number;
  totalLessons: number;
  percentComplete: number;
  passedQuizzes: number;
  averageQuizScore: number;
  completed: boolean;
  certId?: string;
  updatedAt: string;
}

export interface InstitutionMemberRecord {
  memberDocId: string;
  uid: string;
  role: "admin" | "student";
  name: string;
  email: string;
  photoUrl?: string;
  emailVerified: boolean;
  enrolledCourseSlugs: string[];
  courseProgress: Record<string, InstitutionCourseProgressItem>;
  completedCoursesCount: number;
  completedLessonsTotal: number;
  totalLessonsAssigned: number;
  percentComplete: number;
  averageQuizScore: number;
  certificatesCount: number;
  removed: boolean;
  joinedAt: string;
  lastActiveAt: string;
}

export interface InstitutionStatsSummary {
  totalEnrolled: number;
  activeLast7d: number;
  totalLessonsCompleted: number;
  courseCompletions: number;
  certificatesIssued: number;
  avgPercentComplete: number;
  avgQuizScore: number;
  perCourse: Record<
    string,
    {
      enrolled: number;
      lessonsCompleted: number;
      completions: number;
      certificates: number;
    }
  >;
  updatedAt: string;
}

export interface UniversityCollegeMirror {
  collegeId: string;
  name: string;
  city: string;
  state: string;
  officialDomain: string;
  verificationBadge: InstitutionVerificationBadge;
  joinCode: string;
  courseSlugs: string[];
  totalEnrolled: number;
  totalLessonsCompleted: number;
  courseCompletions: number;
  certificatesIssued: number;
  avgPercentComplete: number;
  avgQuizScore: number;
  shareStudentContactsWithUniversity: boolean;
  status: InstitutionStatus;
  linkedAt: string;
  updatedAt: string;
}

export interface UniversityLinkRequest {
  requestId: string;
  universityId: string;
  universityName: string;
  collegeId?: string;
  targetEmailHash: string;
  targetEmail: string;
  affiliationCodeHash: string;
  status: "pending" | "accepted" | "rejected" | "expired";
  createdAt: string;
  expiresAt: string;
  respondedAt?: string;
}

export interface UserEnrollmentRecord {
  institutionId: string;
  type: InstitutionType;
  name: string;
  role: "admin" | "student";
  parentUniversityId?: string;
  parentUniversityName?: string;
  verificationBadge: InstitutionVerificationBadge;
  removed: boolean;
  joinedAt: string;
  updatedAt: string;
}

export interface ActiveAffiliationCourseProgress {
  slug: string;
  title: string;
  completedLessons: number;
  totalLessons: number;
  percentComplete: number;
  completed: boolean;
  certId?: string;
}

export interface ActiveAffiliationSummary {
  id: string;
  kind: "institution" | "team";
  type: InstitutionType | "team";
  name: string;
  role: "admin" | "owner" | "student" | "member";
  verificationBadge?: InstitutionVerificationBadge;
  parentUniversityId?: string;
  parentUniversityName?: string;
  dashboardHref: string;
  courses: ActiveAffiliationCourseProgress[];
}

export type CompanionPreference = "girl" | "boy" | "hidden";

export type CompanionChoice = "momo" | "mili" | "off";

export type LearnerGender = "male" | "female" | "neutral";

export interface CompanionPrefs {
  companionChoice: CompanionChoice;
  userGender: LearnerGender;
  cadence?: "milestones" | "charming" | "calm" | "active";
  soundEnabled?: boolean;
  updatedAt?: string;
}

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
