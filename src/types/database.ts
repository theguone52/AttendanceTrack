export type ClassType = 'theory' | 'lab';
export type AttendanceStatus = 'present' | 'absent' | 'cancelled';

export interface Subject {
  id: string;
  user_id: string;
  name: string;
  type: ClassType;
  required_percentage: number;
  created_at: string;
}

export interface TimetableSlot {
  id: string;
  user_id: string;
  subject_id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  created_at: string;
}

export interface ClassSession {
  id: string;
  user_id: string;
  subject_id: string;
  slot_id: string | null;
  session_date: string;
  status: AttendanceStatus;
  created_at: string;
}

export interface SubjectStat {
  subject_id: string;
  user_id: string;
  name: string;
  type: ClassType;
  required_percentage: number;
  held: number;
  attended: number;
  percentage: number | null;
}
export interface Profile {
  user_id: string;
  full_name: string;
  course: string;
  roll_number: string | null;
  college_name: string | null;
  semester: string | null;
  section: string | null;
  avatar_id: string;
  updated_at: string;
}
export interface TypeStat {
  user_id: string;
  type: ClassType;
  held: number;
  attended: number;
  percentage: number | null;
}
export interface Profile {
  user_id: string;
  full_name: string;
  course: string;
  roll_number: string | null;
  college_name: string | null;
  semester: string | null;
  section: string | null;
  updated_at: string;
}
export type OnDutyStatus = 'approved' | 'unapproved';

export interface OnDutyEntry {
  id: string;
  user_id: string;
  od_date: string;
  start_time: string;
  end_time: string;
  reason: string | null;
  status: OnDutyStatus;
  created_at: string;
}