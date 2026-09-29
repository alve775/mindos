export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      daily_checkins: {
        Row: {
          id: string
          user_id: string
          date: string
          mood: number
          stress: number
          energy: number
          sleep_hours: number
          anxiety: number | null
          tags: string[] | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          date: string
          mood: number
          stress: number
          energy: number
          sleep_hours: number
          anxiety?: number | null
          tags?: string[] | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          date?: string
          mood?: number
          stress?: number
          energy?: number
          sleep_hours?: number
          anxiety?: number | null
          tags?: string[] | null
          created_at?: string
          updated_at?: string
        }
      }
      journal_entries: {
        Row: {
          id: string
          user_id: string
          entry_date: string
          title: string | null
          content: string
          mood: number | null
          tags: string[] | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          entry_date: string
          title?: string | null
          content: string
          mood?: number | null
          tags?: string[] | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          entry_date?: string
          title?: string | null
          content?: string
          mood?: number | null
          tags?: string[] | null
          created_at?: string
          updated_at?: string
        }
      }
      tasks: {
        Row: {
          id: string
          user_id: string
          title: string
          category: string | null
          priority: number | null
          due_date: string | null
          estimated_minutes: number | null
          status: 'todo' | 'doing' | 'done' | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          title: string
          category?: string | null
          priority?: number | null
          due_date?: string | null
          estimated_minutes?: number | null
          status?: 'todo' | 'doing' | 'done' | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          title?: string
          category?: string | null
          priority?: number | null
          due_date?: string | null
          estimated_minutes?: number | null
          status?: 'todo' | 'doing' | 'done' | null
          created_at?: string
          updated_at?: string
        }
      }
      focus_sessions: {
        Row: {
          id: string
          user_id: string
          task_id: string | null
          start_time: string
          end_time: string
          planned_minutes: number
          actual_minutes: number
          distraction_count: number | null
          perceived_difficulty: number | null
          perceived_focus: number | null
          break_count: number | null
          notes: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          task_id?: string | null
          start_time: string
          end_time: string
          planned_minutes: number
          actual_minutes: number
          distraction_count?: number | null
          perceived_difficulty?: number | null
          perceived_focus?: number | null
          break_count?: number | null
          notes?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          task_id?: string | null
          start_time?: string
          end_time?: string
          planned_minutes?: number
          actual_minutes?: number
          distraction_count?: number | null
          perceived_difficulty?: number | null
          perceived_focus?: number | null
          break_count?: number | null
          notes?: string | null
          created_at?: string
        }
      }
      computed_daily_metrics: {
        Row: {
          id: string
          user_id: string
          date: string
          total_focus_minutes: number | null
          avg_difficulty: number | null
          avg_focus: number | null
          total_distractions: number | null
          load_score: number | null
          explanation: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          date: string
          total_focus_minutes?: number | null
          avg_difficulty?: number | null
          avg_focus?: number | null
          total_distractions?: number | null
          load_score?: number | null
          explanation?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          date?: string
          total_focus_minutes?: number | null
          avg_difficulty?: number | null
          avg_focus?: number | null
          total_distractions?: number | null
          load_score?: number | null
          explanation?: string | null
          created_at?: string
          updated_at?: string
        }
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}
