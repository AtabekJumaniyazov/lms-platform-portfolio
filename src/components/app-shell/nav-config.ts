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
import type { NavPath } from "@/lib/nav";
import { m } from "@/i18n";

export type NavItem = NavPath & {
  label: string;
  icon: LucideIcon;
};

/** Menyu guruhi. label = null — sarlavhasiz (eng koʻp ochiladigan boʻlimlar tepada turadi). */
export type NavGroup = { key: string; label: string | null; items: NavItem[] };

const n = m.nav;
const g = m.nav.groupLabels;

const profile = (): NavItem => ({ href: "/profile", label: n.profile, icon: UserIcon });

/** Menyu tuzilmasi. Funksiya — yorliqlar chaqirilgan paytdagi tilda olinadi. */
const groups: Record<Role, () => NavGroup[]> = {
  super_admin: () => [
    {
      key: "main",
      label: null,
      items: [
        { href: "/platform", label: n.dashboard, icon: LayoutDashboardIcon },
        { href: "/platform/organizations", label: n.organizations, icon: Building2Icon },
        { href: "/platform/admins", label: n.admins, icon: ShieldCheckIcon },
      ],
    },
    {
      key: "system",
      label: g.system,
      items: [
        { href: "/platform/progress-reset", label: n.resetProgress, icon: RotateCcwIcon },
        { href: "/platform/reading-time", label: n.readTime, icon: TimerIcon },
        { href: "/platform/audit", label: n.auditLog, icon: ScrollTextIcon },
        { href: "/platform/settings", label: n.settings, icon: SettingsIcon },
        profile(),
      ],
    },
  ],
  admin: () => [
    {
      key: "main",
      label: null,
      items: [
        { href: "/admin", label: n.dashboard, icon: LayoutDashboardIcon },
        { href: "/admin/today", label: n.today, icon: ActivityIcon },
        { href: "/admin/schedule", label: n.schedule, icon: CalendarDaysIcon, also: ["/admin/sessions"] },
      ],
    },
    {
      key: "people",
      label: g.people,
      items: [
        { href: "/admin/users", label: n.users, icon: UsersIcon },
        { href: "/admin/groups", label: n.groups, icon: UsersRoundIcon },
        { href: "/admin/payments", label: n.payments, icon: WalletIcon },
      ],
    },
    {
      key: "teaching",
      label: g.teaching,
      items: [
        { href: "/admin/courses", label: n.courses, icon: BookOpenIcon, also: ["/admin/quizzes"] },
        { href: "/admin/arena", label: n.arena, icon: SwordsIcon },
      ],
    },
    {
      key: "grading",
      label: g.grading,
      items: [
        { href: "/admin/submissions", label: n.submissions, icon: ClipboardCheckIcon },
        { href: "/admin/assessments", label: n.assessments, icon: ClipboardListIcon },
        { href: "/admin/gradebook", label: n.gradebook, icon: TableIcon },
        { href: "/admin/reports", label: n.reports, icon: BarChart3Icon },
      ],
    },
    {
      key: "system",
      label: g.system,
      items: [
        { href: "/admin/telegram", label: n.telegram, icon: SendIcon },
        { href: "/admin/audit", label: n.auditLog, icon: ScrollTextIcon },
        profile(),
      ],
    },
  ],
  teacher: () => [
    {
      key: "main",
      label: null,
      items: [
        { href: "/teacher", label: n.dashboard, icon: LayoutDashboardIcon },
        { href: "/teacher/today", label: n.today, icon: ActivityIcon },
        { href: "/teacher/schedule", label: n.schedule, icon: CalendarDaysIcon, also: ["/teacher/sessions"] },
      ],
    },
    {
      key: "teaching",
      label: g.teaching,
      items: [
        { href: "/teacher/groups", label: n.myGroups, icon: UsersRoundIcon },
        { href: "/teacher/courses", label: n.courses, icon: BookOpenIcon, also: ["/teacher/quizzes"] },
        { href: "/teacher/arena", label: n.arena, icon: SwordsIcon },
      ],
    },
    {
      key: "grading",
      label: g.grading,
      items: [
        { href: "/teacher/submissions", label: n.submissions, icon: ClipboardCheckIcon },
        { href: "/teacher/assessments", label: n.assessments, icon: ClipboardListIcon },
        { href: "/teacher/gradebook", label: n.gradebook, icon: TableIcon },
        { href: "/teacher/reports", label: n.reports, icon: BarChart3Icon },
        profile(),
      ],
    },
  ],
  student: () => [
    {
      key: "main",
      label: null,
      items: [
        { href: "/student", label: n.dashboard, icon: LayoutDashboardIcon },
        { href: "/student/schedule", label: n.schedule, icon: CalendarDaysIcon },
      ],
    },
    {
      key: "learning",
      label: g.learning,
      items: [
        { href: "/student/courses", label: n.myCourses, icon: BookOpenIcon },
        { href: "/student/assignments", label: n.myAssignments, icon: ClipboardCheckIcon, also: ["/student/quizzes"] },
        { href: "/student/assessments", label: n.assessments, icon: ClipboardListIcon },
        { href: "/student/arena", label: n.arena, icon: SwordsIcon },
      ],
    },
    {
      key: "personal",
      label: g.personal,
      items: [
        { href: "/student/grades", label: n.myGrades, icon: BarChart3Icon },
        { href: "/student/payments", label: n.myPayments, icon: WalletIcon },
        profile(),
      ],
    },
  ],
};

export function navGroups(role: Role): NavGroup[] {
  return groups[role]();
}

export function navForRole(role: Role): NavItem[] {
  return navGroups(role).flatMap((group) => group.items);
}

/** Telefondagi pastki menyu: rol uchun eng koʻp ishlatiladigan toʻrt boʻlim (qisqa nom bilan). */
const dock: Record<Role, () => { href: string; label: string }[]> = {
  super_admin: () => [
    { href: "/platform", label: n.short.home },
    { href: "/platform/organizations", label: n.short.organizations },
    { href: "/platform/admins", label: n.short.admins },
    { href: "/platform/settings", label: n.short.settings },
  ],
  admin: () => [
    { href: "/admin", label: n.short.home },
    { href: "/admin/today", label: n.short.today },
    { href: "/admin/schedule", label: n.short.schedule },
    { href: "/admin/users", label: n.short.users },
  ],
  teacher: () => [
    { href: "/teacher", label: n.short.home },
    { href: "/teacher/today", label: n.short.today },
    { href: "/teacher/courses", label: n.short.courses },
    { href: "/teacher/submissions", label: n.short.submissions },
  ],
  student: () => [
    { href: "/student", label: n.short.home },
    { href: "/student/courses", label: n.short.courses },
    { href: "/student/assignments", label: n.short.assignments },
    { href: "/student/arena", label: n.short.arena },
  ],
};

export function dockForRole(role: Role): NavItem[] {
  const all = navForRole(role);
  return dock[role]().flatMap(({ href, label }) => {
    const item = all.find((x) => x.href === href);
    return item ? [{ ...item, label }] : [];
  });
}
