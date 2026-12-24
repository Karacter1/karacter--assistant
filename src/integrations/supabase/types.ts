export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

type Relationship = {
  foreignKeyName: string
  columns: string[]
  isOneToOne: boolean
  referencedRelation: string
  referencedColumns: string[]
}

type Table<Row, Insert, Update, Relationships extends Relationship[] = []> = {
  Row: Row
  Insert: Insert
  Update: Update
  Relationships: Relationships
}

export type AssistantTaskStatus =
  | "queued"
  | "in_progress"
  | "blocked"
  | "completed"
  | "cancelled"

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      action_audit: Table<
        {
          action_id: string
          conversation_id: string | null
          created_at: string
          event_type: string
          id: string
          outcome_summary: string | null
          service_key: string | null
          summary: string
          user_id: string
        },
        {
          action_id: string
          conversation_id?: string | null
          created_at?: string
          event_type: string
          id?: string
          outcome_summary?: string | null
          service_key?: string | null
          summary: string
          user_id?: string
        },
        {
          action_id?: string
          conversation_id?: string | null
          created_at?: string
          event_type?: string
          id?: string
          outcome_summary?: string | null
          service_key?: string | null
          summary?: string
          user_id?: string
        },
        [
          {
            foreignKeyName: "action_audit_conversation_owner_fk"
            columns: ["conversation_id", "user_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "action_audit_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      >
      assistant_tasks: Table<
        {
          created_at: string
          details: string
          id: string
          status: AssistantTaskStatus
          title: string
          updated_at: string
          user_id: string
        },
        {
          details?: string
          title: string
        },
        {
          details?: string
          status?: AssistantTaskStatus
          title?: string
        },
        [
          {
            foreignKeyName: "assistant_tasks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      >
      connected_services: Table<
        {
          account_label: string | null
          auth_type: string
          created_at: string
          display_name: string
          id: string
          last_verified_at: string | null
          scopes: string[]
          service_key: string
          status: string
          updated_at: string
          user_id: string
        },
        {
          account_label?: string | null
          auth_type: string
          created_at?: string
          display_name: string
          id?: string
          last_verified_at?: string | null
          scopes?: string[]
          service_key: string
          status?: string
          updated_at?: string
          user_id?: string
        },
        {
          account_label?: string | null
          auth_type?: string
          created_at?: string
          display_name?: string
          id?: string
          last_verified_at?: string | null
          scopes?: string[]
          service_key?: string
          status?: string
          updated_at?: string
          user_id?: string
        },
        [
          {
            foreignKeyName: "connected_services_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      >
      conversations: Table<
        {
          created_at: string
          duration_seconds: number | null
          ended_at: string | null
          gateway_usage_seconds: number | null
          id: string
          session_type: string
          started_at: string
          status: string
          user_id: string
          voice_id: string
        },
        {
          created_at?: string
          duration_seconds?: number | null
          ended_at?: string | null
          gateway_usage_seconds?: number | null
          id?: string
          session_type: string
          started_at?: string
          status?: string
          user_id?: string
          voice_id?: string
        },
        {
          created_at?: string
          duration_seconds?: number | null
          ended_at?: string | null
          gateway_usage_seconds?: number | null
          id?: string
          session_type?: string
          started_at?: string
          status?: string
          user_id?: string
          voice_id?: string
        },
        [
          {
            foreignKeyName: "conversations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      >
      messages: Table<
        {
          content: string
          conversation_id: string
          created_at: string
          id: string
          source: string
          speaker: string
          user_id: string
        },
        {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          source: string
          speaker: string
          user_id?: string
        },
        {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          source?: string
          speaker?: string
          user_id?: string
        },
        [
          {
            foreignKeyName: "messages_conversation_owner_fk"
            columns: ["conversation_id", "user_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      >
      profiles: Table<
        {
          created_at: string
          full_name: string | null
          id: string
          preferred_voice: string
          suggestions_enabled: boolean
          updated_at: string
        },
        {
          created_at?: string
          full_name?: string | null
          id: string
          preferred_voice?: string
          suggestions_enabled?: boolean
          updated_at?: string
        },
        {
          created_at?: string
          full_name?: string | null
          id?: string
          preferred_voice?: string
          suggestions_enabled?: boolean
          updated_at?: string
        }
      >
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
    Enums: {},
  },
} as const
