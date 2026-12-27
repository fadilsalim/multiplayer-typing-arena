import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { ArenaProvider } from './context/ArenaContext.jsx';
import Header from './components/Header.jsx';
import ConnectionBanner from './components/ConnectionBanner.jsx';
import HomePage from './pages/HomePage.jsx';
import RoomPage from './pages/RoomPage.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <ArenaProvider>
        <div className="flex min-h-screen flex-col text-slate-100">
          <Header />
          <ConnectionBanner />
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/room/:code" element={<RoomPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </ArenaProvider>
    </BrowserRouter>
  );
}
