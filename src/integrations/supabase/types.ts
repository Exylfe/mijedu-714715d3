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
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      ad_events: {
        Row: {
          campaign_id: string
          created_at: string
          day: string
          event_type: string
          id: number
          placement: string
          user_id: string
          viewer_tribe_id: string | null
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string
          day?: string
          event_type: string
          id?: never
          placement: string
          user_id: string
          viewer_tribe_id?: string | null
        }
        Update: {
          campaign_id?: string
          created_at?: string
          day?: string
          event_type?: string
          id?: never
          placement?: string
          user_id?: string
          viewer_tribe_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ad_events_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_inventory_slots: {
        Row: {
          ad_product_id: string
          capacity: number
          created_at: string
          ends_at: string
          id: string
          is_active: boolean
          name: string
          starts_at: string
          tribe_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ad_product_id: string
          capacity: number
          created_at?: string
          ends_at: string
          id?: string
          is_active?: boolean
          name: string
          starts_at: string
          tribe_id?: string | null
          updated_at?: string
        }
        Update: {
          ad_product_id?: string
          capacity?: number
          created_at?: string
          ends_at?: string
          id?: string
          is_active?: boolean
          name?: string
          starts_at?: string
          tribe_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ad_inventory_slots_ad_product_id_fkey"
            columns: ["ad_product_id"]
            isOneToOne: false
            referencedRelation: "ad_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_inventory_slots_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: false
            referencedRelation: "active_tribes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_inventory_slots_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: false
            referencedRelation: "trending_tribes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_inventory_slots_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: false
            referencedRelation: "tribes"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_products: {
        Row: {
          capacity: number | null
          category: string | null
          created_at: string
          currency: string
          description: string | null
          duration_days: number | null
          eligibility: string | null
          id: string
          is_active: boolean
          name: string
          partner_only: boolean
          price: number | null
          pricing_mode: string
          product_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          capacity?: number | null
          category?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          duration_days?: number | null
          eligibility?: string | null
          id?: string
          is_active?: boolean
          name: string
          partner_only?: boolean
          price?: number | null
          pricing_mode?: string
          product_type: string
          updated_at?: string
        }
        Update: {
          capacity?: number | null
          category?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          duration_days?: number | null
          eligibility?: string | null
          id?: string
          is_active?: boolean
          name?: string
          partner_only?: boolean
          price?: number | null
          pricing_mode?: string
          product_type?: string
          updated_at?: string
        }
        Relationships: []
      }
      admin_action_logs: {
        Row: {
          action: string
          admin_id: string | null
          created_at: string
          details: Json | null
          id: string
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_id?: string | null
          created_at?: string
          details?: Json | null
          id?: string
          target_user_id?: string | null
        }
        Update: {
          action?: string
          admin_id?: string | null
          created_at?: string
          details?: Json | null
          id?: string
          target_user_id?: string | null
        }
        Relationships: []
      }
      ai_usage: {
        Row: {
          count: number
          scope: string
          user_id: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          count?: number
          scope: string
          user_id: string
          window_start?: string
        }
        Update: {
          count?: number
          scope?: string
          user_id?: string
          window_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_usage_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          created_at: string
          id: string
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          key: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          id?: string
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      banner_views: {
        Row: {
          banner_id: string
          created_at: string
          id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          banner_id: string
          created_at?: string
          id?: string
          user_id?: string | null
        }
        Update: {
          banner_id?: string
          created_at?: string
          id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "banner_views_banner_id_fkey"
            columns: ["banner_id"]
            isOneToOne: false
            referencedRelation: "banners"
            referencedColumns: ["id"]
          },
        ]
      }
      banners: {
        Row: {
          brand_user_id: string | null
          campaign_id: string | null
          created_at: string
          expires_at: string | null
          id: string
          image_url: string
          is_active: boolean
          link_url: string | null
          status: string | null
        }
        ComputedFields: never
        Insert: {
          brand_user_id?: string | null
          campaign_id?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          image_url: string
          is_active?: boolean
          link_url?: string | null
          status?: string | null
        }
        Update: {
          brand_user_id?: string | null
          campaign_id?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          image_url?: string
          is_active?: boolean
          link_url?: string | null
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "banners_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_business_details: {
        Row: {
          address: string | null
          brand_id: string
          business_email: string | null
          contact_name: string | null
          created_at: string
          legal_name: string | null
          phone: string | null
          registration_number: string | null
          social_links: NonNullable<Json>
          submitted_for_review_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          brand_id: string
          business_email?: string | null
          contact_name?: string | null
          created_at?: string
          legal_name?: string | null
          phone?: string | null
          registration_number?: string | null
          social_links?: NonNullable<Json>
          submitted_for_review_at?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          brand_id?: string
          business_email?: string | null
          contact_name?: string | null
          created_at?: string
          legal_name?: string | null
          phone?: string | null
          registration_number?: string | null
          social_links?: NonNullable<Json>
          submitted_for_review_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "brand_business_details_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: true
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
        ]
      }
      brands: {
        Row: {
          brand_description: string | null
          brand_logo_url: string | null
          brand_name: string
          business_status: Database["public"]["Enums"]["business_status"]
          created_at: string
          id: string
          industry: string | null
          is_active: boolean
          is_verified: boolean
          logo_url: string | null
          media_page_id: string | null
          member_limit: number | null
          required_email_domain: string | null
          status: string | null
          status_reason: string | null
          updated_at: string
          user_id: string
          verified_at: string | null
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          brand_description?: string | null
          brand_logo_url?: string | null
          brand_name: string
          business_status?: Database["public"]["Enums"]["business_status"]
          created_at?: string
          id?: string
          industry?: string | null
          is_active?: boolean
          is_verified?: boolean
          logo_url?: string | null
          media_page_id?: string | null
          member_limit?: number | null
          required_email_domain?: string | null
          status?: string | null
          status_reason?: string | null
          updated_at?: string
          user_id: string
          verified_at?: string | null
          website_url?: string | null
        }
        Update: {
          brand_description?: string | null
          brand_logo_url?: string | null
          brand_name?: string
          business_status?: Database["public"]["Enums"]["business_status"]
          created_at?: string
          id?: string
          industry?: string | null
          is_active?: boolean
          is_verified?: boolean
          logo_url?: string | null
          media_page_id?: string | null
          member_limit?: number | null
          required_email_domain?: string | null
          status?: string | null
          status_reason?: string | null
          updated_at?: string
          user_id?: string
          verified_at?: string | null
          website_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "brands_media_page_id_fkey"
            columns: ["media_page_id"]
            isOneToOne: true
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_materials: {
        Row: {
          brand_id: string
          campaign_id: string
          created_at: string
          file_name: string
          file_path: string
          id: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          brand_id: string
          campaign_id: string
          created_at?: string
          file_name: string
          file_path: string
          id?: string
          uploaded_by?: string
        }
        Update: {
          brand_id?: string
          campaign_id?: string
          created_at?: string
          file_name?: string
          file_path?: string
          id?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_materials_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_materials_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_reward_allocations: {
        Row: {
          campaign_id: string
          created_at: string
          created_by: string | null
          gross_revenue: number
          id: string
          mijedu_revenue: number
          operating_cost: number
          policy_id: string
          student_pool: number
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string
          created_by?: string | null
          gross_revenue: number
          id?: string
          mijedu_revenue: number
          operating_cost: number
          policy_id: string
          student_pool: number
        }
        Update: {
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          gross_revenue?: number
          id?: string
          mijedu_revenue?: number
          operating_cost?: number
          policy_id?: string
          student_pool?: number
        }
        Relationships: [
          {
            foreignKeyName: "campaign_reward_allocations_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_reward_allocations_policy_id_fkey"
            columns: ["policy_id"]
            isOneToOne: false
            referencedRelation: "revenue_share_policies"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          ad_product_id: string | null
          admin_notes: string | null
          approved_at: string | null
          approved_by: string | null
          brand_id: string
          budget: number | null
          created_at: string
          created_by: string
          currency: string
          description: string | null
          desired_outcomes: string | null
          end_date: string | null
          formats: string[]
          id: string
          inventory_slot_id: string | null
          name: string
          objectives: string | null
          promoted_item: string | null
          start_date: string | null
          status: Database["public"]["Enums"]["campaign_status"]
          target_audience: string | null
          target_tribe_ids: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ad_product_id?: string | null
          admin_notes?: string | null
          approved_at?: string | null
          approved_by?: string | null
          brand_id: string
          budget?: number | null
          created_at?: string
          created_by?: string
          currency?: string
          description?: string | null
          desired_outcomes?: string | null
          end_date?: string | null
          formats?: string[]
          id?: string
          inventory_slot_id?: string | null
          name: string
          objectives?: string | null
          promoted_item?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["campaign_status"]
          target_audience?: string | null
          target_tribe_ids?: string[]
          updated_at?: string
        }
        Update: {
          ad_product_id?: string | null
          admin_notes?: string | null
          approved_at?: string | null
          approved_by?: string | null
          brand_id?: string
          budget?: number | null
          created_at?: string
          created_by?: string
          currency?: string
          description?: string | null
          desired_outcomes?: string | null
          end_date?: string | null
          formats?: string[]
          id?: string
          inventory_slot_id?: string | null
          name?: string
          objectives?: string | null
          promoted_item?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["campaign_status"]
          target_audience?: string | null
          target_tribe_ids?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_ad_product_id_fkey"
            columns: ["ad_product_id"]
            isOneToOne: false
            referencedRelation: "ad_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaigns_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaigns_inventory_slot_id_fkey"
            columns: ["inventory_slot_id"]
            isOneToOne: false
            referencedRelation: "ad_inventory_slots"
            referencedColumns: ["id"]
          },
        ]
      }
      campus_event_requests: {
        Row: {
          admin_notes: string | null
          brand_id: string
          branding_requirements: string | null
          budget: number | null
          created_at: string
          created_by: string
          currency: string
          estimated_attendance: number | null
          event_type: string
          id: string
          notes: string | null
          preferred_dates: string | null
          scheduled_date: string | null
          sponsorship_requirements: string | null
          status: Database["public"]["Enums"]["event_status"]
          title: string
          tribe_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          brand_id: string
          branding_requirements?: string | null
          budget?: number | null
          created_at?: string
          created_by?: string
          currency?: string
          estimated_attendance?: number | null
          event_type: string
          id?: string
          notes?: string | null
          preferred_dates?: string | null
          scheduled_date?: string | null
          sponsorship_requirements?: string | null
          status?: Database["public"]["Enums"]["event_status"]
          title: string
          tribe_id?: string | null
          updated_at?: string
        }
        Update: {
          admin_notes?: string | null
          brand_id?: string
          branding_requirements?: string | null
          budget?: number | null
          created_at?: string
          created_by?: string
          currency?: string
          estimated_attendance?: number | null
          event_type?: string
          id?: string
          notes?: string | null
          preferred_dates?: string | null
          scheduled_date?: string | null
          sponsorship_requirements?: string | null
          status?: Database["public"]["Enums"]["event_status"]
          title?: string
          tribe_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campus_event_requests_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campus_event_requests_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: false
            referencedRelation: "active_tribes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campus_event_requests_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: false
            referencedRelation: "trending_tribes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campus_event_requests_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: false
            referencedRelation: "tribes"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          created_at: string
          icon: string | null
          id: string
          name: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          icon?: string | null
          id?: string
          name: string
          slug: string
        }
        Update: {
          created_at?: string
          icon?: string | null
          id?: string
          name?: string
          slug?: string
        }
        Relationships: []
      }
      chat_messages: {
        Row: {
          attached_file_url: string | null
          chat_id: string
          content: string
          created_at: string
          id: string
          sender: Database["public"]["Enums"]["chat_sender"]
        }
        ComputedFields: never
        Insert: {
          attached_file_url?: string | null
          chat_id: string
          content: string
          created_at?: string
          id?: string
          sender: Database["public"]["Enums"]["chat_sender"]
        }
        Update: {
          attached_file_url?: string | null
          chat_id?: string
          content?: string
          created_at?: string
          id?: string
          sender?: Database["public"]["Enums"]["chat_sender"]
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "chats"
            referencedColumns: ["id"]
          },
        ]
      }
      chats: {
        Row: {
          course_id: string | null
          created_at: string
          id: string
          title: string
          type: Database["public"]["Enums"]["chat_type"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          course_id?: string | null
          created_at?: string
          id?: string
          title?: string
          type: Database["public"]["Enums"]["chat_type"]
          updated_at?: string
          user_id: string
        }
        Update: {
          course_id?: string | null
          created_at?: string
          id?: string
          title?: string
          type?: Database["public"]["Enums"]["chat_type"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chats_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "library_courses"
            referencedColumns: ["id"]
          },
        ]
      }
      college_formats: {
        Row: {
          college_id: string
          created_at: string
          created_by: string | null
          format_mask: string
          id: string
        }
        ComputedFields: never
        Insert: {
          college_id: string
          created_at?: string
          created_by?: string | null
          format_mask: string
          id?: string
        }
        Update: {
          college_id?: string
          created_at?: string
          created_by?: string | null
          format_mask?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "college_formats_college_id_fkey"
            columns: ["college_id"]
            isOneToOne: false
            referencedRelation: "active_tribes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "college_formats_college_id_fkey"
            columns: ["college_id"]
            isOneToOne: false
            referencedRelation: "trending_tribes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "college_formats_college_id_fkey"
            columns: ["college_id"]
            isOneToOne: false
            referencedRelation: "tribes"
            referencedColumns: ["id"]
          },
        ]
      }
      contracts: {
        Row: {
          brand_id: string
          business_signatory_name: string | null
          business_signatory_title: string | null
          contract_type: string
          created_at: string
          created_by: string | null
          document_path: string | null
          ends_at: string | null
          id: string
          mijedu_signatory_name: string | null
          notes: string | null
          signed_document_path: string | null
          starts_at: string | null
          status: Database["public"]["Enums"]["contract_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand_id: string
          business_signatory_name?: string | null
          business_signatory_title?: string | null
          contract_type: string
          created_at?: string
          created_by?: string | null
          document_path?: string | null
          ends_at?: string | null
          id?: string
          mijedu_signatory_name?: string | null
          notes?: string | null
          signed_document_path?: string | null
          starts_at?: string | null
          status?: Database["public"]["Enums"]["contract_status"]
          title: string
          updated_at?: string
        }
        Update: {
          brand_id?: string
          business_signatory_name?: string | null
          business_signatory_title?: string | null
          contract_type?: string
          created_at?: string
          created_by?: string | null
          document_path?: string | null
          ends_at?: string | null
          id?: string
          mijedu_signatory_name?: string | null
          notes?: string | null
          signed_document_path?: string | null
          starts_at?: string | null
          status?: Database["public"]["Enums"]["contract_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contracts_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
        ]
      }
      course_documents: {
        Row: {
          course_name: string | null
          created_at: string
          file_type: string | null
          file_url: string
          id: string
          title: string
          tribe: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          course_name?: string | null
          created_at?: string
          file_type?: string | null
          file_url: string
          id?: string
          title: string
          tribe?: string | null
          user_id: string
        }
        Update: {
          course_name?: string | null
          created_at?: string
          file_type?: string | null
          file_url?: string
          id?: string
          title?: string
          tribe?: string | null
          user_id?: string
        }
        Relationships: []
      }
      creator_earnings: {
        Row: {
          allocation_id: string | null
          amount: number
          campaign_id: string | null
          created_at: string
          currency: string
          flagged: boolean
          id: string
          reason: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          allocation_id?: string | null
          amount: number
          campaign_id?: string | null
          created_at?: string
          currency?: string
          flagged?: boolean
          id?: string
          reason?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          allocation_id?: string | null
          amount?: number
          campaign_id?: string | null
          created_at?: string
          currency?: string
          flagged?: boolean
          id?: string
          reason?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "creator_earnings_allocation_id_fkey"
            columns: ["allocation_id"]
            isOneToOne: false
            referencedRelation: "campaign_reward_allocations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creator_earnings_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      earnings_adjustments: {
        Row: {
          adjusted_by: string | null
          created_at: string
          earning_id: string
          id: string
          new_amount: number | null
          new_status: string | null
          old_amount: number | null
          old_status: string | null
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          adjusted_by?: string | null
          created_at?: string
          earning_id: string
          id?: string
          new_amount?: number | null
          new_status?: string | null
          old_amount?: number | null
          old_status?: string | null
          reason?: string | null
        }
        Update: {
          adjusted_by?: string | null
          created_at?: string
          earning_id?: string
          id?: string
          new_amount?: number | null
          new_status?: string | null
          old_amount?: number | null
          old_status?: string | null
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "earnings_adjustments_earning_id_fkey"
            columns: ["earning_id"]
            isOneToOne: false
            referencedRelation: "creator_earnings"
            referencedColumns: ["id"]
          },
        ]
      }
      entity_follows: {
        Row: {
          created_at: string
          entity_id: string
          entity_type: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entity_id: string
          entity_type: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          entity_id?: string
          entity_type?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      entity_invites: {
        Row: {
          created_at: string
          email: string
          entity_id: string
          entity_type: Database["public"]["Enums"]["entity_type"]
          expires_at: string
          id: string
          invited_by: string
          status: string
          team_role: Database["public"]["Enums"]["team_role"]
          token: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          entity_id: string
          entity_type: Database["public"]["Enums"]["entity_type"]
          expires_at?: string
          id?: string
          invited_by: string
          status?: string
          team_role?: Database["public"]["Enums"]["team_role"]
          token?: string
        }
        Update: {
          created_at?: string
          email?: string
          entity_id?: string
          entity_type?: Database["public"]["Enums"]["entity_type"]
          expires_at?: string
          id?: string
          invited_by?: string
          status?: string
          team_role?: Database["public"]["Enums"]["team_role"]
          token?: string
        }
        Relationships: []
      }
      entity_members: {
        Row: {
          created_at: string
          entity_id: string
          entity_type: Database["public"]["Enums"]["entity_type"]
          id: string
          invited_by: string | null
          team_role: Database["public"]["Enums"]["team_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entity_id: string
          entity_type: Database["public"]["Enums"]["entity_type"]
          id?: string
          invited_by?: string | null
          team_role: Database["public"]["Enums"]["team_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          entity_id?: string
          entity_type?: Database["public"]["Enums"]["entity_type"]
          id?: string
          invited_by?: string | null
          team_role?: Database["public"]["Enums"]["team_role"]
          user_id?: string
        }
        Relationships: []
      }
      error_logs: {
        Row: {
          context: Json | null
          created_at: string
          error_message: string
          error_type: string
          id: string
          url: string | null
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          context?: Json | null
          created_at?: string
          error_message: string
          error_type: string
          id?: string
          url?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          context?: Json | null
          created_at?: string
          error_message?: string
          error_type?: string
          id?: string
          url?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      exclusivity_agreements: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          brand_id: string
          category: string
          contract_id: string | null
          created_at: string
          ends_at: string
          id: string
          notes: string | null
          scope_tribe_id: string | null
          starts_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          brand_id: string
          category: string
          contract_id?: string | null
          created_at?: string
          ends_at: string
          id?: string
          notes?: string | null
          scope_tribe_id?: string | null
          starts_at: string
          status?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          brand_id?: string
          category?: string
          contract_id?: string | null
          created_at?: string
          ends_at?: string
          id?: string
          notes?: string | null
          scope_tribe_id?: string | null
          starts_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "exclusivity_agreements_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exclusivity_agreements_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exclusivity_agreements_scope_tribe_id_fkey"
            columns: ["scope_tribe_id"]
            isOneToOne: false
            referencedRelation: "active_tribes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exclusivity_agreements_scope_tribe_id_fkey"
            columns: ["scope_tribe_id"]
            isOneToOne: false
            referencedRelation: "trending_tribes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exclusivity_agreements_scope_tribe_id_fkey"
            columns: ["scope_tribe_id"]
            isOneToOne: false
            referencedRelation: "tribes"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback: {
        Row: {
          category: string
          context: string | null
          created_at: string
          id: string
          message: string | null
          rating: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          context?: string | null
          created_at?: string
          id?: string
          message?: string | null
          rating?: number | null
          user_id: string
        }
        Update: {
          category?: string
          context?: string | null
          created_at?: string
          id?: string
          message?: string | null
          rating?: number | null
          user_id?: string
        }
        Relationships: []
      }
      hub_members: {
        Row: {
          hub_id: string
          id: string
          joined_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          hub_id: string
          id?: string
          joined_at?: string
          user_id: string
        }
        Update: {
          hub_id?: string
          id?: string
          joined_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hub_members_hub_id_fkey"
            columns: ["hub_id"]
            isOneToOne: false
            referencedRelation: "library_courses"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          amount: number
          brand_id: string
          created_at: string
          currency: string
          description: string
          due_date: string | null
          id: string
          invoice_number: string
          issued_by: string | null
          source_id: string | null
          source_type: string
          status: Database["public"]["Enums"]["invoice_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          brand_id: string
          created_at?: string
          currency?: string
          description: string
          due_date?: string | null
          id?: string
          invoice_number?: string
          issued_by?: string | null
          source_id?: string | null
          source_type: string
          status?: Database["public"]["Enums"]["invoice_status"]
          updated_at?: string
        }
        Update: {
          amount?: number
          brand_id?: string
          created_at?: string
          currency?: string
          description?: string
          due_date?: string | null
          id?: string
          invoice_number?: string
          issued_by?: string | null
          source_id?: string | null
          source_type?: string
          status?: Database["public"]["Enums"]["invoice_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoices_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
        ]
      }
      library_chats: {
        Row: {
          course_id: string
          created_at: string
          id: string
          title: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          id?: string
          title?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          course_id?: string
          created_at?: string
          id?: string
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "library_chats_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "library_courses"
            referencedColumns: ["id"]
          },
        ]
      }
      library_chunks: {
        Row: {
          chunk_index: number
          content: string
          course_id: string
          created_at: string
          document_id: string
          embedding: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          chunk_index: number
          content: string
          course_id: string
          created_at?: string
          document_id: string
          embedding?: string | null
          id?: string
        }
        Update: {
          chunk_index?: number
          content?: string
          course_id?: string
          created_at?: string
          document_id?: string
          embedding?: string | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "library_chunks_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "library_courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "library_chunks_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "library_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      library_courses: {
        Row: {
          academic_brain_summary: string | null
          course_code: string | null
          course_name: string
          created_at: string
          created_by: string | null
          id: string
          is_verified: boolean
          member_limit: number | null
          program: string
          semester: number
          tribe: string
          year: number
        }
        ComputedFields: never
        Insert: {
          academic_brain_summary?: string | null
          course_code?: string | null
          course_name: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_verified?: boolean
          member_limit?: number | null
          program: string
          semester: number
          tribe: string
          year: number
        }
        Update: {
          academic_brain_summary?: string | null
          course_code?: string | null
          course_name?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_verified?: boolean
          member_limit?: number | null
          program?: string
          semester?: number
          tribe?: string
          year?: number
        }
        Relationships: []
      }
      library_documents: {
        Row: {
          course_id: string
          created_at: string
          error_message: string | null
          file_hash: string
          file_url: string
          id: string
          status: string
          summary: string | null
          title: string
          token_count: number | null
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          error_message?: string | null
          file_hash: string
          file_url: string
          id?: string
          status?: string
          summary?: string | null
          title: string
          token_count?: number | null
          uploaded_by: string
        }
        Update: {
          course_id?: string
          created_at?: string
          error_message?: string | null
          file_hash?: string
          file_url?: string
          id?: string
          status?: string
          summary?: string | null
          title?: string
          token_count?: number | null
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "library_documents_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "library_courses"
            referencedColumns: ["id"]
          },
        ]
      }
      library_messages: {
        Row: {
          chat_id: string
          citations: Json | null
          content: string
          created_at: string
          id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chat_id: string
          citations?: Json | null
          content: string
          created_at?: string
          id?: string
          role: string
          user_id: string
        }
        Update: {
          chat_id?: string
          citations?: Json | null
          content?: string
          created_at?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "library_messages_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "library_chats"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          actor_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string | null
          id: string
          is_read: boolean
          message: string | null
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          is_read?: boolean
          message?: string | null
          type: string
          user_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          is_read?: boolean
          message?: string | null
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      pages: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          logo_url: string | null
          name: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          logo_url?: string | null
          name: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          logo_url?: string | null
          name?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      partnership_plans: {
        Row: {
          advertising_privileges: string | null
          billing_period: string
          campaign_benefits: string | null
          created_at: string
          currency: string
          description: string | null
          discount_percent: number
          duration_months: number
          id: string
          is_active: boolean
          joining_fee: number
          name: string
          recurring_fee: number
          renewal_conditions: string | null
          sort_order: number
          sponsorship_opportunities: string | null
          tier: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          advertising_privileges?: string | null
          billing_period?: string
          campaign_benefits?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          discount_percent?: number
          duration_months?: number
          id?: string
          is_active?: boolean
          joining_fee?: number
          name: string
          recurring_fee?: number
          renewal_conditions?: string | null
          sort_order?: number
          sponsorship_opportunities?: string | null
          tier?: string
          updated_at?: string
        }
        Update: {
          advertising_privileges?: string | null
          billing_period?: string
          campaign_benefits?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          discount_percent?: number
          duration_months?: number
          id?: string
          is_active?: boolean
          joining_fee?: number
          name?: string
          recurring_fee?: number
          renewal_conditions?: string | null
          sort_order?: number
          sponsorship_opportunities?: string | null
          tier?: string
          updated_at?: string
        }
        Relationships: []
      }
      partnerships: {
        Row: {
          admin_notes: string | null
          applicant_notes: string | null
          brand_id: string
          created_at: string
          created_by: string
          decided_at: string | null
          decided_by: string | null
          ends_at: string | null
          id: string
          plan_id: string
          starts_at: string | null
          status: Database["public"]["Enums"]["partnership_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          applicant_notes?: string | null
          brand_id: string
          created_at?: string
          created_by?: string
          decided_at?: string | null
          decided_by?: string | null
          ends_at?: string | null
          id?: string
          plan_id: string
          starts_at?: string | null
          status?: Database["public"]["Enums"]["partnership_status"]
          updated_at?: string
        }
        Update: {
          admin_notes?: string | null
          applicant_notes?: string | null
          brand_id?: string
          created_at?: string
          created_by?: string
          decided_at?: string | null
          decided_by?: string | null
          ends_at?: string | null
          id?: string
          plan_id?: string
          starts_at?: string | null
          status?: Database["public"]["Enums"]["partnership_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "partnerships_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partnerships_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "partnership_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          brand_id: string
          confirmed_at: string | null
          confirmed_by: string | null
          created_at: string
          currency: string
          id: string
          invoice_id: string
          method: string
          notes: string | null
          paid_on: string | null
          recorded_by: string
          reference: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          brand_id: string
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          currency?: string
          id?: string
          invoice_id: string
          method: string
          notes?: string | null
          paid_on?: string | null
          recorded_by?: string
          reference?: string | null
          status?: string
        }
        Update: {
          amount?: number
          brand_id?: string
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          currency?: string
          id?: string
          invoice_id?: string
          method?: string
          notes?: string | null
          paid_on?: string | null
          recorded_by?: string
          reference?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      points_history: {
        Row: {
          created_at: string
          id: string
          points: number
          reason: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          points: number
          reason: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          points?: number
          reason?: string
          user_id?: string
        }
        Relationships: []
      }
      post_comments: {
        Row: {
          content: string
          created_at: string
          id: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "following_feed"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "hot_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_reactions: {
        Row: {
          created_at: string
          id: string
          post_id: string
          reaction_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          post_id: string
          reaction_type?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string
          reaction_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_reactions_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "following_feed"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_reactions_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "hot_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_reactions_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_reports: {
        Row: {
          created_at: string
          id: string
          post_id: string
          reason: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          post_id: string
          reason?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string
          reason?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_reports_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "following_feed"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_reports_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "hot_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_reports_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_views: {
        Row: {
          created_at: string
          id: string
          post_id: string
          user_id: string
          viewer_tribe: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          post_id: string
          user_id: string
          viewer_tribe?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string
          user_id?: string
          viewer_tribe?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "post_views_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "following_feed"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_views_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "hot_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_views_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          comments_locked: boolean | null
          content: string
          created_at: string
          fire_count: number
          id: string
          is_announcement: boolean
          is_hidden: boolean
          is_pinned: boolean
          is_reel: boolean
          media_type: string | null
          media_url: string | null
          post_tag: string | null
          reach_limited: boolean | null
          report_count: number
          target_tribe: string | null
          tribe_id: string | null
          updated_at: string
          user_id: string
          view_count: number
          visibility: string
        }
        ComputedFields: never
        Insert: {
          comments_locked?: boolean | null
          content: string
          created_at?: string
          fire_count?: number
          id?: string
          is_announcement?: boolean
          is_hidden?: boolean
          is_pinned?: boolean
          is_reel?: boolean
          media_type?: string | null
          media_url?: string | null
          post_tag?: string | null
          reach_limited?: boolean | null
          report_count?: number
          target_tribe?: string | null
          tribe_id?: string | null
          updated_at?: string
          user_id: string
          view_count?: number
          visibility?: string
        }
        Update: {
          comments_locked?: boolean | null
          content?: string
          created_at?: string
          fire_count?: number
          id?: string
          is_announcement?: boolean
          is_hidden?: boolean
          is_pinned?: boolean
          is_reel?: boolean
          media_type?: string | null
          media_url?: string | null
          post_tag?: string | null
          reach_limited?: boolean | null
          report_count?: number
          target_tribe?: string | null
          tribe_id?: string | null
          updated_at?: string
          user_id?: string
          view_count?: number
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "posts_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: false
            referencedRelation: "active_tribes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: false
            referencedRelation: "trending_tribes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: false
            referencedRelation: "tribes"
            referencedColumns: ["id"]
          },
        ]
      }
      product_categories: {
        Row: {
          category_id: string
          id: string
          product_id: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          id?: string
          product_id: string
        }
        Update: {
          category_id?: string
          id?: string
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_categories_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_categories_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_clicks: {
        Row: {
          click_type: string | null
          created_at: string
          id: string
          product_id: string
          user_id: string | null
          viewer_tribe: string | null
        }
        ComputedFields: never
        Insert: {
          click_type?: string | null
          created_at?: string
          id?: string
          product_id: string
          user_id?: string | null
          viewer_tribe?: string | null
        }
        Update: {
          click_type?: string | null
          created_at?: string
          id?: string
          product_id?: string
          user_id?: string | null
          viewer_tribe?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_clicks_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_views: {
        Row: {
          created_at: string
          id: string
          product_id: string
          user_id: string | null
          viewer_tribe: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          product_id: string
          user_id?: string | null
          viewer_tribe?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          product_id?: string
          user_id?: string | null
          viewer_tribe?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_views_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          brand_id: string | null
          buy_link: string | null
          categories: string[] | null
          created_at: string
          description: string | null
          discount_code: string | null
          id: string
          image_url: string | null
          is_active: boolean
          is_sold_out: boolean
          is_special_offer: boolean
          price: number
          shop_id: string | null
          status: string
          stock_quantity: number | null
          target_tribe: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          brand_id?: string | null
          buy_link?: string | null
          categories?: string[] | null
          created_at?: string
          description?: string | null
          discount_code?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_sold_out?: boolean
          is_special_offer?: boolean
          price?: number
          shop_id?: string | null
          status?: string
          stock_quantity?: number | null
          target_tribe?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          brand_id?: string | null
          buy_link?: string | null
          categories?: string[] | null
          created_at?: string
          description?: string | null
          discount_code?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_sold_out?: boolean
          is_special_offer?: boolean
          price?: number
          shop_id?: string | null
          status?: string
          stock_quantity?: number | null
          target_tribe?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          academic_level: string | null
          academic_year: string | null
          avatar_url: string | null
          bio: string | null
          brand_description: string | null
          brand_logo_url: string | null
          brand_name: string | null
          created_at: string
          entity_application: string | null
          entity_application_name: string | null
          faculty: string | null
          full_name: string | null
          has_completed_onboarding: boolean
          id: string
          is_platform_owner: boolean
          is_verified: boolean
          last_active_at: string | null
          nickname: string
          points: number
          portal_type: string | null
          program: string | null
          push_token: string | null
          queue_position: number | null
          role: string | null
          social_links: Json | null
          status: string
          student_id_card_url: string | null
          student_id_number: string | null
          student_id_url: string | null
          terms_accepted_at: string | null
          tribe: string | null
          tribe_id: string | null
          tribe_type: string | null
          updated_at: string
          user_id: string
          verification_code: string | null
          website_url: string | null
          whatsapp_number: string | null
          year_of_study: number | null
        }
        ComputedFields: never
        Insert: {
          academic_level?: string | null
          academic_year?: string | null
          avatar_url?: string | null
          bio?: string | null
          brand_description?: string | null
          brand_logo_url?: string | null
          brand_name?: string | null
          created_at?: string
          entity_application?: string | null
          entity_application_name?: string | null
          faculty?: string | null
          full_name?: string | null
          has_completed_onboarding?: boolean
          id?: string
          is_platform_owner?: boolean
          is_verified?: boolean
          last_active_at?: string | null
          nickname: string
          points?: number
          portal_type?: string | null
          program?: string | null
          push_token?: string | null
          queue_position?: number | null
          role?: string | null
          social_links?: Json | null
          status?: string
          student_id_card_url?: string | null
          student_id_number?: string | null
          student_id_url?: string | null
          terms_accepted_at?: string | null
          tribe?: string | null
          tribe_id?: string | null
          tribe_type?: string | null
          updated_at?: string
          user_id: string
          verification_code?: string | null
          website_url?: string | null
          whatsapp_number?: string | null
          year_of_study?: number | null
        }
        Update: {
          academic_level?: string | null
          academic_year?: string | null
          avatar_url?: string | null
          bio?: string | null
          brand_description?: string | null
          brand_logo_url?: string | null
          brand_name?: string | null
          created_at?: string
          entity_application?: string | null
          entity_application_name?: string | null
          faculty?: string | null
          full_name?: string | null
          has_completed_onboarding?: boolean
          id?: string
          is_platform_owner?: boolean
          is_verified?: boolean
          last_active_at?: string | null
          nickname?: string
          points?: number
          portal_type?: string | null
          program?: string | null
          push_token?: string | null
          queue_position?: number | null
          role?: string | null
          social_links?: Json | null
          status?: string
          student_id_card_url?: string | null
          student_id_number?: string | null
          student_id_url?: string | null
          terms_accepted_at?: string | null
          tribe?: string | null
          tribe_id?: string | null
          tribe_type?: string | null
          updated_at?: string
          user_id?: string
          verification_code?: string | null
          website_url?: string | null
          whatsapp_number?: string | null
          year_of_study?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: false
            referencedRelation: "active_tribes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: false
            referencedRelation: "trending_tribes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: false
            referencedRelation: "tribes"
            referencedColumns: ["id"]
          },
        ]
      }
      promoted_posts: {
        Row: {
          campaign_id: string | null
          content: string
          created_at: string
          id: string
          is_active: boolean
          target_link: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          campaign_id?: string | null
          content: string
          created_at?: string
          id?: string
          is_active?: boolean
          target_link?: string | null
          user_id: string
        }
        Update: {
          campaign_id?: string | null
          content?: string
          created_at?: string
          id?: string
          is_active?: boolean
          target_link?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "promoted_posts_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      quotations: {
        Row: {
          brand_id: string
          campaign_id: string | null
          created_at: string
          currency: string
          event_id: string | null
          id: string
          issued_by: string | null
          line_items: NonNullable<Json>
          notes: string | null
          responded_at: string | null
          status: string
          title: string
          total: number
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          brand_id: string
          campaign_id?: string | null
          created_at?: string
          currency?: string
          event_id?: string | null
          id?: string
          issued_by?: string | null
          line_items?: NonNullable<Json>
          notes?: string | null
          responded_at?: string | null
          status?: string
          title: string
          total: number
          valid_until?: string | null
        }
        Update: {
          brand_id?: string
          campaign_id?: string | null
          created_at?: string
          currency?: string
          event_id?: string | null
          id?: string
          issued_by?: string | null
          line_items?: NonNullable<Json>
          notes?: string | null
          responded_at?: string | null
          status?: string
          title?: string
          total?: number
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quotations_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotations_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "campus_event_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      revenue_share_policies: {
        Row: {
          created_at: string
          created_by: string | null
          effective_from: string | null
          eligibility_rules: string | null
          id: string
          is_enabled: boolean
          name: string
          operating_cost_pct: number
          student_pool_pct: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          effective_from?: string | null
          eligibility_rules?: string | null
          id?: string
          is_enabled?: boolean
          name: string
          operating_cost_pct?: number
          student_pool_pct?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          effective_from?: string | null
          eligibility_rules?: string | null
          id?: string
          is_enabled?: boolean
          name?: string
          operating_cost_pct?: number
          student_pool_pct?: number
          updated_at?: string
        }
        Relationships: []
      }
      room_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          room_id: string
          status: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          room_id: string
          status?: string | null
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          room_id?: string
          status?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "room_messages_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "room_lifecycle_stats"
            referencedColumns: ["room_id"]
          },
          {
            foreignKeyName: "room_messages_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      rooms: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          last_activity_at: string | null
          post_id: string | null
          title: string
          tribe: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          last_activity_at?: string | null
          post_id?: string | null
          title: string
          tribe?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          last_activity_at?: string | null
          post_id?: string | null
          title?: string
          tribe?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rooms_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "following_feed"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rooms_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "hot_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rooms_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      stories: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          link_url: string | null
          media_type: string
          media_url: string
          text_overlay: string | null
          tribe: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string
          id?: string
          link_url?: string | null
          media_type?: string
          media_url: string
          text_overlay?: string | null
          tribe?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          link_url?: string | null
          media_type?: string
          media_url?: string
          text_overlay?: string | null
          tribe?: string | null
          user_id?: string
        }
        Relationships: []
      }
      student_shops: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          shop_name: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          shop_name: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          shop_name?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      support_messages: {
        Row: {
          attachments: NonNullable<Json>
          content: string
          created_at: string
          id: string
          is_read: boolean
          receiver_id: string | null
          sender_id: string
          sender_role: string
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          attachments?: NonNullable<Json>
          content: string
          created_at?: string
          id?: string
          is_read?: boolean
          receiver_id?: string | null
          sender_id: string
          sender_role?: string
          thread_id: string
        }
        Update: {
          attachments?: NonNullable<Json>
          content?: string
          created_at?: string
          id?: string
          is_read?: boolean
          receiver_id?: string | null
          sender_id?: string
          sender_role?: string
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "support_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      support_threads: {
        Row: {
          admin_id: string | null
          created_at: string
          id: string
          last_message_at: string
          status: string
          subject: string | null
          unread_for_admin: boolean
          unread_for_user: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_id?: string | null
          created_at?: string
          id?: string
          last_message_at?: string
          status?: string
          subject?: string | null
          unread_for_admin?: boolean
          unread_for_user?: boolean
          user_id: string
        }
        Update: {
          admin_id?: string | null
          created_at?: string
          id?: string
          last_message_at?: string
          status?: string
          subject?: string | null
          unread_for_admin?: boolean
          unread_for_user?: boolean
          user_id?: string
        }
        Relationships: []
      }
      tribe_rosters: {
        Row: {
          academic_year: string
          claimed_at: string | null
          claimed_by: string | null
          created_at: string
          faculty: string
          full_name: string
          id: string
          program: string
          student_id_number: string
          tribe_id: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          academic_year: string
          claimed_at?: string | null
          claimed_by?: string | null
          created_at?: string
          faculty: string
          full_name: string
          id?: string
          program: string
          student_id_number: string
          tribe_id: string
          uploaded_by?: string | null
        }
        Update: {
          academic_year?: string
          claimed_at?: string | null
          claimed_by?: string | null
          created_at?: string
          faculty?: string
          full_name?: string
          id?: string
          program?: string
          student_id_number?: string
          tribe_id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tribe_rosters_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: false
            referencedRelation: "active_tribes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tribe_rosters_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: false
            referencedRelation: "trending_tribes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tribe_rosters_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: false
            referencedRelation: "tribes"
            referencedColumns: ["id"]
          },
        ]
      }
      tribe_settings: {
        Row: {
          current_active_count: number
          max_capacity: number
          tribe_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          current_active_count?: number
          max_capacity?: number
          tribe_id: string
          updated_at?: string
        }
        Update: {
          current_active_count?: number
          max_capacity?: number
          tribe_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tribe_settings_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: true
            referencedRelation: "active_tribes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tribe_settings_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: true
            referencedRelation: "trending_tribes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tribe_settings_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: true
            referencedRelation: "tribes"
            referencedColumns: ["id"]
          },
        ]
      }
      tribes: {
        Row: {
          bio: string | null
          contacts: NonNullable<Json>
          cover_url: string | null
          created_at: string
          description: string | null
          entity_type: string
          id: string
          is_verified: boolean
          is_visible: boolean
          links: NonNullable<Json>
          logo_url: string | null
          member_count: number
          member_limit: number | null
          name: string
          owner_id: string | null
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bio?: string | null
          contacts?: NonNullable<Json>
          cover_url?: string | null
          created_at?: string
          description?: string | null
          entity_type?: string
          id?: string
          is_verified?: boolean
          is_visible?: boolean
          links?: NonNullable<Json>
          logo_url?: string | null
          member_count?: number
          member_limit?: number | null
          name: string
          owner_id?: string | null
          type?: string
          updated_at?: string
        }
        Update: {
          bio?: string | null
          contacts?: NonNullable<Json>
          cover_url?: string | null
          created_at?: string
          description?: string | null
          entity_type?: string
          id?: string
          is_verified?: boolean
          is_visible?: boolean
          links?: NonNullable<Json>
          logo_url?: string | null
          member_count?: number
          member_limit?: number | null
          name?: string
          owner_id?: string | null
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_library_courses: {
        Row: {
          course_id: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          course_id?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_library_courses_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "library_courses"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          tribe: string | null
          tribe_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          tribe?: string | null
          tribe_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          tribe?: string | null
          tribe_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: false
            referencedRelation: "active_tribes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: false
            referencedRelation: "trending_tribes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: false
            referencedRelation: "tribes"
            referencedColumns: ["id"]
          },
        ]
      }
      verification_requests: {
        Row: {
          created_at: string
          id: string
          payload: NonNullable<Json>
          requested_by: string
          review_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          subject_id: string
          subject_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          requested_by: string
          review_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          subject_id: string
          subject_type: string
        }
        Update: {
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          requested_by?: string
          review_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          subject_id?: string
          subject_type?: string
        }
        Relationships: []
      }
    }
    Views: {
      active_tribes: {
        Row: {
          description: string | null
          follower_count: number | null
          id: string | null
          is_visible: boolean | null
          logo_url: string | null
          member_count: number | null
          name: string | null
          type: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      following_feed: {
        Row: {
          content: string | null
          created_at: string | null
          fire_count: number | null
          follower_user: string | null
          id: string | null
          is_hidden: boolean | null
          media_type: string | null
          media_url: string | null
          report_count: number | null
          target_tribe: string | null
          user_id: string | null
          visibility: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      hot_posts: {
        Row: {
          content: string | null
          created_at: string | null
          fire_count: number | null
          hot_score: number | null
          id: string | null
          media_type: string | null
          media_url: string | null
          tribe_id: string | null
          user_id: string | null
          view_count: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "profiles_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: false
            referencedRelation: "active_tribes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: false
            referencedRelation: "trending_tribes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: false
            referencedRelation: "tribes"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles_public: {
        Row: {
          academic_level: string | null
          avatar_url: string | null
          bio: string | null
          brand_description: string | null
          brand_logo_url: string | null
          brand_name: string | null
          created_at: string | null
          id: string | null
          is_verified: boolean | null
          nickname: string | null
          points: number | null
          role: string | null
          social_links: Json | null
          tribe: string | null
          tribe_id: string | null
          tribe_type: string | null
          user_id: string | null
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          academic_level?: string | null
          avatar_url?: string | null
          bio?: string | null
          brand_description?: string | null
          brand_logo_url?: string | null
          brand_name?: string | null
          created_at?: string | null
          id?: string | null
          is_verified?: boolean | null
          nickname?: string | null
          points?: number | null
          role?: string | null
          social_links?: Json | null
          tribe?: string | null
          tribe_id?: string | null
          tribe_type?: string | null
          user_id?: string | null
          website_url?: string | null
        }
        Update: {
          academic_level?: string | null
          avatar_url?: string | null
          bio?: string | null
          brand_description?: string | null
          brand_logo_url?: string | null
          brand_name?: string | null
          created_at?: string | null
          id?: string | null
          is_verified?: boolean | null
          nickname?: string | null
          points?: number | null
          role?: string | null
          social_links?: Json | null
          tribe?: string | null
          tribe_id?: string | null
          tribe_type?: string | null
          user_id?: string | null
          website_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: false
            referencedRelation: "active_tribes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: false
            referencedRelation: "trending_tribes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_tribe_id_fkey"
            columns: ["tribe_id"]
            isOneToOne: false
            referencedRelation: "tribes"
            referencedColumns: ["id"]
          },
        ]
      }
      room_lifecycle_stats: {
        Row: {
          created_at: string | null
          is_active: boolean | null
          last_activity_at: string | null
          message_count: number | null
          room_id: string | null
          title: string | null
          tribe: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      trending_tribes: {
        Row: {
          follower_count: number | null
          id: string | null
          name: string | null
          post_count: number | null
          type: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      accept_entity_invite: {
        Args: { p_token: string; p_user_id?: string }
        Returns: Json
      }
      admin_allocate_campaign_revenue: {
        Args: { _campaign_id: string; _gross: number; _policy_id: string }
        Returns: string
      }
      admin_clear_student_id: {
        Args: { admin_tribe?: string; profile_id: string }
        Returns: undefined
      }
      admin_decide_partnership: {
        Args: { _approve: boolean; _notes?: string; _partnership_id: string }
        Returns: undefined
      }
      admin_get_student_id: { Args: { _user_id: string }; Returns: string }
      admin_get_student_id_numbers: {
        Args: { admin_tribe?: string; profile_ids: string[] }
        Returns: {
          id: string
          student_id_number: string
        }[]
      }
      admin_get_student_id_urls: {
        Args: { admin_tribe?: string; profile_ids: string[] }
        Returns: {
          id: string
          student_id_url: string
        }[]
      }
      admin_get_user_id_by_email: { Args: { p_email: string }; Returns: string }
      admin_issue_quotation: {
        Args: {
          _brand_id: string
          _campaign_id?: string
          _event_id?: string
          _line_items: Json
          _notes?: string
          _title: string
          _total: number
          _valid_until?: string
        }
        Returns: string
      }
      admin_lookup_student_id: {
        Args: { _student_id: string }
        Returns: {
          avatar_url: string
          email: string
          full_name: string
          is_verified: boolean
          nickname: string
          status: string
          student_id_number: string
          tribe: string
          tribe_id: string
          user_id: string
          year_of_study: number
        }[]
      }
      admin_review_payment: {
        Args: { _confirm: boolean; _notes?: string; _payment_id: string }
        Returns: undefined
      }
      admin_set_business_status: {
        Args: {
          _brand_id: string
          _reason?: string
          _status: Database["public"]["Enums"]["business_status"]
        }
        Returns: undefined
      }
      admin_set_entity_verified: {
        Args: { row_id: string; table_name: string; value: boolean }
        Returns: undefined
      }
      admin_set_verification: {
        Args: { admin_tribe?: string; profile_id: string; verified: boolean }
        Returns: undefined
      }
      admin_tribe_ids: { Args: { _uid: string }; Returns: string[] }
      ai_usage_peek: {
        Args: { p_scope: string; p_window_seconds: number }
        Returns: number
      }
      ai_usage_tick: {
        Args: { p_limit: number; p_scope: string; p_window_seconds: number }
        Returns: {
          allowed: boolean
          current_count: number
        }[]
      }
      award_points: {
        Args: { _points: number; _reason: string; _user_id: string }
        Returns: undefined
      }
      brand_campaign_stats: {
        Args: { _brand_id: string; _campaign_id?: string }
        Returns: Json
      }
      brand_is_commercial: { Args: { _brand_id: string }; Returns: boolean }
      business_apply_partnership: {
        Args: { _brand_id: string; _notes?: string; _plan_id: string }
        Returns: string
      }
      business_open_account: { Args: { _page_id?: string }; Returns: string }
      business_respond_quotation: {
        Args: { _accept: boolean; _quotation_id: string }
        Returns: undefined
      }
      business_submit_for_verification: {
        Args: { _brand_id: string }
        Returns: undefined
      }
      can_access_brand_folder: { Args: { _folder: string }; Returns: boolean }
      can_access_room: {
        Args: { _room_id: string; _uid: string }
        Returns: boolean
      }
      can_admin_modify: {
        Args: { _admin_id: string; _target_user_id: string }
        Returns: boolean
      }
      can_admin_view_user_folder: {
        Args: { _folder: string }
        Returns: boolean
      }
      can_create_room: {
        Args: { p_created_by: string; p_post_id: string }
        Returns: boolean
      }
      can_manage_brand_folder: { Args: { _folder: string }; Returns: boolean }
      can_read_post: {
        Args: { _post_id: string; _uid: string }
        Returns: boolean
      }
      can_write_content: { Args: Record<PropertyKey, never>; Returns: boolean }
      corporate_activate_profile: {
        Args: { _portal: string; _student_id: string }
        Returns: undefined
      }
      corporate_id_taken: {
        Args: { _portal: string; _student_id: string }
        Returns: boolean
      }
      create_discussion_room: {
        Args: { p_post_id: string; p_title: string; p_tribe?: string }
        Returns: string
      }
      current_user_tribe_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      enroll_student: {
        Args: { _roster_id: string; _tribe_id: string }
        Returns: Json
      }
      get_entity_invite: {
        Args: { p_token: string }
        Returns: {
          email: string
          entity_id: string
          entity_name: string
          entity_type: string
          expires_at: string
          id: string
          team_role: string
        }[]
      }
      get_my_sensitive_profile: {
        Args: Record<PropertyKey, never>
        Returns: {
          push_token: string
          student_id_url: string
          verification_code: string
          whatsapp_number: string
        }[]
      }
      get_my_student_id: { Args: Record<PropertyKey, never>; Returns: string }
      get_room_lifecycle_stats: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_room_message_counts: {
        Args: { room_ids: string[] }
        Returns: {
          message_count: number
          room_id: string
        }[]
      }
      get_tribe_leaderboard: {
        Args: { p_limit?: number }
        Returns: {
          member_count: number
          total_points: number
          tribe: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      is_brand_manager: { Args: { _brand_id: string }; Returns: boolean }
      is_brand_member: { Args: { _brand_id: string }; Returns: boolean }
      is_campus_admin_for: {
        Args: { _tribe_id: string; _uid: string }
        Returns: boolean
      }
      is_entity_member: {
        Args: {
          _entity_id: string
          _entity_type: Database["public"]["Enums"]["entity_type"]
        }
        Returns: boolean
      }
      is_entity_team_owner_or_admin: {
        Args: {
          _entity_id: string
          _entity_type: Database["public"]["Enums"]["entity_type"]
        }
        Returns: boolean
      }
      is_platform_owner: { Args: { _user_id: string }; Returns: boolean }
      is_same_tribe_admin: {
        Args: { _admin_id: string; _target_user_id: string }
        Returns: boolean
      }
      is_super_admin: { Args: { _user_id: string }; Returns: boolean }
      is_tribe_admin_of: { Args: { _tribe_id: string }; Returns: boolean }
      is_verified: { Args: { _user_id: string }; Returns: boolean }
      log_admin_action: {
        Args: { _action: string; _details: Json }
        Returns: undefined
      }
      match_library_chunks: {
        Args: {
          p_course_id: string
          p_match_count?: number
          p_query_embedding: string
        }
        Returns: {
          content: string
          document_id: string
          id: string
          similarity: number
        }[]
      }
      nickname_to_email: { Args: { _nickname: string }; Returns: string }
      profile_id_taken: {
        Args: { _student_id: string; _tribe_id: string }
        Returns: boolean
      }
      promote_entity_application: {
        Args: { p_approve?: boolean; p_profile_id: string }
        Returns: Json
      }
      promote_queue: { Args: { _tribe_id: string }; Returns: number }
      record_ad_event: {
        Args: { _campaign_id: string; _event_type: string; _placement: string }
        Returns: boolean
      }
      tribe_id_by_name: { Args: { _name: string }; Returns: string }
      update_last_active: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      user_tribe_id: { Args: { _uid: string }; Returns: string }
      validate_id_against_masks: {
        Args: { _student_id: string; _tribe_id: string }
        Returns: boolean
      }
      verify_student_roster: {
        Args: {
          _faculty: string
          _full_name: string
          _program: string
          _student_id: string
          _tribe_id: string
          _year: string
        }
        Returns: boolean
      }
      verify_student_roster_v2: {
        Args: {
          _full_name: string
          _program: string
          _student_id: string
          _tribe_id: string
        }
        Returns: string
      }
    }
    Enums: {
      app_role:
        | "user"
        | "tribe_admin"
        | "super_admin"
        | "vip_brand"
        | "media_house"
      business_status:
        | "pending_verification"
        | "verified"
        | "partnership_pending"
        | "active_partner"
        | "suspended"
        | "rejected"
      campaign_status:
        | "draft"
        | "submitted"
        | "under_review"
        | "quotation_pending"
        | "awaiting_payment"
        | "approved"
        | "scheduled"
        | "active"
        | "paused"
        | "completed"
        | "rejected"
        | "cancelled"
      chat_sender: "user" | "ai"
      chat_type: "general" | "librarian"
      contract_status:
        | "draft"
        | "sent"
        | "signed"
        | "active"
        | "expired"
        | "terminated"
      entity_type: "brand" | "page" | "tribe"
      event_status:
        | "submitted"
        | "under_review"
        | "quotation_pending"
        | "awaiting_payment"
        | "approved"
        | "scheduled"
        | "completed"
        | "rejected"
        | "cancelled"
      invoice_status: "issued" | "partially_paid" | "paid" | "void" | "overdue"
      partnership_status:
        | "applied"
        | "approved"
        | "active"
        | "expired"
        | "rejected"
        | "cancelled"
      team_role: "owner" | "admin" | "editor" | "viewer"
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
      app_role: [
        "user",
        "tribe_admin",
        "super_admin",
        "vip_brand",
        "media_house",
      ],
      business_status: [
        "pending_verification",
        "verified",
        "partnership_pending",
        "active_partner",
        "suspended",
        "rejected",
      ],
      campaign_status: [
        "draft",
        "submitted",
        "under_review",
        "quotation_pending",
        "awaiting_payment",
        "approved",
        "scheduled",
        "active",
        "paused",
        "completed",
        "rejected",
        "cancelled",
      ],
      chat_sender: ["user", "ai"],
      chat_type: ["general", "librarian"],
      contract_status: [
        "draft",
        "sent",
        "signed",
        "active",
        "expired",
        "terminated",
      ],
      entity_type: ["brand", "page", "tribe"],
      event_status: [
        "submitted",
        "under_review",
        "quotation_pending",
        "awaiting_payment",
        "approved",
        "scheduled",
        "completed",
        "rejected",
        "cancelled",
      ],
      invoice_status: ["issued", "partially_paid", "paid", "void", "overdue"],
      partnership_status: [
        "applied",
        "approved",
        "active",
        "expired",
        "rejected",
        "cancelled",
      ],
      team_role: ["owner", "admin", "editor", "viewer"],
    },
  },
} as const
