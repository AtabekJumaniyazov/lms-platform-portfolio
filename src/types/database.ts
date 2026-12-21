// Supabase tomonidan generatsiya qilingan turlar (public sxema).
// Yangilash: npx supabase gen types typescript --project-id <ref> > src/types/database.ts

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      announcements: {
        Row: {
          audience: string[]
          author_id: string | null
          body: string
          created_at: string
          group_ids: string[]
          id: string
          organization_id: string
          recipients: number
        }
        ComputedFields: never
        Insert: {
          audience: string[]
          author_id?: string | null
          body: string
          created_at?: string
          group_ids?: string[]
          id?: string
          organization_id: string
          recipients?: number
        }
        Update: {
          audience?: string[]
          author_id?: string | null
          body?: string
          created_at?: string
          group_ids?: string[]
          id?: string
          organization_id?: string
          recipients?: number
        }
        Relationships: [
          {
            foreignKeyName: "announcements_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcements_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          allowed_extensions: string[]
          attendance_edit_days: number
          id: boolean
          login_ip_max_failures: number
          login_lock_minutes: number
          login_max_failures: number
          max_upload_mb: number
          max_video_upload_mb: number
          platform_name: string
          updated_at: string
          updated_by: string | null
          video_complete_ratio: number
        }
        ComputedFields: never
        Insert: {
          allowed_extensions?: string[]
          attendance_edit_days?: number
          id?: boolean
          login_ip_max_failures?: number
          login_lock_minutes?: number
          login_max_failures?: number
          max_upload_mb?: number
          max_video_upload_mb?: number
          platform_name?: string
          updated_at?: string
          updated_by?: string | null
          video_complete_ratio?: number
        }
        Update: {
          allowed_extensions?: string[]
          attendance_edit_days?: number
          id?: boolean
          login_ip_max_failures?: number
          login_lock_minutes?: number
          login_max_failures?: number
          max_upload_mb?: number
          max_video_upload_mb?: number
          platform_name?: string
          updated_at?: string
          updated_by?: string | null
          video_complete_ratio?: number
        }
        Relationships: [
          {
            foreignKeyName: "app_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      arena_badges: {
        Row: {
          badge: string
          earned_at: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          badge: string
          earned_at?: string
          student_id: string
        }
        Update: {
          badge?: string
          earned_at?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "arena_badges_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      arena_group_codes: {
        Row: {
          code_hash: string
          group_id: string
          organization_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          code_hash: string
          group_id: string
          organization_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          code_hash?: string
          group_id?: string
          organization_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "arena_group_codes_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: true
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "arena_group_codes_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      arena_items: {
        Row: {
          data: NonNullable<Json>
          key: string
          kind: string
          position: number
          price: number
        }
        ComputedFields: never
        Insert: {
          data?: NonNullable<Json>
          key: string
          kind: string
          position?: number
          price: number
        }
        Update: {
          data?: NonNullable<Json>
          key?: string
          kind?: string
          position?: number
          price?: number
        }
        Relationships: []
      }
      arena_ledger: {
        Row: {
          coin_delta: number
          course_id: string | null
          created_at: string
          created_by: string | null
          id: number
          note: string | null
          organization_id: string
          reason: string
          ref: string | null
          student_id: string
          xp_delta: number
        }
        ComputedFields: never
        Insert: {
          coin_delta?: number
          course_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: never
          note?: string | null
          organization_id: string
          reason: string
          ref?: string | null
          student_id: string
          xp_delta?: number
        }
        Update: {
          coin_delta?: number
          course_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: never
          note?: string | null
          organization_id?: string
          reason?: string
          ref?: string | null
          student_id?: string
          xp_delta?: number
        }
        Relationships: [
          {
            foreignKeyName: "arena_ledger_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "arena_ledger_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      arena_problems: {
        Row: {
          author: string | null
          checker: string
          code: string
          coins: number
          constraint_rule: Json | null
          course_id: string
          created_at: string
          eps: number | null
          hint: string | null
          id: string
          input_spec: string | null
          memory_kb: number
          note: string | null
          organization_id: string
          output_spec: string | null
          position: number
          samples: NonNullable<Json>
          set_id: string
          source: string | null
          statement: string
          time_limit_ms: number
          title: string
          updated_at: string
          xp: number
        }
        ComputedFields: never
        Insert: {
          author?: string | null
          checker?: string
          code: string
          coins?: number
          constraint_rule?: Json | null
          course_id: string
          created_at?: string
          eps?: number | null
          hint?: string | null
          id?: string
          input_spec?: string | null
          memory_kb?: number
          note?: string | null
          organization_id: string
          output_spec?: string | null
          position: number
          samples?: NonNullable<Json>
          set_id: string
          source?: string | null
          statement: string
          time_limit_ms?: number
          title: string
          updated_at?: string
          xp?: number
        }
        Update: {
          author?: string | null
          checker?: string
          code?: string
          coins?: number
          constraint_rule?: Json | null
          course_id?: string
          created_at?: string
          eps?: number | null
          hint?: string | null
          id?: string
          input_spec?: string | null
          memory_kb?: number
          note?: string | null
          organization_id?: string
          output_spec?: string | null
          position?: number
          samples?: NonNullable<Json>
          set_id?: string
          source?: string | null
          statement?: string
          time_limit_ms?: number
          title?: string
          updated_at?: string
          xp?: number
        }
        Relationships: [
          {
            foreignKeyName: "arena_problems_set_id_fkey"
            columns: ["set_id"]
            isOneToOne: false
            referencedRelation: "arena_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      arena_profiles: {
        Row: {
          avatar: string
          best_streak: number
          coins: number
          frame: string
          freezes: number
          last_active_date: string | null
          last_run_at: string | null
          last_submit_at: string | null
          name_color: string
          organization_id: string
          streak: number
          student_id: string
          updated_at: string
          xp: number
          best_login_streak: number
          last_login_date: string | null
          login_streak: number
        }
        ComputedFields: never
        Insert: {
          avatar?: string
          best_streak?: number
          coins?: number
          frame?: string
          freezes?: number
          last_active_date?: string | null
          last_run_at?: string | null
          last_submit_at?: string | null
          name_color?: string
          organization_id: string
          streak?: number
          student_id: string
          updated_at?: string
          xp?: number
          best_login_streak?: number
          last_login_date?: string | null
          login_streak?: number
        }
        Update: {
          avatar?: string
          best_streak?: number
          coins?: number
          frame?: string
          freezes?: number
          last_active_date?: string | null
          last_run_at?: string | null
          last_submit_at?: string | null
          name_color?: string
          organization_id?: string
          streak?: number
          student_id?: string
          updated_at?: string
          xp?: number
          best_login_streak?: number
          last_login_date?: string | null
          login_streak?: number
        }
        Relationships: [
          {
            foreignKeyName: "arena_profiles_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      arena_progress: {
        Row: {
          attempts: number
          course_id: string
          failed_attempts: number
          hint_paid: boolean
          hint_unlocked_at: string | null
          organization_id: string
          problem_id: string
          set_id: string
          solved_at: string | null
          solved_language: string | null
          student_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          course_id: string
          failed_attempts?: number
          hint_paid?: boolean
          hint_unlocked_at?: string | null
          organization_id: string
          problem_id: string
          set_id: string
          solved_at?: string | null
          solved_language?: string | null
          student_id: string
        }
        Update: {
          attempts?: number
          course_id?: string
          failed_attempts?: number
          hint_paid?: boolean
          hint_unlocked_at?: string | null
          organization_id?: string
          problem_id?: string
          set_id?: string
          solved_at?: string | null
          solved_language?: string | null
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "arena_progress_problem_id_fkey"
            columns: ["problem_id"]
            isOneToOne: false
            referencedRelation: "arena_problems"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "arena_progress_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      arena_purchases: {
        Row: {
          created_at: string
          item_key: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          item_key: string
          student_id: string
        }
        Update: {
          created_at?: string
          item_key?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "arena_purchases_item_key_fkey"
            columns: ["item_key"]
            isOneToOne: false
            referencedRelation: "arena_items"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "arena_purchases_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      arena_sessions: {
        Row: {
          code_fail_at: string | null
          code_fails: number
          course_id: string
          ended_at: string | null
          ended_by: string | null
          exit_reason: string | null
          goal: number
          id: string
          last_seen_at: string
          locked_at: string | null
          organization_id: string
          set_id: string
          solved_count: number
          started_at: string
          strikes: number
          student_id: string
          violations: number
        }
        ComputedFields: never
        Insert: {
          code_fail_at?: string | null
          code_fails?: number
          course_id: string
          ended_at?: string | null
          ended_by?: string | null
          exit_reason?: string | null
          goal: number
          id?: string
          last_seen_at?: string
          locked_at?: string | null
          organization_id: string
          set_id: string
          solved_count?: number
          started_at?: string
          strikes?: number
          student_id: string
          violations?: number
        }
        Update: {
          code_fail_at?: string | null
          code_fails?: number
          course_id?: string
          ended_at?: string | null
          ended_by?: string | null
          exit_reason?: string | null
          goal?: number
          id?: string
          last_seen_at?: string
          locked_at?: string | null
          organization_id?: string
          set_id?: string
          solved_count?: number
          started_at?: string
          strikes?: number
          student_id?: string
          violations?: number
        }
        Relationships: [
          {
            foreignKeyName: "arena_sessions_ended_by_fkey"
            columns: ["ended_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "arena_sessions_set_id_fkey"
            columns: ["set_id"]
            isOneToOne: false
            referencedRelation: "arena_sets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "arena_sessions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      arena_sets: {
        Row: {
          course_id: string
          created_at: string
          description: string | null
          id: string
          is_published: boolean
          lesson_id: string | null
          lock_after_violations: number
          organization_id: string
          position: number
          quiz_assignment_id: string | null
          quiz_pass_percent: number
          session_goal: number
          slug: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          description?: string | null
          id?: string
          is_published?: boolean
          lesson_id?: string | null
          lock_after_violations?: number
          organization_id: string
          position?: number
          quiz_assignment_id?: string | null
          quiz_pass_percent?: number
          session_goal?: number
          slug: string
          title: string
          updated_at?: string
        }
        Update: {
          course_id?: string
          created_at?: string
          description?: string | null
          id?: string
          is_published?: boolean
          lesson_id?: string | null
          lock_after_violations?: number
          organization_id?: string
          position?: number
          quiz_assignment_id?: string | null
          quiz_pass_percent?: number
          session_goal?: number
          slug?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "arena_sets_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "arena_sets_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "arena_sets_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "arena_sets_quiz_assignment_id_fkey"
            columns: ["quiz_assignment_id"]
            isOneToOne: false
            referencedRelation: "assignments"
            referencedColumns: ["id"]
          },
        ]
      }
      arena_submissions: {
        Row: {
          coins_awarded: number
          course_id: string
          created_at: string
          failed_test: number | null
          id: string
          judged_at: string | null
          language: string
          memory_kb: number | null
          message: string | null
          organization_id: string
          passed: number | null
          problem_id: string
          session_id: string | null
          set_id: string
          source: string
          status: string
          student_id: string
          time_ms: number | null
          total: number | null
          xp_awarded: number
        }
        ComputedFields: never
        Insert: {
          coins_awarded?: number
          course_id: string
          created_at?: string
          failed_test?: number | null
          id?: string
          judged_at?: string | null
          language: string
          memory_kb?: number | null
          message?: string | null
          organization_id: string
          passed?: number | null
          problem_id: string
          session_id?: string | null
          set_id: string
          source: string
          status?: string
          student_id: string
          time_ms?: number | null
          total?: number | null
          xp_awarded?: number
        }
        Update: {
          coins_awarded?: number
          course_id?: string
          created_at?: string
          failed_test?: number | null
          id?: string
          judged_at?: string | null
          language?: string
          memory_kb?: number | null
          message?: string | null
          organization_id?: string
          passed?: number | null
          problem_id?: string
          session_id?: string | null
          set_id?: string
          source?: string
          status?: string
          student_id?: string
          time_ms?: number | null
          total?: number | null
          xp_awarded?: number
        }
        Relationships: [
          {
            foreignKeyName: "arena_submissions_problem_id_fkey"
            columns: ["problem_id"]
            isOneToOne: false
            referencedRelation: "arena_problems"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "arena_submissions_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "arena_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "arena_submissions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      arena_tests: {
        Row: {
          id: string
          input: string
          output: string
          position: number
          problem_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          input: string
          output: string
          position: number
          problem_id: string
        }
        Update: {
          id?: string
          input?: string
          output?: string
          position?: number
          problem_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "arena_tests_problem_id_fkey"
            columns: ["problem_id"]
            isOneToOne: false
            referencedRelation: "arena_problems"
            referencedColumns: ["id"]
          },
        ]
      }
      arena_violations: {
        Row: {
          course_id: string
          created_at: string
          id: number
          kind: string
          locked: boolean
          session_id: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          id?: never
          kind: string
          locked?: boolean
          session_id: string
          student_id: string
        }
        Update: {
          course_id?: string
          created_at?: string
          id?: never
          kind?: string
          locked?: boolean
          session_id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "arena_violations_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "arena_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      assignment_topics: {
        Row: {
          assignment_id: string
          course_id: string
          organization_id: string
          set_at: string
          set_by: string | null
          student_id: string
          topic: string
        }
        Insert: {
          assignment_id: string
          course_id: string
          organization_id: string
          set_at?: string
          set_by?: string | null
          student_id: string
          topic: string
        }
        Update: {
          assignment_id?: string
          course_id?: string
          organization_id?: string
          set_at?: string
          set_by?: string | null
          student_id?: string
          topic?: string
        }
        Relationships: []
      }
      assignments: {
        Row: {
          allow_files: boolean
          allow_late_submissions: boolean
          allow_text: boolean
          allowed_extensions: string[]
          course_id: string
          created_at: string
          created_by: string | null
          description: string | null
          due_at: string | null
          id: string
          is_published: boolean
          kind: string
          lesson_id: string
          max_attempts: number
          max_file_size_mb: number
          max_files: number
          max_score: number
          opens_at: string | null
          organization_id: string
          position: number
          questions_per_attempt: number | null
          show_answers: string
          shuffle_options: boolean
          shuffle_questions: boolean
          time_limit_minutes: number | null
          title: string
          updated_at: string
          proctored: boolean
          assessment: string | null
          quarter: number | null
          rubric: Json | null
        }
        ComputedFields: never
        Insert: {
          allow_files?: boolean
          allow_late_submissions?: boolean
          allow_text?: boolean
          allowed_extensions?: string[]
          course_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_at?: string | null
          id?: string
          is_published?: boolean
          kind?: string
          lesson_id: string
          max_attempts?: number
          max_file_size_mb?: number
          max_files?: number
          max_score?: number
          opens_at?: string | null
          organization_id: string
          position?: number
          questions_per_attempt?: number | null
          show_answers?: string
          shuffle_options?: boolean
          shuffle_questions?: boolean
          time_limit_minutes?: number | null
          title: string
          updated_at?: string
          proctored?: boolean
          assessment?: string | null
          quarter?: number | null
          rubric?: Json | null
        }
        Update: {
          allow_files?: boolean
          allow_late_submissions?: boolean
          allow_text?: boolean
          allowed_extensions?: string[]
          course_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_at?: string | null
          id?: string
          is_published?: boolean
          kind?: string
          lesson_id?: string
          max_attempts?: number
          max_file_size_mb?: number
          max_files?: number
          max_score?: number
          opens_at?: string | null
          organization_id?: string
          position?: number
          questions_per_attempt?: number | null
          show_answers?: string
          shuffle_options?: boolean
          shuffle_questions?: boolean
          time_limit_minutes?: number | null
          title?: string
          updated_at?: string
          proctored?: boolean
          assessment?: string | null
          quarter?: number | null
          rubric?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "assignments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance: {
        Row: {
          group_id: string
          marked_at: string
          marked_by: string | null
          note: string | null
          organization_id: string
          session_id: string
          status: Database["public"]["Enums"]["attendance_status"]
          student_id: string
        }
        ComputedFields: never
        Insert: {
          group_id: string
          marked_at?: string
          marked_by?: string | null
          note?: string | null
          organization_id: string
          session_id: string
          status: Database["public"]["Enums"]["attendance_status"]
          student_id: string
        }
        Update: {
          group_id?: string
          marked_at?: string
          marked_by?: string | null
          note?: string | null
          organization_id?: string
          session_id?: string
          status?: Database["public"]["Enums"]["attendance_status"]
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_marked_by_fkey"
            columns: ["marked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "class_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          actor_role: Database["public"]["Enums"]["user_role"] | null
          actor_username: string | null
          created_at: string
          details: NonNullable<Json>
          entity_id: string | null
          entity_type: string | null
          id: number
          ip: unknown
          organization_id: string | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_role?: Database["public"]["Enums"]["user_role"] | null
          actor_username?: string | null
          created_at?: string
          details?: NonNullable<Json>
          entity_id?: string | null
          entity_type?: string | null
          id?: never
          ip?: unknown
          organization_id?: string | null
          user_agent?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_role?: Database["public"]["Enums"]["user_role"] | null
          actor_username?: string | null
          created_at?: string
          details?: NonNullable<Json>
          entity_id?: string | null
          entity_type?: string | null
          id?: never
          ip?: unknown
          organization_id?: string | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      charge_adjustments: {
        Row: {
          amount: number
          group_id: string
          month: string
          organization_id: string
          reason: string
          set_at: string
          set_by: string | null
          student_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          group_id: string
          month: string
          organization_id: string
          reason: string
          set_at?: string
          set_by?: string | null
          student_id: string
        }
        Update: {
          amount?: number
          group_id?: string
          month?: string
          organization_id?: string
          reason?: string
          set_at?: string
          set_by?: string | null
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "charge_adjustments_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charge_adjustments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charge_adjustments_set_by_fkey"
            columns: ["set_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "charge_adjustments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      class_sessions: {
        Row: {
          cancel_reason: string | null
          created_at: string
          created_by: string | null
          ends_at: string
          group_id: string
          id: string
          is_extra: boolean
          is_modified: boolean
          occurrence_date: string | null
          organization_id: string
          room_id: string | null
          session_date: string
          slot_id: string | null
          starts_at: string
          status: Database["public"]["Enums"]["session_status"]
          topic: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cancel_reason?: string | null
          created_at?: string
          created_by?: string | null
          ends_at: string
          group_id: string
          id?: string
          is_extra?: boolean
          is_modified?: boolean
          occurrence_date?: string | null
          organization_id: string
          room_id?: string | null
          session_date: string
          slot_id?: string | null
          starts_at: string
          status?: Database["public"]["Enums"]["session_status"]
          topic?: string | null
          updated_at?: string
        }
        Update: {
          cancel_reason?: string | null
          created_at?: string
          created_by?: string | null
          ends_at?: string
          group_id?: string
          id?: string
          is_extra?: boolean
          is_modified?: boolean
          occurrence_date?: string | null
          organization_id?: string
          room_id?: string | null
          session_date?: string
          slot_id?: string | null
          starts_at?: string
          status?: Database["public"]["Enums"]["session_status"]
          topic?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_sessions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_sessions_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_sessions_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_sessions_slot_id_fkey"
            columns: ["slot_id"]
            isOneToOne: false
            referencedRelation: "schedule_slots"
            referencedColumns: ["id"]
          },
        ]
      }
      course_groups: {
        Row: {
          added_at: string
          added_by: string | null
          course_id: string
          group_id: string
          organization_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          added_by?: string | null
          course_id: string
          group_id: string
          organization_id: string
        }
        Update: {
          added_at?: string
          added_by?: string | null
          course_id?: string
          group_id?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_groups_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_groups_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_groups_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      course_teachers: {
        Row: {
          added_at: string
          added_by: string | null
          course_id: string
          organization_id: string
          teacher_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          added_by?: string | null
          course_id: string
          organization_id: string
          teacher_id: string
        }
        Update: {
          added_at?: string
          added_by?: string | null
          course_id?: string
          organization_id?: string
          teacher_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_teachers_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_teachers_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_teachers_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          cover_path: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          organization_id: string
          published_at: string | null
          status: Database["public"]["Enums"]["course_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cover_path?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          organization_id: string
          published_at?: string | null
          status?: Database["public"]["Enums"]["course_status"]
          title: string
          updated_at?: string
        }
        Update: {
          cover_path?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          organization_id?: string
          published_at?: string | null
          status?: Database["public"]["Enums"]["course_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "courses_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "courses_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      grades: {
        Row: {
          assignment_id: string
          course_id: string
          decision: Database["public"]["Enums"]["grade_decision"]
          feedback: string | null
          graded_at: string
          graded_by: string | null
          id: string
          organization_id: string
          score: number | null
          student_id: string
          submission_id: string
          updated_at: string
          rubric_checks: string[] | null
        }
        ComputedFields: never
        Insert: {
          assignment_id: string
          course_id: string
          decision: Database["public"]["Enums"]["grade_decision"]
          feedback?: string | null
          graded_at?: string
          graded_by?: string | null
          id?: string
          organization_id: string
          score?: number | null
          student_id: string
          submission_id: string
          updated_at?: string
          rubric_checks?: string[] | null
        }
        Update: {
          assignment_id?: string
          course_id?: string
          decision?: Database["public"]["Enums"]["grade_decision"]
          feedback?: string | null
          graded_at?: string
          graded_by?: string | null
          id?: string
          organization_id?: string
          score?: number | null
          student_id?: string
          submission_id?: string
          updated_at?: string
          rubric_checks?: string[] | null
        }
        Relationships: [
          {
            foreignKeyName: "grades_graded_by_fkey"
            columns: ["graded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grades_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: true
            referencedRelation: "submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      group_fees: {
        Row: {
          amount: number
          effective_month: string
          group_id: string
          organization_id: string
          set_at: string
          set_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          effective_month: string
          group_id: string
          organization_id: string
          set_at?: string
          set_by?: string | null
        }
        Update: {
          amount?: number
          effective_month?: string
          group_id?: string
          organization_id?: string
          set_at?: string
          set_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "group_fees_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_fees_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_fees_set_by_fkey"
            columns: ["set_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_member_periods: {
        Row: {
          ended_on: string | null
          group_id: string
          id: string
          organization_id: string
          started_on: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          ended_on?: string | null
          group_id: string
          id?: string
          organization_id: string
          started_on: string
          student_id: string
        }
        Update: {
          ended_on?: string | null
          group_id?: string
          id?: string
          organization_id?: string
          started_on?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_member_periods_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_member_periods_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_member_periods_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_members: {
        Row: {
          added_at: string
          added_by: string | null
          group_id: string
          member_role: Database["public"]["Enums"]["group_member_role"]
          organization_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          added_by?: string | null
          group_id: string
          member_role: Database["public"]["Enums"]["group_member_role"]
          organization_id: string
          user_id: string
        }
        Update: {
          added_at?: string
          added_by?: string | null
          group_id?: string
          member_role?: Database["public"]["Enums"]["group_member_role"]
          organization_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_members_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      groups: {
        Row: {
          class_label: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          name: string
          organization_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          class_label?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name: string
          organization_id: string
          updated_at?: string
        }
        Update: {
          class_label?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "groups_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "groups_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_materials: {
        Row: {
          course_id: string
          created_at: string
          created_by: string | null
          file_name: string | null
          id: string
          kind: Database["public"]["Enums"]["material_kind"]
          lesson_id: string
          mime_type: string | null
          organization_id: string
          position: number
          size_bytes: number | null
          storage_path: string | null
          title: string
          updated_at: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          created_by?: string | null
          file_name?: string | null
          id?: string
          kind: Database["public"]["Enums"]["material_kind"]
          lesson_id: string
          mime_type?: string | null
          organization_id: string
          position?: number
          size_bytes?: number | null
          storage_path?: string | null
          title: string
          updated_at?: string
          url?: string | null
        }
        Update: {
          course_id?: string
          created_at?: string
          created_by?: string | null
          file_name?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["material_kind"]
          lesson_id?: string
          mime_type?: string | null
          organization_id?: string
          position?: number
          size_bytes?: number | null
          storage_path?: string | null
          title?: string
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lesson_materials_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_materials_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_progress: {
        Row: {
          completed_at: string | null
          course_id: string
          first_viewed_at: string
          last_viewed_at: string
          lesson_id: string
          organization_id: string
          student_id: string
          video_duration_seconds: number | null
          video_position_seconds: number
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          course_id: string
          first_viewed_at?: string
          last_viewed_at?: string
          lesson_id: string
          organization_id: string
          student_id: string
          video_duration_seconds?: number | null
          video_position_seconds?: number
        }
        Update: {
          completed_at?: string | null
          course_id?: string
          first_viewed_at?: string
          last_viewed_at?: string
          lesson_id?: string
          organization_id?: string
          student_id?: string
          video_duration_seconds?: number | null
          video_position_seconds?: number
        }
        Relationships: [
          {
            foreignKeyName: "lesson_progress_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_progress_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lessons: {
        Row: {
          body: string | null
          course_id: string
          created_at: string
          created_by: string | null
          id: string
          is_published: boolean
          min_read_minutes: number | null
          organization_id: string
          position: number
          title: string
          topic_id: string
          updated_at: string
          video_path: string | null
          video_provider: Database["public"]["Enums"]["video_provider"]
          youtube_video_id: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          course_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_published?: boolean
          min_read_minutes?: number | null
          organization_id: string
          position?: number
          title: string
          topic_id: string
          updated_at?: string
          video_path?: string | null
          video_provider?: Database["public"]["Enums"]["video_provider"]
          youtube_video_id?: string | null
        }
        Update: {
          body?: string | null
          course_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_published?: boolean
          min_read_minutes?: number | null
          organization_id?: string
          position?: number
          title?: string
          topic_id?: string
          updated_at?: string
          video_path?: string | null
          video_provider?: Database["public"]["Enums"]["video_provider"]
          youtube_video_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lessons_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      modules: {
        Row: {
          course_id: string
          created_at: string
          description: string | null
          id: string
          organization_id: string
          position: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          description?: string | null
          id?: string
          organization_id: string
          position?: number
          title: string
          updated_at?: string
        }
        Update: {
          course_id?: string
          created_at?: string
          description?: string | null
          id?: string
          organization_id?: string
          position?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "modules_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          id: string
          name: string
          status: Database["public"]["Enums"]["org_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          status?: Database["public"]["Enums"]["org_status"]
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["org_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organizations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          group_id: string
          id: string
          method: Database["public"]["Enums"]["payment_method"]
          note: string | null
          number: number
          organization_id: string
          paid_on: string
          student_id: string
          void_reason: string | null
          voided_at: string | null
          voided_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          group_id: string
          id?: string
          method: Database["public"]["Enums"]["payment_method"]
          note?: string | null
          number?: never
          organization_id: string
          paid_on: string
          student_id: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          group_id?: string
          id?: string
          method?: Database["public"]["Enums"]["payment_method"]
          note?: string | null
          number?: never
          organization_id?: string
          paid_on?: string
          student_id?: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_voided_by_fkey"
            columns: ["voided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          created_by: string | null
          full_name: string
          id: string
          last_login_at: string | null
          locale: string
          must_change_password: boolean
          organization_id: string | null
          role: Database["public"]["Enums"]["user_role"]
          status: Database["public"]["Enums"]["user_status"]
          updated_at: string
          username: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          full_name: string
          id: string
          last_login_at?: string | null
          locale?: string
          must_change_password?: boolean
          organization_id?: string | null
          role: Database["public"]["Enums"]["user_role"]
          status?: Database["public"]["Enums"]["user_status"]
          updated_at?: string
          username: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          full_name?: string
          id?: string
          last_login_at?: string | null
          locale?: string
          must_change_password?: boolean
          organization_id?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          status?: Database["public"]["Enums"]["user_status"]
          updated_at?: string
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_attempts: {
        Row: {
          answers: NonNullable<Json>
          assignment_id: string
          attempt_no: number
          course_id: string
          deadline_at: string | null
          feedback: string | null
          graded_at: string | null
          graded_by: string | null
          id: string
          language: string | null
          needs_review: boolean
          option_orders: NonNullable<Json>
          organization_id: string
          question_ids: string[]
          results: NonNullable<Json>
          score: number | null
          started_at: string
          status: Database["public"]["Enums"]["quiz_attempt_status"]
          student_id: string
          submitted_at: string | null
          void_reason: string | null
          voided_at: string | null
          voided_by: string | null
          code_fail_at: string | null
          code_fails: number
          locked_at: string | null
          violations: number
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          assignment_id: string
          attempt_no: number
          course_id: string
          deadline_at?: string | null
          feedback?: string | null
          graded_at?: string | null
          graded_by?: string | null
          id?: string
          language?: string | null
          needs_review?: boolean
          option_orders?: NonNullable<Json>
          organization_id: string
          question_ids: string[]
          results?: NonNullable<Json>
          score?: number | null
          started_at?: string
          status?: Database["public"]["Enums"]["quiz_attempt_status"]
          student_id: string
          submitted_at?: string | null
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
          code_fail_at?: string | null
          code_fails?: number
          locked_at?: string | null
          violations?: number
        }
        Update: {
          answers?: NonNullable<Json>
          assignment_id?: string
          attempt_no?: number
          course_id?: string
          deadline_at?: string | null
          feedback?: string | null
          graded_at?: string | null
          graded_by?: string | null
          id?: string
          language?: string | null
          needs_review?: boolean
          option_orders?: NonNullable<Json>
          organization_id?: string
          question_ids?: string[]
          results?: NonNullable<Json>
          score?: number | null
          started_at?: string
          status?: Database["public"]["Enums"]["quiz_attempt_status"]
          student_id?: string
          submitted_at?: string | null
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
          code_fail_at?: string | null
          code_fails?: number
          locked_at?: string | null
          violations?: number
        }
        Relationships: [
          {
            foreignKeyName: "quiz_attempts_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quiz_attempts_graded_by_fkey"
            columns: ["graded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quiz_attempts_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quiz_attempts_voided_by_fkey"
            columns: ["voided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_questions: {
        Row: {
          answer: Json | null
          assignment_id: string
          course_id: string
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["quiz_question_kind"]
          language: string | null
          options: NonNullable<Json>
          organization_id: string
          points: number
          position: number
          prompt: string
        }
        ComputedFields: never
        Insert: {
          answer?: Json | null
          assignment_id: string
          course_id: string
          created_at?: string
          id?: string
          kind: Database["public"]["Enums"]["quiz_question_kind"]
          language?: string | null
          options?: NonNullable<Json>
          organization_id: string
          points: number
          position?: number
          prompt: string
        }
        Update: {
          answer?: Json | null
          assignment_id?: string
          course_id?: string
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["quiz_question_kind"]
          language?: string | null
          options?: NonNullable<Json>
          organization_id?: string
          points?: number
          position?: number
          prompt?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_questions_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "assignments"
            referencedColumns: ["id"]
          },
        ]
      }
      rooms: {
        Row: {
          capacity: number | null
          created_at: string
          created_by: string | null
          id: string
          name: string
          organization_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          capacity?: number | null
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          organization_id: string
          updated_at?: string
        }
        Update: {
          capacity?: number | null
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rooms_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rooms_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      schedule_slots: {
        Row: {
          created_at: string
          created_by: string | null
          ends_at: string
          group_id: string
          id: string
          organization_id: string
          room_id: string | null
          starts_at: string
          updated_at: string
          valid_from: string
          valid_until: string | null
          weekday: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          ends_at: string
          group_id: string
          id?: string
          organization_id: string
          room_id?: string | null
          starts_at: string
          updated_at?: string
          valid_from: string
          valid_until?: string | null
          weekday: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          ends_at?: string
          group_id?: string
          id?: string
          organization_id?: string
          room_id?: string | null
          starts_at?: string
          updated_at?: string
          valid_from?: string
          valid_until?: string | null
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "schedule_slots_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_slots_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_slots_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      student_discounts: {
        Row: {
          effective_month: string
          group_id: string
          kind: string
          organization_id: string
          reason: string | null
          set_at: string
          set_by: string | null
          student_id: string
          value: number
        }
        ComputedFields: never
        Insert: {
          effective_month: string
          group_id: string
          kind: string
          organization_id: string
          reason?: string | null
          set_at?: string
          set_by?: string | null
          student_id: string
          value: number
        }
        Update: {
          effective_month?: string
          group_id?: string
          kind?: string
          organization_id?: string
          reason?: string | null
          set_at?: string
          set_by?: string | null
          student_id?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "student_discounts_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_discounts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_discounts_set_by_fkey"
            columns: ["set_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_discounts_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      submission_files: {
        Row: {
          assignment_id: string
          course_id: string
          created_at: string
          file_name: string
          id: string
          mime_type: string | null
          organization_id: string
          size_bytes: number
          storage_path: string
          student_id: string
          submission_id: string
        }
        ComputedFields: never
        Insert: {
          assignment_id: string
          course_id: string
          created_at?: string
          file_name: string
          id?: string
          mime_type?: string | null
          organization_id: string
          size_bytes: number
          storage_path: string
          student_id: string
          submission_id: string
        }
        Update: {
          assignment_id?: string
          course_id?: string
          created_at?: string
          file_name?: string
          id?: string
          mime_type?: string | null
          organization_id?: string
          size_bytes?: number
          storage_path?: string
          student_id?: string
          submission_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "submission_files_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      submissions: {
        Row: {
          assignment_id: string
          attempt_no: number
          course_id: string
          id: string
          is_late: boolean
          organization_id: string
          status: Database["public"]["Enums"]["submission_status"]
          student_id: string
          submitted_at: string
          text_content: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignment_id: string
          attempt_no?: number
          course_id: string
          id?: string
          is_late?: boolean
          organization_id: string
          status?: Database["public"]["Enums"]["submission_status"]
          student_id: string
          submitted_at?: string
          text_content?: string | null
          updated_at?: string
        }
        Update: {
          assignment_id?: string
          attempt_no?: number
          course_id?: string
          id?: string
          is_late?: boolean
          organization_id?: string
          status?: Database["public"]["Enums"]["submission_status"]
          student_id?: string
          submitted_at?: string
          text_content?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "submissions_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "submissions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_links: {
        Row: {
          chat_id: number
          created_at: string
          created_by: string | null
          id: string
          kind: string
          language: string
          muted: string[]
          organization_id: string | null
          profile_id: string
          tg_name: string | null
          tg_username: string | null
        }
        ComputedFields: never
        Insert: {
          chat_id: number
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          language?: string
          muted?: string[]
          organization_id?: string | null
          profile_id: string
          tg_name?: string | null
          tg_username?: string | null
        }
        Update: {
          chat_id?: number
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          language?: string
          muted?: string[]
          organization_id?: string | null
          profile_id?: string
          tg_name?: string | null
          tg_username?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "telegram_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_links_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_links_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      topics: {
        Row: {
          course_id: string
          created_at: string
          description: string | null
          id: string
          module_id: string
          organization_id: string
          position: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          description?: string | null
          id?: string
          module_id: string
          organization_id: string
          position?: number
          title: string
          updated_at?: string
        }
        Update: {
          course_id?: string
          created_at?: string
          description?: string | null
          id?: string
          module_id?: string
          organization_id?: string
          position?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "topics_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "modules"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      allow_username_change: {
        Args: { p_user_id: string; p_username: string }
        Returns: undefined
      }
      activity_report: {
        Args: {
          p_course_id?: string
          p_from: string
          p_group_id?: string
          p_student_id?: string
          p_to: string
        }
        Returns: Json
      }
      add_class_session: {
        Args: {
          p_date: string
          p_ends_at: string
          p_group_id: string
          p_room_id?: string
          p_starts_at: string
        }
        Returns: string
      }
      add_outline_item: {
        Args: {
          p_description?: string
          p_kind: string
          p_parent_id: string
          p_title: string
        }
        Returns: string
      }
      admin_flag_password_reset: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      admin_set_user_status: {
        Args: {
          p_status: Database["public"]["Enums"]["user_status"]
          p_user_id: string
        }
        Returns: undefined
      }
      admin_update_user: {
        Args: { p_full_name: string; p_user_id: string }
        Returns: undefined
      }
      announcement_list: { Args: Record<PropertyKey, never>; Returns: Json }
      arena_award: {
        Args: {
          p_coins: number
          p_course_id: string
          p_note: string
          p_student_id: string
        }
        Returns: undefined
      }
      arena_begin_run: { Args: { p_problem_id: string }; Returns: undefined }
      arena_begin_submission: {
        Args: { p_language: string; p_problem_id: string; p_source: string }
        Returns: string
      }
      arena_buy: { Args: { p_item_key: string }; Returns: Json }
      arena_equip: { Args: { p_item_key: string }; Returns: undefined }
      arena_daily_checkin: { Args: Record<PropertyKey, never>; Returns: Json }
      arena_exit: {
        Args: { p_code?: string; p_session_id: string }
        Returns: string
      }
      arena_finish_submission: {
        Args: {
          p_failed_test?: number
          p_memory_kb?: number
          p_message?: string
          p_passed: number
          p_status: string
          p_submission_id: string
          p_time_ms?: number
          p_total: number
        }
        Returns: Json
      }
      arena_group_codes_status: { Args: { p_course_id: string }; Returns: Json }
      arena_import_pack: { Args: { p_pack: Json }; Returns: Json }
      arena_judge_payload: { Args: { p_submission_id: string }; Returns: Json }
      arena_leaderboard: {
        Args: { p_course_id: string; p_group_id?: string; p_period?: string }
        Returns: Json
      }
      arena_matrix: {
        Args: { p_group_id?: string; p_set_id: string }
        Returns: Json
      }
      arena_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      arena_pack_status: { Args: { p_course_title: string }; Returns: Json }
      arena_reset_scope: { Args: { p_student_id: string }; Returns: Json }
      arena_reset_student: {
        Args: { p_apply?: boolean; p_from_set_id: string; p_student_id: string }
        Returns: Json
      }
      arena_set_group_code: {
        Args: { p_code: string; p_group_id: string }
        Returns: undefined
      }
      arena_set_view: { Args: { p_set_id: string }; Returns: Json }
      arena_staff_session: {
        Args: { p_action: string; p_session_id: string }
        Returns: undefined
      }
      arena_staff_sets: { Args: Record<PropertyKey, never>; Returns: Json }
      arena_start_session: { Args: { p_set_id: string }; Returns: string }
      arena_unlock: {
        Args: { p_code: string; p_session_id: string }
        Returns: boolean
      }
      arena_unlock_hint: { Args: { p_problem_id: string }; Returns: string }
      arena_violation: {
        Args: { p_kind: string; p_session_id: string }
        Returns: Json
      }
      arena_weekly_run: { Args: Record<PropertyKey, never>; Returns: Json }
      arena_weekly_winners_view: { Args: Record<PropertyKey, never>; Returns: Json }
      can_view_assignment: { Args: { p_assignment_id: string }; Returns: boolean }
      quiz_answers_export: { Args: { p_assignment_id: string }; Returns: Json }
      assessment_journal: { Args: { p_course_id: string; p_quarter: number }; Returns: Json }
      assignment_duplicate_files: { Args: { p_assignment_id: string }; Returns: Json }
      assert_can_create_user: {
        Args: {
          p_organization_id: string
          p_role: Database["public"]["Enums"]["user_role"]
        }
        Returns: undefined
      }
      assert_can_manage_user: {
        Args: { p_user_id: string }
        Returns: Database["public"]["Enums"]["user_role"]
      }
      assignment_stats: {
        Args: { p_course_id: string }
        Returns: {
          assignment_id: string
          average_score: number
          graded: number
          needs_revision: number
          pending: number
          students: number
        }[]
      }
      attendance_overview: { Args: { p_days?: number }; Returns: Json }
      audit_log_search: {
        Args: {
          p_category?: string
          p_from?: string
          p_limit?: number
          p_offset?: number
          p_organization_id?: string
          p_search?: string[]
          p_to?: string
        }
        Returns: Json
      }
      cancel_class_session: {
        Args: { p_reason?: string; p_session_id: string }
        Returns: undefined
      }
      cancel_day: { Args: { p_date: string; p_reason?: string }; Returns: Json }
      complete_lesson: { Args: { p_lesson_id: string }; Returns: undefined }
      course_content_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          course_id: string
          lessons: number
          modules: number
          published_lessons: number
          topics: number
        }[]
      }
      course_gradebook: { Args: { p_course_id: string }; Returns: Json }
      course_report: {
        Args: { p_course_id: string; p_group_id?: string }
        Returns: Json
      }
      create_course: {
        Args: {
          p_description?: string
          p_group_ids?: string[]
          p_organization_id: string
          p_teacher_ids?: string[]
          p_title: string
        }
        Returns: string
      }
      create_parent_invites: { Args: { p_group_id: string }; Returns: Json }
      create_telegram_code: {
        Args: { p_kind: string; p_student_id?: string }
        Returns: string
      }
      custom_access_token_hook: { Args: { event: Json }; Returns: Json }
      delete_class_session: {
        Args: { p_session_id: string }
        Returns: undefined
      }
      delete_schedule_slot: { Args: { p_slot_id: string }; Returns: undefined }
      delete_telegram_link: { Args: { p_link_id: string }; Returns: undefined }
      duplicate_quiz: { Args: { p_assignment_id: string }; Returns: string }
      ensure_sessions: {
        Args: { p_from: string; p_group_id?: string; p_to: string }
        Returns: undefined
      }
      grade_with_rubric: {
        Args: { p_checks: string[]; p_feedback?: string; p_submission_id: string }
        Returns: string
      }
      grade_quiz_attempt: {
        Args: { p_attempt_id: string; p_feedback?: string; p_scores: Json }
        Returns: number
      }
      grade_submission: {
        Args: {
          p_decision: Database["public"]["Enums"]["grade_decision"]
          p_feedback?: string
          p_score?: number
          p_submission_id: string
        }
        Returns: string
      }
      group_attendance: {
        Args: { p_from: string; p_group_id: string; p_to: string }
        Returns: Json
      }
      group_report: {
        Args: { p_course_id?: string; p_group_id: string }
        Returns: Json
      }
      log_audit_event: {
        Args: {
          p_action: string
          p_actor_id: string
          p_details?: Json
          p_entity_id: string
          p_entity_type: string
          p_ip?: unknown
          p_organization_id: string
          p_user_agent?: string
        }
        Returns: undefined
      }
      login_guard: {
        Args: { p_ip: unknown; p_username: string }
        Returns: number
      }
      login_record: {
        Args: { p_ip: unknown; p_success: boolean; p_username: string }
        Returns: undefined
      }
      my_assignments: {
        Args: Record<PropertyKey, never>
        Returns: {
          allow_late_submissions: boolean
          assignment_id: string
          attempt_no: number
          course_id: string
          course_title: string
          due_at: string
          graded_at: string
          is_late: boolean
          lesson_id: string
          lesson_title: string
          max_score: number
          score: number
          status: Database["public"]["Enums"]["submission_status"]
          submission_id: string
          submitted_at: string
          title: string
        }[]
      }
      my_course_progress: {
        Args: Record<PropertyKey, never>
        Returns: {
          completed_lessons: number
          course_id: string
          last_viewed_at: string
          next_lesson_id: string
          total_lessons: number
        }[]
      }
      exam_close: { Args: { p_assignment_id: string }; Returns: undefined }
      exam_hide: { Args: { p_assignment_id: string }; Returns: undefined }
      exam_open: { Args: { p_assignment_id: string; p_minutes: number }; Returns: string }
      judge_usage_add: { Args: { p_runs: number }; Returns: undefined }
      judge_usage_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      my_lesson_read_minutes: {
        Args: { p_lesson_id: string }
        Returns: number | null
      }
      my_quiz: { Args: { p_assignment_id: string }; Returns: Json }
      organization_member_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          active_users: number
          admins: number
          organization_id: string
          students: number
          teachers: number
          total_users: number
        }[]
      }
      payment_list: {
        Args: {
          p_from: string
          p_group_id?: string
          p_include_voided?: boolean
          p_to: string
        }
        Returns: Json
      }
      payment_receipt: { Args: { p_payment_id: string }; Returns: Json }
      platform_stats: { Args: { p_days?: number }; Returns: Json }
      quiz_staff_unlock: { Args: { p_attempt_id: string }; Returns: undefined }
      quiz_unlock: { Args: { p_attempt_id: string; p_code: string }; Returns: boolean }
      quiz_violation: { Args: { p_attempt_id: string; p_kind: string }; Returns: Json }
      quiz_attempt_view: { Args: { p_attempt_id: string }; Returns: Json }
      quiz_results: { Args: { p_assignment_id: string }; Returns: Json }
      read_time_lessons: { Args: Record<PropertyKey, never>; Returns: Json }
      record_lesson_progress: {
        Args: {
          p_duration_seconds?: number
          p_lesson_id: string
          p_position_seconds?: number
        }
        Returns: Json
      }
      record_payment: {
        Args: {
          p_amount: number
          p_group_id: string
          p_method: Database["public"]["Enums"]["payment_method"]
          p_note?: string
          p_paid_on: string
          p_student_id: string
        }
        Returns: Json
      }
      reorder_items: {
        Args: { p_ids: string[]; p_kind: string; p_parent_id: string }
        Returns: undefined
      }
      restore_class_session: {
        Args: { p_session_id: string }
        Returns: undefined
      }
      save_attendance: {
        Args: { p_marks: Json; p_session_id: string; p_topic?: string }
        Returns: Json
      }
      save_quiz: {
        Args: { p_assignment_id: string; p_questions: Json }
        Returns: number
      }
      save_quiz_answers: {
        Args: { p_answers: Json; p_attempt_id: string }
        Returns: Json
      }
      save_schedule_slot: {
        Args: {
          p_ends_at: string
          p_group_id: string
          p_room_id?: string
          p_slot_id: string
          p_starts_at: string
          p_valid_from?: string
          p_valid_until?: string
          p_weekday: number
        }
        Returns: string
      }
      schedule_sessions: {
        Args: {
          p_from: string
          p_group_id?: string
          p_room_id?: string
          p_teacher_id?: string
          p_to: string
        }
        Returns: Json
      }
      send_announcement: {
        Args: { p_audience: string[]; p_body: string; p_group_ids: string[] }
        Returns: Json
      }
      session_detail: { Args: { p_session_id: string }; Returns: Json }
      set_assignment_topic: {
        Args: { p_assignment_id: string; p_student_id: string; p_topic: string }
        Returns: undefined
      }
      set_charge_adjustment: {
        Args: {
          p_amount: number
          p_group_id: string
          p_month: string
          p_reason: string
          p_student_id: string
        }
        Returns: undefined
      }
      set_course_groups: {
        Args: { p_course_id: string; p_group_ids: string[] }
        Returns: undefined
      }
      set_course_teachers: {
        Args: { p_course_id: string; p_teacher_ids: string[] }
        Returns: undefined
      }
      set_group_fee: {
        Args: { p_amount: number; p_from_month: string; p_group_id: string }
        Returns: undefined
      }
      set_lesson_read_minutes: {
        Args: { p_lesson_id: string; p_minutes: number | null }
        Returns: undefined
      }
      set_student_discount: {
        Args: {
          p_from_month: string
          p_group_id: string
          p_kind: string
          p_reason: string
          p_student_id: string
          p_value: number
        }
        Returns: undefined
      }
      set_student_read_minutes: {
        Args: { p_lesson_id: string | null; p_minutes: number | null; p_student_id: string }
        Returns: undefined
      }
      set_telegram_muted: {
        Args: { p_link_id: string; p_muted: string[] }
        Returns: undefined
      }
      start_quiz: {
        Args: { p_assignment_id: string; p_language?: string }
        Returns: string
      }
      student_attendance: {
        Args: { p_from: string; p_student_id: string; p_to: string }
        Returns: Json
      }
      student_report: { Args: { p_student_id: string }; Returns: Json }
      staff_today: { Args: { p_date?: string; p_group_id: string }; Returns: Json }
      student_read_times: { Args: { p_student_id: string }; Returns: Json }
      student_tuition: { Args: { p_student_id: string }; Returns: Json }
      submission_inbox: {
        Args: {
          p_assignment_id?: string
          p_course_id?: string
          p_limit?: number
          p_offset?: number
          p_search?: string[]
          p_status?: string
        }
        Returns: {
          assignment_id: string
          assignment_title: string
          attempt_no: number
          course_id: string
          course_title: string
          due_at: string
          graded_at: string
          is_late: boolean
          lesson_title: string
          max_score: number
          score: number
          status: Database["public"]["Enums"]["submission_status"]
          student_id: string
          student_name: string
          student_username: string
          submission_id: string
          submitted_at: string
          total_count: number
        }[]
      }
      submit_assignment: {
        Args: {
          p_assignment_id: string
          p_files?: Json
          p_text_content?: string
        }
        Returns: Json
      }
      submit_quiz: {
        Args: { p_answers?: Json; p_attempt_id: string }
        Returns: Json
      }
      telegram_chat: { Args: { p_chat_id: number }; Returns: Json }
      telegram_claim: { Args: { p_limit?: number }; Returns: Json }
      telegram_daily: { Args: { p_force?: boolean }; Returns: Json }
      telegram_overview: { Args: { p_search?: string }; Returns: Json }
      telegram_redeem: {
        Args: {
          p_chat_id: number
          p_code: string
          p_language: string
          p_name: string
          p_username: string
        }
        Returns: Json
      }
      telegram_report: {
        Args: { p_blocked: number[]; p_failed: Json; p_sent: number[] }
        Returns: undefined
      }
      telegram_set_language: {
        Args: { p_chat_id: number; p_language: string }
        Returns: number
      }
      telegram_toggle: {
        Args: { p_category: string; p_chat_id: number; p_link_id: string }
        Returns: boolean
      }
      telegram_unlink_chat: { Args: { p_chat_id: number }; Returns: number }
      tuition_debtors: { Args: { p_group_id?: string }; Returns: Json }
      tuition_month: {
        Args: { p_group_id?: string; p_month: string }
        Returns: Json
      }
      tuition_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      update_class_session: {
        Args: {
          p_date: string
          p_ends_at: string
          p_room_id?: string
          p_session_id: string
          p_starts_at: string
        }
        Returns: undefined
      }
      void_payment: {
        Args: { p_payment_id: string; p_reason: string }
        Returns: undefined
      }
      void_quiz_attempt: {
        Args: { p_attempt_id: string; p_reason: string }
        Returns: undefined
      }
    }
    Enums: {
      attendance_status: "present" | "late" | "absent" | "excused"
      course_status: "draft" | "published"
      grade_decision: "graded" | "needs_revision"
      group_member_role: "teacher" | "student"
      material_kind: "file" | "link"
      org_status: "active" | "suspended"
      payment_method: "cash" | "card" | "transfer"
      quiz_attempt_status: "in_progress" | "submitted" | "graded"
      quiz_question_kind: "single" | "multiple" | "short" | "open"
      session_status: "scheduled" | "cancelled"
      submission_status: "submitted" | "graded" | "needs_revision"
      user_role: "super_admin" | "admin" | "teacher" | "student"
      user_status: "active" | "blocked" | "archived"
      video_provider: "none" | "youtube" | "upload"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      attendance_status: ["present", "late", "absent", "excused"],
      course_status: ["draft", "published"],
      grade_decision: ["graded", "needs_revision"],
      group_member_role: ["teacher", "student"],
      material_kind: ["file", "link"],
      org_status: ["active", "suspended"],
      payment_method: ["cash", "card", "transfer"],
      quiz_attempt_status: ["in_progress", "submitted", "graded"],
      quiz_question_kind: ["single", "multiple", "short", "open"],
      session_status: ["scheduled", "cancelled"],
      submission_status: ["submitted", "graded", "needs_revision"],
      user_role: ["super_admin", "admin", "teacher", "student"],
      user_status: ["active", "blocked", "archived"],
      video_provider: ["none", "youtube", "upload"],
    },
  },
} as const
