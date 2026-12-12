import { list, num, obj, optNum, optStr, str, strings, type Raw } from "@/lib/data/json";
import type { Json } from "@/types/database";
import { isArenaLanguage, type ArenaLanguage } from "./languages";

// Arena maʼlumot turlari va RPC javoblarini oʻqish (server va brauzer uchun umumiy).

export type Gate = {
  lessonDone: boolean;
  quizPassed: boolean;
  quizBest: number | null;
  quizMax: number | null;
  problemsOpen: boolean;
};

export type ArenaProfile = {
  xp: number;
  coins: number;
  streak: number;
  bestStreak: number;
  freezes: number;
  lastActiveDate: string | null;
  avatar: string;
  frame: string;
  nameColor: string;
};

export type ArenaSetSummary = {
  id: string;
  title: string;
  description: string | null;
  courseId: string;
  courseTitle: string;
  lessonId: string | null;
  quizAssignmentId: string | null;
  quizPassPercent: number;
  sessionGoal: number;
  gate: Gate;
  total: number;
  solved: number;
};

export type ArenaOverview = {
  profile: ArenaProfile;
  badges: string[];
  solvedTotal: number;
  activeSession: { id: string; setId: string } | null;
  sets: ArenaSetSummary[];
};

export type Sample = { input: string; output: string };

export type ProblemDetail = {
  statement: string;
  inputSpec: string | null;
  outputSpec: string | null;
  note: string | null;
  samples: Sample[];
  timeLimitMs: number;
  memoryKb: number;
  checker: "exact" | "float" | "nocase";
  eps: number | null;
  author: string | null;
  source: string | null;
  constraint: string | null;
  hasHint: boolean;
  hint: string | null;
  failedAttempts: number;
  last: { language: ArenaLanguage; source: string; status: string } | null;
};

export type ProblemItem = {
  id: string;
  position: number;
  code: string;
  title: string;
  xp: number;
  coins: number;
  solved: boolean;
  attempts: number;
  open: boolean;
  detail: ProblemDetail | null;
};

export type ArenaSession = {
  id: string;
  setId: string;
  goal: number;
  solvedCount: number;
  violations: number;
  strikes: number;
  locked: boolean;
  startedAt: string;
};

export type ArenaSetView = {
  id: string;
  title: string;
  description: string | null;
  courseId: string;
  lessonId: string | null;
  quizAssignmentId: string | null;
  quizPassPercent: number;
  sessionGoal: number;
  lockAfterViolations: number;
  gate: Gate;
  session: ArenaSession | null;
  problems: ProblemItem[];
};

const bool = (v: Json | undefined) => v === true;

export function parseGate(value: Json | undefined): Gate {
  const g = obj(value);
  return {
    lessonDone: bool(g.lesson_done),
    quizPassed: bool(g.quiz_passed),
    quizBest: optNum(g.quiz_best),
    quizMax: optNum(g.quiz_max),
    problemsOpen: bool(g.problems_open),
  };
}

export function parseProfile(value: Json | undefined): ArenaProfile {
  const p = obj(value);
  return {
    xp: num(p.xp),
    coins: num(p.coins),
    streak: num(p.streak),
    bestStreak: num(p.best_streak),
    freezes: num(p.freezes),
    lastActiveDate: optStr(p.last_active_date),
    avatar: str(p.avatar) || "avatar-fox",
    frame: str(p.frame) || "frame-none",
    nameColor: str(p.name_color) || "color-default",
  };
}

export function parseSession(value: Json | undefined): ArenaSession | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const s = value as Raw;
  return {
    id: str(s.id),
    setId: str(s.set_id),
    goal: num(s.goal),
    solvedCount: num(s.solved_count),
    violations: num(s.violations),
    strikes: num(s.strikes),
    locked: bool(s.locked),
    startedAt: str(s.started_at),
  };
}

