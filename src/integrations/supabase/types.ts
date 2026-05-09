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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      agent_chat_messages: {
        Row: {
          agent_id: string
          content: string
          created_at: string | null
          id: string
          project_id: string
          role: string
          selected_documents: string[] | null
          user_id: string
        }
        Insert: {
          agent_id: string
          content: string
          created_at?: string | null
          id?: string
          project_id: string
          role: string
          selected_documents?: string[] | null
          user_id: string
        }
        Update: {
          agent_id?: string
          content?: string
          created_at?: string | null
          id?: string
          project_id?: string
          role?: string
          selected_documents?: string[] | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_chat_messages_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_chat_messages_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_complete_view"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "agent_chat_messages_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_documents: {
        Row: {
          agent_id: string
          content: string
          created_at: string
          document_type: string
          id: string
          metadata: Json | null
          project_action_id: string | null
          project_id: string
          status: string | null
          title: string
          updated_at: string
        }
        Insert: {
          agent_id: string
          content: string
          created_at?: string
          document_type?: string
          id?: string
          metadata?: Json | null
          project_action_id?: string | null
          project_id: string
          status?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          agent_id?: string
          content?: string
          created_at?: string
          document_type?: string
          id?: string
          metadata?: Json | null
          project_action_id?: string | null
          project_id?: string
          status?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_documents_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_documents_project_action_id_fkey"
            columns: ["project_action_id"]
            isOneToOne: false
            referencedRelation: "project_actions"
            referencedColumns: ["id"]
          },
        ]
      }
      agents: {
        Row: {
          agent_type: string
          capabilities: string[] | null
          category: string
          color: string | null
          created_at: string
          created_by: string | null
          description: string | null
          external_prompts: Json | null
          icon: string | null
          icone_url: string | null
          id: string
          is_plus: boolean
          name: string
          plus_dependencies: string[] | null
          project_id: string | null
          prompt: string | null
          status: string
          updated_at: string
        }
        Insert: {
          agent_type?: string
          capabilities?: string[] | null
          category: string
          color?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          external_prompts?: Json | null
          icon?: string | null
          icone_url?: string | null
          id?: string
          is_plus?: boolean
          name: string
          plus_dependencies?: string[] | null
          project_id?: string | null
          prompt?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          agent_type?: string
          capabilities?: string[] | null
          category?: string
          color?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          external_prompts?: Json | null
          icon?: string | null
          icone_url?: string | null
          id?: string
          is_plus?: boolean
          name?: string
          plus_dependencies?: string[] | null
          project_id?: string | null
          prompt?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agents_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agents_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_complete_view"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "agents_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_rate_limit_tracker: {
        Row: {
          created_at: string
          id: string
          minute_bucket: string
          request_count: number
        }
        Insert: {
          created_at?: string
          id?: string
          minute_bucket: string
          request_count?: number
        }
        Update: {
          created_at?: string
          id?: string
          minute_bucket?: string
          request_count?: number
        }
        Relationships: []
      }
      ai_request_queue: {
        Row: {
          attempts: number
          completed_at: string | null
          created_at: string
          error: string | null
          function_name: string
          function_type: string
          id: string
          max_attempts: number
          payload: Json
          priority: number
          result: Json | null
          started_at: string | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          attempts?: number
          completed_at?: string | null
          created_at?: string
          error?: string | null
          function_name: string
          function_type: string
          id?: string
          max_attempts?: number
          payload?: Json
          priority?: number
          result?: Json | null
          started_at?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          attempts?: number
          completed_at?: string | null
          created_at?: string
          error?: string | null
          function_name?: string
          function_type?: string
          id?: string
          max_attempts?: number
          payload?: Json
          priority?: number
          result?: Json | null
          started_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      auth_logs: {
        Row: {
          created_at: string
          email: string
          event_type: string
          id: string
          ip_address: string | null
          user_agent: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string
          email: string
          event_type: string
          id?: string
          ip_address?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          event_type?: string
          id?: string
          ip_address?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      client_brand_kits: {
        Row: {
          accent_color: string | null
          client_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          design_prompt: string | null
          font_body: string | null
          font_heading: string | null
          id: string
          logo_url: string | null
          name: string
          primary_color: string | null
          reference_files: Json
          secondary_color: string | null
          updated_at: string
        }
        Insert: {
          accent_color?: string | null
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          design_prompt?: string | null
          font_body?: string | null
          font_heading?: string | null
          id?: string
          logo_url?: string | null
          name: string
          primary_color?: string | null
          reference_files?: Json
          secondary_color?: string | null
          updated_at?: string
        }
        Update: {
          accent_color?: string | null
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          design_prompt?: string | null
          font_body?: string | null
          font_heading?: string | null
          id?: string
          logo_url?: string | null
          name?: string
          primary_color?: string | null
          reference_files?: Json
          secondary_color?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_brand_kits_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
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
        }
        Insert: {
          created_at?: string
          id?: string
          is_default?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_default?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      document_center_files: {
        Row: {
          business_unit: string | null
          created_at: string
          file_path: string
          file_size: number | null
          file_type: string | null
          folder_id: string | null
          id: string
          industry: string | null
          is_recent: boolean | null
          modified_by: string | null
          name: string
          updated_at: string
        }
        Insert: {
          business_unit?: string | null
          created_at?: string
          file_path: string
          file_size?: number | null
          file_type?: string | null
          folder_id?: string | null
          id?: string
          industry?: string | null
          is_recent?: boolean | null
          modified_by?: string | null
          name: string
          updated_at?: string
        }
        Update: {
          business_unit?: string | null
          created_at?: string
          file_path?: string
          file_size?: number | null
          file_type?: string | null
          folder_id?: string | null
          id?: string
          industry?: string | null
          is_recent?: boolean | null
          modified_by?: string | null
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_center_files_folder_id_fkey"
            columns: ["folder_id"]
            isOneToOne: false
            referencedRelation: "document_center_folders"
            referencedColumns: ["id"]
          },
        ]
      }
      document_center_folders: {
        Row: {
          business_unit: string | null
          created_at: string
          created_by: string | null
          id: string
          industry: string | null
          name: string
          parent_id: string | null
          updated_at: string
        }
        Insert: {
          business_unit?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          industry?: string | null
          name: string
          parent_id?: string | null
          updated_at?: string
        }
        Update: {
          business_unit?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          industry?: string | null
          name?: string
          parent_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_center_folders_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "document_center_folders"
            referencedColumns: ["id"]
          },
        ]
      }
      document_notifications: {
        Row: {
          created_at: string
          document_id: string
          id: string
          notification_type: string
          project_id: string
          read_at: string | null
          recipient_id: string
          rejection_reason: string | null
          sender_id: string
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          document_id: string
          id?: string
          notification_type: string
          project_id: string
          read_at?: string | null
          recipient_id: string
          rejection_reason?: string | null
          sender_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          document_id?: string
          id?: string
          notification_type?: string
          project_id?: string
          read_at?: string | null
          recipient_id?: string
          rejection_reason?: string | null
          sender_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_notifications_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "agent_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_notifications_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_complete_view"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "document_notifications_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          content: string
          created_at: string
          document_type: string
          embedding: string | null
          id: number
          metadata: Json
          project_id: string | null
          updated_at: string
        }
        Insert: {
          content: string
          created_at?: string
          document_type?: string
          embedding?: string | null
          id?: number
          metadata?: Json
          project_id?: string | null
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          document_type?: string
          embedding?: string | null
          id?: number
          metadata?: Json
          project_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "documents_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_complete_view"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "documents_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      kanban: {
        Row: {
          created_at: string
          id: string
          name: string
          project_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          project_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          project_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "kanban_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_complete_view"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "kanban_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      kanban_columns: {
        Row: {
          color: string | null
          created_at: string
          id: string
          kanban_id: string
          position: number
          title: string
          updated_at: string
        }
        Insert: {
          color?: string | null
          created_at?: string
          id?: string
          kanban_id: string
          position?: number
          title: string
          updated_at?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          id?: string
          kanban_id?: string
          position?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "kanban_columns_kanban_id_fkey"
            columns: ["kanban_id"]
            isOneToOne: false
            referencedRelation: "kanban"
            referencedColumns: ["id"]
          },
        ]
      }
      kanban_tasks: {
        Row: {
          color: string | null
          column_id: string
          created_at: string
          description: string | null
          id: string
          position: number
          priority: string
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          color?: string | null
          column_id: string
          created_at?: string
          description?: string | null
          id?: string
          position?: number
          priority?: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          color?: string | null
          column_id?: string
          created_at?: string
          description?: string | null
          id?: string
          position?: number
          priority?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "kanban_tasks_column_id_fkey"
            columns: ["column_id"]
            isOneToOne: false
            referencedRelation: "kanban_columns"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_chat_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          role: string
          session_id: string
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          role: string
          session_id: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          role?: string
          session_id?: string
          user_id?: string
        }
        Relationships: []
      }
      knowledge_chat_sessions: {
        Row: {
          created_at: string
          id: string
          session_id: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          session_id: string
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          session_id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      marketing_documents: {
        Row: {
          category: string
          content: string | null
          created_at: string
          file_path: string | null
          file_size: number | null
          file_type: string | null
          id: string
          metadata: Json | null
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          category?: string
          content?: string | null
          created_at?: string
          file_path?: string | null
          file_size?: number | null
          file_type?: string | null
          id?: string
          metadata?: Json | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string
          content?: string | null
          created_at?: string
          file_path?: string | null
          file_size?: number | null
          file_type?: string | null
          id?: string
          metadata?: Json | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      marketing_notifications: {
        Row: {
          created_at: string
          description: string | null
          id: string
          notification_type: string
          read_at: string | null
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          notification_type?: string
          read_at?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          notification_type?: string
          read_at?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      marketing_plans: {
        Row: {
          briefing_data: Json | null
          content: string
          created_at: string
          id: string
          session_id: string
          status: string
          title: string
          type: string
          updated_at: string
          user_id: string
        }
        Insert: {
          briefing_data?: Json | null
          content: string
          created_at?: string
          id?: string
          session_id: string
          status?: string
          title: string
          type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          briefing_data?: Json | null
          content?: string
          created_at?: string
          id?: string
          session_id?: string
          status?: string
          title?: string
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      message_block_members: {
        Row: {
          added_by: string | null
          block_id: string
          id: string
          joined_at: string
          position_x: number | null
          position_y: number | null
          user_id: string
        }
        Insert: {
          added_by?: string | null
          block_id: string
          id?: string
          joined_at?: string
          position_x?: number | null
          position_y?: number | null
          user_id: string
        }
        Update: {
          added_by?: string | null
          block_id?: string
          id?: string
          joined_at?: string
          position_x?: number | null
          position_y?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_block_members_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "message_blocks"
            referencedColumns: ["id"]
          },
        ]
      }
      message_blocks: {
        Row: {
          color: string | null
          created_at: string
          created_by: string | null
          description: string | null
          icon: string | null
          id: string
          is_general: boolean | null
          name: string
          position_x: number | null
          position_y: number | null
          project_id: string
          updated_at: string
        }
        Insert: {
          color?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          is_general?: boolean | null
          name: string
          position_x?: number | null
          position_y?: number | null
          project_id: string
          updated_at?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          is_general?: boolean | null
          name?: string
          position_x?: number | null
          position_y?: number | null
          project_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_blocks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_complete_view"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "message_blocks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      message_embeddings: {
        Row: {
          created_at: string
          embedding: string | null
          id: string
          message_id: string
        }
        Insert: {
          created_at?: string
          embedding?: string | null
          id?: string
          message_id: string
        }
        Update: {
          created_at?: string
          embedding?: string | null
          id?: string
          message_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_embeddings_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      message_notifications: {
        Row: {
          block_id: string
          created_at: string
          id: string
          message_id: string
          read_at: string | null
          user_id: string
        }
        Insert: {
          block_id: string
          created_at?: string
          id?: string
          message_id: string
          read_at?: string | null
          user_id: string
        }
        Update: {
          block_id?: string
          created_at?: string
          id?: string
          message_id?: string
          read_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_notifications_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "message_blocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_notifications_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          block_id: string
          content: string
          created_at: string
          id: string
          metadata: Json | null
          updated_at: string
          user_id: string
        }
        Insert: {
          block_id: string
          content: string
          created_at?: string
          id?: string
          metadata?: Json | null
          updated_at?: string
          user_id: string
        }
        Update: {
          block_id?: string
          content?: string
          created_at?: string
          id?: string
          metadata?: Json | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "message_blocks"
            referencedColumns: ["id"]
          },
        ]
      }
      methodologies: {
        Row: {
          color: string | null
          created_at: string
          description: string | null
          icon: string | null
          icon_url: string | null
          id: string
          name: string
          order_index: number
          updated_at: string
        }
        Insert: {
          color?: string | null
          created_at?: string
          description?: string | null
          icon?: string | null
          icon_url?: string | null
          id?: string
          name: string
          order_index?: number
          updated_at?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          description?: string | null
          icon?: string | null
          icon_url?: string | null
          id?: string
          name?: string
          order_index?: number
          updated_at?: string
        }
        Relationships: []
      }
      mind_maps: {
        Row: {
          created_at: string
          custom_prompt: string | null
          edges: Json
          id: string
          nodes: Json
          project_id: string
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          custom_prompt?: string | null
          edges?: Json
          id?: string
          nodes?: Json
          project_id: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          custom_prompt?: string | null
          edges?: Json
          id?: string
          nodes?: Json
          project_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "mind_maps_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_complete_view"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "mind_maps_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      moda_chat_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          job_id: string
          metadata: Json
          role: string
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          job_id: string
          metadata?: Json
          role: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          job_id?: string
          metadata?: Json
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "moda_chat_messages_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "moda_slide_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      moda_slide_jobs: {
        Row: {
          created_at: string
          error: string | null
          exports: Json | null
          id: string
          moda_canvas_id: string | null
          moda_conversation_id: string | null
          moda_job_id: string
          model_tier: string | null
          number_of_slides: number | null
          project_id: string | null
          prompt: string
          result: Json | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          error?: string | null
          exports?: Json | null
          id?: string
          moda_canvas_id?: string | null
          moda_conversation_id?: string | null
          moda_job_id: string
          model_tier?: string | null
          number_of_slides?: number | null
          project_id?: string | null
          prompt: string
          result?: Json | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          error?: string | null
          exports?: Json | null
          id?: string
          moda_canvas_id?: string | null
          moda_conversation_id?: string | null
          moda_job_id?: string
          model_tier?: string | null
          number_of_slides?: number | null
          project_id?: string | null
          prompt?: string
          result?: Json | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "moda_slide_jobs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_complete_view"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "moda_slide_jobs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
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
          bio: string | null
          cargo: string | null
          created_at: string
          display_name: string | null
          email: string | null
          foto_perfil: string | null
          id: string
          updated_at: string
          user_role: Database["public"]["Enums"]["user_role"] | null
          user_type: Database["public"]["Enums"]["user_type"] | null
        }
        Insert: {
          bio?: string | null
          cargo?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          foto_perfil?: string | null
          id: string
          updated_at?: string
          user_role?: Database["public"]["Enums"]["user_role"] | null
          user_type?: Database["public"]["Enums"]["user_type"] | null
        }
        Update: {
          bio?: string | null
          cargo?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          foto_perfil?: string | null
          id?: string
          updated_at?: string
          user_role?: Database["public"]["Enums"]["user_role"] | null
          user_type?: Database["public"]["Enums"]["user_type"] | null
        }
        Relationships: []
      }
      project_actions: {
        Row: {
          agent_id: string
          approved_at: string | null
          approved_by: string | null
          completed_at: string | null
          created_at: string
          description: string | null
          estimated_duration: string | null
          external_research_type: string | null
          id: string
          priority: string
          project_id: string
          required_info: string[] | null
          stage_id: string | null
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          agent_id: string
          approved_at?: string | null
          approved_by?: string | null
          completed_at?: string | null
          created_at?: string
          description?: string | null
          estimated_duration?: string | null
          external_research_type?: string | null
          id?: string
          priority?: string
          project_id: string
          required_info?: string[] | null
          stage_id?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          agent_id?: string
          approved_at?: string | null
          approved_by?: string | null
          completed_at?: string | null
          created_at?: string
          description?: string | null
          estimated_duration?: string | null
          external_research_type?: string | null
          id?: string
          priority?: string
          project_id?: string
          required_info?: string[] | null
          stage_id?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_project_actions_projects"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_complete_view"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "fk_project_actions_projects"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_actions_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_actions_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "project_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      project_agents: {
        Row: {
          agent_id: string
          assigned_at: string | null
          created_at: string
          id: string
          last_activity: string | null
          progress_percentage: number | null
          project_id: string
          results_generated: number | null
          status: string
          updated_at: string
        }
        Insert: {
          agent_id: string
          assigned_at?: string | null
          created_at?: string
          id?: string
          last_activity?: string | null
          progress_percentage?: number | null
          project_id: string
          results_generated?: number | null
          status?: string
          updated_at?: string
        }
        Update: {
          agent_id?: string
          assigned_at?: string | null
          created_at?: string
          id?: string
          last_activity?: string | null
          progress_percentage?: number | null
          project_id?: string
          results_generated?: number | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_agents_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
        ]
      }
      project_chat_messages: {
        Row: {
          attachments: Json | null
          content: string
          created_at: string
          id: string
          role: string
          session_id: string
        }
        Insert: {
          attachments?: Json | null
          content: string
          created_at?: string
          id?: string
          role: string
          session_id: string
        }
        Update: {
          attachments?: Json | null
          content?: string
          created_at?: string
          id?: string
          role?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_chat_messages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "project_chat_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      project_chat_sessions: {
        Row: {
          created_at: string
          id: string
          project_id: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          project_id: string
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          project_id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_chat_sessions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_complete_view"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "project_chat_sessions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_deliverable_assignees: {
        Row: {
          created_at: string
          deliverable_id: string
          id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          deliverable_id: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          deliverable_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_deliverable_assignees_deliverable_id_fkey"
            columns: ["deliverable_id"]
            isOneToOne: false
            referencedRelation: "project_deliverables"
            referencedColumns: ["id"]
          },
        ]
      }
      project_deliverables: {
        Row: {
          color: string | null
          completion_percentage: number
          created_at: string
          description: string | null
          due_date: string | null
          icon: string | null
          icon_url: string | null
          id: string
          methodology_id: string | null
          name: string
          order: number
          project_id: string
          sharepoint_folder_id: string | null
          status: Database["public"]["Enums"]["progress_status"]
          template_category_id: string | null
          updated_at: string
        }
        Insert: {
          color?: string | null
          completion_percentage?: number
          created_at?: string
          description?: string | null
          due_date?: string | null
          icon?: string | null
          icon_url?: string | null
          id?: string
          methodology_id?: string | null
          name: string
          order?: number
          project_id: string
          sharepoint_folder_id?: string | null
          status?: Database["public"]["Enums"]["progress_status"]
          template_category_id?: string | null
          updated_at?: string
        }
        Update: {
          color?: string | null
          completion_percentage?: number
          created_at?: string
          description?: string | null
          due_date?: string | null
          icon?: string | null
          icon_url?: string | null
          id?: string
          methodology_id?: string | null
          name?: string
          order?: number
          project_id?: string
          sharepoint_folder_id?: string | null
          status?: Database["public"]["Enums"]["progress_status"]
          template_category_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_deliverables_methodology_id_fkey"
            columns: ["methodology_id"]
            isOneToOne: false
            referencedRelation: "methodologies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_deliverables_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_complete_view"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "project_deliverables_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_deliverables_template_category_id_fkey"
            columns: ["template_category_id"]
            isOneToOne: false
            referencedRelation: "stage_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      project_document_chunks: {
        Row: {
          chunk_index: number
          content: string
          created_at: string
          document_id: string
          embedding: string | null
          id: string
          metadata: Json
          project_id: string
          token_count: number | null
        }
        Insert: {
          chunk_index: number
          content: string
          created_at?: string
          document_id: string
          embedding?: string | null
          id?: string
          metadata?: Json
          project_id: string
          token_count?: number | null
        }
        Update: {
          chunk_index?: number
          content?: string
          created_at?: string
          document_id?: string
          embedding?: string | null
          id?: string
          metadata?: Json
          project_id?: string
          token_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "project_document_chunks_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "project_uploaded_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_document_chunks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_complete_view"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "project_document_chunks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_files: {
        Row: {
          created_at: string
          deliverable_id: string | null
          description: string | null
          file_name: string
          file_path: string
          file_size: number | null
          file_type: string | null
          file_url: string
          id: string
          project_id: string
          task_id: string | null
          updated_at: string
          uploaded_by: string
        }
        Insert: {
          created_at?: string
          deliverable_id?: string | null
          description?: string | null
          file_name: string
          file_path: string
          file_size?: number | null
          file_type?: string | null
          file_url: string
          id?: string
          project_id: string
          task_id?: string | null
          updated_at?: string
          uploaded_by: string
        }
        Update: {
          created_at?: string
          deliverable_id?: string | null
          description?: string | null
          file_name?: string
          file_path?: string
          file_size?: number | null
          file_type?: string | null
          file_url?: string
          id?: string
          project_id?: string
          task_id?: string | null
          updated_at?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_files_deliverable_id_fkey"
            columns: ["deliverable_id"]
            isOneToOne: false
            referencedRelation: "project_deliverables"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_files_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_complete_view"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "project_files_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_files_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "project_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      project_methodologies: {
        Row: {
          created_at: string
          id: string
          methodology_id: string
          project_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          methodology_id: string
          project_id: string
        }
        Update: {
          created_at?: string
          id?: string
          methodology_id?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_methodologies_methodology_id_fkey"
            columns: ["methodology_id"]
            isOneToOne: false
            referencedRelation: "methodologies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_methodologies_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_complete_view"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "project_methodologies_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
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
            referencedColumns: ["project_id"]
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
            referencedColumns: ["project_id"]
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
            referencedColumns: ["project_id"]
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
            referencedColumns: ["project_id"]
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
            referencedColumns: ["project_id"]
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
      project_slides: {
        Row: {
          created_at: string
          created_by: string | null
          custom_prompt: string | null
          id: string
          project_id: string
          slides: Json
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          custom_prompt?: string | null
          id?: string
          project_id: string
          slides?: Json
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          custom_prompt?: string | null
          id?: string
          project_id?: string
          slides?: Json
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_slides_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_complete_view"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "project_slides_project_id_fkey"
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
          completed_at: string | null
          completion_percentage: number | null
          created_at: string
          descricao: string | null
          fim_previsto: string
          id: string
          inicio: string
          nome: string
          ordem: number
          project_id: string
          responsavel_email: string | null
          status: Database["public"]["Enums"]["progress_status"] | null
        }
        Insert: {
          agentes_ia?: string[] | null
          completed_at?: string | null
          completion_percentage?: number | null
          created_at?: string
          descricao?: string | null
          fim_previsto: string
          id?: string
          inicio: string
          nome: string
          ordem?: number
          project_id: string
          responsavel_email?: string | null
          status?: Database["public"]["Enums"]["progress_status"] | null
        }
        Update: {
          agentes_ia?: string[] | null
          completed_at?: string | null
          completion_percentage?: number | null
          created_at?: string
          descricao?: string | null
          fim_previsto?: string
          id?: string
          inicio?: string
          nome?: string
          ordem?: number
          project_id?: string
          responsavel_email?: string | null
          status?: Database["public"]["Enums"]["progress_status"] | null
        }
        Relationships: [
          {
            foreignKeyName: "project_stages_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_complete_view"
            referencedColumns: ["project_id"]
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
      project_task_assignees: {
        Row: {
          created_at: string
          id: string
          task_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          task_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          task_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_task_assignees_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "project_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      project_tasks: {
        Row: {
          assignee_id: string | null
          color: string | null
          created_at: string
          deliverable_id: string | null
          description: string | null
          end_date: string | null
          estimated_time: string | null
          icon: string | null
          id: string
          is_external: boolean
          is_plus: boolean
          name: string
          order: number
          project_id: string
          scoring_criteria: string | null
          scoring_value: number | null
          scoring_weight: number | null
          sharepoint_folder_id: string | null
          start_date: string | null
          status: Database["public"]["Enums"]["progress_status"]
          template_agent_id: string | null
          template_stage_id: string | null
          updated_at: string
        }
        Insert: {
          assignee_id?: string | null
          color?: string | null
          created_at?: string
          deliverable_id?: string | null
          description?: string | null
          end_date?: string | null
          estimated_time?: string | null
          icon?: string | null
          id?: string
          is_external?: boolean
          is_plus?: boolean
          name: string
          order?: number
          project_id: string
          scoring_criteria?: string | null
          scoring_value?: number | null
          scoring_weight?: number | null
          sharepoint_folder_id?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["progress_status"]
          template_agent_id?: string | null
          template_stage_id?: string | null
          updated_at?: string
        }
        Update: {
          assignee_id?: string | null
          color?: string | null
          created_at?: string
          deliverable_id?: string | null
          description?: string | null
          end_date?: string | null
          estimated_time?: string | null
          icon?: string | null
          id?: string
          is_external?: boolean
          is_plus?: boolean
          name?: string
          order?: number
          project_id?: string
          scoring_criteria?: string | null
          scoring_value?: number | null
          scoring_weight?: number | null
          sharepoint_folder_id?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["progress_status"]
          template_agent_id?: string | null
          template_stage_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_tasks_deliverable_id_fkey"
            columns: ["deliverable_id"]
            isOneToOne: false
            referencedRelation: "project_deliverables"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_tasks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_complete_view"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "project_tasks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_tasks_template_agent_id_fkey"
            columns: ["template_agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_tasks_template_stage_id_fkey"
            columns: ["template_stage_id"]
            isOneToOne: false
            referencedRelation: "stages"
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
            referencedColumns: ["project_id"]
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
      project_types: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_default: boolean
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_default?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_default?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      project_uploaded_documents: {
        Row: {
          content: string | null
          created_at: string
          embedding: string | null
          extraction_error: string | null
          extraction_status: string
          file_path: string
          file_size: number
          file_type: string
          id: string
          metadata: Json | null
          page_count: number | null
          processed_chunks: number | null
          project_id: string
          title: string
          total_chunks: number | null
          updated_at: string
          user_id: string
        }
        Insert: {
          content?: string | null
          created_at?: string
          embedding?: string | null
          extraction_error?: string | null
          extraction_status?: string
          file_path: string
          file_size: number
          file_type: string
          id?: string
          metadata?: Json | null
          page_count?: number | null
          processed_chunks?: number | null
          project_id: string
          title: string
          total_chunks?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string | null
          created_at?: string
          embedding?: string | null
          extraction_error?: string | null
          extraction_status?: string
          file_path?: string
          file_size?: number
          file_type?: string
          id?: string
          metadata?: Json | null
          page_count?: number | null
          processed_chunks?: number | null
          project_id?: string
          title?: string
          total_chunks?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_uploaded_documents_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_complete_view"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "project_uploaded_documents_project_id_fkey"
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
          pm_po_id: string | null
          progress_percentage: number | null
          sharepoint_client_folder_id: string | null
          sharepoint_drive_id: string | null
          sharepoint_folder_id: string | null
          sharepoint_setup_folder_id: string | null
          sharepoint_structure_version: string
          sharepoint_year_folder_id: string | null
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
          pm_po_id?: string | null
          progress_percentage?: number | null
          sharepoint_client_folder_id?: string | null
          sharepoint_drive_id?: string | null
          sharepoint_folder_id?: string | null
          sharepoint_setup_folder_id?: string | null
          sharepoint_structure_version?: string
          sharepoint_year_folder_id?: string | null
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
          pm_po_id?: string | null
          progress_percentage?: number | null
          sharepoint_client_folder_id?: string | null
          sharepoint_drive_id?: string | null
          sharepoint_folder_id?: string | null
          sharepoint_setup_folder_id?: string | null
          sharepoint_structure_version?: string
          sharepoint_year_folder_id?: string | null
          status?: string
          tipo_projeto?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      role_permissions: {
        Row: {
          created_at: string | null
          id: string
          permission_id: string
          role: Database["public"]["Enums"]["user_role"]
        }
        Insert: {
          created_at?: string | null
          id?: string
          permission_id: string
          role: Database["public"]["Enums"]["user_role"]
        }
        Update: {
          created_at?: string | null
          id?: string
          permission_id?: string
          role?: Database["public"]["Enums"]["user_role"]
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_id_fkey"
            columns: ["permission_id"]
            isOneToOne: false
            referencedRelation: "system_permissions"
            referencedColumns: ["id"]
          },
        ]
      }
      sectors: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_default: boolean
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_default?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_default?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      sessoes_opacas: {
        Row: {
          access_token: string
          browser_fingerprint: string | null
          created_at: string
          csrf_token: string
          expires_at: string
          failed_attempts: number
          id: string
          ip_address: unknown
          is_revoked: boolean
          last_used_at: string
          opaque_token: string
          refresh_token: string | null
          updated_at: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          access_token: string
          browser_fingerprint?: string | null
          created_at?: string
          csrf_token: string
          expires_at: string
          failed_attempts?: number
          id?: string
          ip_address?: unknown
          is_revoked?: boolean
          last_used_at?: string
          opaque_token: string
          refresh_token?: string | null
          updated_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          access_token?: string
          browser_fingerprint?: string | null
          created_at?: string
          csrf_token?: string
          expires_at?: string
          failed_attempts?: number
          id?: string
          ip_address?: unknown
          is_revoked?: boolean
          last_used_at?: string
          opaque_token?: string
          refresh_token?: string | null
          updated_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      stage_agents: {
        Row: {
          agent_id: string
          created_at: string
          id: string
          order_index: number
          stage_id: string
        }
        Insert: {
          agent_id: string
          created_at?: string
          id?: string
          order_index?: number
          stage_id: string
        }
        Update: {
          agent_id?: string
          created_at?: string
          id?: string
          order_index?: number
          stage_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stage_agents_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stage_agents_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "stages"
            referencedColumns: ["id"]
          },
        ]
      }
      stage_categories: {
        Row: {
          color: string | null
          created_at: string
          description: string | null
          icon: string | null
          icon_url: string | null
          id: string
          methodology_id: string | null
          name: string
          order_index: number
          updated_at: string
        }
        Insert: {
          color?: string | null
          created_at?: string
          description?: string | null
          icon?: string | null
          icon_url?: string | null
          id?: string
          methodology_id?: string | null
          name: string
          order_index?: number
          updated_at?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          description?: string | null
          icon?: string | null
          icon_url?: string | null
          id?: string
          methodology_id?: string | null
          name?: string
          order_index?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stage_categories_methodology_id_fkey"
            columns: ["methodology_id"]
            isOneToOne: false
            referencedRelation: "methodologies"
            referencedColumns: ["id"]
          },
        ]
      }
      stage_completion_requests: {
        Row: {
          agent_id: string
          approved_at: string | null
          approved_by: string | null
          created_at: string
          document_id: string
          id: string
          project_id: string
          rejection_reason: string | null
          requested_by: string
          stage_id: string
          status: string
          updated_at: string
        }
        Insert: {
          agent_id: string
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          document_id: string
          id?: string
          project_id: string
          rejection_reason?: string | null
          requested_by: string
          stage_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          agent_id?: string
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          document_id?: string
          id?: string
          project_id?: string
          rejection_reason?: string | null
          requested_by?: string
          stage_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stage_completion_requests_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stage_completion_requests_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "agent_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stage_completion_requests_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_complete_view"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "stage_completion_requests_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stage_completion_requests_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "project_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      stages: {
        Row: {
          agent_id: string | null
          category_id: string | null
          created_at: string
          created_by: string | null
          deliverables: string[] | null
          description: string | null
          estimated_duration: string | null
          id: string
          name: string
          order_index: number | null
          project_id: string | null
          required_agents: string[] | null
          status: string
          updated_at: string
        }
        Insert: {
          agent_id?: string | null
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          deliverables?: string[] | null
          description?: string | null
          estimated_duration?: string | null
          id?: string
          name: string
          order_index?: number | null
          project_id?: string | null
          required_agents?: string[] | null
          status?: string
          updated_at?: string
        }
        Update: {
          agent_id?: string | null
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          deliverables?: string[] | null
          description?: string | null
          estimated_duration?: string | null
          id?: string
          name?: string
          order_index?: number | null
          project_id?: string | null
          required_agents?: string[] | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stages_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stages_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "stage_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stages_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stages_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "project_complete_view"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "stages_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      standalone_chat_messages: {
        Row: {
          attachments: Json | null
          content: string
          created_at: string
          id: string
          role: string
          session_id: string
        }
        Insert: {
          attachments?: Json | null
          content: string
          created_at?: string
          id?: string
          role: string
          session_id: string
        }
        Update: {
          attachments?: Json | null
          content?: string
          created_at?: string
          id?: string
          role?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "standalone_chat_messages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "standalone_chat_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      standalone_chat_sessions: {
        Row: {
          agent_id: string | null
          created_at: string
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          agent_id?: string | null
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          agent_id?: string | null
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "standalone_chat_sessions_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "agents"
            referencedColumns: ["id"]
          },
        ]
      }
      standalone_slides: {
        Row: {
          created_at: string
          custom_prompt: string | null
          id: string
          prompt: string
          slides: Json
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          custom_prompt?: string | null
          id?: string
          prompt: string
          slides?: Json
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          custom_prompt?: string | null
          id?: string
          prompt?: string
          slides?: Json
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      support_chat_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          role: string
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          role: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      support_tickets: {
        Row: {
          attachments: Json
          created_at: string
          description: string
          id: string
          page_module: string
          priority: string
          project_id: string | null
          responsible_id: string | null
          status: string
          ticket_code: string
          title: string
          type: string
          updated_at: string
          user_email: string
          user_id: string
          user_name: string
        }
        Insert: {
          attachments?: Json
          created_at?: string
          description: string
          id?: string
          page_module: string
          priority?: string
          project_id?: string | null
          responsible_id?: string | null
          status?: string
          ticket_code: string
          title: string
          type: string
          updated_at?: string
          user_email: string
          user_id: string
          user_name: string
        }
        Update: {
          attachments?: Json
          created_at?: string
          description?: string
          id?: string
          page_module?: string
          priority?: string
          project_id?: string | null
          responsible_id?: string | null
          status?: string
          ticket_code?: string
          title?: string
          type?: string
          updated_at?: string
          user_email?: string
          user_id?: string
          user_name?: string
        }
        Relationships: []
      }
      system_permissions: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          name: string
        }
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          name: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      system_settings: {
        Row: {
          created_at: string | null
          id: string
          key: string
          updated_at: string | null
          value: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          key: string
          updated_at?: string | null
          value?: string
        }
        Update: {
          created_at?: string | null
          id?: string
          key?: string
          updated_at?: string | null
          value?: string
        }
        Relationships: []
      }
      user_document_chunks: {
        Row: {
          chunk_index: number
          content: string
          created_at: string
          document_id: string
          embedding: string | null
          id: string
          metadata: Json | null
          user_id: string
        }
        Insert: {
          chunk_index?: number
          content: string
          created_at?: string
          document_id: string
          embedding?: string | null
          id?: string
          metadata?: Json | null
          user_id: string
        }
        Update: {
          chunk_index?: number
          content?: string
          created_at?: string
          document_id?: string
          embedding?: string | null
          id?: string
          metadata?: Json | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_document_chunks_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "user_vectorized_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      user_invitations: {
        Row: {
          created_at: string
          display_name: string | null
          email: string
          expires_at: string
          id: string
          invitation_token: string
          invited_by: string
          project_assignments: Json | null
          status: string
          system_role: Database["public"]["Enums"]["app_role"]
          updated_at: string
          user_type: Database["public"]["Enums"]["user_type"]
        }
        Insert: {
          created_at?: string
          display_name?: string | null
          email: string
          expires_at: string
          id?: string
          invitation_token: string
          invited_by: string
          project_assignments?: Json | null
          status?: string
          system_role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          user_type?: Database["public"]["Enums"]["user_type"]
        }
        Update: {
          created_at?: string
          display_name?: string | null
          email?: string
          expires_at?: string
          id?: string
          invitation_token?: string
          invited_by?: string
          project_assignments?: Json | null
          status?: string
          system_role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          user_type?: Database["public"]["Enums"]["user_type"]
        }
        Relationships: []
      }
      user_permission_overrides: {
        Row: {
          enabled: boolean
          id: string
          permission_group: string
          updated_at: string | null
          updated_by: string | null
          user_id: string
        }
        Insert: {
          enabled?: boolean
          id?: string
          permission_group: string
          updated_at?: string | null
          updated_by?: string | null
          user_id: string
        }
        Update: {
          enabled?: boolean
          id?: string
          permission_group?: string
          updated_at?: string | null
          updated_by?: string | null
          user_id?: string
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
      user_vectorized_documents: {
        Row: {
          chunk_count: number | null
          created_at: string
          extraction_error: string | null
          extraction_status: string
          file_name: string
          file_size: number | null
          file_type: string | null
          id: string
          metadata: Json | null
          processed_chunks: number | null
          storage_path: string | null
          total_chunks: number | null
          updated_at: string
          user_id: string
        }
        Insert: {
          chunk_count?: number | null
          created_at?: string
          extraction_error?: string | null
          extraction_status?: string
          file_name: string
          file_size?: number | null
          file_type?: string | null
          id?: string
          metadata?: Json | null
          processed_chunks?: number | null
          storage_path?: string | null
          total_chunks?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          chunk_count?: number | null
          created_at?: string
          extraction_error?: string | null
          extraction_status?: string
          file_name?: string
          file_size?: number | null
          file_type?: string | null
          id?: string
          metadata?: Json | null
          processed_chunks?: number | null
          storage_path?: string | null
          total_chunks?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      project_complete_view: {
        Row: {
          client: string | null
          created_at: string | null
          description: string | null
          objectives: Json | null
          owner_id: string | null
          preferences: Json | null
          priorities: Json | null
          project_id: string | null
          project_name: string | null
          project_type: string | null
          roles: Json | null
          scope_areas: Json | null
          stages: Json | null
          status: string | null
          team_members: Json | null
          updated_at: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      can_manage_project_roles: {
        Args: { project_id: string; user_id: string }
        Returns: boolean
      }
      cleanup_old_queue_items: { Args: never; Returns: undefined }
      cleanup_old_rate_limits: { Args: never; Returns: undefined }
      generate_csrf_token: { Args: never; Returns: string }
      generate_opaque_token: { Args: never; Returns: string }
      get_current_user_role: {
        Args: never
        Returns: Database["public"]["Enums"]["app_role"]
      }
      get_user_permission_overrides: {
        Args: { _user_id: string }
        Returns: {
          enabled: boolean
          permission_group: string
        }[]
      }
      get_user_permissions: {
        Args: { _user_id: string }
        Returns: {
          permission_name: string
        }[]
      }
      get_user_profile_with_type: {
        Args: { user_id_param: string }
        Returns: {
          bio: string
          cargo: string
          display_name: string
          email: string
          id: string
          system_role: Database["public"]["Enums"]["app_role"]
          user_role: Database["public"]["Enums"]["user_role"]
          user_type: Database["public"]["Enums"]["user_type"]
        }[]
      }
      get_user_project_role: {
        Args: { project_id: string; user_id: string }
        Returns: Database["public"]["Enums"]["project_role_enum"]
      }
      get_user_project_role_safe: {
        Args: { project_id: string; user_id: string }
        Returns: Database["public"]["Enums"]["project_role_enum"]
      }
      get_user_role: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["user_role"]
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
      is_block_member: {
        Args: { _block_id: string; _user_id: string }
        Returns: boolean
      }
      is_project_member: {
        Args: { project_id_param: string; user_id_param: string }
        Returns: boolean
      }
      match_document_chunks: {
        Args: {
          document_ids_filter?: string[]
          match_count?: number
          project_id_filter?: string
          query_embedding: string
        }
        Returns: {
          chunk_index: number
          content: string
          document_id: string
          id: string
          metadata: Json
          project_id: string
          similarity: number
        }[]
      }
      match_documents: {
        Args: {
          filter?: Json
          match_count?: number
          query_embedding: string
          user_id_param?: string
        }
        Returns: {
          content: string
          document_type: string
          id: number
          metadata: Json
          project_id: string
          similarity: number
        }[]
      }
      match_user_document_chunks: {
        Args: {
          document_ids_filter?: string[]
          match_count?: number
          p_user_id: string
          query_embedding: string
        }
        Returns: {
          chunk_index: number
          content: string
          document_id: string
          id: string
          metadata: Json
          similarity: number
        }[]
      }
      user_has_permission: {
        Args: { _permission_name: string; _user_id: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "user"
      progress_status:
        | "not_started"
        | "in_progress"
        | "completed"
        | "delayed"
        | "blocked"
      project_role_enum: "owner" | "manager" | "member" | "viewer" | "guest"
      user_role: "admin" | "c_level" | "pm_po" | "especialista"
      user_type: "admin" | "project_manager" | "agent_user"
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
      progress_status: [
        "not_started",
        "in_progress",
        "completed",
        "delayed",
        "blocked",
      ],
      project_role_enum: ["owner", "manager", "member", "viewer", "guest"],
      user_role: ["admin", "c_level", "pm_po", "especialista"],
      user_type: ["admin", "project_manager", "agent_user"],
    },
  },
} as const
