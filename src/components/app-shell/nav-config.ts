import {
  ActivityIcon,
  BarChart3Icon,
  BookOpenIcon,
  Building2Icon,
  CalendarDaysIcon,
  ClipboardCheckIcon,
  ClipboardListIcon,
  LayoutDashboardIcon,
  RotateCcwIcon,
  TimerIcon,
  ScrollTextIcon,
  SettingsIcon,
  ShieldCheckIcon,
  TableIcon,
  UserIcon,
  UsersIcon,
  UsersRoundIcon,
  SendIcon,
  SwordsIcon,
  WalletIcon,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/lib/auth/roles";
import { m } from "@/i18n";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Keyingi bosqichda qoʻshiladi — menyuda faol emas. */
  soon?: boolean;
  /** Shu boʻlimga tegishli boshqa yoʻllar (masalan jadval uchun mashgʻulot sahifalari). */
  also?: string[];
};

const n = m.nav;

/** Menyu tuzilmasi. Funksiya — yorliqlar chaqirilgan paytdagi tilda olinadi. */
const nav = (): Record<Role, NavItem[]> => ({
  super_admin: [
    { href: "/platform", label: n.dashboard, icon: LayoutDashboardIcon },
    { href: "/platform/organizations", label: n.organizations, icon: Building2Icon },
    { href: "/platform/admins", label: n.admins, icon: ShieldCheckIcon },
    { href: "/platform/progress-reset", label: n.resetProgress, icon: RotateCcwIcon },
    { href: "/platform/reading-time", label: n.readTime, icon: TimerIcon },
    { href: "/platform/audit", label: n.auditLog, icon: ScrollTextIcon },
    { href: "/platform/settings", label: n.settings, icon: SettingsIcon },
  ],
  admin: [
    { href: "/admin", label: n.dashboard, icon: LayoutDashboardIcon },
    { href: "/admin/today", label: n.today, icon: ActivityIcon },
    { href: "/admin/users", label: n.users, icon: UsersIcon },
    { href: "/admin/groups", label: n.groups, icon: UsersRoundIcon },
    { href: "/admin/schedule", label: n.schedule, icon: CalendarDaysIcon, also: ["/admin/sessions"] },
    { href: "/admin/payments", label: n.payments, icon: WalletIcon },
    { href: "/admin/courses", label: n.courses, icon: BookOpenIcon, also: ["/admin/quizzes"] },
    { href: "/admin/submissions", label: n.submissions, icon: ClipboardCheckIcon },
    { href: "/admin/gradebook", label: n.gradebook, icon: TableIcon },
    { href: "/admin/assessments", label: n.assessments, icon: ClipboardListIcon },
    { href: "/admin/arena", label: n.arena, icon: SwordsIcon },
    { href: "/admin/reports", label: n.reports, icon: BarChart3Icon },
    { href: "/admin/telegram", label: n.telegram, icon: SendIcon },
    { href: "/admin/audit", label: n.auditLog, icon: ScrollTextIcon },
  ],
  teacher: [
    { href: "/teacher", label: n.dashboard, icon: LayoutDashboardIcon },
    { href: "/teacher/today", label: n.today, icon: ActivityIcon },
    { href: "/teacher/groups", label: n.myGroups, icon: UsersRoundIcon },
    { href: "/teacher/schedule", label: n.schedule, icon: CalendarDaysIcon, also: ["/teacher/sessions"] },
    { href: "/teacher/courses", label: n.courses, icon: BookOpenIcon, also: ["/teacher/quizzes"] },
    { href: "/teacher/submissions", label: n.submissions, icon: ClipboardCheckIcon },
    { href: "/teacher/gradebook", label: n.gradebook, icon: TableIcon },
    { href: "/teacher/assessments", label: n.assessments, icon: ClipboardListIcon },
    { href: "/teacher/arena", label: n.arena, icon: SwordsIcon },
    { href: "/teacher/reports", label: n.reports, icon: BarChart3Icon },
  ],
  student: [
    { href: "/student", label: n.dashboard, icon: LayoutDashboardIcon },
    { href: "/student/schedule", label: n.schedule, icon: CalendarDaysIcon },
    { href: "/student/courses", label: n.myCourses, icon: BookOpenIcon },
    { href: "/student/assessments", label: n.assessments, icon: ClipboardListIcon },
    { href: "/student/arena", label: n.arena, icon: SwordsIcon },
    { href: "/student/assignments", label: n.myAssignments, icon: ClipboardCheckIcon, also: ["/student/quizzes"] },
    { href: "/student/grades", label: n.myGrades, icon: BarChart3Icon },
    { href: "/student/payments", label: n.myPayments, icon: WalletIcon },
  ],
});

export function navForRole(role: Role): NavItem[] {
  return [...nav()[role], { href: "/profile", label: n.profile, icon: UserIcon }];
}
