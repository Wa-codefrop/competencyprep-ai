import { useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  BookOpen,
  CircleCheck,
  LayoutDashboard,
  LogOut,
  Moon,
  ShieldCheck,
  Sun,
  UserRound,
  PlugZap,
  FileText,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { sendEmailVerification } from 'firebase/auth';
import { profileSchema, type Profile } from '@competencyprep/contracts';
import { Button } from '../components/ui/button';
import { api } from '../lib/api';
import { useSession } from '../lib/session';
import { isLocalWorkspace } from '../lib/firebase';
import { usePreferences } from './learning-preferences';
import { useRoadmaps, useRoadmap } from './roadmaps/hooks';
import { useMemoryMaps } from './memory/hooks';
import { MemoryOverview } from './memory/overview';

export function useProfile() {
  const { user } = useSession();
  return useQuery({
    queryKey: ['profile', user?.uid],
    queryFn: async () => profileSchema.parse(await api<Profile>('/me')),
    enabled: !!user,
  });
}
export function Workspace() {
  const { user, logout } = useSession();
  const [dark, setDark] = useState(() => localStorage.getItem('theme') === 'dark');
  function toggleTheme() {
    const next = !dark;
    setDark(next);
    document.documentElement.dataset.theme = next ? 'dark' : 'light';
    localStorage.setItem('theme', next ? 'dark' : 'light');
  }
  return (
    <div className="workspace">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <aside className="sidebar">
        <Link className="brand" to="/">
          <span className="brand-icon">
            <BookOpen aria-hidden="true" />
          </span>
          CompetencyPrep<span className="ai-label">AI</span>
        </Link>
        <p className="nav-label">YOUR WORKSPACE</p>
        <nav aria-label="Main navigation">
          <NavLink to="/" end>
            <LayoutDashboard size={20} aria-hidden="true" />
            Overview
          </NavLink>
          <NavLink to="/account">
            <ShieldCheck size={20} aria-hidden="true" />
            Account & security
          </NavLink>
          <NavLink to="/settings/ai">
            <PlugZap size={20} aria-hidden="true" />
            AI connections
          </NavLink>
          <NavLink to="/assessments">
            <FileText size={20} aria-hidden="true" />
            Assessments
          </NavLink>
          <NavLink to="/exam-pattern">
            <FileText size={20} aria-hidden="true" />
            Test pattern
          </NavLink>
          <NavLink to="/preferences">
            <UserRound size={20} aria-hidden="true" />
            Learning preferences
          </NavLink>
          <NavLink to="/curriculum">
            <BookOpen size={20} aria-hidden="true" />
            Curriculum library
          </NavLink>
          {isLocalWorkspace && (
            <NavLink to="/library">
              <BookOpen size={20} aria-hidden="true" />
              Digital library
            </NavLink>
          )}
          <NavLink to="/roadmaps">
            <BookOpen size={20} aria-hidden="true" />
            Study roadmaps
          </NavLink>
          <NavLink to="/mentor">
            <BookOpen size={20} aria-hidden="true" />
            AI mentor
          </NavLink>
          <NavLink to="/memory-maps">
            <BookOpen size={20} aria-hidden="true" />
            Learning memory
          </NavLink>
          <NavLink to="/revision">
            <BookOpen size={20} aria-hidden="true" />
            Revision center
          </NavLink>
          <NavLink to="/placement">
            <UserRound size={20} aria-hidden="true" />
            Placement preparation
          </NavLink>
          <NavLink to="/analytics">
            <LayoutDashboard size={20} aria-hidden="true" />
            Personal analytics
          </NavLink>
        </nav>
        <div className="sidebar-note">
          <BookOpen size={24} aria-hidden="true" />
          <p>
            Small steps.
            <br />
            <strong>Lasting progress.</strong>
          </p>
        </div>
        <div className="sidebar-account">
          <span className="avatar">
            <UserRound aria-hidden="true" />
          </span>
          <span>
            <strong>Your account</strong>
            <small>{user?.email}</small>
          </span>
        </div>
      </aside>
      <div className="workspace-body">
        <header className="topbar">
          <span className="topbar-label">Learning, with intention.</span>
          <div className="topbar-actions">
            {isLocalWorkspace && <span className="badge">Local workspace</span>}
            <Button
              variant="ghost"
              onClick={toggleTheme}
              aria-label={dark ? 'Use light theme' : 'Use dark theme'}
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                void logout();
              }}
            >
              <LogOut size={18} aria-hidden="true" />
              Sign out
            </Button>
          </div>
        </header>
        <main id="main-content" className="workspace-main">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
export function Dashboard() {
  const profile = useProfile();
  const preferences = usePreferences();
  const roadmaps = useRoadmaps();
  const memories = useMemoryMaps();
  const activeRoadmap = useRoadmap(roadmaps.data?.find((r) => r.status === 'active')?.id ?? '');
  const nextTask = activeRoadmap.data?.tasks.find(
    (t) =>
      !['completed', 'excluded'].includes(t.status) &&
      t.prerequisiteIds.every((id) =>
        activeRoadmap.data!.tasks.some((p) => p.id === id && p.status === 'completed'),
      ) &&
      t.prerequisiteCourseIds.every(
        (id) =>
          activeRoadmap.data!.input.knownPrerequisiteCourseIds.includes(id) ||
          activeRoadmap
            .data!.tasks.filter((p) => p.courseId === id)
            .every((p) => p.status === 'completed'),
      ),
  );
  const { user } = useSession();
  return (
    <>
      <p className="eyebrow">YOUR NEXT CHAPTER</p>
      <h1>Welcome, {profile.data?.displayName ?? user?.displayName ?? 'learner'}.</h1>
      <p className="page-intro">A little focus today can take you a long way.</p>
      <MemoryOverview map={memories.data?.[0]} />
      {activeRoadmap.data && (
        <section className="card next-action">
          <h2>{nextTask ? 'Your next study task' : 'Review your learning goal'}</h2>
          <p>
            {nextTask?.title ??
              'Review your completed checklist, remaining prerequisites and revision needs.'}
          </p>
          <Button asChild>
            <Link to={`/roadmaps/${activeRoadmap.data.id}`}>
              Open {activeRoadmap.data.input.title}
            </Link>
          </Button>
        </section>
      )}
      {preferences.data && (
        <section className="card next-action">
          <h2>
            {preferences.data.revision
              ? 'Your next learning action'
              : 'Make a plan that fits your life'}
          </h2>
          <p>
            {preferences.data.preferences.objectives ??
              'Choose your learning goals and review the curriculum before building your study plan.'}
          </p>
          <Button asChild>
            <Link to={preferences.data.revision ? '/roadmaps/new' : '/preferences'}>
              {preferences.data.revision ? 'Create your study roadmap' : 'Set learning preferences'}
            </Link>
          </Button>
        </section>
      )}
      <section className="welcome-card">
        <div>
          <span className="eyebrow">MAKE YOURSELF AT HOME</span>
          <h2>{activeRoadmap.data ? 'Keep your goal in sight.' : 'Your journey starts here.'}</h2>
          <p>
            {activeRoadmap.data
              ? 'Return to your roadmap to review upcoming work and adjust your availability.'
              : 'Keep your account up to date and your email verified. Your study activity will appear here as you learn.'}
          </p>
          <Button asChild>
            <Link to={activeRoadmap.data ? `/roadmaps/${activeRoadmap.data.id}` : '/account'}>
              {activeRoadmap.data
                ? 'Continue your study plan'
                : user?.emailVerified
                  ? 'Manage your account'
                  : 'Verify your email'}
            </Link>
          </Button>
        </div>
        <div className="welcome-illustration" aria-hidden="true">
          <BookOpen size={72} strokeWidth={1.3} />
          <span className="illustration-check">
            <CircleCheck size={28} />
          </span>
        </div>
      </section>
      <div className="dashboard-grid">
        <section className="card">
          <span className="section-icon">
            <ShieldCheck aria-hidden="true" />
          </span>
          <h2>Account readiness</h2>
          <p className="readiness-state">
            <CircleCheck size={18} aria-hidden="true" />
            You’re signed in
          </p>
          <p className="muted">
            {user?.emailVerified
              ? 'Your email address is verified.'
              : 'Verify your email to protect access to your learning workspace.'}
          </p>
          <Link className="text-link" to="/account">
            Account & security
          </Link>
        </section>
        <section className="card">
          <span className="section-icon">
            <BookOpen aria-hidden="true" />
          </span>
          <h2>{activeRoadmap.data ? 'Your study checklist' : 'A fresh start'}</h2>
          <p className="muted">
            {activeRoadmap.data
              ? `${activeRoadmap.data.tasks.filter((t) => t.status === 'completed').length} tasks completed in ${activeRoadmap.data.input.title}. Study completion is self-reported; assessed mastery is separate.`
              : memories.data?.length
                ? 'Your evidence and self-reported study are available in learning memory. Create a roadmap for a dated checklist.'
                : 'No study activity yet. This space will hold your progress as you build your learning habits.'}
          </p>
          <p className="quiet-note">Progress should reflect learning you can demonstrate.</p>
        </section>
      </div>
      {profile.isError && (
        <p className="notice error" role="alert">
          Your profile could not be loaded.{' '}
          <button
            onClick={() => {
              void profile.refetch();
            }}
          >
            Try again
          </button>
        </p>
      )}
    </>
  );
}
export function Account() {
  const { user, refresh, logout } = useSession();
  const profile = useProfile();
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  async function action(fn: () => Promise<void>, success: string) {
    setBusy(true);
    setMessage('');
    setError(false);
    try {
      await fn();
      setMessage(success);
    } catch (reason) {
      setError(true);
      setMessage(reason instanceof Error ? reason.message : 'The request could not be completed.');
    } finally {
      setBusy(false);
    }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const displayName = String(new FormData(event.currentTarget).get('displayName'));
    await action(async () => {
      await api('/me', { method: 'PATCH', body: JSON.stringify({ displayName }) });
      await profile.refetch();
    }, 'Your profile has been updated.');
  }
  return (
    <>
      <p className="eyebrow">YOUR ACCOUNT</p>
      <h1>Account & security</h1>
      <p className="page-intro">A few details to make this space yours.</p>
      {message && (
        <p role={error ? 'alert' : 'status'} className={`notice ${error ? 'error' : 'success'}`}>
          {message}
        </p>
      )}
      <div className="account-grid">
        <section className="card">
          <h2>Personal details</h2>
          {profile.isPending ? (
            <p role="status">Loading profile…</p>
          ) : profile.isError ? (
            <p role="alert">
              Your profile could not be loaded.{' '}
              <button
                onClick={() => {
                  void profile.refetch();
                }}
              >
                Try again
              </button>
            </p>
          ) : (
            <form
              onSubmit={(event) => {
                void save(event);
              }}
            >
              <label>
                Display name
                <input
                  key={profile.data.updatedAt}
                  name="displayName"
                  defaultValue={profile.data.displayName}
                  maxLength={120}
                  required
                />
              </label>
              <label>
                Email address
                <input value={user?.email ?? ''} readOnly type="email" />
              </label>
              <Button disabled={busy}>Save changes</Button>
            </form>
          )}
        </section>
        <section className="card">
          <h2>Email verification</h2>
          <span className={`badge ${user?.emailVerified ? 'verified' : ''}`}>
            {user?.emailVerified ? 'Verified' : 'Verification needed'}
          </span>
          <p className="muted">
            {user?.emailVerified
              ? 'Your email address has been verified.'
              : 'Use the link in your verification email, then refresh your status here.'}
          </p>
          {!user?.emailVerified && (
            <div className="stack-actions">
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => {
                  void action(async () => {
                    if (user) await sendEmailVerification(user);
                  }, 'Verification email requested.');
                }}
              >
                Send verification email
              </Button>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  void action(async () => {
                    await refresh();
                    await api('/auth/verified');
                  }, 'Your email is verified.');
                }}
              >
                I’ve verified my email
              </Button>
            </div>
          )}
        </section>
        <section className="card">
          <h2>Sign-in sessions</h2>
          <p className="muted">
            Sign out here, or revoke your refresh tokens across devices. You may need to sign in
            again first.
          </p>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              void action(async () => {
                await api('/auth/revoke-sessions', { method: 'POST', body: '{}' });
                await logout();
              }, '');
            }}
          >
            Sign out of all sessions
          </Button>
        </section>
      </div>
    </>
  );
}
