import { useEffect, useState } from "react";
import { ACCESS_TOKEN_KEY } from "./services/api";
import type { User } from "./types";
import Authentication from "./pages/auth/Authentication";
import Dashboard from "./layouts/Dashboard";
import "./App.css";

export default function App() {
  const [user, setUser] = useState<User | null>(() => { try { const saved = localStorage.getItem("datn.user"); return saved ? JSON.parse(saved) as User : null; } catch { return null; } });
  useEffect(() => { const clear = () => setUser(null); window.addEventListener("datn:session-expired", clear); return () => window.removeEventListener("datn:session-expired", clear); }, []);
  function logout() { localStorage.removeItem(ACCESS_TOKEN_KEY); localStorage.removeItem("datn.user"); setUser(null); }
  return user ? <Dashboard user={user} logout={logout} /> : <Authentication onDone={setUser} />;
}
