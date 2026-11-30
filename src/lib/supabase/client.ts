import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://nwclbquifibmiucxhqgu.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im53Y2xicXVpZmlibWl1Y3hocWd1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA5NDEwODAsImV4cCI6MjEwNjUxNzA4MH0.M4eMILZ0hfgPescft3ArEC2QNMHMmOtK3SEg4mAV9WA';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
