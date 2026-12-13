import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

export default function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <p className="p-10 text-center text-slate-500">Loading...</p>;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return children;
}
