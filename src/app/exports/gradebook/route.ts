import type { NextRequest } from "next/server";
import { getGradebook } from "@/lib/data/assignments";
import { listCourses } from "@/lib/data/courses";
import { uuidParam } from "@/lib/data/filters";
import { exportUser, fileName, notFoundResponse, xlsxResponse } from "@/lib/exports/respond";
import { searchParamsOf } from "@/lib/exports/params";
import { gradebookSheet } from "@/lib/exports/sheets";
import { m } from "@/i18n";

// Baholar jurnali: sahifadagi kabi kurs, guruh va qidiruv filtri bilan.
export async function GET(request: NextRequest) {
  const user = await exportUser("admin", "teacher");
  if (user instanceof Response) return user;
  const params = searchParamsOf(request);
  const courseId = uuidParam(params, "course");
  const groupId = uuidParam(params, "group");
  const q = (typeof params.q === "string" ? params.q : "").trim().slice(0, 80).toLocaleLowerCase("uz");

  const courses = await listCourses(user);
  const course = courses.find((c) => c.id === courseId) ?? courses[0];
  if (!course) return notFoundResponse();
  const book = await getGradebook(course.id);
  const students = book.students.filter(
    (s) =>
      (!groupId || s.groupIds.includes(groupId)) &&
      (!q || s.fullName.toLocaleLowerCase("uz").includes(q) || s.username.toLocaleLowerCase("uz").includes(q)),
  );
  return xlsxResponse([gradebookSheet(book, students)], fileName(m.exports.files.gradebook, course.title), course.title);
}
