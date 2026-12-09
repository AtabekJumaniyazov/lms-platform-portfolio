// Oʻquvchi ishlari (submissions bucket) uchun Storage yoʻllari. Server va brauzerda bir xil ishlaydi.
import { storageSafeName } from "@/lib/courses/files";

export const SUBMISSIONS_BUCKET = "submissions";

export type SubmissionRef = { organizationId: string; studentId: string; assignmentId: string };

/** {markaz}/{oʻquvchi}/{topshiriq}/ — Storage siyosati va baza triggeri aynan shu tuzilmani talab qiladi. */
export function submissionFolder(ref: SubmissionRef): string {
  return `${ref.organizationId}/${ref.studentId}/${ref.assignmentId}/`;
}

export function submissionObjectPath(ref: SubmissionRef, fileName: string, uuid: string): string {
  return `${submissionFolder(ref)}${uuid}-${storageSafeName(fileName)}`;
}

/** Yoʻl aynan shu oʻquvchi va topshiriq papkasidagi bitta fayl ekanini tekshiradi. */
export function isPathInSubmissionFolder(path: string, ref: SubmissionRef): boolean {
  const folder = submissionFolder(ref);
  const rest = path.startsWith(folder) ? path.slice(folder.length) : "";
  return rest.length > 0 && !rest.includes("/") && !path.includes("..");
}
