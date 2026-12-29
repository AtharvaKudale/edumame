-- Job openings and applicants. Resumes are private files that only recruiters can open.
insert into public.permissions (key, description) values
  ('recruitment.manage', 'Manage job openings and applicants');
insert into public.role_permissions (role_key, permission_key, scope) values
  ('administrator', 'recruitment.manage', 'institute');

create table public.job_openings (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null references public.institutes (id),
  title text not null check (length(trim(title)) between 1 and 150),
  department_id uuid,
  branch_id uuid,
  positions int not null default 1 check (positions between 1 and 100),
  description text check (length(description) <= 3000),
  closes_on date,
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institute_id, id),
  foreign key (institute_id, department_id) references public.departments (institute_id, id),
  foreign key (institute_id, branch_id) references public.branches (institute_id, id)
);
create index on public.job_openings (institute_id, status);

create table public.job_applicants (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null,
  opening_id uuid not null,
  full_name text not null check (length(trim(full_name)) between 1 and 150),
  phone text not null check (length(phone) <= 40),
  email text check (length(email) <= 254),
  stage text not null default 'applied'
    check (stage in ('applied', 'shortlisted', 'interview', 'offered', 'hired', 'rejected', 'withdrawn')),
  interview_at timestamptz,
  notes text check (length(notes) <= 3000),
  resume_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (opening_id, phone),
  foreign key (institute_id, opening_id) references public.job_openings (institute_id, id),
  check (stage <> 'interview' or interview_at is not null),
  check (resume_path like institute_id || '/' || opening_id || '/%')
);
create index on public.job_applicants (institute_id, opening_id);

select app.setup_table('job_openings', true);
select app.setup_table('job_applicants', true);
create policy "Recruiters read openings" on public.job_openings for select to authenticated
  using (institute_id = any ((select app.granted('recruitment.manage'))::uuid[]));
create policy "Recruiters read applicants" on public.job_applicants for select to authenticated
  using (institute_id = any ((select app.granted('recruitment.manage'))::uuid[]));
select app.manage_policy('job_openings', 'recruitment.manage',
  'title, department_id, branch_id, positions, description, closes_on, status');
select app.manage_policy('job_applicants', 'recruitment.manage',
  'opening_id, full_name, phone, email, stage, interview_at, notes, resume_path');
-- An applicant stays with the opening.
revoke update (opening_id) on public.job_applicants from authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('recruitment', 'recruitment', false, 10485760, array['application/pdf', 'image/png', 'image/jpeg', 'image/webp']);
create policy "Recruiters read resumes" on storage.objects for select to authenticated
  using (bucket_id = 'recruitment'
    and app.path_uuid(name, 1) = any ((select app.granted('recruitment.manage'))::uuid[]));
create policy "Recruiters upload resumes" on storage.objects for insert to authenticated
  with check (bucket_id = 'recruitment'
    and app.path_uuid(name, 1) = any ((select app.granted('recruitment.manage'))::uuid[])
    and exists (select 1 from public.job_openings o
      where o.id = app.path_uuid(name, 2) and o.institute_id = app.path_uuid(name, 1)));
