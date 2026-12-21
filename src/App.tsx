import { Routes, Navigate, Route, useLocation } from "react-router-dom";
import { syncReplayWithRoute } from './helper/telemetry';

// MUI
import Box from '@mui/material/Box';

//pages
import Navbar from './components/Navigation/Navbar';
import Footer from './components/Navigation/Footer';
import { lazy, Suspense, useRef, useEffect } from "react";

const LandingPage = lazy(() => import('./Pages/LandingPage/LandingPage'));
const LogIn = lazy(() => import('./Pages/LogIn/LogIn'));
const SignUp = lazy(() => import('./Pages/SignUp/SignUp'));
const PasswordReset = lazy(() => import('./Pages/LogIn/PasswordReset'));
const Unauthorized = lazy(() => import('./Pages/Sonstige/Unauthorized'));
const Datenschutz = lazy(() => import('./Pages/Sonstige/Datenschutz'));
const PageNotFound = lazy(() => import('./Pages/PageNotFound/PageNotFound'));
const VerificationPrompt = lazy(() => import('./Pages/Sonstige/RegestrationSucessfull'));
const UserManagement = lazy(() => import('./Pages/Admin/UserManagement'));
const Profile = lazy(() => import('./Pages/Profile/Profile'));

//Forum
const Forum = lazy(() => import('./Pages/Forum/Forum'));
const Categories = lazy(() => import('./Pages/Forum/Forum-Categories'));
const Topics = lazy(() => import('./Pages/Forum/Forum-Topic'));
const Posts = lazy(() => import('./Pages/Forum/Forum-Post'));
const ForumSearch = lazy(() => import('./Pages/Forum/Forum-Search'));
const TextEditor = lazy(() => import('./Pages/Texteditor/Texteditor'));


//Protected routes
import RequireAuth from './components/Router/RequireAuth';
const Rules = lazy(() => import('./Pages/Rules/Rules'));
const Gallery = lazy(() => import('./Pages/Gallery/Gallery'));
const Events = lazy(() => import('./Pages/Events/Events'));
const InventoryPage = lazy(() => import('./Pages/Packing/InventoryPage'));
const EventPackingPage = lazy(() => import('./Pages/Packing/EventPackingPage'));
const Team = lazy(() => import('./Pages/Team/Team'));

//user Feedback
import { AlertsManager, AlertsContext, type AlertsHandle } from './components/utils/AlertsManager';
import MonitoringConsent from './components/utils/MonitoringConsent';
import PageErrorBoundary from './components/utils/PageErrorBoundary';

const AUTHENTICATED_ROLES = ["Besucher", "Frischling", "Mitglied", "Vorstand", "Admin"];

function App() {
  const location = useLocation();

  // Session replay must never record login, reset, signup, profile or admin views.
  useEffect(() => {
    syncReplayWithRoute(location.pathname);
  }, [location.pathname]);

  const alertsManagerRef = useRef<AlertsHandle>(null);

  // Listen for global rate-limit events dispatched by api.ts interceptor
  useEffect(() => {
    const handler = (e: Event) => {
      if (alertsManagerRef.current) {
        const msg = (e as CustomEvent<{ message?: string }>).detail?.message || 'Zu viele Anfragen. Bitte warte einen Moment.';
        alertsManagerRef.current?.showAlert('warning', msg);
      }
    };
    window.addEventListener('api-ratelimited', handler);
    return () => window.removeEventListener('api-ratelimited', handler);
  }, []);

  return (
      <AlertsContext.Provider value={alertsManagerRef}>
        <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
            <Navbar />
            <AlertsManager ref={alertsManagerRef} />
            <Box component="main" sx={{ flex: '1 0 auto' }}>
              {/* A page that fails to load or render shows a message instead of blanking the app. */}
              <PageErrorBoundary key={location.pathname}>
              <Suspense fallback={null}>
              <Routes>
                {/*Public Routes */}
                {/* <Route path="/" element={<Member />} /> */}
                <Route path="/" element={<LandingPage />} />
                <Route path="Login" element={<LogIn />} />
                <Route path="password-reset" element={<PasswordReset />} />
                <Route path="registrieren" element={<SignUp />} />
                <Route path="registrieren/erfolgreich" element={<VerificationPrompt />} />
                {/* Old, misspelled addresses still circulate in links and bookmarks */}
                <Route path="Regestrieren" element={<Navigate to="/registrieren" replace />} />
                <Route path="Regestrieren/Erfolgreich" element={<Navigate to="/registrieren/erfolgreich" replace />} />
                <Route path="unauthorized" element={<Unauthorized />} />
                <Route path="Datenschutz" element={<Datenschutz />} />
                <Route path="404" element={<PageNotFound />} />
                <Route path="galerie" element={<Gallery />} />
                <Route path="galery" element={<Navigate to="/galerie" replace />} />
                <Route path="events" element={<Events />} />
                <Route path="team" element={<Team />} />

                <Route path="*" element={<Navigate to="/404" replace />} /> {/*Redirect any invalide url to home */}

                {/*Member Routes */}
                {/* <Route element={<RequireAuth allowedRoles={[ROLES.Admin, ROLES.User]} />}> */}
                <Route path="Forum">
                  <Route index element={<Forum />} />
                  <Route path="Category/:id/*" element={<Categories />} />
                  <Route path="Topic/:id/*" element={<Topics />} />
                  <Route path="Post/:id/*" element={<Posts />} />
                  <Route path="Suche" element={<ForumSearch />} />
                </Route>

                <Route element={<RequireAuth allowedRoles={AUTHENTICATED_ROLES} />}>
                  <Route path="Profil" element={<Profile />} />
                  <Route path="Forum/Topic/:id/neu" element={<TextEditor />} />
                  <Route path="Forum/Texteditor" element={<TextEditor />} />
                </Route>

                {/*Admin Routes */}
                <Route element={<RequireAuth allowedRoles={["Frischling", "Mitglied", "Vorstand", "Admin"]} />}>
                  <Route path='Regeln' element={<Rules />} />
                  <Route path="inventar" element={<InventoryPage />} />
                  <Route path="events/:eventId/packliste" element={<EventPackingPage />} />
                </Route>
                <Route element={<RequireAuth allowedRoles={["Vorstand", "Admin"]} />}>
                  <Route path='/Admin/UserManagement' element={<UserManagement />} />
                </Route>
              </Routes>
              </Suspense>
              </PageErrorBoundary>
            </Box>
            <Footer />
            <MonitoringConsent />
          </Box>
      </AlertsContext.Provider>
  );
}

export default App;
