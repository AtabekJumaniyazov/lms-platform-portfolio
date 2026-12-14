import { m, type Messages } from "@/i18n";
import { extractLmsCode } from "@/lib/auth/errors";
import { scheduleConflictMessage } from "@/lib/schedule/format";

export type DbErrorLike = { code?: string; message?: string; details?: string | null } | null | undefined;

const mu = m.mutations;

/** Xaritalarda matn emas, kalit saqlanadi — matn chaqirilgan paytdagi tilda olinadi. */
type MutationKey = keyof Messages["mutations"];

/** Bazadagi "LMS:<kalit>" xatolari. */
const LMS_MESSAGES: Record<string, MutationKey> = {
  forbidden: "forbidden",
  cannot_manage_self: "cannotManageSelf",
  not_found: "notFound",
  organization_inactive: "organizationInactive",
  organization_required: "organizationInactive",
  cross_org_link: "crossOrg",
  invalid_member_role: "invalidMemberRole",
  invalid_input: "invalidValue",
  exam_has_work: "examHasWork",
  not_a_teacher: "notATeacher",
  cross_course_move: "crossCourse",
  invalid_file_path: "invalidPath",
  reorder_mismatch: "reorderMismatch",
  video_lesson_auto: "videoLessonAuto",
  extension_not_allowed: "extensionNotAllowed",
  file_size_limit_exceeded: "fileTooLarge",
  // Topshirish va baholash (submit_assignment / grade_submission)
  text_not_allowed: "textNotAllowed",
  text_too_long: "textTooLong",
  files_not_allowed: "filesNotAllowed",
  too_many_files: "tooManyFiles",
  already_graded: "alreadyGraded",
  deadline_passed: "deadlinePassed",
  file_already_used: "fileAlreadyUsed",
  file_not_uploaded: "fileNotUploaded",
  file_type_not_allowed: "extensionNotAllowed",
  file_too_large: "fileTooLarge",
  empty_submission: "emptySubmission",
  not_latest_attempt: "notLatestAttempt",
  score_required: "scoreRequired",
  score_out_of_range: "scoreOutOfRange",
  feedback_too_long: "feedbackTooLong",
  // Jadval va davomat
  schedule_conflict: "scheduleConflict",
  session_has_attendance: "sessionHasAttendance",
  session_cancelled: "sessionCancelled",
  session_in_future: "sessionInFuture",
  attendance_locked: "attendanceLocked",
  not_a_group_student: "notAGroupStudent",
  room_in_use: "roomInUse",
  // Toʻlovlar
  payment_voided: "paymentVoided",
  // Testlar
  quiz_use_attempts: "quizUseAttempts",
  quiz_kind_locked: "quizKindLocked",
  quiz_locked: "quizLocked",
  quiz_not_open: "quizNotOpen",
  quiz_closed: "quizClosed",
  quiz_no_attempts: "quizNoAttempts",
  quiz_finished: "quizFinished",
  quiz_not_gradable: "quizNotGradable",
  quiz_attempt_voided: "quizAttemptVoided",
  quiz_pool_points: "quizPoolPoints",
  quiz_language: "quizLanguage",
  quiz_lesson_first: "quizLessonFirst",
  quiz_attempt_locked: "quizAttemptLocked",
  lesson_min_time: "lessonMinTime",
  // Arena
  arena_gate: "arenaGate",
  arena_other_session: "arenaOtherSession",
  arena_set_done: "arenaSetDone",
  arena_no_session: "arenaNoSession",
  arena_locked: "arenaLocked",
  arena_problem_locked: "arenaProblemLocked",
  arena_busy: "arenaBusy",
  arena_rate: "arenaRate",
  arena_no_coins: "arenaNoCoins",
  arena_owned: "arenaOwned",
  arena_freeze_max: "arenaFreezeMax",
  arena_exit_locked: "arenaExitLocked",
  arena_code_rate: "arenaCodeRate",
  arena_session_ended: "arenaSessionEnded",
};

/** Tashqi kalit (FK) cheklovlari: qaysi bogʻliq maʼlumot oʻchirishga xalal bermoqda. */
const FOREIGN_KEY_MESSAGES: Record<string, MutationKey> = {
  profiles_organization_id_fkey: "orgHasUsers",
  submissions_assignment_id_fkey: "hasSubmissions",
  quiz_attempts_assignment_id_fkey: "hasSubmissions",
  schedule_slots_room_id_fkey: "roomInUse",
  payments_group_id_fkey: "hasPayments",
  payments_student_id_fkey: "hasPayments",
};

/** Takrorlanmas (unique) cheklovlar nomi -> xabar. */
const UNIQUE_MESSAGES: Record<string, MutationKey> = {
  profiles_username_key: "usernameTaken",
  groups_org_name_key: "groupNameTaken",
  organizations_code_key: "orgCodeTaken",
  group_members_pkey: "alreadyMember",
  rooms_org_name_key: "roomNameTaken",
};

/** Bazaning qaysi cheklovi buzilganini aniqlaydi (masalan "profiles_username_key"). */
export function violatedConstraint(error: DbErrorLike): string | null {
  const text = `${error?.message ?? ""} ${error?.details ?? ""}`;
  const match = text.match(/constraint "([a-z0-9_]+)"/i);
  return match ? match[1] : null;
}

/**
 * Supabase/PostgREST xatosini foydalanuvchiga tushunarli matnga aylantiradi.
 * Texnik tafsilotlar (SQL, jadval nomlari) hech qachon koʻrsatilmaydi.
 */
export function dbErrorMessage(error: DbErrorLike, fallback: string = mu.unknown): string {
  if (!error) return fallback;
  const lms = extractLmsCode(error.message);
  // Toʻqnashuvda baza qaysi guruh/xona bilan ekanini DETAIL'da yuboradi
  if (lms === "schedule_conflict") return scheduleConflictMessage(error.details) ?? mu.scheduleConflict;
  if (lms && lms in LMS_MESSAGES) return mu[LMS_MESSAGES[lms]];

  switch (error.code) {
    case "23505": {
      const constraint = violatedConstraint(error);
      return constraint && constraint in UNIQUE_MESSAGES ? mu[UNIQUE_MESSAGES[constraint]] : mu.invalidValue;
    }
    case "23503": {
      const constraint = violatedConstraint(error);
      return constraint && constraint in FOREIGN_KEY_MESSAGES ? mu[FOREIGN_KEY_MESSAGES[constraint]] : mu.inUse;
    }
    case "23514":
    case "23502":
    case "22P02":
    case "22001":
      return mu.invalidValue;
    case "42501":
      return mu.forbidden;
    case "PGRST116":
      return mu.notFound;
  }
  return fallback;
}

type AuthAdminErrorLike = { code?: string; status?: number; message?: string } | null | undefined;

/** Auth Admin API xatosi: login band boʻlsa — alohida belgilanadi. */
export function isEmailTakenError(error: AuthAdminErrorLike): boolean {
  if (!error) return false;
  return (
    error.code === "email_exists" ||
    error.code === "user_already_exists" ||
    /already (been )?registered|already exists/i.test(error.message ?? "")
  );
}
