-- =====================================================================
-- LMS · 0100 · Asosiy sxema: turlar, jadvallar, indekslar
-- ---------------------------------------------------------------------
-- Ko'p markazli (multi-tenant) tuzilma:
--   * har bir markazga tegishli jadvalda organization_id bor;
--   * super admin hech qaysi markazga bog'lanmagan (organization_id = NULL);
--   * hosila ustunlar (organization_id, course_id, student_id ...) ota
--     yozuvdan trigger orqali olinadi (0200-fayl) — mijoz ularni o'zi
--     belgilay olmaydi va markazlararo bog'lanish imkonsiz.
-- Hosila ustunlarda FK yo'q: o'chirish zanjiri faqat haqiqiy ota-bola
-- FK'lari orqali boradi (kurs -> modul -> mavzu -> dars -> topshiriq).
-- =====================================================================

create schema if not exists private;
create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------
-- Turlar
-- ---------------------------------------------------------------------
create type public.user_role         as enum ('super_admin', 'admin', 'teacher', 'student');
create type public.user_status       as enum ('active', 'blocked', 'archived');
create type public.org_status        as enum ('active', 'suspended');
create type public.course_status     as enum ('draft', 'published');
create type public.group_member_role as enum ('teacher', 'student');
create type public.video_provider    as enum ('none', 'youtube', 'upload');
create type public.material_kind     as enum ('file', 'link');
create type public.submission_status as enum ('submitted', 'graded', 'needs_revision');
create type public.grade_decision    as enum ('graded', 'needs_revision');

