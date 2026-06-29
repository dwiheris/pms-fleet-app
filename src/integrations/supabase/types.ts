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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      pms_jobs: {
        Row: {
          ae_unit: string | null
          created_at: string
          description: string
          engine_type: string
          id: string
          interval_label: string
          item_count: number
          max_overdue_hours: number
          min_overdue_hours: number
          report_id: string
          status: string
          vessel_id: string
        }
        Insert: {
          ae_unit?: string | null
          created_at?: string
          description: string
          engine_type: string
          id?: string
          interval_label?: string
          item_count?: number
          max_overdue_hours?: number
          min_overdue_hours?: number
          report_id: string
          status?: string
          vessel_id: string
        }
        Update: {
          ae_unit?: string | null
          created_at?: string
          description?: string
          engine_type?: string
          id?: string
          interval_label?: string
          item_count?: number
          max_overdue_hours?: number
          min_overdue_hours?: number
          report_id?: string
          status?: string
          vessel_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pms_jobs_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "pms_reports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pms_jobs_vessel_id_fkey"
            columns: ["vessel_id"]
            isOneToOne: false
            referencedRelation: "pms_vessels"
            referencedColumns: ["id"]
          },
        ]
      }
      pms_reports: {
        Row: {
          ae_data: Json
          ae_overdue_count: number
          ae_running_hours: Json
          completed_jobs: number
          components: Json
          created_at: string
          id: string
          me_data: Json
          me_overdue_count: number
          me_running_hours: Json
          overdue_jobs: number
          overdue_pct: number
          period: string
          report_date: string | null
          source_file_name: string | null
          status: string
          total_jobs: number
          updated_at: string
          vessel_id: string
        }
        Insert: {
          ae_data?: Json
          ae_overdue_count?: number
          ae_running_hours?: Json
          completed_jobs?: number
          components?: Json
          created_at?: string
          id?: string
          me_data?: Json
          me_overdue_count?: number
          me_running_hours?: Json
          overdue_jobs?: number
          overdue_pct?: number
          period: string
          report_date?: string | null
          source_file_name?: string | null
          status?: string
          total_jobs?: number
          updated_at?: string
          vessel_id: string
        }
        Update: {
          ae_data?: Json
          ae_overdue_count?: number
          ae_running_hours?: Json
          completed_jobs?: number
          components?: Json
          created_at?: string
          id?: string
          me_data?: Json
          me_overdue_count?: number
          me_running_hours?: Json
          overdue_jobs?: number
          overdue_pct?: number
          period?: string
          report_date?: string | null
          source_file_name?: string | null
          status?: string
          total_jobs?: number
          updated_at?: string
          vessel_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pms_reports_vessel_id_fkey"
            columns: ["vessel_id"]
            isOneToOne: false
            referencedRelation: "pms_vessels"
            referencedColumns: ["id"]
          },
        ]
      }
      pms_vessels: {
        Row: {
          created_at: string
          id: string
          name: string
          normalized_name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          normalized_name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          normalized_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      findings: {
        Row: {
          asset: string | null
          condition_no: string | null
          created_at: string
          date_created: string | null
          description: string | null
          due_date: string | null
          finding_type: string | null
          id: string
          status: string | null
          updated_at: string
          vessel_id: string
        }
        Insert: {
          asset?: string | null
          condition_no?: string | null
          created_at?: string
          date_created?: string | null
          description?: string | null
          due_date?: string | null
          finding_type?: string | null
          id?: string
          status?: string | null
          updated_at?: string
          vessel_id: string
        }
        Update: {
          asset?: string | null
          condition_no?: string | null
          created_at?: string
          date_created?: string | null
          description?: string | null
          due_date?: string | null
          finding_type?: string | null
          id?: string
          status?: string | null
          updated_at?: string
          vessel_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "findings_vessel_id_fkey"
            columns: ["vessel_id"]
            isOneToOne: false
            referencedRelation: "vessels"
            referencedColumns: ["id"]
          },
        ]
      }
      surveys: {
        Row: {
          category: Database["public"]["Enums"]["survey_category"]
          code: string | null
          created_at: string
          id: string
          interval_months: number | null
          last_date: string | null
          name: string
          next_date: string | null
          range_end: string | null
          range_start: string | null
          remarks: string | null
          status: Database["public"]["Enums"]["survey_status"] | null
          updated_at: string
          vessel_id: string
        }
        Insert: {
          category?: Database["public"]["Enums"]["survey_category"]
          code?: string | null
          created_at?: string
          id?: string
          interval_months?: number | null
          last_date?: string | null
          name: string
          next_date?: string | null
          range_end?: string | null
          range_start?: string | null
          remarks?: string | null
          status?: Database["public"]["Enums"]["survey_status"] | null
          updated_at?: string
          vessel_id: string
        }
        Update: {
          category?: Database["public"]["Enums"]["survey_category"]
          code?: string | null
          created_at?: string
          id?: string
          interval_months?: number | null
          last_date?: string | null
          name?: string
          next_date?: string | null
          range_end?: string | null
          range_start?: string | null
          remarks?: string | null
          status?: Database["public"]["Enums"]["survey_status"] | null
          updated_at?: string
          vessel_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "surveys_vessel_id_fkey"
            columns: ["vessel_id"]
            isOneToOne: false
            referencedRelation: "vessels"
            referencedColumns: ["id"]
          },
        ]
      }
      vessels: {
        Row: {
          built_date: string | null
          call_sign: string | null
          class_number: string | null
          class_society: Database["public"]["Enums"]["class_society"]
          created_at: string
          flag: string | null
          id: string
          imo_number: string | null
          manager: string | null
          name: string
          notes: string | null
          owner: string | null
          port_of_registry: string | null
          report_date: string | null
          source_pdf_name: string | null
          updated_at: string
          vessel_type: string | null
        }
        Insert: {
          built_date?: string | null
          call_sign?: string | null
          class_number?: string | null
          class_society: Database["public"]["Enums"]["class_society"]
          created_at?: string
          flag?: string | null
          id?: string
          imo_number?: string | null
          manager?: string | null
          name: string
          notes?: string | null
          owner?: string | null
          port_of_registry?: string | null
          report_date?: string | null
          source_pdf_name?: string | null
          updated_at?: string
          vessel_type?: string | null
        }
        Update: {
          built_date?: string | null
          call_sign?: string | null
          class_number?: string | null
          class_society?: Database["public"]["Enums"]["class_society"]
          created_at?: string
          flag?: string | null
          id?: string
          imo_number?: string | null
          manager?: string | null
          name?: string
          notes?: string | null
          owner?: string | null
          port_of_registry?: string | null
          report_date?: string | null
          source_pdf_name?: string | null
          updated_at?: string
          vessel_type?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      class_society:
        | "BKI"
        | "ABS"
        | "NK"
        | "KR"
        | "LR"
        | "DNV"
        | "RINA"
        | "CCS"
        | "OTHER"
      survey_category: "Class" | "Statutory" | "CMS" | "Cargo Gear" | "Other"
      survey_status:
        | "Not Due"
        | "Due"
        | "Due Soon"
        | "Overdue"
        | "Postponed"
        | "Completed"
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
      class_society: [
        "BKI",
        "ABS",
        "NK",
        "KR",
        "LR",
        "DNV",
        "RINA",
        "CCS",
        "OTHER",
      ],
      survey_category: ["Class", "Statutory", "CMS", "Cargo Gear", "Other"],
      survey_status: [
        "Not Due",
        "Due",
        "Due Soon",
        "Overdue",
        "Postponed",
        "Completed",
      ],
    },
  },
} as const