export function parseOverview(value: Json): ArenaOverview {
  const o = obj(value);
  const act = obj(o.active_session);
  return {
    profile: parseProfile(o.profile),
    badges: strings(o.badges),
    solvedTotal: num(o.solved_total),
    activeSession: act.id ? { id: str(act.id), setId: str(act.set_id) } : null,
    sets: list(o.sets).map((s) => ({
      id: str(s.id),
      title: str(s.title),
      description: optStr(s.description),
      courseId: str(s.course_id),
      courseTitle: str(s.course_title),
      lessonId: optStr(s.lesson_id),
      quizAssignmentId: optStr(s.quiz_assignment_id),
      quizPassPercent: num(s.quiz_pass_percent),
      sessionGoal: num(s.session_goal),
      gate: parseGate(s.gate),
      total: num(s.total),
      solved: num(s.solved),
    })),
  };
}

function parseDetail(value: Json | undefined): ProblemDetail | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const d = value as Raw;
  const last = obj(d.last);
  return {
    statement: str(d.statement),
    inputSpec: optStr(d.input_spec),
    outputSpec: optStr(d.output_spec),
    note: optStr(d.note),
    samples: list(d.samples).map((s) => ({ input: str(s.input), output: str(s.output) })),
    timeLimitMs: num(d.time_limit_ms) || 2000,
    memoryKb: num(d.memory_kb) || 262144,
    checker: d.checker === "float" || d.checker === "nocase" ? d.checker : "exact",
    eps: optNum(d.eps),
    author: optStr(d.author),
    source: optStr(d.source),
    constraint: optStr(d.constraint),
    hasHint: bool(d.has_hint),
    hint: optStr(d.hint),
    failedAttempts: num(d.failed_attempts),
    last: isArenaLanguage(last.language)
      ? { language: last.language, source: str(last.source), status: str(last.status) }
      : null,
  };
}

export function parseSetView(value: Json): ArenaSetView {
  const o = obj(value);
  return {
    id: str(o.id),
    title: str(o.title),
    description: optStr(o.description),
    courseId: str(o.course_id),
    lessonId: optStr(o.lesson_id),
    quizAssignmentId: optStr(o.quiz_assignment_id),
    quizPassPercent: num(o.quiz_pass_percent),
    sessionGoal: num(o.session_goal),
    lockAfterViolations: num(o.lock_after_violations) || 3,
    gate: parseGate(o.gate),
    session: parseSession(o.session),
    problems: list(o.problems).map((p) => ({
      id: str(p.id),
      position: num(p.position),
      code: str(p.code),
      title: str(p.title),
      xp: num(p.xp),
      coins: num(p.coins),
      solved: bool(p.solved),
      attempts: num(p.attempts),
      open: bool(p.open),
      detail: parseDetail(p.detail),
    })),
  };
}

export type LeaderRow = {
  studentId: string;
  name: string;
  me: boolean;
  xp: number;
  totalXp: number;
  streak: number;
  avatar: string;
  frame: string;
  nameColor: string;
  solved: number;
};

export function parseLeaderboard(value: Json): LeaderRow[] {
  return list(value).map((r) => ({
    studentId: str(r.student_id),
    name: str(r.name),
    me: bool(r.me),
    xp: num(r.xp),
    totalXp: num(r.total_xp),
    streak: num(r.streak),
    avatar: str(r.avatar) || "avatar-fox",
    frame: str(r.frame) || "frame-none",
    nameColor: str(r.name_color) || "color-default",
    solved: num(r.solved),
  }));
}

export type MatrixCell = { solved: boolean; attempts: number; solvedAt: string | null; language: string | null; hint: boolean };
export type MatrixStudent = {
  id: string;
  name: string;
  username: string;
  gate: Gate;
  xp: number;
  coins: number;
  streak: number;
  violations: number;
  session: {
    id: string;
    locked: boolean;
    violations: number;
    solvedCount: number;
    goal: number;
    startedAt: string;
    setId: string;
    lastSeenAt: string;
  } | null;
  cells: Record<string, MatrixCell>;
};
export type ArenaMatrix = {
  set: {
    id: string;
    title: string;
    courseId: string;
    isPublished: boolean;
    quizPassPercent: number;
    sessionGoal: number;
    lockAfterViolations: number;
    lessonId: string | null;
    quizAssignmentId: string | null;
  };
  groups: { id: string; name: string }[];
  problems: { id: string; code: string; title: string; position: number }[];
  students: MatrixStudent[];
};

