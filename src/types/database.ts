
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "academic_events": {
                  Row: {
                    "audience": string,"created_at": string,"description": string | null,"ends_on": string,"id": string,"institute_id": string,"kind": string,"published_at": string | null,"starts_on": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "audience"?: string,"created_at"?: string,"description"?: string | null,"ends_on": string,"id"?: string,"institute_id": string,"kind": string,"published_at"?: string | null,"starts_on": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "audience"?: string,"created_at"?: string,"description"?: string | null,"ends_on"?: string,"id"?: string,"institute_id"?: string,"kind"?: string,"published_at"?: string | null,"starts_on"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "academic_events_institute_id_fkey"
      columns: ["institute_id"]
isOneToOne: false
      referencedRelation: "institutes"
      referencedColumns: ["id"]
    }
                  ]
                },"academic_terms": {
                  Row: {
                    "academic_year_id": string,"created_at": string,"ends_on": string,"id": string,"institute_id": string,"name": string,"starts_on": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "academic_year_id": string,"created_at"?: string,"ends_on": string,"id"?: string,"institute_id": string,"name": string,"starts_on": string,"updated_at"?: string
                  }
                  Update: {
                    "academic_year_id"?: string,"created_at"?: string,"ends_on"?: string,"id"?: string,"institute_id"?: string,"name"?: string,"starts_on"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "academic_terms_institute_id_academic_year_id_fkey"
      columns: ["institute_id","academic_year_id"]
isOneToOne: false
      referencedRelation: "academic_years"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"academic_years": {
                  Row: {
                    "created_at": string,"ends_on": string,"id": string,"institute_id": string,"is_current": boolean,"name": string,"starts_on": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ends_on": string,"id"?: string,"institute_id": string,"is_current"?: boolean,"name": string,"starts_on": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"ends_on"?: string,"id"?: string,"institute_id"?: string,"is_current"?: boolean,"name"?: string,"starts_on"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "academic_years_institute_id_fkey"
      columns: ["institute_id"]
isOneToOne: false
      referencedRelation: "institutes"
      referencedColumns: ["id"]
    }
                  ]
                },"admission_applications": {
                  Row: {
                    "academic_year_id": string,"address": string | null,"applicant_name": string,"application_no": string,"converted_student_id": string | null,"course_id": string,"created_at": string,"created_by": string | null,"date_of_birth": string,"decided_at": string | null,"decided_by": string | null,"decision_reason": string | null,"email": string | null,"enquiry_id": string | null,"gender": string | null,"guardian_email": string | null,"guardian_name": string,"guardian_phone": string,"guardian_relationship": string,"id": string,"institute_id": string,"phone": string | null,"review_notes": string | null,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "academic_year_id": string,"address"?: string | null,"applicant_name": string,"application_no"?: string,"converted_student_id"?: string | null,"course_id": string,"created_at"?: string,"created_by"?: string | null,"date_of_birth": string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_reason"?: string | null,"email"?: string | null,"enquiry_id"?: string | null,"gender"?: string | null,"guardian_email"?: string | null,"guardian_name": string,"guardian_phone": string,"guardian_relationship"?: string,"id"?: string,"institute_id": string,"phone"?: string | null,"review_notes"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "academic_year_id"?: string,"address"?: string | null,"applicant_name"?: string,"application_no"?: string,"converted_student_id"?: string | null,"course_id"?: string,"created_at"?: string,"created_by"?: string | null,"date_of_birth"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_reason"?: string | null,"email"?: string | null,"enquiry_id"?: string | null,"gender"?: string | null,"guardian_email"?: string | null,"guardian_name"?: string,"guardian_phone"?: string,"guardian_relationship"?: string,"id"?: string,"institute_id"?: string,"phone"?: string | null,"review_notes"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "admission_applications_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "admission_applications_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "admission_applications_institute_id_academic_year_id_fkey"
      columns: ["institute_id","academic_year_id"]
isOneToOne: false
      referencedRelation: "academic_years"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "admission_applications_institute_id_converted_student_id_fkey"
      columns: ["institute_id","converted_student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "admission_applications_institute_id_course_id_fkey"
      columns: ["institute_id","course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "admission_applications_institute_id_enquiry_id_fkey"
      columns: ["institute_id","enquiry_id"]
isOneToOne: false
      referencedRelation: "enquiries"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "admission_applications_institute_id_fkey"
      columns: ["institute_id"]
isOneToOne: false
      referencedRelation: "institutes"
      referencedColumns: ["id"]
    }
                  ]
                },"announcement_batches": {
                  Row: {
                    "announcement_id": string,"batch_id": string,"institute_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "announcement_id": string,"batch_id": string,"institute_id": string
                  }
                  Update: {
                    "announcement_id"?: string,"batch_id"?: string,"institute_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "announcement_batches_institute_id_announcement_id_fkey"
      columns: ["institute_id","announcement_id"]
isOneToOne: false
      referencedRelation: "announcements"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "announcement_batches_institute_id_batch_id_fkey"
      columns: ["institute_id","batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"announcements": {
                  Row: {
                    "audience_roles": (string)[],"body": string,"created_at": string,"created_by": string | null,"expires_on": string | null,"id": string,"institute_id": string,"title": string,"updated_at": string,"withdrawn_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "audience_roles"?: (string)[],"body": string,"created_at"?: string,"created_by"?: string | null,"expires_on"?: string | null,"id"?: string,"institute_id": string,"title": string,"updated_at"?: string,"withdrawn_at"?: string | null
                  }
                  Update: {
                    "audience_roles"?: (string)[],"body"?: string,"created_at"?: string,"created_by"?: string | null,"expires_on"?: string | null,"id"?: string,"institute_id"?: string,"title"?: string,"updated_at"?: string,"withdrawn_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "announcements_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "announcements_institute_id_fkey"
      columns: ["institute_id"]
isOneToOne: false
      referencedRelation: "institutes"
      referencedColumns: ["id"]
    }
                  ]
                },"assignment_attachments": {
                  Row: {
                    "assignment_id": string,"created_at": string,"id": string,"institute_id": string,"storage_path": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assignment_id": string,"created_at"?: string,"id"?: string,"institute_id": string,"storage_path": string,"title": string
                  }
                  Update: {
                    "assignment_id"?: string,"created_at"?: string,"id"?: string,"institute_id"?: string,"storage_path"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "assignment_attachments_institute_id_assignment_id_fkey"
      columns: ["institute_id","assignment_id"]
isOneToOne: false
      referencedRelation: "assignments"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"assignment_evaluations": {
                  Row: {
                    "created_at": string,"evaluated_by": string | null,"feedback": string | null,"id": string,"institute_id": string,"marks": number,"published_at": string | null,"submission_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"evaluated_by"?: string | null,"feedback"?: string | null,"id"?: string,"institute_id": string,"marks": number,"published_at"?: string | null,"submission_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"evaluated_by"?: string | null,"feedback"?: string | null,"id"?: string,"institute_id"?: string,"marks"?: number,"published_at"?: string | null,"submission_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "assignment_evaluations_evaluated_by_fkey"
      columns: ["evaluated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assignment_evaluations_institute_id_submission_id_fkey"
      columns: ["institute_id","submission_id"]
isOneToOne: false
      referencedRelation: "assignment_submissions"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"assignment_returns": {
                  Row: {
                    "comment": string,"institute_id": string,"returned_at": string,"returned_by": string | null,"submission_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "comment": string,"institute_id": string,"returned_at"?: string,"returned_by"?: string | null,"submission_id": string
                  }
                  Update: {
                    "comment"?: string,"institute_id"?: string,"returned_at"?: string,"returned_by"?: string | null,"submission_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "assignment_returns_institute_id_submission_id_fkey"
      columns: ["institute_id","submission_id"]
isOneToOne: false
      referencedRelation: "assignment_submissions"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "assignment_returns_returned_by_fkey"
      columns: ["returned_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"assignment_submissions": {
                  Row: {
                    "assignment_id": string,"attempt_no": number,"body": string | null,"enrollment_id": string,"file_name": string | null,"id": string,"institute_id": string,"is_late": boolean,"storage_path": string | null,"submitted_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assignment_id": string,"attempt_no": number,"body"?: string | null,"enrollment_id": string,"file_name"?: string | null,"id"?: string,"institute_id": string,"is_late": boolean,"storage_path"?: string | null,"submitted_at"?: string
                  }
                  Update: {
                    "assignment_id"?: string,"attempt_no"?: number,"body"?: string | null,"enrollment_id"?: string,"file_name"?: string | null,"id"?: string,"institute_id"?: string,"is_late"?: boolean,"storage_path"?: string | null,"submitted_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "assignment_submissions_institute_id_assignment_id_fkey"
      columns: ["institute_id","assignment_id"]
isOneToOne: false
      referencedRelation: "assignments"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "assignment_submissions_institute_id_enrollment_id_fkey"
      columns: ["institute_id","enrollment_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"assignments": {
                  Row: {
                    "allow_late": boolean,"batch_id": string,"course_id": string,"created_at": string,"created_by": string | null,"due_at": string,"id": string,"institute_id": string,"instructions": string | null,"max_marks": number,"published_at": string | null,"subject_id": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allow_late"?: boolean,"batch_id": string,"course_id": string,"created_at"?: string,"created_by"?: string | null,"due_at": string,"id"?: string,"institute_id": string,"instructions"?: string | null,"max_marks": number,"published_at"?: string | null,"subject_id": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "allow_late"?: boolean,"batch_id"?: string,"course_id"?: string,"created_at"?: string,"created_by"?: string | null,"due_at"?: string,"id"?: string,"institute_id"?: string,"instructions"?: string | null,"max_marks"?: number,"published_at"?: string | null,"subject_id"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "assignments_batch_id_course_id_fkey"
      columns: ["batch_id","course_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["id","course_id"]
    },{
      foreignKeyName: "assignments_course_id_subject_id_fkey"
      columns: ["course_id","subject_id"]
isOneToOne: false
      referencedRelation: "course_subjects"
      referencedColumns: ["course_id","subject_id"]
    },{
      foreignKeyName: "assignments_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assignments_institute_id_batch_id_fkey"
      columns: ["institute_id","batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"attendance_corrections": {
                  Row: {
                    "corrected_by": string | null,"created_at": string,"from_status": string,"id": string,"institute_id": string,"reason": string,"record_id": string,"to_status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "corrected_by"?: string | null,"created_at"?: string,"from_status": string,"id"?: string,"institute_id": string,"reason": string,"record_id": string,"to_status": string
                  }
                  Update: {
                    "corrected_by"?: string | null,"created_at"?: string,"from_status"?: string,"id"?: string,"institute_id"?: string,"reason"?: string,"record_id"?: string,"to_status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "attendance_corrections_corrected_by_fkey"
      columns: ["corrected_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_corrections_institute_id_record_id_fkey"
      columns: ["institute_id","record_id"]
isOneToOne: false
      referencedRelation: "attendance_records"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"attendance_records": {
                  Row: {
                    "created_at": string,"enrollment_id": string,"id": string,"institute_id": string,"remarks": string | null,"session_id": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"enrollment_id": string,"id"?: string,"institute_id": string,"remarks"?: string | null,"session_id": string,"status": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"enrollment_id"?: string,"id"?: string,"institute_id"?: string,"remarks"?: string | null,"session_id"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "attendance_records_institute_id_enrollment_id_fkey"
      columns: ["institute_id","enrollment_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "attendance_records_institute_id_session_id_fkey"
      columns: ["institute_id","session_id"]
isOneToOne: false
      referencedRelation: "attendance_sessions"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"attendance_sessions": {
                  Row: {
                    "batch_id": string,"created_at": string,"held_on": string,"id": string,"institute_id": string,"status": string,"subject_id": string,"submitted_at": string | null,"taken_by": string | null,"timetable_entry_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id": string,"created_at"?: string,"held_on": string,"id"?: string,"institute_id": string,"status"?: string,"subject_id": string,"submitted_at"?: string | null,"taken_by"?: string | null,"timetable_entry_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "batch_id"?: string,"created_at"?: string,"held_on"?: string,"id"?: string,"institute_id"?: string,"status"?: string,"subject_id"?: string,"submitted_at"?: string | null,"taken_by"?: string | null,"timetable_entry_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "attendance_sessions_institute_id_batch_id_fkey"
      columns: ["institute_id","batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "attendance_sessions_institute_id_subject_id_fkey"
      columns: ["institute_id","subject_id"]
isOneToOne: false
      referencedRelation: "subjects"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "attendance_sessions_institute_id_timetable_entry_id_fkey"
      columns: ["institute_id","timetable_entry_id"]
isOneToOne: false
      referencedRelation: "timetable_entries"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "attendance_sessions_taken_by_fkey"
      columns: ["taken_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"actor_id": string | null,"after": Json | null,"before": Json | null,"entity_id": string | null,"entity_type": string,"id": number,"institute_id": string | null,"occurred_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"after"?: Json | null,"before"?: Json | null,"entity_id"?: string | null,"entity_type": string,"id"?: never,"institute_id"?: string | null,"occurred_at"?: string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"after"?: Json | null,"before"?: Json | null,"entity_id"?: string | null,"entity_type"?: string,"id"?: never,"institute_id"?: string | null,"occurred_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_logs_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "audit_logs_institute_id_fkey"
      columns: ["institute_id"]
isOneToOne: false
      referencedRelation: "institutes"
      referencedColumns: ["id"]
    }
                  ]
                },"bank_statement_lines": {
                  Row: {
                    "account_name": string,"amount": number,"created_at": string,"decided_at": string | null,"decided_by": string | null,"description": string,"id": string,"institute_id": string,"note": string | null,"occurrence": number,"reference_no": string,"statement_id": string,"status": string,"transacted_on": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_name": string,"amount": number,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"description"?: string,"id"?: string,"institute_id": string,"note"?: string | null,"occurrence": number,"reference_no"?: string,"statement_id": string,"status"?: string,"transacted_on": string,"updated_at"?: string
                  }
                  Update: {
                    "account_name"?: string,"amount"?: number,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"description"?: string,"id"?: string,"institute_id"?: string,"note"?: string | null,"occurrence"?: number,"reference_no"?: string,"statement_id"?: string,"status"?: string,"transacted_on"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bank_statement_lines_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bank_statement_lines_institute_id_statement_id_fkey"
      columns: ["institute_id","statement_id"]
isOneToOne: false
      referencedRelation: "bank_statements"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"bank_statements": {
                  Row: {
                    "account_name": string,"created_at": string,"file_name": string,"id": string,"imported_by": string | null,"institute_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_name": string,"created_at"?: string,"file_name": string,"id"?: string,"imported_by"?: string | null,"institute_id": string
                  }
                  Update: {
                    "account_name"?: string,"created_at"?: string,"file_name"?: string,"id"?: string,"imported_by"?: string | null,"institute_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bank_statements_imported_by_fkey"
      columns: ["imported_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bank_statements_institute_id_fkey"
      columns: ["institute_id"]
isOneToOne: false
      referencedRelation: "institutes"
      referencedColumns: ["id"]
    }
                  ]
                },"batches": {
                  Row: {
                    "academic_year_id": string,"branch_id": string | null,"capacity": number,"course_id": string,"created_at": string,"id": string,"institute_id": string,"name": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "academic_year_id": string,"branch_id"?: string | null,"capacity"?: number,"course_id": string,"created_at"?: string,"id"?: string,"institute_id": string,"name": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "academic_year_id"?: string,"branch_id"?: string | null,"capacity"?: number,"course_id"?: string,"created_at"?: string,"id"?: string,"institute_id"?: string,"name"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "batches_institute_id_academic_year_id_fkey"
      columns: ["institute_id","academic_year_id"]
isOneToOne: false
      referencedRelation: "academic_years"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "batches_institute_id_branch_id_fkey"
      columns: ["institute_id","branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "batches_institute_id_course_id_fkey"
      columns: ["institute_id","course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"branches": {
                  Row: {
                    "address": string | null,"archived_at": string | null,"code": string,"created_at": string,"id": string,"institute_id": string,"name": string,"phone": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"archived_at"?: string | null,"code": string,"created_at"?: string,"id"?: string,"institute_id": string,"name": string,"phone"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"archived_at"?: string | null,"code"?: string,"created_at"?: string,"id"?: string,"institute_id"?: string,"name"?: string,"phone"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "branches_institute_id_fkey"
      columns: ["institute_id"]
isOneToOne: false
      referencedRelation: "institutes"
      referencedColumns: ["id"]
    }
                  ]
                },"cash_counts": {
                  Row: {
                    "counted": number,"counted_by": string | null,"counted_on": string,"created_at": string,"expected": number,"id": string,"institute_id": string,"note": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "counted": number,"counted_by"?: string | null,"counted_on": string,"created_at"?: string,"expected": number,"id"?: string,"institute_id": string,"note"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "counted"?: number,"counted_by"?: string | null,"counted_on"?: string,"created_at"?: string,"expected"?: number,"id"?: string,"institute_id"?: string,"note"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cash_counts_counted_by_fkey"
      columns: ["counted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cash_counts_institute_id_fkey"
      columns: ["institute_id"]
isOneToOne: false
      referencedRelation: "institutes"
      referencedColumns: ["id"]
    }
                  ]
                },"certificates": {
                  Row: {
                    "body": string,"certificate_no": string,"created_at": string,"id": string,"institute_id": string,"issued_by": string | null,"issued_on": string,"kind": string,"revoke_reason": string | null,"revoked_at": string | null,"snapshot": NonNullable<Json>,"student_id": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"certificate_no": string,"created_at"?: string,"id"?: string,"institute_id": string,"issued_by"?: string | null,"issued_on": string,"kind": string,"revoke_reason"?: string | null,"revoked_at"?: string | null,"snapshot": NonNullable<Json>,"student_id": string,"title": string
                  }
                  Update: {
                    "body"?: string,"certificate_no"?: string,"created_at"?: string,"id"?: string,"institute_id"?: string,"issued_by"?: string | null,"issued_on"?: string,"kind"?: string,"revoke_reason"?: string | null,"revoked_at"?: string | null,"snapshot"?: NonNullable<Json>,"student_id"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "certificates_institute_id_student_id_fkey"
      columns: ["institute_id","student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "certificates_issued_by_fkey"
      columns: ["issued_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"check_in_places": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"id": string,"institute_id": string,"latitude": number,"longitude": number,"name": string,"radius_m": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"id"?: string,"institute_id": string,"latitude": number,"longitude": number,"name": string,"radius_m"?: number,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"id"?: string,"institute_id"?: string,"latitude"?: number,"longitude"?: number,"name"?: string,"radius_m"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "check_in_places_institute_id_fkey"
      columns: ["institute_id"]
isOneToOne: false
      referencedRelation: "institutes"
      referencedColumns: ["id"]
    }
                  ]
                },"course_subjects": {
                  Row: {
                    "course_id": string,"created_at": string,"institute_id": string,"is_optional": boolean,"subject_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "course_id": string,"created_at"?: string,"institute_id": string,"is_optional"?: boolean,"subject_id": string
                  }
                  Update: {
                    "course_id"?: string,"created_at"?: string,"institute_id"?: string,"is_optional"?: boolean,"subject_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "course_subjects_institute_id_course_id_fkey"
      columns: ["institute_id","course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "course_subjects_institute_id_subject_id_fkey"
      columns: ["institute_id","subject_id"]
isOneToOne: false
      referencedRelation: "subjects"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"courses": {
                  Row: {
                    "archived_at": string | null,"code": string,"created_at": string,"department_id": string | null,"description": string | null,"id": string,"institute_id": string,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"code": string,"created_at"?: string,"department_id"?: string | null,"description"?: string | null,"id"?: string,"institute_id": string,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"code"?: string,"created_at"?: string,"department_id"?: string | null,"description"?: string | null,"id"?: string,"institute_id"?: string,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "courses_institute_id_department_id_fkey"
      columns: ["institute_id","department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "courses_institute_id_fkey"
      columns: ["institute_id"]
isOneToOne: false
      referencedRelation: "institutes"
      referencedColumns: ["id"]
    }
                  ]
                },"current_affairs": {
                  Row: {
                    "body": string,"category": string,"created_at": string,"created_by": string | null,"happened_on": string,"id": string,"institute_id": string,"source_url": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"category": string,"created_at"?: string,"created_by"?: string | null,"happened_on": string,"id"?: string,"institute_id": string,"source_url"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "body"?: string,"category"?: string,"created_at"?: string,"created_by"?: string | null,"happened_on"?: string,"id"?: string,"institute_id"?: string,"source_url"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "current_affairs_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "current_affairs_institute_id_fkey"
      columns: ["institute_id"]
isOneToOne: false
      referencedRelation: "institutes"
      referencedColumns: ["id"]
    }
                  ]
                },"departments": {
                  Row: {
                    "archived_at": string | null,"code": string,"created_at": string,"head_staff_id": string | null,"id": string,"institute_id": string,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"code": string,"created_at"?: string,"head_staff_id"?: string | null,"id"?: string,"institute_id": string,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"code"?: string,"created_at"?: string,"head_staff_id"?: string | null,"id"?: string,"institute_id"?: string,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "departments_institute_id_fkey"
      columns: ["institute_id"]
isOneToOne: false
      referencedRelation: "institutes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "departments_institute_id_head_staff_id_fkey"
      columns: ["institute_id","head_staff_id"]
isOneToOne: false
      referencedRelation: "staff_profiles"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"discussion_replies": {
                  Row: {
                    "author_id": string | null,"author_name": string,"body": string,"created_at": string,"hidden_at": string | null,"hidden_by": string | null,"id": string,"institute_id": string,"is_staff_author": boolean,"storage_path": string | null,"topic_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"author_name": string,"body": string,"created_at"?: string,"hidden_at"?: string | null,"hidden_by"?: string | null,"id"?: string,"institute_id": string,"is_staff_author": boolean,"storage_path"?: string | null,"topic_id": string
                  }
                  Update: {
                    "author_id"?: string | null,"author_name"?: string,"body"?: string,"created_at"?: string,"hidden_at"?: string | null,"hidden_by"?: string | null,"id"?: string,"institute_id"?: string,"is_staff_author"?: boolean,"storage_path"?: string | null,"topic_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "discussion_replies_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "discussion_replies_hidden_by_fkey"
      columns: ["hidden_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "discussion_replies_institute_id_topic_id_fkey"
      columns: ["institute_id","topic_id"]
isOneToOne: false
      referencedRelation: "discussion_topics"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"discussion_topics": {
                  Row: {
                    "author_id": string | null,"author_name": string,"batch_id": string,"body": string,"created_at": string,"hidden_at": string | null,"hidden_by": string | null,"id": string,"institute_id": string,"is_staff_author": boolean,"kind": string,"last_reply_at": string,"status": string,"storage_path": string | null,"subject_id": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"author_name": string,"batch_id": string,"body": string,"created_at"?: string,"hidden_at"?: string | null,"hidden_by"?: string | null,"id"?: string,"institute_id": string,"is_staff_author": boolean,"kind": string,"last_reply_at"?: string,"status"?: string,"storage_path"?: string | null,"subject_id": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "author_id"?: string | null,"author_name"?: string,"batch_id"?: string,"body"?: string,"created_at"?: string,"hidden_at"?: string | null,"hidden_by"?: string | null,"id"?: string,"institute_id"?: string,"is_staff_author"?: boolean,"kind"?: string,"last_reply_at"?: string,"status"?: string,"storage_path"?: string | null,"subject_id"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "discussion_topics_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "discussion_topics_hidden_by_fkey"
      columns: ["hidden_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "discussion_topics_institute_id_batch_id_fkey"
      columns: ["institute_id","batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "discussion_topics_institute_id_subject_id_fkey"
      columns: ["institute_id","subject_id"]
isOneToOne: false
      referencedRelation: "subjects"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"enquiries": {
                  Row: {
                    "course_id": string | null,"created_at": string,"created_by": string | null,"email": string | null,"id": string,"institute_id": string,"notes": string | null,"owner_id": string | null,"phone": string,"prospect_name": string,"source": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "course_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"email"?: string | null,"id"?: string,"institute_id": string,"notes"?: string | null,"owner_id"?: string | null,"phone": string,"prospect_name": string,"source"?: string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "course_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"email"?: string | null,"id"?: string,"institute_id"?: string,"notes"?: string | null,"owner_id"?: string | null,"phone"?: string,"prospect_name"?: string,"source"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "enquiries_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "enquiries_institute_id_course_id_fkey"
      columns: ["institute_id","course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "enquiries_institute_id_fkey"
      columns: ["institute_id"]
isOneToOne: false
      referencedRelation: "institutes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "enquiries_institute_id_owner_id_fkey"
      columns: ["institute_id","owner_id"]
isOneToOne: false
      referencedRelation: "institute_memberships"
      referencedColumns: ["institute_id","user_id"]
    }
                  ]
                },"enquiry_followups": {
                  Row: {
                    "channel": string,"completed_at": string | null,"created_at": string,"created_by": string | null,"enquiry_id": string,"id": string,"institute_id": string,"next_follow_up_on": string | null,"notes": string,"outcome": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "channel"?: string,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"enquiry_id": string,"id"?: string,"institute_id": string,"next_follow_up_on"?: string | null,"notes": string,"outcome"?: string | null
                  }
                  Update: {
                    "channel"?: string,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"enquiry_id"?: string,"id"?: string,"institute_id"?: string,"next_follow_up_on"?: string | null,"notes"?: string,"outcome"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "enquiry_followups_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "enquiry_followups_institute_id_enquiry_id_fkey"
      columns: ["institute_id","enquiry_id"]
isOneToOne: false
      referencedRelation: "enquiries"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"enrollment_history": {
                  Row: {
                    "changed_by": string | null,"created_at": string,"enrollment_id": string,"from_batch_id": string | null,"from_status": string | null,"id": string,"institute_id": string,"reason": string,"to_batch_id": string,"to_status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_by"?: string | null,"created_at"?: string,"enrollment_id": string,"from_batch_id"?: string | null,"from_status"?: string | null,"id"?: string,"institute_id": string,"reason": string,"to_batch_id": string,"to_status": string
                  }
                  Update: {
                    "changed_by"?: string | null,"created_at"?: string,"enrollment_id"?: string,"from_batch_id"?: string | null,"from_status"?: string | null,"id"?: string,"institute_id"?: string,"reason"?: string,"to_batch_id"?: string,"to_status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "enrollment_history_changed_by_fkey"
      columns: ["changed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "enrollment_history_from_batch_id_fkey"
      columns: ["from_batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "enrollment_history_institute_id_enrollment_id_fkey"
      columns: ["institute_id","enrollment_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "enrollment_history_to_batch_id_fkey"
      columns: ["to_batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["id"]
    }
                  ]
                },"enrollments": {
                  Row: {
                    "batch_id": string,"created_at": string,"ended_on": string | null,"enrolled_on": string,"id": string,"institute_id": string,"status": string,"student_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id": string,"created_at"?: string,"ended_on"?: string | null,"enrolled_on"?: string,"id"?: string,"institute_id": string,"status"?: string,"student_id": string,"updated_at"?: string
                  }
                  Update: {
                    "batch_id"?: string,"created_at"?: string,"ended_on"?: string | null,"enrolled_on"?: string,"id"?: string,"institute_id"?: string,"status"?: string,"student_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "enrollments_institute_id_batch_id_fkey"
      columns: ["institute_id","batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "enrollments_institute_id_student_id_fkey"
      columns: ["institute_id","student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"exam_answers": {
                  Row: {
                    "answer_text": string | null,"attempt_id": string,"exam_question_id": string,"file_path": string | null,"file_type": string | null,"id": string,"institute_id": string,"saved_at": string | null,"selected_option_ids": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "answer_text"?: string | null,"attempt_id": string,"exam_question_id": string,"file_path"?: string | null,"file_type"?: string | null,"id"?: string,"institute_id": string,"saved_at"?: string | null,"selected_option_ids"?: (string)[]
                  }
                  Update: {
                    "answer_text"?: string | null,"attempt_id"?: string,"exam_question_id"?: string,"file_path"?: string | null,"file_type"?: string | null,"id"?: string,"institute_id"?: string,"saved_at"?: string | null,"selected_option_ids"?: (string)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "exam_answers_institute_id_attempt_id_fkey"
      columns: ["institute_id","attempt_id"]
isOneToOne: false
      referencedRelation: "exam_attempts"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "exam_answers_institute_id_exam_question_id_fkey"
      columns: ["institute_id","exam_question_id"]
isOneToOne: false
      referencedRelation: "exam_questions"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"exam_attempts": {
                  Row: {
                    "attempt_no": number,"enrollment_id": string,"exam_id": string,"expires_at": string,"id": string,"institute_id": string,"started_at": string,"status": string,"submitted_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attempt_no": number,"enrollment_id": string,"exam_id": string,"expires_at": string,"id"?: string,"institute_id": string,"started_at"?: string,"status"?: string,"submitted_at"?: string | null
                  }
                  Update: {
                    "attempt_no"?: number,"enrollment_id"?: string,"exam_id"?: string,"expires_at"?: string,"id"?: string,"institute_id"?: string,"started_at"?: string,"status"?: string,"submitted_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "exam_attempts_institute_id_enrollment_id_fkey"
      columns: ["institute_id","enrollment_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "exam_attempts_institute_id_exam_id_fkey"
      columns: ["institute_id","exam_id"]
isOneToOne: false
      referencedRelation: "exams"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"exam_batches": {
                  Row: {
                    "batch_id": string,"exam_id": string,"institute_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id": string,"exam_id": string,"institute_id": string
                  }
                  Update: {
                    "batch_id"?: string,"exam_id"?: string,"institute_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "exam_batches_institute_id_batch_id_fkey"
      columns: ["institute_id","batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "exam_batches_institute_id_exam_id_fkey"
      columns: ["institute_id","exam_id"]
isOneToOne: false
      referencedRelation: "exams"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"exam_evaluations": {
                  Row: {
                    "answer_id": string,"evaluated_by": string | null,"feedback": string | null,"institute_id": string,"is_auto": boolean,"marks": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answer_id": string,"evaluated_by"?: string | null,"feedback"?: string | null,"institute_id": string,"is_auto"?: boolean,"marks": number,"updated_at"?: string
                  }
                  Update: {
                    "answer_id"?: string,"evaluated_by"?: string | null,"feedback"?: string | null,"institute_id"?: string,"is_auto"?: boolean,"marks"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "exam_evaluations_evaluated_by_fkey"
      columns: ["evaluated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "exam_evaluations_institute_id_answer_id_fkey"
      columns: ["institute_id","answer_id"]
isOneToOne: false
      referencedRelation: "exam_answers"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"exam_questions": {
                  Row: {
                    "exam_id": string,"id": string,"institute_id": string,"marks": number,"negative_marks": number,"position": number,"question_id": string,"section_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "exam_id": string,"id"?: string,"institute_id": string,"marks": number,"negative_marks"?: number,"position": number,"question_id": string,"section_id"?: string | null
                  }
                  Update: {
                    "exam_id"?: string,"id"?: string,"institute_id"?: string,"marks"?: number,"negative_marks"?: number,"position"?: number,"question_id"?: string,"section_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "exam_questions_exam_id_section_id_fkey"
      columns: ["exam_id","section_id"]
isOneToOne: false
      referencedRelation: "exam_sections"
      referencedColumns: ["exam_id","id"]
    },{
      foreignKeyName: "exam_questions_institute_id_exam_id_fkey"
      columns: ["institute_id","exam_id"]
isOneToOne: false
      referencedRelation: "exams"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "exam_questions_institute_id_question_id_fkey"
      columns: ["institute_id","question_id"]
isOneToOne: false
      referencedRelation: "questions"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"exam_results": {
                  Row: {
                    "attempt_id": string,"batch_rank": number | null,"enrollment_id": string,"exam_id": string,"grade": string | null,"id": string,"institute_id": string,"is_passed": boolean,"max_marks": number,"percentile": number | null,"published_at": string,"rank": number | null,"students": number | null,"total_marks": number
                  }
                  ComputedFields: never
                  Insert: {
                    "attempt_id": string,"batch_rank"?: number | null,"enrollment_id": string,"exam_id": string,"grade"?: string | null,"id"?: string,"institute_id": string,"is_passed": boolean,"max_marks": number,"percentile"?: number | null,"published_at"?: string,"rank"?: number | null,"students"?: number | null,"total_marks": number
                  }
                  Update: {
                    "attempt_id"?: string,"batch_rank"?: number | null,"enrollment_id"?: string,"exam_id"?: string,"grade"?: string | null,"id"?: string,"institute_id"?: string,"is_passed"?: boolean,"max_marks"?: number,"percentile"?: number | null,"published_at"?: string,"rank"?: number | null,"students"?: number | null,"total_marks"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "exam_results_institute_id_attempt_id_fkey"
      columns: ["institute_id","attempt_id"]
isOneToOne: false
      referencedRelation: "exam_attempts"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "exam_results_institute_id_enrollment_id_fkey"
      columns: ["institute_id","enrollment_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "exam_results_institute_id_exam_id_fkey"
      columns: ["institute_id","exam_id"]
isOneToOne: false
      referencedRelation: "exams"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"exam_sections": {
                  Row: {
                    "exam_id": string,"id": string,"institute_id": string,"minutes": number | null,"position": number,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "exam_id": string,"id"?: string,"institute_id": string,"minutes"?: number | null,"position": number,"title": string
                  }
                  Update: {
                    "exam_id"?: string,"id"?: string,"institute_id"?: string,"minutes"?: number | null,"position"?: number,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "exam_sections_institute_id_exam_id_fkey"
      columns: ["institute_id","exam_id"]
isOneToOne: false
      referencedRelation: "exams"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"exams": {
                  Row: {
                    "closes_at": string,"created_at": string,"created_by": string | null,"duration_minutes": number,"id": string,"institute_id": string,"instructions": string | null,"is_on_paper": boolean,"max_attempts": number,"opens_at": string,"pass_marks": number,"results_published_at": string | null,"shuffle_options": boolean,"shuffle_questions": boolean,"status": string,"subject_id": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "closes_at": string,"created_at"?: string,"created_by"?: string | null,"duration_minutes": number,"id"?: string,"institute_id": string,"instructions"?: string | null,"is_on_paper"?: boolean,"max_attempts"?: number,"opens_at": string,"pass_marks"?: number,"results_published_at"?: string | null,"shuffle_options"?: boolean,"shuffle_questions"?: boolean,"status"?: string,"subject_id": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "closes_at"?: string,"created_at"?: string,"created_by"?: string | null,"duration_minutes"?: number,"id"?: string,"institute_id"?: string,"instructions"?: string | null,"is_on_paper"?: boolean,"max_attempts"?: number,"opens_at"?: string,"pass_marks"?: number,"results_published_at"?: string | null,"shuffle_options"?: boolean,"shuffle_questions"?: boolean,"status"?: string,"subject_id"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "exams_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "exams_institute_id_subject_id_fkey"
      columns: ["institute_id","subject_id"]
isOneToOne: false
      referencedRelation: "subjects"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"fee_adjustments": {
                  Row: {
                    "amount": number,"created_at": string,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"id": string,"institute_id": string,"invoice_id": string,"kind": string,"reason": string,"requested_by": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"id"?: string,"institute_id": string,"invoice_id": string,"kind": string,"reason": string,"requested_by": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"id"?: string,"institute_id"?: string,"invoice_id"?: string,"kind"?: string,"reason"?: string,"requested_by"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fee_adjustments_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fee_adjustments_institute_id_invoice_id_fkey"
      columns: ["institute_id","invoice_id"]
isOneToOne: false
      referencedRelation: "invoice_balances"
      referencedColumns: ["institute_id","invoice_id"]
    },{
      foreignKeyName: "fee_adjustments_institute_id_invoice_id_fkey"
      columns: ["institute_id","invoice_id"]
isOneToOne: false
      referencedRelation: "student_invoices"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "fee_adjustments_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"fee_installments": {
                  Row: {
                    "amount": number,"due_on": string,"id": string,"institute_id": string,"invoice_id": string,"position": number
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"due_on": string,"id"?: string,"institute_id": string,"invoice_id": string,"position": number
                  }
                  Update: {
                    "amount"?: number,"due_on"?: string,"id"?: string,"institute_id"?: string,"invoice_id"?: string,"position"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "fee_installments_institute_id_invoice_id_fkey"
      columns: ["institute_id","invoice_id"]
isOneToOne: false
      referencedRelation: "invoice_balances"
      referencedColumns: ["institute_id","invoice_id"]
    },{
      foreignKeyName: "fee_installments_institute_id_invoice_id_fkey"
      columns: ["institute_id","invoice_id"]
isOneToOne: false
      referencedRelation: "student_invoices"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"fee_structure_items": {
                  Row: {
                    "amount": number,"created_at": string,"fee_structure_id": string,"id": string,"institute_id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"fee_structure_id": string,"id"?: string,"institute_id": string,"name": string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"fee_structure_id"?: string,"id"?: string,"institute_id"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fee_structure_items_institute_id_fee_structure_id_fkey"
      columns: ["institute_id","fee_structure_id"]
isOneToOne: false
      referencedRelation: "fee_structures"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"fee_structure_terms": {
                  Row: {
                    "amount": number,"created_at": string,"due_on": string,"fee_structure_id": string,"id": string,"institute_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"due_on": string,"fee_structure_id": string,"id"?: string,"institute_id": string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"due_on"?: string,"fee_structure_id"?: string,"id"?: string,"institute_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fee_structure_terms_institute_id_fee_structure_id_fkey"
      columns: ["institute_id","fee_structure_id"]
isOneToOne: false
      referencedRelation: "fee_structures"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"fee_structures": {
                  Row: {
                    "academic_year_id": string,"batch_id": string | null,"course_id": string,"created_at": string,"id": string,"institute_id": string,"name": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "academic_year_id": string,"batch_id"?: string | null,"course_id": string,"created_at"?: string,"id"?: string,"institute_id": string,"name": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "academic_year_id"?: string,"batch_id"?: string | null,"course_id"?: string,"created_at"?: string,"id"?: string,"institute_id"?: string,"name"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fee_structures_batch_id_course_id_fkey"
      columns: ["batch_id","course_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["id","course_id"]
    },{
      foreignKeyName: "fee_structures_institute_id_academic_year_id_fkey"
      columns: ["institute_id","academic_year_id"]
isOneToOne: false
      referencedRelation: "academic_years"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "fee_structures_institute_id_batch_id_fkey"
      columns: ["institute_id","batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "fee_structures_institute_id_course_id_fkey"
      columns: ["institute_id","course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"guardians": {
                  Row: {
                    "created_at": string,"email": string | null,"full_name": string,"id": string,"institute_id": string,"phone": string,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email"?: string | null,"full_name": string,"id"?: string,"institute_id": string,"phone": string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"email"?: string | null,"full_name"?: string,"id"?: string,"institute_id"?: string,"phone"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "guardians_institute_id_fkey"
      columns: ["institute_id"]
isOneToOne: false
      referencedRelation: "institutes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "guardians_institute_id_user_id_fkey"
      columns: ["institute_id","user_id"]
isOneToOne: true
      referencedRelation: "institute_memberships"
      referencedColumns: ["institute_id","user_id"]
    }
                  ]
                },"help_replies": {
                  Row: {
                    "author_id": string | null,"author_name": string,"body": string,"created_at": string,"id": string,"institute_id": string,"is_internal": boolean,"is_office": boolean,"ticket_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"author_name": string,"body": string,"created_at"?: string,"id"?: string,"institute_id": string,"is_internal"?: boolean,"is_office": boolean,"ticket_id": string
                  }
                  Update: {
                    "author_id"?: string | null,"author_name"?: string,"body"?: string,"created_at"?: string,"id"?: string,"institute_id"?: string,"is_internal"?: boolean,"is_office"?: boolean,"ticket_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "help_replies_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "help_replies_institute_id_ticket_id_fkey"
      columns: ["institute_id","ticket_id"]
isOneToOne: false
      referencedRelation: "help_tickets"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"help_tickets": {
                  Row: {
                    "assigned_name": string | null,"assigned_to": string | null,"author_id": string | null,"author_name": string,"body": string,"category": string,"created_at": string,"id": string,"institute_id": string,"last_reply_at": string,"priority": string,"solved_at": string | null,"status": string,"ticket_no": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_name"?: string | null,"assigned_to"?: string | null,"author_id"?: string | null,"author_name": string,"body": string,"category": string,"created_at"?: string,"id"?: string,"institute_id": string,"last_reply_at"?: string,"priority"?: string,"solved_at"?: string | null,"status"?: string,"ticket_no": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "assigned_name"?: string | null,"assigned_to"?: string | null,"author_id"?: string | null,"author_name"?: string,"body"?: string,"category"?: string,"created_at"?: string,"id"?: string,"institute_id"?: string,"last_reply_at"?: string,"priority"?: string,"solved_at"?: string | null,"status"?: string,"ticket_no"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "help_tickets_assigned_to_fkey"
      columns: ["assigned_to"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "help_tickets_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "help_tickets_institute_id_fkey"
      columns: ["institute_id"]
isOneToOne: false
      referencedRelation: "institutes"
      referencedColumns: ["id"]
    }
                  ]
                },"hosted_videos": {
                  Row: {
                    "created_at": string,"created_by": string | null,"duration_seconds": number | null,"host_id": string,"id": string,"institute_id": string,"lesson_id": string | null,"live_class_id": string | null,"recorded_at": string | null,"title": string,"trim_end": number | null,"trim_start": number,"uploaded_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"duration_seconds"?: number | null,"host_id": string,"id"?: string,"institute_id": string,"lesson_id"?: string | null,"live_class_id"?: string | null,"recorded_at"?: string | null,"title": string,"trim_end"?: number | null,"trim_start"?: number,"uploaded_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"duration_seconds"?: number | null,"host_id"?: string,"id"?: string,"institute_id"?: string,"lesson_id"?: string | null,"live_class_id"?: string | null,"recorded_at"?: string | null,"title"?: string,"trim_end"?: number | null,"trim_start"?: number,"uploaded_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "hosted_videos_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hosted_videos_institute_id_lesson_id_fkey"
      columns: ["institute_id","lesson_id"]
isOneToOne: false
      referencedRelation: "lessons"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "hosted_videos_institute_id_live_class_id_fkey"
      columns: ["institute_id","live_class_id"]
isOneToOne: false
      referencedRelation: "live_classes"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"institute_memberships": {
                  Row: {
                    "created_at": string,"id": string,"institute_id": string,"status": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"institute_id": string,"status"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"institute_id"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "institute_memberships_institute_id_fkey"
      columns: ["institute_id"]
isOneToOne: false
      referencedRelation: "institutes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "institute_memberships_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"institute_settings": {
                  Row: {
                    "accepts_join_requests": boolean,"address": string | null,"attendance_edit_hours": number,"created_at": string,"currency": string,"email": string | null,"fee_reminder_days_after": (number)[],"fee_reminder_days_before": (number)[],"institute_id": string,"logo_path": string | null,"phone": string | null,"show_leaderboard": boolean,"time_zone": string,"updated_at": string,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accepts_join_requests"?: boolean,"address"?: string | null,"attendance_edit_hours"?: number,"created_at"?: string,"currency"?: string,"email"?: string | null,"fee_reminder_days_after"?: (number)[],"fee_reminder_days_before"?: (number)[],"institute_id": string,"logo_path"?: string | null,"phone"?: string | null,"show_leaderboard"?: boolean,"time_zone"?: string,"updated_at"?: string,"website"?: string | null
                  }
                  Update: {
                    "accepts_join_requests"?: boolean,"address"?: string | null,"attendance_edit_hours"?: number,"created_at"?: string,"currency"?: string,"email"?: string | null,"fee_reminder_days_after"?: (number)[],"fee_reminder_days_before"?: (number)[],"institute_id"?: string,"logo_path"?: string | null,"phone"?: string | null,"show_leaderboard"?: boolean,"time_zone"?: string,"updated_at"?: string,"website"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "institute_settings_institute_id_fkey"
      columns: ["institute_id"]
isOneToOne: true
      referencedRelation: "institutes"
      referencedColumns: ["id"]
    }
                  ]
                },"institutes": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"slug": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"slug": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"slug"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"invoice_items": {
                  Row: {
                    "amount": number,"id": string,"institute_id": string,"invoice_id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"id"?: string,"institute_id": string,"invoice_id": string,"name": string
                  }
                  Update: {
                    "amount"?: number,"id"?: string,"institute_id"?: string,"invoice_id"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoice_items_institute_id_invoice_id_fkey"
      columns: ["institute_id","invoice_id"]
isOneToOne: false
      referencedRelation: "invoice_balances"
      referencedColumns: ["institute_id","invoice_id"]
    },{
      foreignKeyName: "invoice_items_institute_id_invoice_id_fkey"
      columns: ["institute_id","invoice_id"]
isOneToOne: false
      referencedRelation: "student_invoices"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"job_applicants": {
                  Row: {
                    "created_at": string,"email": string | null,"full_name": string,"id": string,"institute_id": string,"interview_at": string | null,"notes": string | null,"opening_id": string,"phone": string,"resume_path": string | null,"stage": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email"?: string | null,"full_name": string,"id"?: string,"institute_id": string,"interview_at"?: string | null,"notes"?: string | null,"opening_id": string,"phone": string,"resume_path"?: string | null,"stage"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string | null,"full_name"?: string,"id"?: string,"institute_id"?: string,"interview_at"?: string | null,"notes"?: string | null,"opening_id"?: string,"phone"?: string,"resume_path"?: string | null,"stage"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_applicants_institute_id_opening_id_fkey"
      columns: ["institute_id","opening_id"]
isOneToOne: false
      referencedRelation: "job_openings"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"job_openings": {
                  Row: {
                    "branch_id": string | null,"closes_on": string | null,"created_at": string,"department_id": string | null,"description": string | null,"id": string,"institute_id": string,"positions": number,"status": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id"?: string | null,"closes_on"?: string | null,"created_at"?: string,"department_id"?: string | null,"description"?: string | null,"id"?: string,"institute_id": string,"positions"?: number,"status"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "branch_id"?: string | null,"closes_on"?: string | null,"created_at"?: string,"department_id"?: string | null,"description"?: string | null,"id"?: string,"institute_id"?: string,"positions"?: number,"status"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_openings_institute_id_branch_id_fkey"
      columns: ["institute_id","branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "job_openings_institute_id_department_id_fkey"
      columns: ["institute_id","department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "job_openings_institute_id_fkey"
      columns: ["institute_id"]
isOneToOne: false
      referencedRelation: "institutes"
      referencedColumns: ["id"]
    }
                  ]
                },"join_requests": {
                  Row: {
                    "address": string | null,"application_id": string | null,"child_admission_no": string | null,"child_date_of_birth": string | null,"child_name": string | null,"course_id": string | null,"created_at": string,"date_of_birth": string | null,"decided_at": string | null,"decided_by": string | null,"decision_reason": string | null,"email": string | null,"full_name": string,"gender": string | null,"guardian_email": string | null,"guardian_name": string | null,"guardian_phone": string | null,"id": string,"institute_id": string,"kind": string,"message": string | null,"phone": string | null,"position_wanted": string | null,"relationship": string | null,"status": string,"student_id": string | null,"token": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"application_id"?: string | null,"child_admission_no"?: string | null,"child_date_of_birth"?: string | null,"child_name"?: string | null,"course_id"?: string | null,"created_at"?: string,"date_of_birth"?: string | null,"decided_at"?: string | null,"decided_by"?: string | null,"decision_reason"?: string | null,"email"?: string | null,"full_name": string,"gender"?: string | null,"guardian_email"?: string | null,"guardian_name"?: string | null,"guardian_phone"?: string | null,"id"?: string,"institute_id": string,"kind": string,"message"?: string | null,"phone"?: string | null,"position_wanted"?: string | null,"relationship"?: string | null,"status"?: string,"student_id"?: string | null,"token"?: string,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"application_id"?: string | null,"child_admission_no"?: string | null,"child_date_of_birth"?: string | null,"child_name"?: string | null,"course_id"?: string | null,"created_at"?: string,"date_of_birth"?: string | null,"decided_at"?: string | null,"decided_by"?: string | null,"decision_reason"?: string | null,"email"?: string | null,"full_name"?: string,"gender"?: string | null,"guardian_email"?: string | null,"guardian_name"?: string | null,"guardian_phone"?: string | null,"id"?: string,"institute_id"?: string,"kind"?: string,"message"?: string | null,"phone"?: string | null,"position_wanted"?: string | null,"relationship"?: string | null,"status"?: string,"student_id"?: string | null,"token"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "join_requests_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "join_requests_institute_id_application_id_fkey"
      columns: ["institute_id","application_id"]
isOneToOne: false
      referencedRelation: "admission_applications"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "join_requests_institute_id_course_id_fkey"
      columns: ["institute_id","course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "join_requests_institute_id_fkey"
      columns: ["institute_id"]
isOneToOne: false
      referencedRelation: "institutes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "join_requests_institute_id_student_id_fkey"
      columns: ["institute_id","student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"learning_modules": {
                  Row: {
                    "archived_at": string | null,"course_id": string,"created_at": string,"created_by": string | null,"id": string,"institute_id": string,"position": number,"subject_id": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"course_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"institute_id": string,"position"?: number,"subject_id": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"course_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"institute_id"?: string,"position"?: number,"subject_id"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "learning_modules_course_id_subject_id_fkey"
      columns: ["course_id","subject_id"]
isOneToOne: false
      referencedRelation: "course_subjects"
      referencedColumns: ["course_id","subject_id"]
    },{
      foreignKeyName: "learning_modules_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "learning_modules_institute_id_course_id_fkey"
      columns: ["institute_id","course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"learning_progress": {
                  Row: {
                    "completed_at": string,"enrollment_id": string,"institute_id": string,"lesson_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string,"enrollment_id": string,"institute_id": string,"lesson_id": string
                  }
                  Update: {
                    "completed_at"?: string,"enrollment_id"?: string,"institute_id"?: string,"lesson_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "learning_progress_institute_id_enrollment_id_fkey"
      columns: ["institute_id","enrollment_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "learning_progress_institute_id_lesson_id_fkey"
      columns: ["institute_id","lesson_id"]
isOneToOne: false
      referencedRelation: "lessons"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"learning_resources": {
                  Row: {
                    "created_at": string,"hosted_video_id": string | null,"id": string,"institute_id": string,"kind": string,"lesson_id": string,"mime_type": string | null,"storage_path": string | null,"title": string,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"hosted_video_id"?: string | null,"id"?: string,"institute_id": string,"kind": string,"lesson_id": string,"mime_type"?: string | null,"storage_path"?: string | null,"title": string,"url"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"hosted_video_id"?: string | null,"id"?: string,"institute_id"?: string,"kind"?: string,"lesson_id"?: string,"mime_type"?: string | null,"storage_path"?: string | null,"title"?: string,"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "learning_resources_institute_id_hosted_video_id_fkey"
      columns: ["institute_id","hosted_video_id"]
isOneToOne: false
      referencedRelation: "hosted_videos"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "learning_resources_institute_id_lesson_id_fkey"
      columns: ["institute_id","lesson_id"]
isOneToOne: false
      referencedRelation: "lessons"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"leave_requests": {
                  Row: {
                    "created_at": string,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"ends_on": string,"id": string,"institute_id": string,"reason": string,"requested_by": string | null,"starts_on": string,"status": string,"student_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"ends_on": string,"id"?: string,"institute_id": string,"reason": string,"requested_by"?: string | null,"starts_on": string,"status"?: string,"student_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"ends_on"?: string,"id"?: string,"institute_id"?: string,"reason"?: string,"requested_by"?: string | null,"starts_on"?: string,"status"?: string,"student_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "leave_requests_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leave_requests_institute_id_student_id_fkey"
      columns: ["institute_id","student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "leave_requests_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"lesson_question_keys": {
                  Row: {
                    "correct": (number)[],"explanation": string | null,"institute_id": string,"question_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "correct": (number)[],"explanation"?: string | null,"institute_id": string,"question_id": string
                  }
                  Update: {
                    "correct"?: (number)[],"explanation"?: string | null,"institute_id"?: string,"question_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lesson_question_keys_institute_id_question_id_fkey"
      columns: ["institute_id","question_id"]
isOneToOne: false
      referencedRelation: "lesson_questions"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"lesson_questions": {
                  Row: {
                    "created_at": string,"id": string,"institute_id": string,"is_multiple": boolean,"lesson_id": string,"options": (string)[],"position": number,"prompt": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"institute_id": string,"is_multiple"?: boolean,"lesson_id": string,"options": (string)[],"position"?: number,"prompt": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"institute_id"?: string,"is_multiple"?: boolean,"lesson_id"?: string,"options"?: (string)[],"position"?: number,"prompt"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lesson_questions_institute_id_lesson_id_fkey"
      columns: ["institute_id","lesson_id"]
isOneToOne: false
      referencedRelation: "lessons"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"lesson_quiz_results": {
                  Row: {
                    "attempts": number,"best_percent": number,"enrollment_id": string,"institute_id": string,"last_at": string,"last_percent": number,"lesson_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"best_percent": number,"enrollment_id": string,"institute_id": string,"last_at"?: string,"last_percent": number,"lesson_id": string
                  }
                  Update: {
                    "attempts"?: number,"best_percent"?: number,"enrollment_id"?: string,"institute_id"?: string,"last_at"?: string,"last_percent"?: number,"lesson_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lesson_quiz_results_institute_id_enrollment_id_fkey"
      columns: ["institute_id","enrollment_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "lesson_quiz_results_institute_id_lesson_id_fkey"
      columns: ["institute_id","lesson_id"]
isOneToOne: false
      referencedRelation: "lessons"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"lessons": {
                  Row: {
                    "available_from": string | null,"body": string | null,"created_at": string,"id": string,"institute_id": string,"module_id": string,"position": number,"status": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "available_from"?: string | null,"body"?: string | null,"created_at"?: string,"id"?: string,"institute_id": string,"module_id": string,"position"?: number,"status"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "available_from"?: string | null,"body"?: string | null,"created_at"?: string,"id"?: string,"institute_id"?: string,"module_id"?: string,"position"?: number,"status"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lessons_institute_id_module_id_fkey"
      columns: ["institute_id","module_id"]
isOneToOne: false
      referencedRelation: "learning_modules"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"live_class_joins": {
                  Row: {
                    "enrollment_id": string,"hand_raised_at": string | null,"institute_id": string,"joined_at": string,"live_class_id": string,"removed_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "enrollment_id": string,"hand_raised_at"?: string | null,"institute_id": string,"joined_at"?: string,"live_class_id": string,"removed_at"?: string | null
                  }
                  Update: {
                    "enrollment_id"?: string,"hand_raised_at"?: string | null,"institute_id"?: string,"joined_at"?: string,"live_class_id"?: string,"removed_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "live_class_joins_institute_id_enrollment_id_fkey"
      columns: ["institute_id","enrollment_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "live_class_joins_institute_id_live_class_id_fkey"
      columns: ["institute_id","live_class_id"]
isOneToOne: false
      referencedRelation: "live_classes"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"live_class_messages": {
                  Row: {
                    "author_name": string,"body": string,"created_at": string,"enrollment_id": string | null,"id": string,"institute_id": string,"live_class_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_name": string,"body": string,"created_at"?: string,"enrollment_id"?: string | null,"id"?: string,"institute_id": string,"live_class_id": string
                  }
                  Update: {
                    "author_name"?: string,"body"?: string,"created_at"?: string,"enrollment_id"?: string | null,"id"?: string,"institute_id"?: string,"live_class_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "live_class_messages_institute_id_enrollment_id_fkey"
      columns: ["institute_id","enrollment_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "live_class_messages_institute_id_live_class_id_fkey"
      columns: ["institute_id","live_class_id"]
isOneToOne: false
      referencedRelation: "live_classes"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"live_class_polls": {
                  Row: {
                    "closed_at": string | null,"correct": number | null,"id": string,"institute_id": string,"kind": string,"live_class_id": string,"opened_at": string,"options": (string)[],"question": string,"seconds": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_at"?: string | null,"correct"?: number | null,"id"?: string,"institute_id": string,"kind": string,"live_class_id": string,"opened_at"?: string,"options": (string)[],"question": string,"seconds"?: number | null
                  }
                  Update: {
                    "closed_at"?: string | null,"correct"?: number | null,"id"?: string,"institute_id"?: string,"kind"?: string,"live_class_id"?: string,"opened_at"?: string,"options"?: (string)[],"question"?: string,"seconds"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "live_class_polls_institute_id_live_class_id_fkey"
      columns: ["institute_id","live_class_id"]
isOneToOne: false
      referencedRelation: "live_classes"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"live_class_question_votes": {
                  Row: {
                    "enrollment_id": string,"institute_id": string,"question_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "enrollment_id": string,"institute_id": string,"question_id": string
                  }
                  Update: {
                    "enrollment_id"?: string,"institute_id"?: string,"question_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "live_class_question_votes_institute_id_enrollment_id_fkey"
      columns: ["institute_id","enrollment_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "live_class_question_votes_institute_id_question_id_fkey"
      columns: ["institute_id","question_id"]
isOneToOne: false
      referencedRelation: "live_class_questions"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"live_class_questions": {
                  Row: {
                    "answered_at": string | null,"body": string,"created_at": string,"enrollment_id": string,"hidden_at": string | null,"id": string,"institute_id": string,"live_class_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answered_at"?: string | null,"body": string,"created_at"?: string,"enrollment_id": string,"hidden_at"?: string | null,"id"?: string,"institute_id": string,"live_class_id": string
                  }
                  Update: {
                    "answered_at"?: string | null,"body"?: string,"created_at"?: string,"enrollment_id"?: string,"hidden_at"?: string | null,"id"?: string,"institute_id"?: string,"live_class_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "live_class_questions_institute_id_enrollment_id_fkey"
      columns: ["institute_id","enrollment_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "live_class_questions_institute_id_live_class_id_fkey"
      columns: ["institute_id","live_class_id"]
isOneToOne: false
      referencedRelation: "live_classes"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"live_class_stays": {
                  Row: {
                    "active_seconds": number,"enrollment_id": string,"id": string,"institute_id": string,"joined_at": string,"last_seen_at": string,"live_class_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active_seconds"?: number,"enrollment_id": string,"id"?: string,"institute_id": string,"joined_at"?: string,"last_seen_at"?: string,"live_class_id": string
                  }
                  Update: {
                    "active_seconds"?: number,"enrollment_id"?: string,"id"?: string,"institute_id"?: string,"joined_at"?: string,"last_seen_at"?: string,"live_class_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "live_class_stays_institute_id_live_class_id_fkey"
      columns: ["institute_id","live_class_id"]
isOneToOne: false
      referencedRelation: "live_classes"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "live_class_stays_live_class_id_enrollment_id_fkey"
      columns: ["live_class_id","enrollment_id"]
isOneToOne: false
      referencedRelation: "live_class_joins"
      referencedColumns: ["live_class_id","enrollment_id"]
    }
                  ]
                },"live_class_votes": {
                  Row: {
                    "choice": number,"enrollment_id": string,"institute_id": string,"points": number,"poll_id": string,"voted_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "choice": number,"enrollment_id": string,"institute_id": string,"points"?: number,"poll_id": string,"voted_at"?: string
                  }
                  Update: {
                    "choice"?: number,"enrollment_id"?: string,"institute_id"?: string,"points"?: number,"poll_id"?: string,"voted_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "live_class_votes_institute_id_enrollment_id_fkey"
      columns: ["institute_id","enrollment_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "live_class_votes_institute_id_poll_id_fkey"
      columns: ["institute_id","poll_id"]
isOneToOne: false
      referencedRelation: "live_class_polls"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"live_classes": {
                  Row: {
                    "batch_id": string,"created_at": string,"created_by": string | null,"ends_at": string,"id": string,"institute_id": string,"module_id": string | null,"recording_url": string | null,"starts_at": string,"status": string,"subject_id": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id": string,"created_at"?: string,"created_by"?: string | null,"ends_at": string,"id"?: string,"institute_id": string,"module_id"?: string | null,"recording_url"?: string | null,"starts_at": string,"status"?: string,"subject_id": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "batch_id"?: string,"created_at"?: string,"created_by"?: string | null,"ends_at"?: string,"id"?: string,"institute_id"?: string,"module_id"?: string | null,"recording_url"?: string | null,"starts_at"?: string,"status"?: string,"subject_id"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "live_classes_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "live_classes_institute_id_batch_id_fkey"
      columns: ["institute_id","batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "live_classes_institute_id_module_id_fkey"
      columns: ["institute_id","module_id"]
isOneToOne: false
      referencedRelation: "learning_modules"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "live_classes_institute_id_subject_id_fkey"
      columns: ["institute_id","subject_id"]
isOneToOne: false
      referencedRelation: "subjects"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"membership_roles": {
                  Row: {
                    "created_at": string,"granted_by": string | null,"institute_id": string,"membership_id": string,"role_key": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"granted_by"?: string | null,"institute_id": string,"membership_id": string,"role_key": string
                  }
                  Update: {
                    "created_at"?: string,"granted_by"?: string | null,"institute_id"?: string,"membership_id"?: string,"role_key"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "membership_roles_granted_by_fkey"
      columns: ["granted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "membership_roles_institute_id_membership_id_fkey"
      columns: ["institute_id","membership_id"]
isOneToOne: false
      referencedRelation: "institute_memberships"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "membership_roles_role_key_fkey"
      columns: ["role_key"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["key"]
    }
                  ]
                },"mentor_notes": {
                  Row: {
                    "author_id": string | null,"author_name": string,"body": string,"created_at": string,"id": string,"institute_id": string,"is_shared": boolean,"met_on": string,"student_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"author_name": string,"body": string,"created_at"?: string,"id"?: string,"institute_id": string,"is_shared"?: boolean,"met_on": string,"student_id": string
                  }
                  Update: {
                    "author_id"?: string | null,"author_name"?: string,"body"?: string,"created_at"?: string,"id"?: string,"institute_id"?: string,"is_shared"?: boolean,"met_on"?: string,"student_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "mentor_notes_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "mentor_notes_institute_id_student_id_fkey"
      columns: ["institute_id","student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"module_batches": {
                  Row: {
                    "batch_id": string,"course_id": string,"institute_id": string,"module_id": string,"published_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id": string,"course_id": string,"institute_id": string,"module_id": string,"published_at"?: string
                  }
                  Update: {
                    "batch_id"?: string,"course_id"?: string,"institute_id"?: string,"module_id"?: string,"published_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "module_batches_batch_id_course_id_fkey"
      columns: ["batch_id","course_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["id","course_id"]
    },{
      foreignKeyName: "module_batches_institute_id_batch_id_fkey"
      columns: ["institute_id","batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "module_batches_institute_id_module_id_fkey"
      columns: ["institute_id","module_id"]
isOneToOne: false
      referencedRelation: "learning_modules"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "module_batches_module_id_course_id_fkey"
      columns: ["module_id","course_id"]
isOneToOne: false
      referencedRelation: "learning_modules"
      referencedColumns: ["id","course_id"]
    }
                  ]
                },"notification_preferences": {
                  Row: {
                    "is_enabled": boolean,"kind": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "is_enabled": boolean,"kind": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "is_enabled"?: boolean,"kind"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_preferences_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string | null,"created_at": string,"dedupe_key": string,"id": string,"institute_id": string,"kind": string,"link": string | null,"read_at": string | null,"title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"dedupe_key": string,"id"?: string,"institute_id": string,"kind": string,"link"?: string | null,"read_at"?: string | null,"title": string,"user_id": string
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"dedupe_key"?: string,"id"?: string,"institute_id"?: string,"kind"?: string,"link"?: string | null,"read_at"?: string | null,"title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_institute_id_fkey"
      columns: ["institute_id"]
isOneToOne: false
      referencedRelation: "institutes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"number_sequences": {
                  Row: {
                    "institute_id": string,"kind": string,"next_value": number,"period": string
                  }
                  ComputedFields: never
                  Insert: {
                    "institute_id": string,"kind": string,"next_value"?: number,"period": string
                  }
                  Update: {
                    "institute_id"?: string,"kind"?: string,"next_value"?: number,"period"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "number_sequences_institute_id_fkey"
      columns: ["institute_id"]
isOneToOne: false
      referencedRelation: "institutes"
      referencedColumns: ["id"]
    }
                  ]
                },"pay_terms": {
                  Row: {
                    "created_at": string,"effective_from": string,"id": string,"institute_id": string,"lecture_rate": number,"monthly_salary": number,"staff_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"effective_from": string,"id"?: string,"institute_id": string,"lecture_rate"?: number,"monthly_salary"?: number,"staff_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"effective_from"?: string,"id"?: string,"institute_id"?: string,"lecture_rate"?: number,"monthly_salary"?: number,"staff_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pay_terms_institute_id_staff_id_fkey"
      columns: ["institute_id","staff_id"]
isOneToOne: false
      referencedRelation: "staff_profiles"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"payment_matches": {
                  Row: {
                    "created_at": string,"id": string,"institute_id": string,"line_id": string,"matched_by": string | null,"payment_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"institute_id": string,"line_id": string,"matched_by"?: string | null,"payment_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"institute_id"?: string,"line_id"?: string,"matched_by"?: string | null,"payment_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_matches_institute_id_line_id_fkey"
      columns: ["institute_id","line_id"]
isOneToOne: false
      referencedRelation: "bank_statement_lines"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "payment_matches_institute_id_payment_id_fkey"
      columns: ["institute_id","payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "payment_matches_matched_by_fkey"
      columns: ["matched_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount": number,"created_at": string,"id": string,"idempotency_key": string,"institute_id": string,"invoice_id": string,"method": string,"paid_on": string,"recorded_by": string | null,"reference_no": string | null,"status": string,"updated_at": string,"void_reason": string | null,"voided_at": string | null,"voided_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"id"?: string,"idempotency_key": string,"institute_id": string,"invoice_id": string,"method": string,"paid_on": string,"recorded_by"?: string | null,"reference_no"?: string | null,"status"?: string,"updated_at"?: string,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"id"?: string,"idempotency_key"?: string,"institute_id"?: string,"invoice_id"?: string,"method"?: string,"paid_on"?: string,"recorded_by"?: string | null,"reference_no"?: string | null,"status"?: string,"updated_at"?: string,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_institute_id_invoice_id_fkey"
      columns: ["institute_id","invoice_id"]
isOneToOne: false
      referencedRelation: "invoice_balances"
      referencedColumns: ["institute_id","invoice_id"]
    },{
      foreignKeyName: "payments_institute_id_invoice_id_fkey"
      columns: ["institute_id","invoice_id"]
isOneToOne: false
      referencedRelation: "student_invoices"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "payments_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_voided_by_fkey"
      columns: ["voided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payslips": {
                  Row: {
                    "allowance": number,"approved_at": string | null,"approved_by": string | null,"created_at": string,"currency": string,"employed_days": number,"id": string,"institute_id": string,"is_lecture_count_manual": boolean,"lecture_count": number,"lecture_pay": number | null,"lecture_rate": number,"month": string,"month_days": number,"monthly_salary": number,"net_pay": number | null,"note": string | null,"other_deduction": number,"paid_method": string | null,"paid_on": string | null,"paid_reference": string | null,"payslip_no": string | null,"provident_fund": number,"salary_pay": number,"snapshot": Json | null,"staff_id": string,"status": string,"tax": number,"unpaid_days": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allowance"?: number,"approved_at"?: string | null,"approved_by"?: string | null,"created_at"?: string,"currency": string,"employed_days": number,"id"?: string,"institute_id": string,"is_lecture_count_manual"?: boolean,"lecture_count": number,"lecture_pay"?: never,"lecture_rate": number,"month": string,"month_days": number,"monthly_salary": number,"net_pay"?: never,"note"?: string | null,"other_deduction"?: number,"paid_method"?: string | null,"paid_on"?: string | null,"paid_reference"?: string | null,"payslip_no"?: string | null,"provident_fund"?: number,"salary_pay": number,"snapshot"?: Json | null,"staff_id": string,"status"?: string,"tax"?: number,"unpaid_days": number,"updated_at"?: string
                  }
                  Update: {
                    "allowance"?: number,"approved_at"?: string | null,"approved_by"?: string | null,"created_at"?: string,"currency"?: string,"employed_days"?: number,"id"?: string,"institute_id"?: string,"is_lecture_count_manual"?: boolean,"lecture_count"?: number,"lecture_pay"?: never,"lecture_rate"?: number,"month"?: string,"month_days"?: number,"monthly_salary"?: number,"net_pay"?: never,"note"?: string | null,"other_deduction"?: number,"paid_method"?: string | null,"paid_on"?: string | null,"paid_reference"?: string | null,"payslip_no"?: string | null,"provident_fund"?: number,"salary_pay"?: number,"snapshot"?: Json | null,"staff_id"?: string,"status"?: string,"tax"?: number,"unpaid_days"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payslips_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payslips_institute_id_staff_id_fkey"
      columns: ["institute_id","staff_id"]
isOneToOne: false
      referencedRelation: "staff_profiles"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"pen_marks": {
                  Row: {
                    "answer_id": string | null,"id": string,"institute_id": string,"marks": NonNullable<Json>,"page": number,"submission_id": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "answer_id"?: string | null,"id"?: string,"institute_id": string,"marks": NonNullable<Json>,"page": number,"submission_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "answer_id"?: string | null,"id"?: string,"institute_id"?: string,"marks"?: NonNullable<Json>,"page"?: number,"submission_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "pen_marks_institute_id_answer_id_fkey"
      columns: ["institute_id","answer_id"]
isOneToOne: false
      referencedRelation: "exam_answers"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "pen_marks_institute_id_submission_id_fkey"
      columns: ["institute_id","submission_id"]
isOneToOne: false
      referencedRelation: "assignment_submissions"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "pen_marks_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"permissions": {
                  Row: {
                    "description": string,"key": string
                  }
                  ComputedFields: never
                  Insert: {
                    "description": string,"key": string
                  }
                  Update: {
                    "description"?: string,"key"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"email": string | null,"full_name": string,"id": string,"onboarded_at": string | null,"phone": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email"?: string | null,"full_name"?: string,"id": string,"onboarded_at"?: string | null,"phone"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string | null,"full_name"?: string,"id"?: string,"onboarded_at"?: string | null,"phone"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"question_answer_keys": {
                  Row: {
                    "correct_option_ids": (string)[],"explanation": string | null,"institute_id": string,"model_answer": string | null,"question_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "correct_option_ids"?: (string)[],"explanation"?: string | null,"institute_id": string,"model_answer"?: string | null,"question_id": string,"updated_at"?: string
                  }
                  Update: {
                    "correct_option_ids"?: (string)[],"explanation"?: string | null,"institute_id"?: string,"model_answer"?: string | null,"question_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "question_answer_keys_institute_id_question_id_fkey"
      columns: ["institute_id","question_id"]
isOneToOne: false
      referencedRelation: "questions"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"question_banks": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"institute_id": string,"name": string,"subject_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"institute_id": string,"name": string,"subject_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"institute_id"?: string,"name"?: string,"subject_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "question_banks_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "question_banks_institute_id_subject_id_fkey"
      columns: ["institute_id","subject_id"]
isOneToOne: false
      referencedRelation: "subjects"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"question_options": {
                  Row: {
                    "body": string,"id": string,"institute_id": string,"position": number,"question_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"id"?: string,"institute_id": string,"position": number,"question_id": string
                  }
                  Update: {
                    "body"?: string,"id"?: string,"institute_id"?: string,"position"?: number,"question_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "question_options_institute_id_question_id_fkey"
      columns: ["institute_id","question_id"]
isOneToOne: false
      referencedRelation: "questions"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"questions": {
                  Row: {
                    "archived_at": string | null,"bank_id": string,"created_at": string,"default_marks": number,"difficulty": string,"id": string,"image_path": string | null,"institute_id": string,"kind": string,"prompt": string,"supersedes_id": string | null,"topic": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"bank_id": string,"created_at"?: string,"default_marks": number,"difficulty"?: string,"id"?: string,"image_path"?: string | null,"institute_id": string,"kind": string,"prompt": string,"supersedes_id"?: string | null,"topic"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"bank_id"?: string,"created_at"?: string,"default_marks"?: number,"difficulty"?: string,"id"?: string,"image_path"?: string | null,"institute_id"?: string,"kind"?: string,"prompt"?: string,"supersedes_id"?: string | null,"topic"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "questions_institute_id_bank_id_fkey"
      columns: ["institute_id","bank_id"]
isOneToOne: false
      referencedRelation: "question_banks"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "questions_supersedes_id_fkey"
      columns: ["supersedes_id"]
isOneToOne: false
      referencedRelation: "questions"
      referencedColumns: ["id"]
    }
                  ]
                },"receipts": {
                  Row: {
                    "id": string,"institute_id": string,"issued_at": string,"payment_id": string,"receipt_no": string,"snapshot": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"institute_id": string,"issued_at"?: string,"payment_id": string,"receipt_no": string,"snapshot": NonNullable<Json>
                  }
                  Update: {
                    "id"?: string,"institute_id"?: string,"issued_at"?: string,"payment_id"?: string,"receipt_no"?: string,"snapshot"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "receipts_institute_id_payment_id_fkey"
      columns: ["institute_id","payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"role_permissions": {
                  Row: {
                    "permission_key": string,"role_key": string,"scope": string
                  }
                  ComputedFields: never
                  Insert: {
                    "permission_key": string,"role_key": string,"scope": string
                  }
                  Update: {
                    "permission_key"?: string,"role_key"?: string,"scope"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "role_permissions_permission_key_fkey"
      columns: ["permission_key"]
isOneToOne: false
      referencedRelation: "permissions"
      referencedColumns: ["key"]
    },{
      foreignKeyName: "role_permissions_role_key_fkey"
      columns: ["role_key"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["key"]
    }
                  ]
                },"roles": {
                  Row: {
                    "key": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"name": string
                  }
                  Update: {
                    "key"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"staff_attendance": {
                  Row: {
                    "created_at": string,"held_on": string,"id": string,"institute_id": string,"marked_by": string | null,"remarks": string | null,"staff_id": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"held_on": string,"id"?: string,"institute_id": string,"marked_by"?: string | null,"remarks"?: string | null,"staff_id": string,"status": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"held_on"?: string,"id"?: string,"institute_id"?: string,"marked_by"?: string | null,"remarks"?: string | null,"staff_id"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_attendance_institute_id_staff_id_fkey"
      columns: ["institute_id","staff_id"]
isOneToOne: false
      referencedRelation: "staff_profiles"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "staff_attendance_marked_by_fkey"
      columns: ["marked_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"staff_leave_requests": {
                  Row: {
                    "created_at": string,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"ends_on": string,"id": string,"institute_id": string,"kind": string,"reason": string,"staff_id": string,"starts_on": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"ends_on": string,"id"?: string,"institute_id": string,"kind": string,"reason": string,"staff_id": string,"starts_on": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"ends_on"?: string,"id"?: string,"institute_id"?: string,"kind"?: string,"reason"?: string,"staff_id"?: string,"starts_on"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_leave_requests_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_leave_requests_institute_id_staff_id_fkey"
      columns: ["institute_id","staff_id"]
isOneToOne: false
      referencedRelation: "staff_profiles"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"staff_profiles": {
                  Row: {
                    "branch_id": string | null,"created_at": string,"department_id": string | null,"designation": string | null,"employee_no": string,"employment_status": string,"id": string,"institute_id": string,"joined_on": string | null,"left_on": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id"?: string | null,"created_at"?: string,"department_id"?: string | null,"designation"?: string | null,"employee_no": string,"employment_status"?: string,"id"?: string,"institute_id": string,"joined_on"?: string | null,"left_on"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "branch_id"?: string | null,"created_at"?: string,"department_id"?: string | null,"designation"?: string | null,"employee_no"?: string,"employment_status"?: string,"id"?: string,"institute_id"?: string,"joined_on"?: string | null,"left_on"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_profiles_institute_id_branch_id_fkey"
      columns: ["institute_id","branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "staff_profiles_institute_id_department_id_fkey"
      columns: ["institute_id","department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "staff_profiles_institute_id_fkey"
      columns: ["institute_id"]
isOneToOne: false
      referencedRelation: "institutes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_profiles_institute_id_user_id_fkey"
      columns: ["institute_id","user_id"]
isOneToOne: true
      referencedRelation: "institute_memberships"
      referencedColumns: ["institute_id","user_id"]
    }
                  ]
                },"student_badges": {
                  Row: {
                    "detail": string,"earned_at": string,"id": string,"institute_id": string,"kind": string,"period": string,"student_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "detail": string,"earned_at"?: string,"id"?: string,"institute_id": string,"kind": string,"period": string,"student_id": string
                  }
                  Update: {
                    "detail"?: string,"earned_at"?: string,"id"?: string,"institute_id"?: string,"kind"?: string,"period"?: string,"student_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_badges_institute_id_student_id_fkey"
      columns: ["institute_id","student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"student_cards": {
                  Row: {
                    "created_at": string,"id": string,"institute_id": string,"issued_by": string | null,"issued_on": string,"revoke_reason": string | null,"revoked_at": string | null,"student_id": string,"token": string,"updated_at": string,"valid_until": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"institute_id": string,"issued_by"?: string | null,"issued_on": string,"revoke_reason"?: string | null,"revoked_at"?: string | null,"student_id": string,"token"?: string,"updated_at"?: string,"valid_until": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"institute_id"?: string,"issued_by"?: string | null,"issued_on"?: string,"revoke_reason"?: string | null,"revoked_at"?: string | null,"student_id"?: string,"token"?: string,"updated_at"?: string,"valid_until"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_cards_institute_id_student_id_fkey"
      columns: ["institute_id","student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "student_cards_issued_by_fkey"
      columns: ["issued_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"student_check_ins": {
                  Row: {
                    "created_at": string,"distance_m": number,"held_on": string,"id": string,"institute_id": string,"place_id": string,"student_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"distance_m": number,"held_on": string,"id"?: string,"institute_id": string,"place_id": string,"student_id": string
                  }
                  Update: {
                    "created_at"?: string,"distance_m"?: number,"held_on"?: string,"id"?: string,"institute_id"?: string,"place_id"?: string,"student_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_check_ins_institute_id_place_id_fkey"
      columns: ["institute_id","place_id"]
isOneToOne: false
      referencedRelation: "check_in_places"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "student_check_ins_institute_id_student_id_fkey"
      columns: ["institute_id","student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"student_documents": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"id": string,"institute_id": string,"kind": string,"mime_type": string,"size_bytes": number,"storage_path": string,"student_id": string,"title": string,"updated_at": string,"uploaded_by": string | null,"verified_at": string | null,"verified_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"id"?: string,"institute_id": string,"kind": string,"mime_type": string,"size_bytes": number,"storage_path": string,"student_id": string,"title": string,"updated_at"?: string,"uploaded_by"?: string | null,"verified_at"?: string | null,"verified_by"?: string | null
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"id"?: string,"institute_id"?: string,"kind"?: string,"mime_type"?: string,"size_bytes"?: number,"storage_path"?: string,"student_id"?: string,"title"?: string,"updated_at"?: string,"uploaded_by"?: string | null,"verified_at"?: string | null,"verified_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_documents_institute_id_student_id_fkey"
      columns: ["institute_id","student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "student_documents_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_documents_verified_by_fkey"
      columns: ["verified_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"student_guardians": {
                  Row: {
                    "created_at": string,"guardian_id": string,"has_portal_access": boolean,"institute_id": string,"is_primary": boolean,"relationship": string,"student_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"guardian_id": string,"has_portal_access"?: boolean,"institute_id": string,"is_primary"?: boolean,"relationship"?: string,"student_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"guardian_id"?: string,"has_portal_access"?: boolean,"institute_id"?: string,"is_primary"?: boolean,"relationship"?: string,"student_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_guardians_institute_id_guardian_id_fkey"
      columns: ["institute_id","guardian_id"]
isOneToOne: false
      referencedRelation: "guardians"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "student_guardians_institute_id_student_id_fkey"
      columns: ["institute_id","student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"student_invoices": {
                  Row: {
                    "cancel_reason": string | null,"created_at": string,"created_by": string | null,"currency": string,"enrollment_id": string,"fee_structure_id": string,"id": string,"institute_id": string,"invoice_no": string,"issued_on": string,"status": string,"total_amount": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cancel_reason"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency": string,"enrollment_id": string,"fee_structure_id": string,"id"?: string,"institute_id": string,"invoice_no": string,"issued_on": string,"status"?: string,"total_amount": number,"updated_at"?: string
                  }
                  Update: {
                    "cancel_reason"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"enrollment_id"?: string,"fee_structure_id"?: string,"id"?: string,"institute_id"?: string,"invoice_no"?: string,"issued_on"?: string,"status"?: string,"total_amount"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_invoices_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_invoices_institute_id_enrollment_id_fkey"
      columns: ["institute_id","enrollment_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "student_invoices_institute_id_fee_structure_id_fkey"
      columns: ["institute_id","fee_structure_id"]
isOneToOne: false
      referencedRelation: "fee_structures"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"student_mentors": {
                  Row: {
                    "created_at": string,"ended_at": string | null,"id": string,"institute_id": string,"mentor_name": string,"staff_id": string,"starts_on": string,"student_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ended_at"?: string | null,"id"?: string,"institute_id": string,"mentor_name": string,"staff_id": string,"starts_on": string,"student_id": string
                  }
                  Update: {
                    "created_at"?: string,"ended_at"?: string | null,"id"?: string,"institute_id"?: string,"mentor_name"?: string,"staff_id"?: string,"starts_on"?: string,"student_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_mentors_institute_id_staff_id_fkey"
      columns: ["institute_id","staff_id"]
isOneToOne: false
      referencedRelation: "staff_profiles"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "student_mentors_institute_id_student_id_fkey"
      columns: ["institute_id","student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"students": {
                  Row: {
                    "address": string | null,"admission_no": string,"created_at": string,"date_of_birth": string,"email": string | null,"full_name": string,"gender": string | null,"id": string,"institute_id": string,"phone": string | null,"status": string,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"admission_no": string,"created_at"?: string,"date_of_birth": string,"email"?: string | null,"full_name": string,"gender"?: string | null,"id"?: string,"institute_id": string,"phone"?: string | null,"status"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"admission_no"?: string,"created_at"?: string,"date_of_birth"?: string,"email"?: string | null,"full_name"?: string,"gender"?: string | null,"id"?: string,"institute_id"?: string,"phone"?: string | null,"status"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "students_institute_id_fkey"
      columns: ["institute_id"]
isOneToOne: false
      referencedRelation: "institutes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "students_institute_id_user_id_fkey"
      columns: ["institute_id","user_id"]
isOneToOne: true
      referencedRelation: "institute_memberships"
      referencedColumns: ["institute_id","user_id"]
    }
                  ]
                },"study_tasks": {
                  Row: {
                    "created_at": string,"done_at": string | null,"id": string,"institute_id": string,"minutes": number | null,"planned_on": string,"student_id": string,"subject_id": string | null,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"done_at"?: string | null,"id"?: string,"institute_id": string,"minutes"?: number | null,"planned_on": string,"student_id": string,"subject_id"?: string | null,"title": string
                  }
                  Update: {
                    "created_at"?: string,"done_at"?: string | null,"id"?: string,"institute_id"?: string,"minutes"?: number | null,"planned_on"?: string,"student_id"?: string,"subject_id"?: string | null,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "study_tasks_institute_id_student_id_fkey"
      columns: ["institute_id","student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "study_tasks_institute_id_subject_id_fkey"
      columns: ["institute_id","subject_id"]
isOneToOne: false
      referencedRelation: "subjects"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"subjects": {
                  Row: {
                    "archived_at": string | null,"code": string,"created_at": string,"id": string,"institute_id": string,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"code": string,"created_at"?: string,"id"?: string,"institute_id": string,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"code"?: string,"created_at"?: string,"id"?: string,"institute_id"?: string,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "subjects_institute_id_fkey"
      columns: ["institute_id"]
isOneToOne: false
      referencedRelation: "institutes"
      referencedColumns: ["id"]
    }
                  ]
                },"teacher_assignments": {
                  Row: {
                    "batch_id": string,"course_id": string,"created_at": string,"ends_on": string | null,"id": string,"institute_id": string,"staff_id": string,"starts_on": string,"subject_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id": string,"course_id": string,"created_at"?: string,"ends_on"?: string | null,"id"?: string,"institute_id": string,"staff_id": string,"starts_on"?: string,"subject_id": string,"updated_at"?: string
                  }
                  Update: {
                    "batch_id"?: string,"course_id"?: string,"created_at"?: string,"ends_on"?: string | null,"id"?: string,"institute_id"?: string,"staff_id"?: string,"starts_on"?: string,"subject_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "teacher_assignments_batch_id_course_id_fkey"
      columns: ["batch_id","course_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["id","course_id"]
    },{
      foreignKeyName: "teacher_assignments_course_id_subject_id_fkey"
      columns: ["course_id","subject_id"]
isOneToOne: false
      referencedRelation: "course_subjects"
      referencedColumns: ["course_id","subject_id"]
    },{
      foreignKeyName: "teacher_assignments_institute_id_batch_id_fkey"
      columns: ["institute_id","batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "teacher_assignments_institute_id_staff_id_fkey"
      columns: ["institute_id","staff_id"]
isOneToOne: false
      referencedRelation: "staff_profiles"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"timetable_entries": {
                  Row: {
                    "created_at": string,"ends_at": string,"id": string,"institute_id": string,"room": string | null,"staff_id": string,"starts_at": string,"subject_id": string,"timetable_id": string,"updated_at": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ends_at": string,"id"?: string,"institute_id": string,"room"?: string | null,"staff_id": string,"starts_at": string,"subject_id": string,"timetable_id": string,"updated_at"?: string,"weekday": number
                  }
                  Update: {
                    "created_at"?: string,"ends_at"?: string,"id"?: string,"institute_id"?: string,"room"?: string | null,"staff_id"?: string,"starts_at"?: string,"subject_id"?: string,"timetable_id"?: string,"updated_at"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "timetable_entries_institute_id_staff_id_fkey"
      columns: ["institute_id","staff_id"]
isOneToOne: false
      referencedRelation: "staff_profiles"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "timetable_entries_institute_id_subject_id_fkey"
      columns: ["institute_id","subject_id"]
isOneToOne: false
      referencedRelation: "subjects"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "timetable_entries_institute_id_timetable_id_fkey"
      columns: ["institute_id","timetable_id"]
isOneToOne: false
      referencedRelation: "timetables"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"timetables": {
                  Row: {
                    "batch_id": string,"created_at": string,"effective_from": string,"effective_to": string | null,"id": string,"institute_id": string,"published_at": string | null,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id": string,"created_at"?: string,"effective_from": string,"effective_to"?: string | null,"id"?: string,"institute_id": string,"published_at"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "batch_id"?: string,"created_at"?: string,"effective_from"?: string,"effective_to"?: string | null,"id"?: string,"institute_id"?: string,"published_at"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "timetables_institute_id_batch_id_fkey"
      columns: ["institute_id","batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"video_notes": {
                  Row: {
                    "at_seconds": number,"body": string | null,"created_at": string,"id": string,"institute_id": string,"resource_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at_seconds": number,"body"?: string | null,"created_at"?: string,"id"?: string,"institute_id": string,"resource_id": string,"user_id"?: string
                  }
                  Update: {
                    "at_seconds"?: number,"body"?: string | null,"created_at"?: string,"id"?: string,"institute_id"?: string,"resource_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "video_notes_institute_id_resource_id_fkey"
      columns: ["institute_id","resource_id"]
isOneToOne: false
      referencedRelation: "learning_resources"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "video_notes_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"video_positions": {
                  Row: {
                    "duration_seconds": number | null,"institute_id": string,"is_finished": boolean | null,"position_seconds": number,"resource_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "duration_seconds"?: number | null,"institute_id": string,"is_finished"?: never,"position_seconds": number,"resource_id": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "duration_seconds"?: number | null,"institute_id"?: string,"is_finished"?: never,"position_seconds"?: number,"resource_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "video_positions_institute_id_resource_id_fkey"
      columns: ["institute_id","resource_id"]
isOneToOne: false
      referencedRelation: "learning_resources"
      referencedColumns: ["institute_id","id"]
    },{
      foreignKeyName: "video_positions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "attendance_totals": {
                  Row: {
                    "absent": number,"classes": number,"enrollment_id": string,"excused": number,"institute_id": string,"late": number,"present": number,"subject_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "attendance_records_institute_id_enrollment_id_fkey"
      columns: ["institute_id","enrollment_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"installment_balances": {
                  Row: {
                    "amount": number,"due_on": string,"installment_id": string,"institute_id": string,"invoice_id": string,"is_overdue": boolean | null,"outstanding": number | null,"position": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "fee_installments_institute_id_invoice_id_fkey"
      columns: ["institute_id","invoice_id"]
isOneToOne: false
      referencedRelation: "invoice_balances"
      referencedColumns: ["institute_id","invoice_id"]
    },{
      foreignKeyName: "fee_installments_institute_id_invoice_id_fkey"
      columns: ["institute_id","invoice_id"]
isOneToOne: false
      referencedRelation: "student_invoices"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                },"invoice_balances": {
                  Row: {
                    "adjusted": number,"admission_no": string,"balance": number | null,"batch_id": string,"currency": string,"enrollment_id": string,"institute_id": string,"invoice_id": string,"invoice_no": string,"issued_on": string,"next_due_on": string | null,"overdue": number,"paid": number,"state": string | null,"student_id": string,"student_name": string,"total_amount": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "student_invoices_institute_id_enrollment_id_fkey"
      columns: ["institute_id","enrollment_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["institute_id","id"]
    }
                  ]
                }
          }
          Functions: {
            "add_mentor_note":
{ Args: { "p_body": string,"p_is_shared": boolean,"p_met_on": string,"p_student_id": string }; Returns: undefined
                           },
"admit_join_request":
{ Args: { "p_batch_id": string,"p_confirm_new"?: boolean,"p_existing_student_id"?: string,"p_request_id": string }; Returns: string
                           },
"approve_parent_request":
{ Args: { "p_request_id": string,"p_student_id": string }; Returns: string
                           },
"approve_payslip":
{ Args: { "p_payslip_id": string }; Returns: undefined
                           },
"approve_staff_request":
{ Args: { "p_request_id": string }; Returns: undefined
                           },
"archive_question":
{ Args: { "p_question_id": string }; Returns: undefined
                           },
"ask_live_question":
{ Args: { "p_body": string,"p_id": string }; Returns: string
                           },
"attach_exam_file":
{ Args: { "p_attempt_id": string,"p_exam_question_id": string,"p_path": string,"p_type": string }; Returns: undefined
                           },
"attach_paper_scan":
{ Args: { "p_answer_id": string,"p_path": string,"p_type": string }; Returns: undefined
                           },
"attendance_students":
{ Args: { "p_batch_id": string,"p_on": string }; Returns: {
              "admission_no": string,"enrollment_id": string,"full_name": string,"student_id": string
            }[]
                           },
"batch_progress":
{ Args: { "p_batch_id": string }; Returns: {
              "completed": number,"enrollment_id": string,"lessons": number,"student_name": string,"subject_id": string,"subject_name": string
            }[]
                           },
"can_host_video":
{ Args: { "p_lesson_id": string,"p_live_class_id": string }; Returns: boolean
                           },
"cancel_exam":
{ Args: { "p_exam_id": string }; Returns: undefined
                           },
"cancel_invoice":
{ Args: { "p_invoice_id": string,"p_reason": string }; Returns: undefined
                           },
"cancel_leave":
{ Args: { "p_leave_id": string }; Returns: undefined
                           },
"cancel_live_class":
{ Args: { "p_id": string }; Returns: undefined
                           },
"cancel_staff_leave":
{ Args: { "p_leave_id": string }; Returns: undefined
                           },
"change_enrollment":
{ Args: { "p_batch_id": string,"p_enrollment_id": string,"p_reason": string,"p_status": string }; Returns: undefined
                           },
"change_live_class":
{ Args: { "p_ends_at": string,"p_id": string,"p_starts_at": string,"p_title": string }; Returns: undefined
                           },
"check_in":
{ Args: { "p_accuracy_m": number,"p_latitude": number,"p_longitude": number }; Returns: string
                           },
"check_lesson_quiz":
{ Args: { "p_answers": Json,"p_lesson_id": string }; Returns: {
              "correct": (number)[],"explanation": string,"is_correct": boolean,"question_id": string
            }[]
                           },
"close_live_poll":
{ Args: { "p_poll_id": string }; Returns: undefined
                           },
"complete_invitation":
{ Args: { "p_actor_id": string,"p_institute_id": string,"p_kind": string,"p_role_keys": (string)[],"p_target_id": string,"p_user_id": string }; Returns: undefined
                           },
"convert_application":
{ Args: { "p_application_id": string,"p_batch_id": string,"p_confirm_new"?: boolean,"p_existing_student_id"?: string }; Returns: string
                           },
"copy_timetable":
{ Args: { "p_effective_from": string,"p_timetable_id": string }; Returns: string
                           },
"count_unmarked_work":
{ Args: { "p_institute_id": string }; Returns: number
                           },
"decide_adjustment":
{ Args: { "p_adjustment_id": string,"p_decision": string,"p_note"?: string }; Returns: undefined
                           },
"decide_application":
{ Args: { "p_application_id": string,"p_decision": string,"p_reason"?: string }; Returns: undefined
                           },
"decide_leave":
{ Args: { "p_decision": string,"p_leave_id": string,"p_note"?: string }; Returns: undefined
                           },
"decide_staff_leave":
{ Args: { "p_decision": string,"p_leave_id": string,"p_note"?: string }; Returns: undefined
                           },
"enroll_student":
{ Args: { "p_batch_id": string,"p_reason": string,"p_student_id": string }; Returns: string
                           },
"enter_live_class":
{ Args: { "p_id": string }; Returns: {
              "display_name": string,"identity": string,"is_host": boolean
            }[]
                           },
"evaluate_answer":
{ Args: { "p_answer_id": string,"p_feedback": string,"p_marks": number }; Returns: undefined
                           },
"evaluate_submission":
{ Args: { "p_feedback": string,"p_marks": number,"p_publish": boolean,"p_submission_id": string }; Returns: undefined
                           },
"exam_answer_file":
{ Args: { "p_answer_id": string }; Returns: {
              "path": string,"type": string
            }[]
                           },
"exam_question_analysis":
{ Args: { "p_exam_id": string }; Returns: {
              "answered": number,"difficulty": string,"full_marks": number,"number": number,"percentage": number,"prompt": string,"students": number,"topic": string
            }[]
                           },
"extend_exam":
{ Args: { "p_closes_at": string,"p_exam_id": string }; Returns: undefined
                           },
"find_enquiry_matches":
{ Args: { "p_except"?: string,"p_institute_id": string,"p_phone": string }; Returns: {
              "id": string,"prospect_name": string,"status": string
            }[]
                           },
"finish_hosted_video":
{ Args: { "p_duration": number,"p_id": string,"p_recorded_at": string,"p_trim_end": number,"p_trim_start": number }; Returns: undefined
                           },
"finish_live_class":
{ Args: { "p_id": string }; Returns: undefined
                           },
"finish_onboarding":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"forward_join_request":
{ Args: { "p_academic_year_id": string,"p_course_id": string,"p_request_id": string }; Returns: string
                           },
"get_answer_sheets":
{ Args: { "p_exam_id": string }; Returns: Json
                           },
"get_attempt_paper":
{ Args: { "p_attempt_id": string }; Returns: Json
                           },
"get_attempt_review":
{ Args: { "p_attempt_id": string }; Returns: Json
                           },
"get_fee_totals":
{ Args: { "p_institute_id": string }; Returns: {
              "collected_this_month": number,"outstanding": number,"overdue": number
            }[]
                           },
"get_join_page":
{ Args: { "p_slug": string }; Returns: Json
                           },
"get_join_request":
{ Args: { "p_token": string }; Returns: Json
                           },
"get_marking":
{ Args: { "p_answer_id": string,"p_submission_id": string }; Returns: Json
                           },
"get_my_context":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"hide_post":
{ Args: { "p_is_hidden": boolean,"p_reply_id": string,"p_topic_id": string }; Returns: undefined
                           },
"ignore_bank_line":
{ Args: { "p_line_id": string,"p_note": string }; Returns: undefined
                           },
"import_bank_statement":
{ Args: { "p_account_name": string,"p_file_name": string,"p_institute_id": string,"p_lines": Json }; Returns: Json
                           },
"import_questions":
{ Args: { "p_bank_id": string,"p_questions": Json }; Returns: number
                           },
"issue_batch_invoices":
{ Args: { "p_batch_id": string,"p_fee_structure_id": string }; Returns: number
                           },
"issue_certificate":
{ Args: { "p_body": string,"p_kind": string,"p_student_id": string,"p_title": string }; Returns: string
                           },
"issue_invoice":
{ Args: { "p_enrollment_id": string,"p_fee_structure_id": string }; Returns: string
                           },
"issue_student_cards":
{ Args: { "p_institute_id": string,"p_student_ids": (string)[],"p_valid_until": string }; Returns: number
                           },
"leaderboard":
{ Args: { "p_batch_id": string,"p_month": string }; Returns: {
              "attendance": number,"exams": number,"is_own": boolean,"on_time": number,"place": number,"points": number,"student_id": string,"student_name": string
            }[]
                           },
"lesson_participation":
{ Args: { "p_lesson_id": string }; Returns: {
              "batch_name": string,"completed_at": string,"enrollment_id": string,"quiz_attempts": number,"quiz_best": number,"student_name": string
            }[]
                           },
"list_admission_owners":
{ Args: { "p_institute_id": string }; Returns: {
              "full_name": string,"user_id": string
            }[]
                           },
"list_attendance_classes":
{ Args: { "p_institute_id": string,"p_on": string }; Returns: {
              "batch_id": string,"batch_name": string,"ends_at": string,"entry_id": string,"session_status": string,"starts_at": string,"subject_id": string,"subject_name": string,"teacher_name": string
            }[]
                           },
"list_batch_teachers":
{ Args: { "p_batch_ids": (string)[] }; Returns: {
              "assignment_id": string,"batch_id": string,"ends_on": string,"full_name": string,"staff_id": string,"starts_on": string,"subject_id": string,"subject_name": string
            }[]
                           },
"list_cash_days":
{ Args: { "p_institute_id": string }; Returns: {
              "counted": number,"day": string,"note": string,"payments": number,"recorded": number
            }[]
                           },
"list_handed_in":
{ Args: { "p_assignment_ids": (string)[] }; Returns: {
              "assignment_id": string,"enrollment_id": string
            }[]
                           },
"list_helpdesk_staff":
{ Args: { "p_institute_id": string }; Returns: {
              "full_name": string,"user_id": string
            }[]
                           },
"list_join_institutes":
{ Args: Record<PropertyKey, never>; Returns: {
              "name": string,"slug": string
            }[]
                           },
"list_my_classes":
{ Args: Record<PropertyKey, never>; Returns: {
              "batch_id": string,"batch_name": string,"course_id": string,"course_name": string,"subject_id": string,"subject_name": string
            }[]
                           },
"list_payroll_staff":
{ Args: { "p_institute_id": string }; Returns: {
              "designation": string,"employee_no": string,"employment_status": string,"full_name": string,"staff_id": string
            }[]
                           },
"list_teachers":
{ Args: { "p_institute_id": string }; Returns: {
              "employee_no": string,"full_name": string,"staff_id": string
            }[]
                           },
"list_timetable":
{ Args: { "p_batch_id"?: string,"p_institute_id": string,"p_mine"?: boolean,"p_on": string }; Returns: {
              "batch_id": string,"batch_name": string,"ends_at": string,"entry_id": string,"room": string,"starts_at": string,"subject_id": string,"subject_name": string,"teacher_name": string,"weekday": number
            }[]
                           },
"live_class_attendance":
{ Args: { "p_batch_id": string,"p_on": string,"p_subject_id": string }; Returns: {
              "enrollment_id": string,"minutes": number,"suggested": string
            }[]
                           },
"live_class_board":
{ Args: { "p_id": string }; Returns: Json
                           },
"live_class_chat":
{ Args: { "p_id": string }; Returns: {
              "author_name": string,"body": string,"created_at": string,"id": string,"is_host": boolean,"is_mine": boolean
            }[]
                           },
"live_class_log":
{ Args: { "p_id": string }; Returns: {
              "active_minutes": number,"admission_no": string,"enrollment_id": string,"first_joined_at": string,"last_left_at": string,"minutes": number,"removed_at": string,"stays": number,"student_name": string
            }[]
                           },
"live_class_pulse":
{ Args: { "p_id": string,"p_is_active": boolean }; Returns: Json
                           },
"lower_live_hand":
{ Args: { "p_enrollment_id": string,"p_id": string }; Returns: undefined
                           },
"match_bank_line":
{ Args: { "p_line_id": string,"p_note"?: string,"p_payment_ids": (string)[] }; Returns: undefined
                           },
"match_bank_lines":
{ Args: { "p_institute_id": string }; Returns: number
                           },
"move_application":
{ Args: { "p_application_id": string,"p_status": string }; Returns: undefined
                           },
"open_live_poll":
{ Args: { "p_correct": number,"p_id": string,"p_options": (string)[],"p_question": string,"p_seconds": number }; Returns: string
                           },
"open_ticket":
{ Args: { "p_body": string,"p_category": string,"p_institute_id": string,"p_title": string }; Returns: string
                           },
"pick_questions":
{ Args: { "p_bank_id"?: string,"p_count": number,"p_difficulty"?: string,"p_exam_id": string,"p_kind"?: string,"p_negative_marks": number,"p_section_id"?: string,"p_topic"?: string }; Returns: number
                           },
"prepare_invitation":
{ Args: { "p_email": string,"p_full_name": string,"p_institute_id": string,"p_kind": string,"p_role_keys": (string)[],"p_target_id": string }; Returns: Json
                           },
"prepare_payroll":
{ Args: { "p_institute_id": string,"p_month": string }; Returns: number
                           },
"publish_announcement":
{ Args: { "p_batch_ids": (string)[],"p_body": string,"p_expires_on": string,"p_institute_id": string,"p_roles": (string)[],"p_title": string }; Returns: string
                           },
"publish_exam":
{ Args: { "p_exam_id": string }; Returns: undefined
                           },
"publish_results":
{ Args: { "p_exam_id": string }; Returns: number
                           },
"publish_timetable":
{ Args: { "p_timetable_id": string }; Returns: undefined
                           },
"question_image":
{ Args: { "p_question_id": string }; Returns: string
                           },
"raise_live_hand":
{ Args: { "p_id": string,"p_is_up": boolean }; Returns: undefined
                           },
"reconciliation_summary":
{ Args: { "p_institute_id": string }; Returns: {
              "cash_days": number,"open_amount": number,"open_lines": number,"unmatched_amount": number,"unmatched_payments": number
            }[]
                           },
"record_payment":
{ Args: { "p_amount": number,"p_idempotency_key": string,"p_invoice_id": string,"p_method": string,"p_paid_on": string,"p_reference_no": string }; Returns: string
                           },
"record_payslip_payment":
{ Args: { "p_method": string,"p_paid_on": string,"p_payslip_id": string,"p_reference"?: string }; Returns: undefined
                           },
"reject_join_request":
{ Args: { "p_reason": string,"p_request_id": string }; Returns: undefined
                           },
"remove_hosted_video":
{ Args: { "p_id": string }; Returns: string
                           },
"reopen_bank_line":
{ Args: { "p_line_id": string }; Returns: undefined
                           },
"reopen_payslip":
{ Args: { "p_payslip_id": string }; Returns: undefined
                           },
"reopen_results":
{ Args: { "p_exam_id": string,"p_reason": string }; Returns: undefined
                           },
"reply_to_ticket":
{ Args: { "p_body": string,"p_is_internal"?: boolean,"p_ticket_id": string }; Returns: undefined
                           },
"reply_to_topic":
{ Args: { "p_body": string,"p_storage_path"?: string,"p_topic_id": string }; Returns: undefined
                           },
"report_attendance":
{ Args: { "p_batch_id"?: string,"p_from": string,"p_institute_id": string,"p_search"?: string,"p_subject_id"?: string,"p_to": string }; Returns: {
              "absent": number,"admission_no": string,"batch_name": string,"classes": number,"enrollment_id": string,"excused": number,"late": number,"percentage": number,"present": number,"student_name": string
            }[]
                           },
"report_attendance_days":
{ Args: { "p_batch_id"?: string,"p_from": string,"p_institute_id": string,"p_search"?: string,"p_subject_id"?: string,"p_to": string }; Returns: {
              "absent": number,"attended": number,"held_on": string
            }[]
                           },
"report_attendance_entries":
{ Args: { "p_batch_id"?: string,"p_from": string,"p_institute_id": string,"p_search"?: string,"p_subject_id"?: string,"p_to": string }; Returns: {
              "admission_no": string,"batch_name": string,"held_on": string,"remarks": string,"status": string,"student_name": string,"subject_name": string
            }[]
                           },
"report_branches":
{ Args: { "p_from": string,"p_institute_id": string,"p_to": string }; Returns: {
              "batches": number,"branch_name": string,"collected": number,"outstanding": number,"students": number
            }[]
                           },
"report_collections":
{ Args: { "p_batch_id"?: string,"p_course_id"?: string,"p_from": string,"p_institute_id": string,"p_to": string }; Returns: {
              "amount": number,"method": string,"month": string,"payments": number
            }[]
                           },
"report_dues":
{ Args: { "p_batch_id"?: string,"p_course_id"?: string,"p_institute_id": string }; Returns: {
              "adjusted": number,"admission_no": string,"balance": number,"batch_name": string,"invoice_id": string,"invoice_no": string,"next_due_on": string,"overdue": number,"paid": number,"student_name": string,"total_amount": number
            }[]
                           },
"report_enquiries":
{ Args: { "p_from": string,"p_institute_id": string,"p_to": string }; Returns: {
              "admitted": number,"applied": number,"enquiries": number,"month": string,"source": string
            }[]
                           },
"report_enrollments":
{ Args: { "p_course_id"?: string,"p_from": string,"p_institute_id": string,"p_to": string }; Returns: {
              "active": number,"batch_name": string,"capacity": number,"completed": number,"course_name": string,"joined": number,"withdrawn": number,"year_name": string
            }[]
                           },
"report_exams":
{ Args: { "p_batch_id"?: string,"p_from": string,"p_institute_id": string,"p_subject_id"?: string,"p_to": string }; Returns: {
              "average": number,"batch_name": string,"exam_id": string,"highest": number,"lowest": number,"max_marks": number,"passed": number,"students": number,"subject_name": string,"title": string
            }[]
                           },
"report_payments":
{ Args: { "p_batch_id"?: string,"p_course_id"?: string,"p_from": string,"p_institute_id": string,"p_search"?: string,"p_to": string }; Returns: {
              "admission_no": string,"amount": number,"batch_name": string,"invoice_no": string,"method": string,"paid_on": string,"receipt_no": string,"reference_no": string,"status": string,"student_name": string
            }[]
                           },
"report_performance":
{ Args: { "p_batch_id"?: string,"p_from": string,"p_institute_id": string,"p_search"?: string,"p_subject_id"?: string,"p_to": string }; Returns: {
              "admission_no": string,"average": number,"batch_name": string,"best": number,"exams": number,"latest": number,"lowest": number,"passed": number,"student_name": string,"subject_name": string
            }[]
                           },
"request_adjustment":
{ Args: { "p_amount": number,"p_invoice_id": string,"p_kind": string,"p_reason": string }; Returns: string
                           },
"request_leave":
{ Args: { "p_ends_on": string,"p_reason": string,"p_starts_on": string,"p_student_id": string }; Returns: string
                           },
"request_staff_leave":
{ Args: { "p_ends_on": string,"p_institute_id": string,"p_kind": string,"p_reason": string,"p_starts_on": string }; Returns: string
                           },
"return_submission":
{ Args: { "p_comment": string,"p_submission_id": string }; Returns: undefined
                           },
"revoke_certificate":
{ Args: { "p_certificate_id": string,"p_reason": string }; Returns: undefined
                           },
"revoke_student_card":
{ Args: { "p_card_id": string,"p_reason": string }; Returns: undefined
                           },
"runs_live_class":
{ Args: { "p_id": string }; Returns: boolean
                           },
"save_answer_sheet":
{ Args: { "p_answers": Json,"p_enrollment_id": string,"p_exam_id": string,"p_replace"?: boolean }; Returns: string
                           },
"save_attendance":
{ Args: { "p_batch_id": string,"p_entry_id"?: string,"p_held_on": string,"p_reason"?: string,"p_records": Json,"p_subject_id": string,"p_submit"?: boolean }; Returns: string
                           },
"save_cash_count":
{ Args: { "p_counted": number,"p_counted_on": string,"p_institute_id": string,"p_note"?: string }; Returns: undefined
                           },
"save_exam_answer":
{ Args: { "p_answer_text": string,"p_attempt_id": string,"p_exam_question_id": string,"p_selected_option_ids": (string)[] }; Returns: string
                           },
"save_lesson_question":
{ Args: { "p_correct": (number)[],"p_explanation": string,"p_id": string,"p_lesson_id": string,"p_options": (string)[],"p_position": number,"p_prompt": string }; Returns: string
                           },
"save_pay_terms":
{ Args: { "p_effective_from": string,"p_lecture_rate": number,"p_monthly_salary": number,"p_staff_id": string }; Returns: undefined
                           },
"save_payslip":
{ Args: { "p_allowance": number,"p_lecture_count": number,"p_note"?: string,"p_other_deduction": number,"p_payslip_id": string,"p_provident_fund": number,"p_tax": number }; Returns: undefined
                           },
"save_pen_marks":
{ Args: { "p_answer_id": string,"p_marks": Json,"p_page": number,"p_submission_id": string }; Returns: undefined
                           },
"save_question":
{ Args: { "p_bank_id": string,"p_difficulty"?: string,"p_explanation": string,"p_image_path"?: string,"p_kind": string,"p_marks": number,"p_model_answer": string,"p_options": Json,"p_prompt": string,"p_question_id": string,"p_topic": string }; Returns: string
                           },
"save_staff":
{ Args: { "p_branch_id"?: string,"p_department_id"?: string,"p_designation": string,"p_employee_no": string,"p_employment_status": string,"p_joined_on": string,"p_left_on": string,"p_membership_id": string }; Returns: string
                           },
"save_staff_attendance":
{ Args: { "p_held_on": string,"p_institute_id": string,"p_records": Json }; Returns: number
                           },
"save_video_position":
{ Args: { "p_duration"?: number,"p_position": number,"p_resource_id": string }; Returns: undefined
                           },
"scan_student_card":
{ Args: { "p_batch_id": string,"p_held_on": string,"p_subject_id": string,"p_token": string }; Returns: string
                           },
"schedule_live_class":
{ Args: { "p_batch_id": string,"p_ends_at": string,"p_starts_at": string,"p_subject_id": string,"p_title": string }; Returns: string
                           },
"send_live_message":
{ Args: { "p_body": string,"p_id": string }; Returns: string
                           },
"set_current_year":
{ Args: { "p_year_id": string }; Returns: undefined
                           },
"set_fee_structure_status":
{ Args: { "p_fee_structure_id": string,"p_status": string }; Returns: undefined
                           },
"set_lesson_done":
{ Args: { "p_is_done": boolean,"p_lesson_id": string }; Returns: undefined
                           },
"set_live_class_recording":
{ Args: { "p_id": string,"p_url": string }; Returns: undefined
                           },
"set_live_class_removed":
{ Args: { "p_enrollment_id": string,"p_id": string,"p_is_removed": boolean }; Returns: undefined
                           },
"set_member_roles":
{ Args: { "p_membership_id": string,"p_role_keys": (string)[] }; Returns: undefined
                           },
"set_member_status":
{ Args: { "p_membership_id": string,"p_status": string }; Returns: undefined
                           },
"set_mentor":
{ Args: { "p_staff_id"?: string,"p_student_id": string }; Returns: undefined
                           },
"set_recording_module":
{ Args: { "p_id": string,"p_module_id": string }; Returns: undefined
                           },
"set_topic_solved":
{ Args: { "p_is_solved": boolean,"p_topic_id": string }; Returns: undefined
                           },
"settle_live_question":
{ Args: { "p_action": string,"p_question_id": string }; Returns: undefined
                           },
"solve_own_ticket":
{ Args: { "p_ticket_id": string }; Returns: undefined
                           },
"staff_attendance_summary":
{ Args: { "p_from": string,"p_institute_id": string,"p_to": string }; Returns: {
              "absent": number,"half_day": number,"on_leave": number,"present": number,"staff_id": string
            }[]
                           },
"start_exam_attempt":
{ Args: { "p_exam_id": string }; Returns: string
                           },
"start_hosted_video":
{ Args: { "p_host_id": string,"p_lesson_id": string,"p_live_class_id": string,"p_title": string }; Returns: string
                           },
"start_topic":
{ Args: { "p_batch_id": string,"p_body": string,"p_kind": string,"p_storage_path"?: string,"p_subject_id": string,"p_title": string }; Returns: string
                           },
"student_topics":
{ Args: { "p_student_id": string }; Returns: {
              "marks": number,"max_marks": number,"percentage": number,"questions": number,"subject_name": string,"topic": string
            }[]
                           },
"submit_assignment":
{ Args: { "p_assignment_id": string,"p_body": string,"p_file_name": string,"p_storage_path": string }; Returns: string
                           },
"submit_exam_attempt":
{ Args: { "p_attempt_id": string }; Returns: undefined
                           },
"submit_join_request":
{ Args: { "p_request": Json,"p_slug": string }; Returns: string
                           },
"suggest_bank_payments":
{ Args: { "p_line_id": string,"p_search"?: string }; Returns: {
              "amount": number,"invoice_no": string,"method": string,"paid_on": string,"payment_id": string,"reference_no": string,"student_name": string
            }[]
                           },
"trim_hosted_video":
{ Args: { "p_id": string,"p_trim_end": number,"p_trim_start": number }; Returns: undefined
                           },
"update_ticket":
{ Args: { "p_assigned_to": string,"p_priority": string,"p_status": string,"p_ticket_id": string }; Returns: undefined
                           },
"verify_student_document":
{ Args: { "p_document_id": string }; Returns: undefined
                           },
"void_payment":
{ Args: { "p_payment_id": string,"p_reason": string }; Returns: undefined
                           },
"vote_live_poll":
{ Args: { "p_choice": number,"p_poll_id": string }; Returns: undefined
                           },
"vote_live_question":
{ Args: { "p_is_up": boolean,"p_question_id": string }; Returns: undefined
                           },
"withdraw_announcement":
{ Args: { "p_announcement_id": string }; Returns: undefined
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
