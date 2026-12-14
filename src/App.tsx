import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { StoreProvider, useStore } from './store'
import { firebaseConfigured } from './firebase'
import { Login, Register } from './pages/Auth'
import { Events } from './pages/Events'
import { EventDetail, PlaceDetail } from './pages/Details'
import { Explore } from './pages/Explore'
import { EditEvent, Host } from './pages/Host'
import { EditProfile } from './pages/EditProfile'
import { Profile } from './pages/Profile'
import { Chat, Inbox } from './pages/Messages'

function Splash() {
  return <div className="h-dvh grid place-items-center"><img src="/img/brand/logo.png" alt="Tara" className="w-24 animate-pulse" /></div>
}

function RequireAuth() {
  const { me, ready } = useStore()
  const loc = useLocation()
  if (!ready) return <Splash />
  return me ? <Outlet /> : <Navigate to="/login" replace state={{ from: loc.pathname }} />
}

function GuestOnly() {
  const { me, ready } = useStore()
  if (!ready) return <Splash />
  return me ? <Navigate to="/" replace /> : <Outlet />
}

export default function App() {
  if (!firebaseConfigured) return (
    <div className="h-dvh flex flex-col items-center justify-center gap-2 p-6 text-center text-[14px]">
      <p className="font-bold">Firebase isn’t configured.</p>
      <p className="max-w-[420px] text-muted">Fill in all six values in <code>.env.local</code>, then restart <code>npm run dev</code>. Step-by-step instructions are in <code>FIREBASE_SETUP.md</code> (step 6).</p>
    </div>
  )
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
            <Route path="/profile/edit" element={<EditProfile />} />
            <Route path="/events/:id/edit" element={<EditEvent />} />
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
