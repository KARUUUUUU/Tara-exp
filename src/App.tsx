import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { StoreProvider, useStore } from './store'
import { Login, Register } from './pages/Auth'
import { Events } from './pages/Events'
import { EventDetail, PlaceDetail } from './pages/Details'
import { Explore } from './pages/Explore'
import { Host } from './pages/Host'
import { Profile } from './pages/Profile'
import { Chat, Inbox } from './pages/Messages'

function RequireAuth() {
  const { me } = useStore()
  const loc = useLocation()
  return me ? <Outlet /> : <Navigate to="/login" replace state={{ from: loc.pathname }} />
}

function GuestOnly() {
  const { me } = useStore()
  return me ? <Navigate to="/" replace /> : <Outlet />
}

export default function App() {
  return (
    <StoreProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<GuestOnly />}>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
          </Route>
          <Route element={<RequireAuth />}>
            <Route path="/" element={<Events />} />
            <Route path="/events/:id" element={<EventDetail />} />
            <Route path="/explore" element={<Explore />} />
            <Route path="/places/:id" element={<PlaceDetail />} />
            <Route path="/host" element={<Host />} />
            <Route path="/profile" element={<Profile self />} />
            <Route path="/users/:id" element={<Profile />} />
            <Route path="/messages" element={<Inbox />} />
            <Route path="/messages/:id" element={<Chat />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </StoreProvider>
  )
}
