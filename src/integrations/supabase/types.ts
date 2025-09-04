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
    PostgrestVersion: "13.0.4"
  }
  public: {
    Tables: {
      agent_interactions: {
        Row: {
          agent_type: string
          context: Json | null
          created_at: string
          id: string
          message: Json
          session_id: string
        }
        Insert: {
          agent_type: string
          context?: Json | null
          created_at?: string
          id?: string
          message: Json
          session_id: string
        }
        Update: {
          agent_type?: string
          context?: Json | null
          created_at?: string
          id?: string
          message?: Json
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_interactions_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "marketing_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          created_at: string
          id: string
          is_default: boolean
          name: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          is_default?: boolean
          name: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_default?: boolean
          name?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      marketing_agent: {
        Row: {
          id: number
          message: Json
          session_id: string
        }
        Insert: {
          id?: number
          message: Json
          session_id: string
        }
        Update: {
          id?: number
          message?: Json
          session_id?: string
        }
        Relationships: []
      }
      marketing_contents: {
        Row: {
          content: Json
          created_at: string
          id: string
          planning_id: string | null
          platform: string | null
          session_id: string
          status: string
          title: string
          type: string
          updated_at: string
        }
        Insert: {
          content: Json
          created_at?: string
          id?: string
          planning_id?: string | null
          platform?: string | null
          session_id: string
          status?: string
          title: string
          type: string
          updated_at?: string
        }
        Update: {
          content?: Json
          created_at?: string
          id?: string
          planning_id?: string | null
          platform?: string | null
          session_id?: string
          status?: string
          title?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketing_contents_planning_id_fkey"
            columns: ["planning_id"]
            isOneToOne: false
            referencedRelation: "marketing_plannings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketing_contents_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "marketing_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_plannings: {
        Row: {
          content: Json
          created_at: string
          id: string
          session_id: string
          status: string
          updated_at: string
          version: number
        }
        Insert: {
          content: Json
          created_at?: string
          id?: string
          session_id: string
          status?: string
          updated_at?: string
          version?: number
        }
        Update: {
          content?: Json
          created_at?: string
          id?: string
          session_id?: string
          status?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "marketing_plannings_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "marketing_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      marketing_sessions: {
        Row: {
          created_at: string
          description: string | null
          id: string
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      permissions: {
        Row: {
          category: string
          created_at: string | null
          description: string | null
          id: string
          name: string
        }
        Insert: {
          category: string
          created_at?: string | null
          description?: string | null
          id?: string
          name: string
        }
        Update: {
          category?: string
          created_at?: string | null
          description?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          email: string | null
          id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          display_name?: string | null
          email?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          email?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      project_objectives: {
        Row: {
          created_at: string
          id: string
          objetivo: string
          project_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          objetivo: string
          project_id: string
        }
        Update: {
          created_at?: string
          id?: string
          objetivo?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_objectives_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_complete_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_objectives_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_preferences: {
        Row: {
          created_at: string
          estilo_comunicacao: string
          id: string
          project_id: string
        }
        Insert: {
          created_at?: string
          estilo_comunicacao: string
          id?: string
          project_id: string
        }
        Update: {
          created_at?: string
          estilo_comunicacao?: string
          id?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_preferences_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_complete_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_preferences_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_priorities: {
        Row: {
          created_at: string
          id: string
          prioridade: string
          project_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          prioridade: string
          project_id: string
        }
        Update: {
          created_at?: string
          id?: string
          prioridade?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_priorities_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_complete_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_priorities_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_roles: {
        Row: {
          assigned_by: string | null
          created_at: string | null
          custom_permissions: Json | null
          id: string
          project_id: string
          role: Database["public"]["Enums"]["project_role_enum"]
          updated_at: string | null
          user_id: string
        }
        Insert: {
          assigned_by?: string | null
          created_at?: string | null
          custom_permissions?: Json | null
          id?: string
          project_id: string
          role: Database["public"]["Enums"]["project_role_enum"]
          updated_at?: string | null
          user_id: string
        }
        Update: {
          assigned_by?: string | null
          created_at?: string | null
          custom_permissions?: Json | null
          id?: string
          project_id?: string
          role?: Database["public"]["Enums"]["project_role_enum"]
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_roles_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_complete_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_roles_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_scope_areas: {
        Row: {
          area: string
          created_at: string
          id: string
          project_id: string
        }
        Insert: {
          area: string
          created_at?: string
          id?: string
          project_id: string
        }
        Update: {
          area?: string
          created_at?: string
          id?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_scope_areas_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_complete_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_scope_areas_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_stages: {
        Row: {
          agentes_ia: string[] | null
          created_at: string
          descricao: string | null
          fim_previsto: string
          id: string
          inicio: string
          nome: string
          ordem: number
          project_id: string
          responsavel_email: string | null
        }
        Insert: {
          agentes_ia?: string[] | null
          created_at?: string
          descricao?: string | null
          fim_previsto: string
          id?: string
          inicio: string
          nome: string
          ordem?: number
          project_id: string
          responsavel_email?: string | null
        }
        Update: {
          agentes_ia?: string[] | null
          created_at?: string
          descricao?: string | null
          fim_previsto?: string
          id?: string
          inicio?: string
          nome?: string
          ordem?: number
          project_id?: string
          responsavel_email?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_stages_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_complete_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_stages_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_team_members: {
        Row: {
          cargo: string
          created_at: string
          email: string
          id: string
          nome: string
          papel: string
          project_id: string
        }
        Insert: {
          cargo: string
          created_at?: string
          email: string
          id?: string
          nome: string
          papel: string
          project_id: string
        }
        Update: {
          cargo?: string
          created_at?: string
          email?: string
          id?: string
          nome?: string
          papel?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_team_members_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_complete_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_team_members_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          cliente: string | null
          created_at: string
          descricao: string | null
          id: string
          nome: string
          status: string
          tipo_projeto: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          cliente?: string | null
          created_at?: string
          descricao?: string | null
          id?: string
          nome: string
          status?: string
          tipo_projeto?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          cliente?: string | null
          created_at?: string
          descricao?: string | null
          id?: string
          nome?: string
          status?: string
          tipo_projeto?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_invitations: {
        Row: {
          accepted_at: string | null
          created_at: string | null
          display_name: string | null
          email: string
          expires_at: string
          id: string
          invited_by: string
          project_assignments: Json | null
          status: string | null
          system_role: Database["public"]["Enums"]["app_role"] | null
          token: string
        }
        Insert: {
          accepted_at?: string | null
          created_at?: string | null
          display_name?: string | null
          email: string
          expires_at: string
          id?: string
          invited_by: string
          project_assignments?: Json | null
          status?: string | null
          system_role?: Database["public"]["Enums"]["app_role"] | null
          token: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string | null
          display_name?: string | null
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string
          project_assignments?: Json | null
          status?: string | null
          system_role?: Database["public"]["Enums"]["app_role"] | null
          token?: string
        }
        Relationships: []
      }
      user_invites: {
        Row: {
          accepted_at: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string
          role: Database["public"]["Enums"]["app_role"]
          token: string
        }
        Insert: {
          accepted_at?: string | null
          created_at?: string
          email: string
          expires_at: string
          id?: string
          invited_by: string
          role?: Database["public"]["Enums"]["app_role"]
          token: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string
          role?: Database["public"]["Enums"]["app_role"]
          token?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      project_complete_view: {
        Row: {
          cliente: string | null
          created_at: string | null
          descricao: string | null
          duration_days: number | null
          id: string | null
          nome: string | null
          objectives: Json | null
          preferences: Json | null
          priorities: Json | null
          project_end_date: string | null
          project_start_date: string | null
          scope_areas: Json | null
          stage_count: number | null
          stages: Json | null
          status: string | null
          team_count: number | null
          team_members: Json | null
          tipo_projeto: string | null
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          cliente?: string | null
          created_at?: string | null
          descricao?: string | null
          duration_days?: never
          id?: string | null
          nome?: string | null
          objectives?: never
          preferences?: never
          priorities?: never
          project_end_date?: never
          project_start_date?: never
          scope_areas?: never
          stage_count?: never
          stages?: never
          status?: string | null
          team_count?: never
          team_members?: never
          tipo_projeto?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          cliente?: string | null
          created_at?: string | null
          descricao?: string | null
          duration_days?: never
          id?: string | null
          nome?: string | null
          objectives?: never
          preferences?: never
          priorities?: never
          project_end_date?: never
          project_start_date?: never
          scope_areas?: never
          stage_count?: never
          stages?: never
          status?: string | null
          team_count?: never
          team_members?: never
          tipo_projeto?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      get_current_user_role: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["app_role"]
      }
      get_user_project_role: {
        Args: { project_id: string; user_id: string }
        Returns: Database["public"]["Enums"]["project_role_enum"]
      }
      has_project_permission: {
        Args: { permission_name: string; project_id: string; user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "user"
      project_role_enum: "owner" | "manager" | "member" | "viewer" | "guest"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      app_role: ["admin", "user"],
      project_role_enum: ["owner", "manager", "member", "viewer", "guest"],
    },
  },
} as const
