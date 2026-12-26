import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ALL_MANAGER_NAV_ITEMS } from "./config/managerNav";
import { AuthProvider } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import { ManagerLayout } from "./layouts/ManagerLayout";
import { AuthCallbackPage } from "./pages/auth/AuthCallbackPage";
import { AuthenticatedHomePage } from "./pages/auth/AuthenticatedHomePage";
import { LandingPage } from "./pages/auth/LandingPage";
import { LoginPage } from "./pages/auth/LoginPage";
import { AcademicsPage } from "./pages/manager/AcademicsPage";
import { AssignmentsPage } from "./pages/manager/AssignmentsPage";
import { ExaminationsPage } from "./pages/manager/ExaminationsPage";
import { ManagerDashboardPage } from "./pages/manager/ManagerDashboardPage";
import { ManagerPlaceholderPage } from "./pages/manager/ManagerPlaceholderPage";
import { ResourcesPage } from "./pages/manager/ResourcesPage";
import { StudentsPage } from "./pages/manager/StudentsPage";
import { TimetablePage } from "./pages/manager/TimetablePage";
import { ProtectedRoute } from "./routes/ProtectedRoute";
import { PublicOnlyRoute } from "./routes/PublicOnlyRoute";

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/auth/callback" element={<AuthCallbackPage />} />

            {/* Public-only auth route (redirects authenticated users) */}
            <Route element={<PublicOnlyRoute />}>
              <Route path="/login" element={<LoginPage />} />
            </Route>

            {/* Protected authenticated routes (role permissions deferred) */}
            <Route element={<ProtectedRoute />}>
              <Route path="/app" element={<AuthenticatedHomePage />} />
              <Route path="/manager" element={<ManagerLayout />}>
                <Route index element={<ManagerDashboardPage />} />
                <Route path="students" element={<StudentsPage />} />
                <Route path="departments" element={<AcademicsPage initialTab="departments" />} />
                <Route path="subjects" element={<AcademicsPage initialTab="subjects" />} />
                <Route path="assignments" element={<AssignmentsPage />} />
                <Route path="timetable" element={<TimetablePage />} />
                <Route path="examinations" element={<ExaminationsPage />} />
                <Route path="resources" element={<ResourcesPage />} />
                {ALL_MANAGER_NAV_ITEMS.filter(
                  (item) =>
                    item.path &&
                    item.path !== "/manager" &&
                    item.path !== "/manager/students" &&
                    item.path !== "/manager/departments" &&
                    item.path !== "/manager/subjects" &&
                    item.path !== "/manager/assignments" &&
                    item.path !== "/manager/timetable" &&
                    item.path !== "/manager/examinations" &&
                    item.path !== "/manager/resources"
                ).map((item) => (
                  <Route
                    key={item.id}
                    path={item.path!.replace(/^\/manager\//, "")}
                    element={<ManagerPlaceholderPage item={item} />}
                  />
                ))}
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
