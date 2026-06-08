import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'

import { AuthProvider, useAuth } from './context/AuthContext'
import PrivateRoute from './components/PrivateRoute'
import AdminRoute   from './components/AdminRoute'

import LoginPage          from './pages/LoginPage'
import RegisterPage       from './pages/RegisterPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import DashboardPage      from './pages/DashboardPage'
import GruposPage         from './pages/GruposPage'
import GrupoDetallePage   from './pages/GrupoDetallePage'
import PronosticosPage    from './pages/PronosticosPage'
import AdminPage          from './pages/AdminPage'

function AppRoutes() {
  const { rehydrate } = useAuth()
  useEffect(() => { rehydrate() }, [rehydrate])

  return (
    <Routes>
      <Route path="/login"           element={<LoginPage />}          />
      <Route path="/register"        element={<RegisterPage />}       />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />

      <Route element={<PrivateRoute />}>
        <Route path="/dashboard"      element={<DashboardPage />}      />
        <Route path="/grupos"         element={<GruposPage />}         />
        <Route path="/grupo/:grupoId" element={<GrupoDetallePage />}   />
        <Route path="/pronosticos"    element={<PronosticosPage />}    />
      </Route>

      {/* Ruta exclusiva para admin */}
      <Route element={<AdminRoute />}>
        <Route path="/admin" element={<AdminPage />} />
      </Route>

      <Route path="/"  element={<Navigate to="/dashboard" replace />} />
      <Route path="*"  element={<Navigate to="/dashboard" replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}
