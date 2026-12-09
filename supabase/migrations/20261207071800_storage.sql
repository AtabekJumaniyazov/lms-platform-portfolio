-- =====================================================================
-- LMS · 0500 · Storage: bucketlar va storage.objects siyosatlari
-- ---------------------------------------------------------------------
-- Yo'l (path) qoidalari — birinchi papka har doim markaz ID'si:
--   covers         (ochiq)  {org_id}/{course_id}/{fayl}
--   lesson-videos  (yopiq)  {org_id}/{course_id}/{lesson_id}/{fayl}
--   lesson-files   (yopiq)  {org_id}/{course_id}/{lesson_id}/{fayl}
--   submissions    (yopiq)  {org_id}/{student_id}/{assignment_id}/{fayl}
-- Fayl nomi: {uuid}-{tozalangan-nom}.{kengaytma}
--
-- Fayllar brauzerdan to'g'ridan-to'g'ri Storage'ga yuklanadi (Server
-- Action 1 MB, Vercel 4.5 MB so'rov cheklovi sababli). Katta videolar —
-- TUS (resumable) orqali. Yopiq fayllar foydalanuvchi sessiyasi bilan
-- yaratilgan qisqa muddatli signed URL orqali yuklab olinadi, shuning
-- uchun SELECT siyosatlari kim nimani yuklab olishini aniq belgilaydi.
-- Bucket hajm limiti Supabase global limitidan oshmasligi kerak
-- (Free: 50 MB). Pro tarifda lesson-videos limitini oshiring.
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('covers',        'covers',        true,  5242880,  array['image/jpeg', 'image/png', 'image/webp']),
  ('lesson-videos', 'lesson-videos', false, 52428800, array['video/mp4', 'video/webm']),
  ('lesson-files',  'lesson-files',  false, 52428800, null),
  ('submissions',   'submissions',   false, 52428800, null)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- Yordamchilar
-- ---------------------------------------------------------------------
-- Kurs fayllari (covers, lesson-videos, lesson-files)
create or replace function private.can_access_course_object(p_bucket text, p_name text, p_write boolean)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_parts      text[] := storage.foldername(p_name);
  v_org        uuid   := private.try_uuid(v_parts[1]);
  v_course     uuid   := private.try_uuid(v_parts[2]);
  v_lesson     uuid   := private.try_uuid(v_parts[3]);
  v_course_org uuid;
begin
  if v_org is null or v_course is null or position('..' in p_name) > 0 then
    return false;
  end if;
  select c.organization_id into v_course_org from public.courses c where c.id = v_course;
  if v_course_org is distinct from v_org then
    return false;
  end if;

  if p_bucket = 'covers' then
    if cardinality(v_parts) <> 2 then
      return false;
    end if;
  elsif cardinality(v_parts) <> 3
     or v_lesson is null
     or not exists (select 1 from public.lessons l where l.id = v_lesson and l.course_id = v_course) then
    return false;
  end if;

  if p_write then
    return private.can_edit_course(v_course);
  end if;

  if private.is_super_admin()
     or v_org = private.admin_org_id()
     or v_course in (select private.my_teacher_course_ids()) then
    return true;
  end if;

  -- o'quvchi: muqova — ochiq kursi bo'lsa; dars fayli — nashr qilingan darsda bo'lsa
  if p_bucket = 'covers' then
    return v_course in (select private.my_student_course_ids());
  end if;
  return v_lesson in (select private.my_student_lesson_ids());
end;
$$;

-- O'quvchi ishlari (submissions)
create or replace function private.can_access_submission_object(p_name text, p_write boolean)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_parts      text[] := storage.foldername(p_name);
  v_org        uuid   := private.try_uuid(v_parts[1]);
  v_student    uuid   := private.try_uuid(v_parts[2]);
  v_assignment uuid   := private.try_uuid(v_parts[3]);
  v_course     uuid;
  v_asg_org    uuid;
  v_lesson     uuid;
  v_published  boolean;
begin
  if cardinality(v_parts) <> 3 or v_org is null or v_student is null or v_assignment is null
     or position('..' in p_name) > 0 then
    return false;
  end if;
  select a.course_id, a.organization_id, a.lesson_id, a.is_published
    into v_course, v_asg_org, v_lesson, v_published
    from public.assignments a where a.id = v_assignment;
  if v_asg_org is distinct from v_org then
    return false;
  end if;

  if p_write then
    -- faqat o'quvchining o'zi, o'z papkasiga, o'ziga ochiq topshiriq uchun
    return v_student = auth.uid()
       and private.my_role() = 'student'
       and v_published
       and v_lesson in (select private.my_student_lesson_ids());
  end if;

  if v_student = auth.uid() and private.my_role() = 'student' then
    return true;
  end if;
  return private.can_supervise(v_course, v_student);
end;
$$;

create or replace function private.is_attached_submission_file(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.submission_files f where f.storage_path = p_name)
$$;

revoke execute on function
  private.can_access_course_object(text, text, boolean),
  private.can_access_submission_object(text, boolean),
  private.is_attached_submission_file(text)
from public, anon;
grant execute on function
  private.can_access_course_object(text, text, boolean),
  private.can_access_submission_object(text, boolean),
  private.is_attached_submission_file(text)
to authenticated, service_role;

-- ---------------------------------------------------------------------
-- Kurs fayllari: o'qish — kursni ko'ra oladiganlar; yozish — kursni
-- tahrirlay oladiganlar (admin, kurs o'qituvchisi).
-- ---------------------------------------------------------------------
create policy lms_course_media_select on storage.objects
  for select to authenticated
  using (bucket_id in ('covers', 'lesson-videos', 'lesson-files')
         and private.can_access_course_object(bucket_id, name, false));

create policy lms_course_media_insert on storage.objects
  for insert to authenticated
  with check (bucket_id in ('covers', 'lesson-videos', 'lesson-files')
              and private.can_access_course_object(bucket_id, name, true));

create policy lms_course_media_update on storage.objects
  for update to authenticated
  using (bucket_id in ('covers', 'lesson-videos', 'lesson-files')
         and private.can_access_course_object(bucket_id, name, true))
  with check (bucket_id in ('covers', 'lesson-videos', 'lesson-files')
              and private.can_access_course_object(bucket_id, name, true));

create policy lms_course_media_delete on storage.objects
  for delete to authenticated
  using (bucket_id in ('covers', 'lesson-videos', 'lesson-files')
         and private.can_access_course_object(bucket_id, name, true));

-- ---------------------------------------------------------------------
-- O'quvchi ishlari: o'qish — egasi, uni kuzatuvchi o'qituvchi, admin;
-- yuklash — faqat egasi o'z papkasiga; ustiga yozish (update) yo'q;
-- o'chirish — egasi, faqat hali topshirishga biriktirilmagan faylni.
-- ---------------------------------------------------------------------
create policy lms_submissions_select on storage.objects
  for select to authenticated
  using (bucket_id = 'submissions'
         and private.can_access_submission_object(name, false));

create policy lms_submissions_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'submissions'
              and private.can_access_submission_object(name, true));

create policy lms_submissions_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'submissions'
         and private.can_access_submission_object(name, true)
         and not private.is_attached_submission_file(name));
