import { LibraryPage } from './pages/library';
import { isLocalWorkspace } from './lib/firebase';
import { PersonalAnalyticsPage } from './pages/analytics';
import { PlacementPage, PlacementInterviewPage } from './pages/placement';
import { AssessmentsPage, AssessmentAttemptPage, PromptAttemptPage } from './pages/assessments';
import { AssessmentAdminPage } from './pages/assessments/admin';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { SessionProvider, queryClient, useSession } from './lib/session';
import { AuthActionPage, AuthPage } from './pages/auth';
import { Account, Dashboard, Workspace } from './pages/workspace';
import { AiSettings } from './pages/ai-settings';
import { ExamPattern } from './pages/exam-pattern';
import { LearningPreferencesPage } from './pages/learning-preferences';
import { CurriculumPage } from './pages/curriculum';
import { RoadmapsPage, RoadmapPage } from './pages/roadmaps';
import { NewRoadmapPage, EditRoadmapPage } from './pages/roadmaps/editor';
import { MemoryMapsPage, MemoryMapPage } from './pages/memory';
import { MentorPage, MentorLessonPage } from './pages/mentor';
import { RevisionPage } from './pages/revision';
import './styles.css';

document.documentElement.dataset.theme =
  localStorage.getItem('theme') === 'dark' ? 'dark' : 'light';
function Protected() {
  const { user, ready } = useSession();
  if (!ready)
    return (
      <main className="centered-page" role="status">
        Opening your workspace…
      </main>
    );
  return user ? <Outlet /> : <Navigate to="/sign-in" replace />;
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/sign-in" element={<AuthPage mode="sign-in" />} />
            <Route path="/register" element={<AuthPage mode="register" />} />
            <Route path="/recover" element={<AuthPage mode="recover" />} />
            <Route path="/auth/action" element={<AuthActionPage />} />
            <Route element={<Protected />}>
              <Route element={<Workspace />}>
                <Route index element={<Dashboard />} />
                {isLocalWorkspace && <Route path="/library" element={<LibraryPage />} />}
                <Route path="/account" element={<Account />} />
                <Route path="/settings/ai" element={<AiSettings />} />
                <Route path="/assessments" element={<AssessmentsPage />} />
                <Route path="/assessments/admin" element={<AssessmentAdminPage />} />
                <Route path="/assessments/prompt/:id" element={<PromptAttemptPage />} />
                <Route path="/assessments/:kind/:id" element={<AssessmentAttemptPage />} />
                <Route path="/exam-pattern" element={<ExamPattern />} />
                <Route path="/preferences" element={<LearningPreferencesPage />} />
                <Route path="/curriculum" element={<CurriculumPage />} />
                <Route path="/roadmaps" element={<RoadmapsPage />} />
                <Route path="/roadmaps/new" element={<NewRoadmapPage />} />
                <Route path="/roadmaps/:id" element={<RoadmapPage />} />
                <Route path="/roadmaps/:id/edit" element={<EditRoadmapPage />} />
                <Route path="/mentor" element={<MentorPage />} />
                <Route path="/revision" element={<RevisionPage />} />
                <Route path="/placement" element={<PlacementPage />} />
                <Route path="/placement/:id" element={<PlacementInterviewPage />} />
                <Route path="/analytics" element={<PersonalAnalyticsPage />} />
                <Route path="/mentor/:id" element={<MentorLessonPage />} />
                <Route path="/memory-maps" element={<MemoryMapsPage />} />
                <Route path="/memory-maps/:id" element={<MemoryMapPage />} />
              </Route>
            </Route>
            <Route
              path="*"
              element={
                <main className="centered-page">
                  <h1>Page not found</h1>
                  <a href="/">Return to your workspace</a>
                </main>
              }
            />
          </Routes>
        </BrowserRouter>
      </SessionProvider>
    </QueryClientProvider>
  </StrictMode>,
);