export function parseMatrix(value: Json): ArenaMatrix {
  const o = obj(value);
  const s = obj(o.set);
  return {
    set: {
      id: str(s.id),
      title: str(s.title),
      courseId: str(s.course_id),
      isPublished: bool(s.is_published),
      quizPassPercent: num(s.quiz_pass_percent),
      sessionGoal: num(s.session_goal),
      lockAfterViolations: num(s.lock_after_violations),
      lessonId: optStr(s.lesson_id),
      quizAssignmentId: optStr(s.quiz_assignment_id),
    },
    groups: list(o.groups).map((g) => ({ id: str(g.id), name: str(g.name) })),
    problems: list(o.problems).map((p) => ({
      id: str(p.id),
      code: str(p.code),
      title: str(p.title),
      position: num(p.position),
    })),
    students: list(o.students).map((st) => {
      const sess = obj(st.session);
      const cells: Record<string, MatrixCell> = {};
      for (const [k, v] of Object.entries(obj(st.cells))) {
        const c = obj(v);
        cells[k] = {
          solved: bool(c.solved),
          attempts: num(c.attempts),
          solvedAt: optStr(c.solved_at),
          language: optStr(c.language),
          hint: bool(c.hint),
        };
      }
      return {
        id: str(st.id),
        name: str(st.name),
        username: str(st.username),
        gate: parseGate(st.gate),
        xp: num(st.xp),
        coins: num(st.coins),
        streak: num(st.streak),
        violations: num(st.violations),
        session: sess.id
          ? {
              id: str(sess.id),
              locked: bool(sess.locked),
              violations: num(sess.violations),
              solvedCount: num(sess.solved_count),
              goal: num(sess.goal),
              startedAt: str(sess.started_at),
              setId: str(sess.set_id),
              lastSeenAt: str(sess.last_seen_at),
            }
          : null,
        cells,
      };
    }),
  };
}

export type StaffSet = {
  id: string;
  title: string;
  courseId: string;
  courseTitle: string;
  isPublished: boolean;
  problems: number;
  solves: number;
  activeSessions: number;
  lockedSessions: number;
};

export function parseStaffSets(value: Json): StaffSet[] {
  return list(value).map((s) => ({
    id: str(s.id),
    title: str(s.title),
    courseId: str(s.course_id),
    courseTitle: str(s.course_title),
    isPublished: bool(s.is_published),
    problems: num(s.problems),
    solves: num(s.solves),
    activeSessions: num(s.active_sessions),
    lockedSessions: num(s.locked_sessions),
  }));
}

export type GroupCodeStatus = { groupId: string; name: string; hasCode: boolean; updatedAt: string | null; canEdit: boolean };

export function parseGroupCodes(value: Json): GroupCodeStatus[] {
  return list(value).map((g) => ({
    groupId: str(g.group_id),
    name: str(g.name),
    hasCode: bool(g.has_code),
    updatedAt: optStr(g.updated_at),
    canEdit: bool(g.can_edit),
  }));
}

/** Yuborish natijasi (submitCodeAction). */
export type SubmitResult = {
  status: string;
  passed: number;
  total: number;
  failedTest: number | null;
  timeMs: number | null;
  memoryKb: number | null;
  message: string | null;
  newSolve: boolean;
  firstTry: boolean;
  xp: number;
  coins: number;
  streak: number;
  streakBonus: number;
  freezeUsed: boolean;
  badges: string[];
  totalXp: number;
  totalCoins: number;
  sessionSolved: number;
  sessionGoal: number;
};

export function parseFinish(value: Json): Omit<SubmitResult, "passed" | "total" | "failedTest" | "timeMs" | "memoryKb" | "message"> {
  const o = obj(value);
  return {
    status: str(o.status),
    newSolve: bool(o.new_solve),
    firstTry: bool(o.first_try),
    xp: num(o.xp),
    coins: num(o.coins),
    streak: num(o.streak),
    streakBonus: num(o.streak_bonus),
    freezeUsed: bool(o.freeze_used),
    badges: strings(o.badges),
    totalXp: num(o.total_xp),
    totalCoins: num(o.total_coins),
    sessionSolved: num(o.session_solved),
    sessionGoal: num(o.session_goal),
  };
}
