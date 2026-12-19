import { AuthForm } from './components/AuthForm';
import { SubjectsManager } from './components/SubjectsManager';
import { useAuth } from './context/AuthContext';
import { LogOut } from 'lucide-react';

export default function App() {
  const { user, loading, signOut } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 text-sm">
        Loading session...
      </div>
    );
  }

  if (!user) {
    return <AuthForm />;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold">Attendance Tracker</h1>
          <p className="text-xs text-slate-500">{user.email}</p>
        </div>
        <button
          onClick={signOut}
          className="flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 transition"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </header>
      <main className="max-w-4xl mx-auto p-4 sm:p-6">
        <SubjectsManager />
      </main>
    </div>
  );
}