-- ---------------------------------------------------------------------
-- Platforma sozlamalari (bitta qator; faqat super admin o'zgartiradi)
-- ---------------------------------------------------------------------
create table public.app_settings (
  id                     boolean primary key default true check (id),
  platform_name          text    not null default 'LMS'
                         check (char_length(btrim(platform_name)) between 1 and 80),
  max_upload_mb          integer not null default 50  check (max_upload_mb between 1 and 5120),
  max_video_upload_mb    integer not null default 50  check (max_video_upload_mb between 1 and 51200),
  allowed_extensions     text[]  not null default array[
                           'pdf','doc','docx','ppt','pptx','xls','xlsx','txt','csv','zip','rar','7z',
                           'png','jpg','jpeg','webp','gif',
                           'py','cpp','c','h','java','pas','js','ts','html','css','sql','ipynb','json','md'
                         ]
                         check (cardinality(allowed_extensions) between 1 and 100),
  video_complete_ratio   numeric(3,2) not null default 0.90
                         check (video_complete_ratio between 0.50 and 1.00),
  login_max_failures     integer not null default 5   check (login_max_failures between 3 and 20),
  login_lock_minutes     integer not null default 15  check (login_lock_minutes between 1 and 1440),
  login_ip_max_failures  integer not null default 50  check (login_ip_max_failures between 10 and 1000),
  updated_by             uuid,
  updated_at             timestamptz not null default now()
);
comment on table public.app_settings is 'Platforma sozlamalari: yuklash limitlari, ruxsat etilgan fayl turlari, video yakunlash foizi, login cheklovi.';
insert into public.app_settings (id) values (true);

-- ---------------------------------------------------------------------
-- Markazlar (tenant)
-- ---------------------------------------------------------------------
create table public.organizations (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 2 and 150),
  code        text not null unique check (code ~ '^[a-z0-9][a-z0-9-]{0,18}[a-z0-9]$'),
  status      public.org_status not null default 'active',
  created_by  uuid,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.organizations is 'O''quv markazlari. status = suspended bo''lsa markazning hech bir foydalanuvchisi tizimga kira olmaydi.';
comment on column public.organizations.code is 'Qisqa kod (2–20 belgi: a-z, 0-9, -). Login taklifi uchun prefiks sifatida ishlatiladi.';

-- ---------------------------------------------------------------------
-- Profillar (auth.users bilan 1:1; trigger orqali yaratiladi)
-- ---------------------------------------------------------------------
create table public.profiles (
  id                    uuid primary key references auth.users (id) on delete cascade,
  organization_id       uuid references public.organizations (id) on delete restrict,
  username              text not null,
  full_name             text not null,
  role                  public.user_role not null,
  status                public.user_status not null default 'active',
  must_change_password  boolean not null default true,
  locale                text not null default 'uz',
  last_login_at         timestamptz,
  created_by            uuid references public.profiles (id) on delete set null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint profiles_username_key unique (username),
  constraint profiles_username_format check (
    char_length(username) between 3 and 32
    and username ~ '^[a-z0-9]+([._-][a-z0-9]+)*$'),
  constraint profiles_full_name_length check (char_length(btrim(full_name)) between 2 and 120),
  constraint profiles_locale_check check (locale in ('uz', 'ru', 'en')),
  constraint profiles_org_matches_role check ((role = 'super_admin') = (organization_id is null))
);
comment on table public.profiles is 'Foydalanuvchilar. username butun platformada yagona; Supabase Auth email = username@<AUTH_EMAIL_DOMAIN>.';
create index profiles_org_role_idx       on public.profiles (organization_id, role, status);
create index profiles_full_name_trgm_idx on public.profiles using gin (full_name extensions.gin_trgm_ops);
create index profiles_username_trgm_idx  on public.profiles using gin (username extensions.gin_trgm_ops);

alter table public.organizations
  add constraint organizations_created_by_fkey
  foreign key (created_by) references public.profiles (id) on delete set null;
alter table public.app_settings
  add constraint app_settings_updated_by_fkey
  foreign key (updated_by) references public.profiles (id) on delete set null;

-- ---------------------------------------------------------------------
-- Guruhlar va a'zolik
-- ---------------------------------------------------------------------
create table public.groups (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  name             text not null check (char_length(btrim(name)) between 2 and 100),
  description      text check (char_length(description) <= 1000),
  created_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create unique index groups_org_name_key on public.groups (organization_id, lower(btrim(name)));

create table public.group_members (
  group_id         uuid not null references public.groups (id) on delete cascade,
  user_id          uuid not null references public.profiles (id) on delete cascade,
  member_role      public.group_member_role not null,   -- trigger: profil rolidan
  organization_id  uuid not null,                        -- trigger: guruhdan
  added_by         uuid references public.profiles (id) on delete set null,
  added_at         timestamptz not null default now(),
  primary key (group_id, user_id)
);
comment on table public.group_members is 'Guruh a''zolari. O''qituvchi a''zo = shu guruh o''quvchilarini kuzatadi va baholaydi.';
create index group_members_user_idx on public.group_members (user_id, member_role);

-- ---------------------------------------------------------------------
-- Kurslar, kurs↔guruh, kurs↔o'qituvchi
-- ---------------------------------------------------------------------
create table public.courses (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  title            text not null check (char_length(btrim(title)) between 2 and 150),
  description      text check (char_length(description) <= 5000),
  cover_path       text check (char_length(cover_path) <= 500),
  status           public.course_status not null default 'draft',
  published_at     timestamptz,
  created_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index courses_org_status_idx on public.courses (organization_id, status);

create table public.course_groups (
  course_id        uuid not null references public.courses (id) on delete cascade,
  group_id         uuid not null references public.groups (id) on delete cascade,
  organization_id  uuid not null,
  added_by         uuid references public.profiles (id) on delete set null,
  added_at         timestamptz not null default now(),
  primary key (course_id, group_id)
);
create index course_groups_group_idx on public.course_groups (group_id);

create table public.course_teachers (
  course_id        uuid not null references public.courses (id) on delete cascade,
  teacher_id       uuid not null references public.profiles (id) on delete cascade,
  organization_id  uuid not null,
  added_by         uuid references public.profiles (id) on delete set null,
  added_at         timestamptz not null default now(),
  primary key (course_id, teacher_id)
);
comment on table public.course_teachers is 'Kurs kontentini tahrirlash huquqi. O''quvchilar ishini ko''rish huquqi guruh orqali beriladi.';
create index course_teachers_teacher_idx on public.course_teachers (teacher_id);

-- ---------------------------------------------------------------------
-- Kontent: modul -> mavzu -> dars -> material / topshiriq
-- ---------------------------------------------------------------------
create table public.modules (
  id               uuid primary key default gen_random_uuid(),
  course_id        uuid not null references public.courses (id) on delete cascade,
  organization_id  uuid not null,
  title            text not null check (char_length(btrim(title)) between 1 and 150),
  description      text check (char_length(description) <= 2000),
  position         integer not null default 0 check (position >= 0),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index modules_course_idx on public.modules (course_id, position);

create table public.topics (
  id               uuid primary key default gen_random_uuid(),
  module_id        uuid not null references public.modules (id) on delete cascade,
  course_id        uuid not null,
  organization_id  uuid not null,
  title            text not null check (char_length(btrim(title)) between 1 and 150),
  description      text check (char_length(description) <= 2000),
  position         integer not null default 0 check (position >= 0),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index topics_module_idx on public.topics (module_id, position);
create index topics_course_idx on public.topics (course_id);

create table public.lessons (
  id                uuid primary key default gen_random_uuid(),
  topic_id          uuid not null references public.topics (id) on delete cascade,
  course_id         uuid not null,
  organization_id   uuid not null,
  title             text not null check (char_length(btrim(title)) between 1 and 200),
  body              text check (char_length(body) <= 100000),           -- Markdown
  video_provider    public.video_provider not null default 'none',
  youtube_video_id  text,
  video_path        text check (char_length(video_path) <= 500),
  is_published      boolean not null default false,
  position          integer not null default 0 check (position >= 0),
  created_by        uuid references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint lessons_video_consistency check (
       (video_provider = 'none'    and youtube_video_id is null and video_path is null)
    or (video_provider = 'youtube' and youtube_video_id ~ '^[A-Za-z0-9_-]{11}$' and video_path is null)
    or (video_provider = 'upload'  and video_path is not null and youtube_video_id is null))
);
comment on column public.lessons.youtube_video_id is 'Faqat 11 belgili video ID saqlanadi (URL emas); pleyer youtube-nocookie.com orqali quriladi.';
create index lessons_topic_idx  on public.lessons (topic_id, position);
create index lessons_course_idx on public.lessons (course_id, is_published);

create table public.lesson_materials (
  id               uuid primary key default gen_random_uuid(),
  lesson_id        uuid not null references public.lessons (id) on delete cascade,
  course_id        uuid not null,
  organization_id  uuid not null,
  kind             public.material_kind not null,
  title            text not null check (char_length(btrim(title)) between 1 and 200),
  url              text check (char_length(url) <= 2000),
  storage_path     text unique check (char_length(storage_path) <= 500),
  file_name        text check (char_length(file_name) <= 255),
  mime_type        text check (char_length(mime_type) <= 200),
  size_bytes       bigint check (size_bytes > 0),
  position         integer not null default 0 check (position >= 0),
  created_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint lesson_materials_kind_consistency check (
       (kind = 'link' and url ~* '^https?://[^[:space:]]+$' and storage_path is null)
    or (kind = 'file' and storage_path is not null and url is null
        and file_name is not null and size_bytes is not null))
);
create index lesson_materials_lesson_idx on public.lesson_materials (lesson_id, position);

create table public.assignments (
  id                      uuid primary key default gen_random_uuid(),
  lesson_id               uuid not null references public.lessons (id) on delete cascade,
  course_id               uuid not null,
  organization_id         uuid not null,
  title                   text not null check (char_length(btrim(title)) between 2 and 200),
  description             text check (char_length(description) <= 20000),   -- Markdown
  due_at                  timestamptz,
  max_score               numeric(6,2) not null default 100 check (max_score > 0 and max_score <= 1000),
  allow_text              boolean not null default true,
  allow_files             boolean not null default true,
  allowed_extensions      text[] not null default array['pdf','docx','pptx','xlsx','zip','png','jpg','jpeg','txt'],
  max_file_size_mb        integer not null default 10 check (max_file_size_mb between 1 and 5120),
  max_files               integer not null default 5  check (max_files between 1 and 20),
  allow_late_submissions  boolean not null default true,
  is_published            boolean not null default false,
  position                integer not null default 0 check (position >= 0),
  created_by              uuid references public.profiles (id) on delete set null,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  constraint assignments_some_format check (allow_text or allow_files),
  constraint assignments_extensions_present check (not allow_files or cardinality(allowed_extensions) > 0)
);
create index assignments_lesson_idx     on public.assignments (lesson_id, position);
create index assignments_course_due_idx on public.assignments (course_id, due_at);

-- ---------------------------------------------------------------------
-- O'quvchi faoliyati: progress, topshirishlar, fayllar, baholar
-- (bu jadvallarga mijoz to'g'ridan-to'g'ri yozmaydi — faqat RPC orqali)
-- ---------------------------------------------------------------------
create table public.lesson_progress (
  lesson_id               uuid not null references public.lessons (id) on delete cascade,
  student_id              uuid not null references public.profiles (id) on delete cascade,
  course_id               uuid not null,
  organization_id         uuid not null,
  video_position_seconds  integer not null default 0 check (video_position_seconds >= 0),
  video_duration_seconds  integer check (video_duration_seconds > 0),
  completed_at            timestamptz,
  first_viewed_at         timestamptz not null default now(),
  last_viewed_at          timestamptz not null default now(),
  primary key (lesson_id, student_id)
);
create index lesson_progress_student_course_idx on public.lesson_progress (student_id, course_id);
create index lesson_progress_course_idx         on public.lesson_progress (course_id);

-- Har bir urinish (attempt) — alohida qator. "Qayta ishlash kerak" dan
-- keyingi qayta topshirish yangi urinish yaratadi; tekshirilmagan ishni
-- muddatgacha joyida yangilash mumkin.
create table public.submissions (
  id               uuid primary key default gen_random_uuid(),
  assignment_id    uuid not null references public.assignments (id) on delete restrict,
  student_id       uuid not null references public.profiles (id) on delete cascade,
  course_id        uuid not null,
  organization_id  uuid not null,
  attempt_no       smallint not null default 1 check (attempt_no between 1 and 100),
  text_content     text check (char_length(text_content) <= 20000),
  status           public.submission_status not null default 'submitted',
  is_late          boolean not null default false,
  submitted_at     timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint submissions_attempt_key unique (assignment_id, student_id, attempt_no)
);
comment on column public.submissions.assignment_id is 'ON DELETE RESTRICT: o''quvchi ishlari bor topshiriqni (va uning darsi/kursini) tasodifan o''chirib bo''lmaydi.';
create unique index submissions_one_open_attempt
  on public.submissions (assignment_id, student_id) where status = 'submitted';
create index submissions_course_status_idx on public.submissions (course_id, status, submitted_at);
create index submissions_student_idx       on public.submissions (student_id, assignment_id);

create table public.submission_files (
  id               uuid primary key default gen_random_uuid(),
  submission_id    uuid not null references public.submissions (id) on delete cascade,
  assignment_id    uuid not null,
  student_id       uuid not null,
  course_id        uuid not null,
  organization_id  uuid not null,
  storage_path     text not null unique check (char_length(storage_path) <= 500),
  file_name        text not null check (char_length(file_name) between 1 and 255),
  mime_type        text check (char_length(mime_type) <= 200),
  size_bytes       bigint not null check (size_bytes > 0),
  created_at       timestamptz not null default now()
);
create index submission_files_submission_idx on public.submission_files (submission_id);

create table public.grades (
  id               uuid primary key default gen_random_uuid(),
  submission_id    uuid not null unique references public.submissions (id) on delete cascade,
  assignment_id    uuid not null,
  student_id       uuid not null,
  course_id        uuid not null,
  organization_id  uuid not null,
  decision         public.grade_decision not null,
  score            numeric(6,2) check (score >= 0),
  feedback         text check (char_length(feedback) <= 5000),
  graded_by        uuid references public.profiles (id) on delete set null,
  graded_at        timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint grades_score_required check (decision = 'needs_revision' or score is not null)
);
create index grades_course_student_idx on public.grades (course_id, student_id);

-- ---------------------------------------------------------------------
-- Audit log (o'zgartirilmaydi; markaz o'chirilsa ham saqlanadi)
-- ---------------------------------------------------------------------
create table public.audit_logs (
  id               bigint generated always as identity primary key,
  organization_id  uuid,                               -- FK ataylab yo'q: log markazdan uzoq yashaydi
  actor_id         uuid references public.profiles (id) on delete set null,
  actor_username   text,
  actor_role       public.user_role,
  action           text not null check (char_length(action) between 3 and 100),
  entity_type      text check (char_length(entity_type) <= 50),
  entity_id        text check (char_length(entity_id) <= 200),
  details          jsonb not null default '{}'::jsonb,
  ip               inet,
  user_agent       text check (char_length(user_agent) <= 500),
  created_at       timestamptz not null default now()
);
create index audit_logs_org_created_idx on public.audit_logs (organization_id, created_at desc);
create index audit_logs_actor_idx       on public.audit_logs (actor_id, created_at desc);
create index audit_logs_entity_idx      on public.audit_logs (entity_type, entity_id);

-- ---------------------------------------------------------------------
-- Login urinishlari (API orqali ko'rinmaydi — private sxemada)
-- ---------------------------------------------------------------------
create table private.login_attempts (
  id          bigint generated always as identity primary key,
  username    text not null,
  ip          inet,
  success     boolean not null,
  created_at  timestamptz not null default now()
);
create index login_attempts_username_idx on private.login_attempts (username, created_at desc);
create index login_attempts_ip_fail_idx  on private.login_attempts (ip, created_at desc) where not success;
