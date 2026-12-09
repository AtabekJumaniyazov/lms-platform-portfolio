-- =====================================================================
-- LMS · 0300 · Row Level Security siyosatlari va jadval ruxsatlari
-- ---------------------------------------------------------------------
-- Har bir siyosatdagi (select private.f()) — Postgres uni so'rov boshida
-- bir marta hisoblaydi (har qator uchun emas).
-- Belgilar:
--   SA  : (select private.is_super_admin())
--   ADM : organization_id = (select private.admin_org_id())  -- o'z markazining admini
--   T*  : o'qituvchi to'plamlari, S* : o'quvchi to'plamlari (0200-faylga qarang)
-- anon roli hech qanday jadvalni ko'rmaydi.
-- =====================================================================

alter table public.app_settings     enable row level security;
alter table public.organizations    enable row level security;
alter table public.profiles         enable row level security;
alter table public.groups           enable row level security;
alter table public.group_members    enable row level security;
alter table public.courses          enable row level security;
alter table public.course_groups    enable row level security;
alter table public.course_teachers  enable row level security;
alter table public.modules          enable row level security;
alter table public.topics           enable row level security;
alter table public.lessons          enable row level security;
alter table public.lesson_materials enable row level security;
alter table public.lesson_progress  enable row level security;
alter table public.assignments      enable row level security;
alter table public.submissions      enable row level security;
alter table public.submission_files enable row level security;
alter table public.grades           enable row level security;
alter table public.audit_logs       enable row level security;
alter table private.login_attempts  enable row level security;   -- siyosat yo'q = faqat service_role

-- ---------------------------------------------------------------------
-- app_settings: hamma faol foydalanuvchi o'qiydi, faqat super admin o'zgartiradi
-- ---------------------------------------------------------------------
create policy app_settings_select on public.app_settings
  for select to authenticated
  using ((select private.my_role()) is not null);

create policy app_settings_update on public.app_settings
  for update to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));

-- ---------------------------------------------------------------------
-- organizations: super admin — hammasi; boshqalar — faqat o'z markazini o'qiydi
-- ---------------------------------------------------------------------
create policy organizations_select on public.organizations
  for select to authenticated
  using ((select private.is_super_admin()) or id = (select private.active_org_id()));

create policy organizations_insert on public.organizations
  for insert to authenticated
  with check ((select private.is_super_admin()));

create policy organizations_update on public.organizations
  for update to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));

create policy organizations_delete on public.organizations
  for delete to authenticated
  using ((select private.is_super_admin()));

-- ---------------------------------------------------------------------
-- profiles
--   o'qish: o'zi; super admin — hammasi; admin — o'z markazi;
--           o'qituvchi — o'z guruhlari a'zolari va kurs hamkasblari;
--           o'quvchi — o'z o'qituvchilari.
--   yozish: faqat o'z "locale" ustuni (ustun darajasidagi grant).
--           Ism, status, parol majburiyati — public.admin_* RPC'lari orqali;
--           yaratish/o'chirish — server (secret key) + Auth Admin API.
-- ---------------------------------------------------------------------
create policy profiles_select on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or (select private.is_super_admin())
    or organization_id = (select private.admin_org_id())
    or id in (select private.my_visible_profile_ids())
  );

create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- groups: admin to'liq boshqaradi; o'qituvchi/o'quvchi o'z guruhlarini o'qiydi
-- ---------------------------------------------------------------------
create policy groups_select on public.groups
  for select to authenticated
  using (
    (select private.is_super_admin())
    or organization_id = (select private.admin_org_id())
    or id in (select private.my_teacher_group_ids())
    or id in (select private.my_student_group_ids())
  );

create policy groups_insert on public.groups
  for insert to authenticated
  with check ((select private.is_super_admin()) or organization_id = (select private.admin_org_id()));

create policy groups_update on public.groups
  for update to authenticated
  using ((select private.is_super_admin()) or organization_id = (select private.admin_org_id()))
  with check ((select private.is_super_admin()) or organization_id = (select private.admin_org_id()));

create policy groups_delete on public.groups
  for delete to authenticated
  using ((select private.is_super_admin()) or organization_id = (select private.admin_org_id()));

