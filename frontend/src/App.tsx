import React from 'react'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { AuthPage } from './pages/AuthPage'
import { StudentDashboard } from './pages/StudentDashboard'
import { ParentDashboard } from './pages/ParentDashboard'
import { MerchantDashboard } from './pages/MerchantDashboard'
import { AdminDashboard } from './pages/AdminDashboard'
import { HomePage } from './pages/HomePage'

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/auth" element={<AuthPage />} />
        <Route path="/student" element={<StudentDashboard />} />
        <Route path="/parent" element={<ParentDashboard />} />
        <Route path="/merchant" element={<MerchantDashboard />} />
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="/" element={<HomePage />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App