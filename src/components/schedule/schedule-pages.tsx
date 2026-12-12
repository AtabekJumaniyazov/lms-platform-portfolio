import Link from "next/link";
import { notFound } from "next/navigation";
import {
  CalendarCheckIcon,
  CalendarDaysIcon,
  CalendarXIcon,
  DoorOpenIcon,
  PercentIcon,
  UserCheckIcon,
} from "lucide-react";
import { BackLink, Notice } from "@/components/courses/lesson-reader";
import { ListToolbar } from "@/components/list-toolbar";
import { EmptyState, PageHeader, StatCard, StatGrid, formatDateTime } from "@/components/page";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { SessionUser } from "@/lib/auth/session";
import { buildQuery, uuidParam, type SearchParams } from "@/lib/data/filters";
import { getGroupOptions } from "@/lib/data/groups";
import {
  getRoomOptions,
  getRooms,
  getSessionDetail,
  getSessions,
  getStudentAttendance,
  getTeacherOptions,
} from "@/lib/data/schedule";
import { requestTime } from "@/lib/request";
import { attendanceEditState, attendanceRate, countMarks } from "@/lib/schedule/attendance";
import {
  isoWeekday,
  monthOf,
  monthParamOr,
  monthRange,
  tashkentToday,
  weekDates,
  weekParam,
  weekStart,
} from "@/lib/schedule/dates";
import { formatDay, formatDayMonth, timeRange, weekdayName, weekdayShortName } from "@/lib/schedule/format";
import { cn, format } from "@/lib/utils";
import { m } from "@/i18n";
import { AttendanceForm } from "./attendance-form";
import { CreateRoomButton, RoomRowActions } from "./room-dialogs";
import { AttendanceBadge, SessionBadges } from "./schedule-badges";
import { AddSessionButton, DayOffButton, SessionAdminActions } from "./session-dialogs";
import { MonthNav, WeekNav, WeekView } from "./week";

// Jadval sahifalari: admin va oʻqituvchi uchun umumiy (kim nimani koʻrishini RLS hal qiladi),
// oʻquvchi uchun alohida.

type ScheduleTab = "week" | "rooms";