-- ---------------------------------------------------------------------
-- group_members: admin qo'shadi/olib tashlaydi;
--   o'qituvchi — o'z guruhining barcha a'zolarini ko'radi;
--   o'quvchi — o'zini va guruh o'qituvchisini ko'radi (sinfdoshlarni emas).
-- ---------------------------------------------------------------------
create policy group_members_select on public.group_members
  for select to authenticated
  using (
    (select private.is_super_admin())
    or organization_id = (select private.admin_org_id())
    or group_id in (select private.my_teacher_group_ids())
    or (group_id in (select private.my_student_group_ids())
        and (member_role = 'teacher' or user_id = (select auth.uid())))
  );

create policy group_members_insert on public.group_members
  for insert to authenticated
  with check ((select private.is_super_admin()) or organization_id = (select private.admin_org_id()));

create policy group_members_delete on public.group_members
  for delete to authenticated
  using ((select private.is_super_admin()) or organization_id = (select private.admin_org_id()));

-- ---------------------------------------------------------------------
-- courses: admin yaratadi/o'chiradi; kurs o'qituvchisi tahrirlaydi va
-- chop etadi (sizning qaroringiz); o'quvchi faqat chop etilgan, o'z
-- guruhiga biriktirilgan kursni ko'radi.
-- ---------------------------------------------------------------------
create policy courses_select on public.courses
  for select to authenticated
  using (
    (select private.is_super_admin())
    or organization_id = (select private.admin_org_id())
    or id in (select private.my_teacher_course_ids())
    or id in (select private.my_student_course_ids())
  );

create policy courses_insert on public.courses
  for insert to authenticated
  with check ((select private.is_super_admin()) or organization_id = (select private.admin_org_id()));

create policy courses_update on public.courses
  for update to authenticated
  using (
    (select private.is_super_admin())
    or organization_id = (select private.admin_org_id())
    or id in (select private.my_editable_course_ids()))
  with check (
    (select private.is_super_admin())
    or organization_id = (select private.admin_org_id())
    or id in (select private.my_editable_course_ids()));

create policy courses_delete on public.courses
  for delete to authenticated
  using ((select private.is_super_admin()) or organization_id = (select private.admin_org_id()));

-- ---------------------------------------------------------------------
-- course_groups / course_teachers: biriktirishni faqat admin qiladi
-- ---------------------------------------------------------------------
create policy course_groups_select on public.course_groups
  for select to authenticated
  using (
    (select private.is_super_admin())
    or organization_id = (select private.admin_org_id())
    or course_id in (select private.my_teacher_course_ids())
  );

create policy course_groups_insert on public.course_groups
  for insert to authenticated
  with check ((select private.is_super_admin()) or organization_id = (select private.admin_org_id()));

create policy course_groups_delete on public.course_groups
  for delete to authenticated
  using ((select private.is_super_admin()) or organization_id = (select private.admin_org_id()));

create policy course_teachers_select on public.course_teachers
  for select to authenticated
  using (
    (select private.is_super_admin())
    or organization_id = (select private.admin_org_id())
    or course_id in (select private.my_teacher_course_ids())
    or course_id in (select private.my_student_course_ids())
  );

create policy course_teachers_insert on public.course_teachers
  for insert to authenticated
  with check ((select private.is_super_admin()) or organization_id = (select private.admin_org_id()));

create policy course_teachers_delete on public.course_teachers
  for delete to authenticated
  using ((select private.is_super_admin()) or organization_id = (select private.admin_org_id()));

-- ---------------------------------------------------------------------
-- Kontent (modules, topics, lessons, lesson_materials, assignments)
--   o'qish : admin; kursni ko'ra oladigan o'qituvchi; o'quvchi — faqat
--            nashr qilingan dars va topshiriqlar.
--   yozish : admin; kursni tahrirlay oladigan o'qituvchi.
-- ---------------------------------------------------------------------
create policy modules_select on public.modules
  for select to authenticated
  using (
    (select private.is_super_admin())
    or organization_id = (select private.admin_org_id())
    or course_id in (select private.my_teacher_course_ids())
    or course_id in (select private.my_student_course_ids())
  );
create policy modules_insert on public.modules
  for insert to authenticated
  with check ((select private.is_super_admin()) or organization_id = (select private.admin_org_id())
              or course_id in (select private.my_editable_course_ids()));
create policy modules_update on public.modules
  for update to authenticated
  using ((select private.is_super_admin()) or organization_id = (select private.admin_org_id())
         or course_id in (select private.my_editable_course_ids()))
  with check ((select private.is_super_admin()) or organization_id = (select private.admin_org_id())
              or course_id in (select private.my_editable_course_ids()));
