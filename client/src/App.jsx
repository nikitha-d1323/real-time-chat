import { Link, Route, Routes } from 'react-router-dom';
import { ChatProvider } from './chat/ChatContext';
import ProtectedRoute from './components/ProtectedRoute';
import ChatLayout from './pages/ChatLayout';
import ChatWindow from './pages/ChatWindow';
import Login from './pages/Login';
import Register from './pages/Register';

function Welcome() {
  return (
    <div className="hidden flex-1 flex-col items-center justify-center text-center text-slate-500 md:flex">
      <p className="text-5xl">💬</p>
      <p className="mt-3 text-lg font-medium text-slate-700">Pick a room to start chatting</p>
      <p className="text-sm">Or browse rooms and join one.</p>
    </div>
  );
}

function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 text-center">
      <p className="text-5xl font-bold">404</p>
      <p className="mt-2 text-slate-500">This page doesn't exist.</p>
      <Link to="/" className="mt-4 text-indigo-600 hover:underline">Back to the chat</Link>
    </div>
  );
}

// The chat connection only exists while someone is logged in
function ChatShell() {
  return (
    <ProtectedRoute>
      <ChatProvider>
        <ChatLayout />
      </ChatProvider>
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      <Route element={<ChatShell />}>
        <Route path="/" element={<Welcome />} />
        <Route path="/rooms/:roomId" element={<ChatWindow />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
