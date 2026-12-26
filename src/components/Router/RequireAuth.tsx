import { useMemo } from "react";
import { useLocation, Navigate, Outlet } from "react-router-dom";
import AuthContext from "../../context/AuthProvider";
import useAuth from "../../context/useAuth";
import { hasRequiredRole, type Role } from "../../helper/converter";

const RequireAuth = ({ minRole }: { minRole: Role }) => {
    const context = useAuth();
    const { ready, expiredAuth } = context;
    const location = useLocation();

    // While the login dialog for an expired session is open, the page keeps seeing the previous
    // account, so it stays mounted with everything typed into it. The backend still refuses requests.
    const auth = context.auth.isAuthenticated ? context.auth : expiredAuth ?? context.auth;
    const pageContext = useMemo(() => ({ ...context, auth }), [context, auth]);

    // The session is loaded from the backend on start; decide only once it is known.
    if (!ready) return null;

    return (
        hasRequiredRole(auth.roles, minRole)
            // Another account starts with a fresh page.
            ? <AuthContext key={auth.userId} value={pageContext}><Outlet /></AuthContext>
            : auth.isAuthenticated
                ? <Navigate to="/unauthorized" state={{ from: location }} replace />
                : <Navigate to="/login" state={{ from: location }} replace />
    );
}

export default RequireAuth;