create policy modules_delete on public.modules
  for delete to authenticated
  using ((select private.is_super_admin()) or organization_id = (select private.admin_org_id())
         or course_id in (select private.my_editable_course_ids()));

create policy topics_select on public.topics
  for select to authenticated
  using (
    (select private.is_super_admin())
    or organization_id = (select private.admin_org_id())
    or course_id in (select private.my_teacher_course_ids())
    or course_id in (select private.my_student_course_ids())
  );
create policy topics_insert on public.topics
  for insert to authenticated
  with check ((select private.is_super_admin()) or organization_id = (select private.admin_org_id())
              or course_id in (select private.my_editable_course_ids()));
create policy topics_update on public.topics
  for update to authenticated
  using ((select private.is_super_admin()) or organization_id = (select private.admin_org_id())
         or course_id in (select private.my_editable_course_ids()))
  with check ((select private.is_super_admin()) or organization_id = (select private.admin_org_id())
              or course_id in (select private.my_editable_course_ids()));
create policy topics_delete on public.topics
  for delete to authenticated
  using ((select private.is_super_admin()) or organization_id = (select private.admin_org_id())
         or course_id in (select private.my_editable_course_ids()));

create policy lessons_select on public.lessons
  for select to authenticated
  using (
    (select private.is_super_admin())
    or organization_id = (select private.admin_org_id())
    or course_id in (select private.my_teacher_course_ids())
    or (is_published and course_id in (select private.my_student_course_ids()))
  );
create policy lessons_insert on public.lessons
  for insert to authenticated
  with check ((select private.is_super_admin()) or organization_id = (select private.admin_org_id())
              or course_id in (select private.my_editable_course_ids()));
create policy lessons_update on public.lessons
  for update to authenticated
  using ((select private.is_super_admin()) or organization_id = (select private.admin_org_id())
         or course_id in (select private.my_editable_course_ids()))
  with check ((select private.is_super_admin()) or organization_id = (select private.admin_org_id())
              or course_id in (select private.my_editable_course_ids()));
create policy lessons_delete on public.lessons
  for delete to authenticated
  using ((select private.is_super_admin()) or organization_id = (select private.admin_org_id())
         or course_id in (select private.my_editable_course_ids()));

create policy lesson_materials_select on public.lesson_materials
  for select to authenticated
  using (
    (select private.is_super_admin())
    or organization_id = (select private.admin_org_id())
    or course_id in (select private.my_teacher_course_ids())
    or lesson_id in (select private.my_student_lesson_ids())
  );
create policy lesson_materials_insert on public.lesson_materials
  for insert to authenticated
  with check ((select private.is_super_admin()) or organization_id = (select private.admin_org_id())
              or course_id in (select private.my_editable_course_ids()));
create policy lesson_materials_update on public.lesson_materials
  for update to authenticated
  using ((select private.is_super_admin()) or organization_id = (select private.admin_org_id())
         or course_id in (select private.my_editable_course_ids()))
  with check ((select private.is_super_admin()) or organization_id = (select private.admin_org_id())
              or course_id in (select private.my_editable_course_ids()));
create policy lesson_materials_delete on public.lesson_materials
  for delete to authenticated
  using ((select private.is_super_admin()) or organization_id = (select private.admin_org_id())
         or course_id in (select private.my_editable_course_ids()));

create policy assignments_select on public.assignments
  for select to authenticated
  using (
    (select private.is_super_admin())
    or organization_id = (select private.admin_org_id())
    or course_id in (select private.my_teacher_course_ids())
    or (is_published and lesson_id in (select private.my_student_lesson_ids()))
  );
create policy assignments_insert on public.assignments
  for insert to authenticated
  with check ((select private.is_super_admin()) or organization_id = (select private.admin_org_id())
              or course_id in (select private.my_editable_course_ids()));
create policy assignments_update on public.assignments
  for update to authenticated
  using ((select private.is_super_admin()) or organization_id = (select private.admin_org_id())
         or course_id in (select private.my_editable_course_ids()))
  with check ((select private.is_super_admin()) or organization_id = (select private.admin_org_id())
              or course_id in (select private.my_editable_course_ids()));
create policy assignments_delete on public.assignments
  for delete to authenticated
  using ((select private.is_super_admin()) or organization_id = (select private.admin_org_id())
         or course_id in (select private.my_editable_course_ids()));