/** Admin: "Hafta" va "Xonalar" yorliqlari. */
function ScheduleTabs({ active }: { active: ScheduleTab }) {
  const s = m.schedule;
  const hrefs: Record<ScheduleTab, string> = { week: "/admin/schedule", rooms: "/admin/schedule/rooms" };
  return (
    <nav aria-label={s.tabsLabel} className="flex gap-1 overflow-x-auto border-b">
      {(["week", "rooms"] as const).map((tab) => (
        <Link
          key={tab}
          href={hrefs[tab]}
          aria-current={tab === active ? "page" : undefined}
          className={cn(
            "-mb-px shrink-0 border-b-2 px-3 py-2 text-sm font-medium transition-colors",
            tab === active ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          {s.tabs[tab]}
        </Link>
      ))}
    </nav>
  );
}

const staffBase = (user: SessionUser) => (user.role === "admin" ? "/admin" : "/teacher");

/** Jadval sahifasiga qaytish havolasi: mashgʻulot haftasi (joriy hafta boʻlsa — parametrsiz). */
export function scheduleHref(base: string, date: string, today: string): string {
  const monday = weekStart(date);
  return `${base}/schedule${buildQuery({ week: monday === weekStart(today) ? "" : monday })}`;
}

// ---------------------------------------------------------------------
// Haftalik jadval (admin, oʻqituvchi)
// ---------------------------------------------------------------------
export async function StaffSchedulePage({ user, params }: { user: SessionUser; params: SearchParams }) {
  const s = m.schedule;
  const isAdmin = user.role === "admin";
  const base = staffBase(user);
  const now = await requestTime();
  const today = tashkentToday(now);
  const currentMonday = weekStart(today);
  const monday = weekParam(params.week, today);
  const days = weekDates(monday);

  const [groups, rooms, teachers] = await Promise.all([
    getGroupOptions(),
    isAdmin ? getRoomOptions() : Promise.resolve([]),
    isAdmin ? getTeacherOptions(user.organizationId!) : Promise.resolve([]),
  ]);
  const pick = (key: string, options: { id: string }[]) => {
    const value = uuidParam(params, key);
    return options.some((option) => option.id === value) ? value : "";
  };
  const group = pick("group", groups);
  const room = pick("room", rooms);
  const teacher = pick("teacher", teachers);
  const sessions = await getSessions({
    from: days[0],
    to: days[6],
    groupId: group || null,
    roomId: room || null,
    teacherId: teacher || null,
  });
  const filters = { group, room, teacher };
  const week = monday === currentMonday ? "" : monday;

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <PageHeader
          title={s.title}
          description={isAdmin ? s.subtitleAdmin : s.subtitleTeacher}
          actions={
            isAdmin ? (
              <>
                <AddSessionButton groups={groups} rooms={rooms} today={today} />
                <DayOffButton today={today} />
              </>
            ) : undefined
          }
        />
        {isAdmin ? <ScheduleTabs active="week" /> : null}
      </div>

      {groups.length > 0 ? (
        <Card className="gap-3 py-4">
          <CardContent className="px-3 sm:px-4">
            <ListToolbar
              keep={{ week }}
              selects={[
                {
                  name: "group",
                  label: s.filters.group,
                  value: group,
                  options: [{ value: "", label: s.filters.allGroups }, ...groups.map((g) => ({ value: g.id, label: g.name }))],
                },
                ...(isAdmin
                  ? [
                      {
                        name: "room",
                        label: s.filters.room,
                        value: room,
                        options: [{ value: "", label: s.filters.allRooms }, ...rooms.map((r) => ({ value: r.id, label: r.name }))],
                      },
                      {
                        name: "teacher",
                        label: s.filters.teacher,
                        value: teacher,
                        options: [
                          { value: "", label: s.filters.allTeachers },
                          ...teachers.map((t) => ({ value: t.id, label: t.name })),
                        ],
                      },
                    ]
                  : []),
              ]}
            />
          </CardContent>
        </Card>
      ) : null}

      <WeekNav pathname={`${base}/schedule`} monday={monday} currentMonday={currentMonday} query={filters} />

      {sessions.length === 0 ? (
        <Card>
          <EmptyState icon={CalendarDaysIcon} text={isAdmin ? s.emptyWeekAdmin : s.emptyWeek} />
        </Card>
      ) : (
        <WeekView days={days} sessions={sessions} today={today} hrefBase={`${base}/sessions`} audience="staff" />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Xonalar (admin)
// ---------------------------------------------------------------------
export async function RoomsPage() {
  const r = m.rooms;
  const today = tashkentToday(await requestTime());
  const rooms = await getRooms(today);

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <PageHeader title={m.schedule.title} description={m.schedule.subtitleAdmin} actions={<CreateRoomButton />} />
        <ScheduleTabs active="rooms" />
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{r.title}</CardTitle>
          <CardDescription>{r.description}</CardDescription>
        </CardHeader>
        <CardContent className="px-2 sm:px-3">
          {rooms.length === 0 ? (
            <EmptyState icon={DoorOpenIcon} text={r.empty} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>{r.name}</TableHead>
                  <TableHead className="text-right">{r.capacity}</TableHead>
                  <TableHead className="text-right">{r.usage}</TableHead>
                  <TableHead className="w-24">
                    <span className="sr-only">{m.common.actions}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rooms.map((room) => (
                  <TableRow key={room.id}>
                    <TableCell className="max-w-[20rem] truncate font-medium">{room.name}</TableCell>
                    <TableCell className="text-right whitespace-nowrap tabular-nums text-muted-foreground">
                      {room.capacity ? format(r.capacityValue, { count: room.capacity }) : m.common.none}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{format(r.usageValue, { count: room.weeklySlots })}</TableCell>
                    <TableCell>
                      <RoomRowActions room={{ id: room.id, name: room.name, capacity: room.capacity }} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------
// Bitta mashgʻulot: tafsilotlar va davomat (admin, oʻqituvchi)
// ---------------------------------------------------------------------
export async function StaffSessionPage({ user, sessionId }: { user: SessionUser; sessionId: string }) {
  const s = m.schedule;
  const isAdmin = user.role === "admin";
  const base = staffBase(user);
  const [detail, now] = await Promise.all([getSessionDetail(sessionId), requestTime()]);
  if (!detail) notFound();
  const today = tashkentToday(now);
  const rooms = isAdmin ? await getRoomOptions() : [];
  const editState = attendanceEditState({
    canOverride: isAdmin,
    status: detail.status,
    date: detail.date,
    today,
    editDays: detail.editDays,
  });
  const hasMarks = detail.students.some((student) => student.mark !== null);
  const when = `${weekdayName(isoWeekday(detail.date))}, ${formatDayMonth(detail.date)} · ${timeRange(detail.startsAt, detail.endsAt)}`;

  return (
    <div className="max-w-4xl space-y-6">
      <div className="space-y-2">
        <BackLink href={scheduleHref(base, detail.date, today)} label={s.session.back} />
        <PageHeader
          title={detail.groupName}
          description={`${when} · ${detail.roomName ?? s.noRoom}`}
          actions={
            isAdmin ? (
              <SessionAdminActions
                session={{
                  id: detail.id,
                  title: `${detail.groupName} — ${formatDay(detail.date)} ${detail.startsAt}`,
                  date: detail.date,
                  startsAt: detail.startsAt,
                  endsAt: detail.endsAt,
                  roomId: detail.roomId,
                  status: detail.status,
                  isExtra: detail.isExtra,
                  hasMarks,
                }}
                rooms={rooms}
                backHref={scheduleHref(base, detail.date, today)}
              />
            ) : undefined
          }
        />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <SessionBadges
            status={detail.status}
            isExtra={detail.isExtra}
            isModified={detail.isModified}
            isToday={detail.date === today}
          />
          <span>
            {s.session.group}:{" "}
            <Link href={`${base}/groups/${detail.groupId}`} className="font-medium text-foreground hover:underline">
              {detail.groupName}
            </Link>
          </span>
          {detail.teachers.length > 0 ? (
            <span>
              {s.session.teachers}: {detail.teachers.join(", ")}
            </span>
          ) : null}
        </div>
      </div>

      {detail.status === "cancelled" ? (
        <Notice>
          {s.session.cancelled}
          {detail.cancelReason ? ` ${format(s.session.cancelledReason, { reason: detail.cancelReason })}` : ""}
        </Notice>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{m.attendance.title}</CardTitle>
          <CardDescription>{m.attendance.legend}</CardDescription>
        </CardHeader>
        <CardContent>
          <AttendanceForm
            key={`${detail.markedAt ?? ""}|${detail.topic ?? ""}`}
            sessionId={detail.id}
            students={detail.students.map((student) => ({
              id: student.id,
              fullName: student.fullName,
              username: student.username,
              member: student.member,
              blocked: student.status !== "active",
              mark: student.mark,
              note: student.note,
            }))}
            topic={detail.topic}
            editState={editState}
            editDays={detail.editDays}
            showEditWindow={!isAdmin && detail.date < today}
            lastMarked={
              detail.markedAt ? { name: detail.markedBy ?? m.common.none, time: formatDateTime(detail.markedAt) } : null
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------
// Oʻquvchi: jadval va davomat
// ---------------------------------------------------------------------
export async function StudentSchedulePage({ user, params }: { user: SessionUser; params: SearchParams }) {
  const s = m.schedule;
  const my = m.attendance.my;
  const now = await requestTime();
  const today = tashkentToday(now);
  const currentMonday = weekStart(today);
  const monday = weekParam(params.week, today);
  const days = weekDates(monday);
  const month = monthParamOr(params.month, today);
  const currentMonth = monthOf(today);
  const range = monthRange(month);

  const [sessions, attendance] = await Promise.all([
    getSessions({ from: days[0], to: days[6] }),
    getStudentAttendance(user.id, range.from, range.to),
  ]);
  const history = attendance?.sessions ?? [];
  const groupNames = new Map((attendance?.groups ?? []).map((g) => [g.id, g.name]));
  const counts = countMarks(history.filter((x) => x.status === "scheduled").map((x) => x.mark));
  const rate = attendanceRate(counts);
  const week = monday === currentMonday ? "" : monday;
  const monthQuery = month === currentMonth ? "" : month;

  return (
    <div className="space-y-6">
      <PageHeader title={s.title} description={s.subtitleStudent} />

      <WeekNav pathname="/student/schedule" monday={monday} currentMonday={currentMonday} query={{ month: monthQuery }} />
      {sessions.length === 0 ? (
        <Card>
          <EmptyState icon={CalendarDaysIcon} text={s.emptyWeek} />
        </Card>
      ) : (
        <WeekView days={days} sessions={sessions} today={today} hrefBase={null} audience="student" />
      )}

      <section aria-labelledby="my-attendance" className="space-y-4 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="my-attendance" className="text-lg font-semibold tracking-tight">
            {my.title}
          </h2>
          <MonthNav
            pathname="/student/schedule"
            month={month}
            currentMonth={currentMonth}
            query={{ week }}
            labels={{ prev: m.reports.attendance.prevMonth, next: m.reports.attendance.nextMonth, nav: my.month }}
          />
        </div>

        <StatGrid>
          <StatCard label={my.rate} value={rate === null ? m.common.none : `${rate}%`} icon={PercentIcon} hint={my.rateHint} />
          <StatCard label={my.attended} value={counts.present + counts.late} icon={UserCheckIcon} />
          <StatCard label={my.missed} value={counts.absent} icon={CalendarXIcon} />
          <StatCard label={my.excused} value={counts.excused} icon={CalendarCheckIcon} />
        </StatGrid>

        <Card>
          <CardHeader>
            <CardTitle>{my.history}</CardTitle>
          </CardHeader>
          <CardContent className="px-2 sm:px-3">
            {history.length === 0 ? (
              <EmptyState icon={CalendarDaysIcon} text={my.empty} />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>{s.session.date}</TableHead>
                    <TableHead>{s.session.group}</TableHead>
                    <TableHead>{m.attendance.title}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {history.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="whitespace-nowrap tabular-nums">
                        <span className="block text-sm">
                          {weekdayShortName(isoWeekday(item.date))}, {formatDayMonth(item.date)}
                        </span>
                        <span className="block text-xs text-muted-foreground">{timeRange(item.startsAt, item.endsAt)}</span>
                      </TableCell>
                      <TableCell className="max-w-[16rem]">
                        <span className="block truncate">{groupNames.get(item.groupId) ?? m.common.none}</span>
                        {item.topic ? <span className="block truncate text-xs text-muted-foreground">{item.topic}</span> : null}
                      </TableCell>
                      <TableCell>
                        {item.status === "cancelled" ? (
                          <SessionBadges status="cancelled" isExtra={false} isModified={false} />
                        ) : item.mark ? (
                          <span className="flex flex-col items-start gap-0.5">
                            <AttendanceBadge status={item.mark} />
                            {item.note ? <span className="text-xs text-muted-foreground">{item.note}</span> : null}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            {item.date <= today ? my.notMarked : m.common.none}
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