-- ---------------------------------------------------------------------
-- O'quvchi faoliyati: faqat o'qish siyosatlari.
--   o'quvchi   — o'ziniki;
--   o'qituvchi — o'z guruhidagi o'quvchilarniki (shu guruhga biriktirilgan kurs bo'yicha);
--   admin      — o'z markazi; super admin — hammasi.
-- Yozish: public.submit_assignment / grade_submission / record_lesson_progress /
--         complete_lesson (0400). Jadvalga to'g'ridan-to'g'ri INSERT/UPDATE grant yo'q.
-- ---------------------------------------------------------------------
create policy lesson_progress_select on public.lesson_progress
  for select to authenticated
  using (
    (select private.is_super_admin())
    or organization_id = (select private.admin_org_id())
    or (course_id, student_id) in (select sp.course_id, sp.student_id from private.my_supervised_pairs() sp)
    or (student_id = (select auth.uid()) and (select private.my_role()) = 'student')
  );

create policy submissions_select on public.submissions
  for select to authenticated
  using (
    (select private.is_super_admin())
    or organization_id = (select private.admin_org_id())
    or (course_id, student_id) in (select sp.course_id, sp.student_id from private.my_supervised_pairs() sp)
    or (student_id = (select auth.uid()) and (select private.my_role()) = 'student')
  );

create policy submission_files_select on public.submission_files
  for select to authenticated
  using (
    (select private.is_super_admin())
    or organization_id = (select private.admin_org_id())
    or (course_id, student_id) in (select sp.course_id, sp.student_id from private.my_supervised_pairs() sp)
    or (student_id = (select auth.uid()) and (select private.my_role()) = 'student')
  );

create policy grades_select on public.grades
  for select to authenticated
  using (
    (select private.is_super_admin())
    or organization_id = (select private.admin_org_id())
    or (course_id, student_id) in (select sp.course_id, sp.student_id from private.my_supervised_pairs() sp)
    or (student_id = (select auth.uid()) and (select private.my_role()) = 'student')
  );

-- ---------------------------------------------------------------------
-- audit_logs: super admin — hammasi; admin — o'z markazi. Hech kim o'zgartirmaydi.
-- ---------------------------------------------------------------------
create policy audit_logs_select on public.audit_logs
  for select to authenticated
  using ((select private.is_super_admin()) or organization_id = (select private.admin_org_id()));

-- =====================================================================
-- Jadval ruxsatlari (GRANT). RLS qatorni, GRANT esa amal va ustunni cheklaydi.
-- =====================================================================
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant select on all tables in schema public to authenticated;

grant insert, delete on public.organizations, public.groups, public.courses, public.modules,
  public.topics, public.lessons, public.lesson_materials, public.assignments,
  public.group_members, public.course_groups, public.course_teachers
  to authenticated;

-- UPDATE faqat ma'noli ustunlarga (organization_id, created_by kabi ustunlar yopiq)
grant update (name, code, status)                       on public.organizations    to authenticated;
grant update (name, description)                        on public.groups           to authenticated;
grant update (title, description, cover_path, status)   on public.courses          to authenticated;
grant update (title, description, position)             on public.modules          to authenticated;
grant update (module_id, title, description, position)  on public.topics           to authenticated;
grant update (topic_id, title, body, video_provider, youtube_video_id, video_path, is_published, position)
                                                        on public.lessons          to authenticated;
grant update (title, url, position)                     on public.lesson_materials to authenticated;
grant update (lesson_id, title, description, due_at, max_score, allow_text, allow_files,
              allowed_extensions, max_file_size_mb, max_files, allow_late_submissions,
              is_published, position)                   on public.assignments      to authenticated;
grant update (locale)                                   on public.profiles         to authenticated;
grant update (platform_name, max_upload_mb, max_video_upload_mb, allowed_extensions,
              video_complete_ratio, login_max_failures, login_lock_minutes, login_ip_max_failures)
                                                        on public.app_settings     to authenticated;

grant all on all tables    in schema public  to service_role;
grant all on all sequences in schema public  to service_role;
grant all on all tables    in schema private to service_role;
grant all on all sequences in schema private to service_role;

-- Kelajakda yaratiladigan jadval/funksiyalar anon'ga avtomatik ochilmasin
alter default privileges for role postgres in schema public revoke all on tables from anon;
alter default privileges for role postgres in schema public revoke all on sequences from anon;
alter default privileges for role postgres in schema public revoke execute on functions from anon;
