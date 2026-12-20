import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ProtectedRoute } from './auth/ProtectedRoute'
import { AdminRevenuePage } from './pages/AdminRevenuePage'
import { AdminVerificationPage } from './pages/AdminVerificationPage'
import { BillingPage } from './pages/BillingPage'
import { CrmPage } from './pages/CrmPage'
import { DashboardPage } from './pages/DashboardPage'
import { FavoritesPage } from './pages/FavoritesPage'
import { FoundersPage } from './pages/FoundersPage'
import { HomePage } from './pages/HomePage'
import { LegalPage } from './pages/LegalPage'
import { LoginPage } from './pages/LoginPage'
import { NeighborhoodPropertiesPage } from './pages/NeighborhoodPropertiesPage'
import { OpportunitiesPage } from './pages/OpportunitiesPage'
import { OwnerPropertiesPage } from './pages/OwnerPropertiesPage'
import { OwnerProposalsPage } from './pages/OwnerProposalsPage'
import { PricingPage } from './pages/PricingPage'
import { ProfessionalPublicPage } from './pages/ProfessionalPublicPage'
import { ProfessionalsPage } from './pages/ProfessionalsPage'
import { ProfessionalProfilePage } from './pages/ProfessionalProfilePage'
import { PropertiesPage } from './pages/PropertiesPage'
import { PropertyDetailPage } from './pages/PropertyDetailPage'
import { PublishPropertyPage } from './pages/PublishPropertyPage'
import { RegisterPage } from './pages/RegisterPage'
import { SuperAdminPage } from './pages/SuperAdminPage'

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/propiedades" element={<PropertiesPage />} />
        <Route path="/propiedades/caba/:barrio" element={<NeighborhoodPropertiesPage />} />
        <Route path="/propiedad/:id" element={<PropertyDetailPage />} />
        <Route path="/profesionales" element={<ProfessionalsPage />} />
        <Route path="/profesional/:id" element={<ProfessionalPublicPage />} />
        <Route path="/fundadores" element={<FoundersPage />} />
        <Route path="/planes" element={<PricingPage />} />
        <Route path="/legal/terminos" element={<LegalPage section="terminos" />} />
        <Route path="/legal/privacidad" element={<LegalPage section="privacidad" />} />
        <Route path="/legal/baja" element={<LegalPage section="baja" />} />
        <Route path="/ingresar" element={<LoginPage />} />
        <Route path="/registro" element={<RegisterPage />} />
        <Route path="/panel" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
        <Route path="/favoritos" element={<ProtectedRoute><FavoritesPage /></ProtectedRoute>} />
        <Route path="/mi-plan" element={<ProtectedRoute><BillingPage /></ProtectedRoute>} />
        <Route path="/mis-propiedades" element={<ProtectedRoute><OwnerPropertiesPage /></ProtectedRoute>} />
        <Route path="/publicar" element={<ProtectedRoute><PublishPropertyPage /></ProtectedRoute>} />
        <Route path="/oportunidades" element={<ProtectedRoute><OpportunitiesPage /></ProtectedRoute>} />
        <Route path="/propuestas" element={<ProtectedRoute><OwnerProposalsPage /></ProtectedRoute>} />
        <Route path="/crm" element={<ProtectedRoute><CrmPage /></ProtectedRoute>} />
        <Route path="/perfil-profesional" element={<ProtectedRoute><ProfessionalProfilePage /></ProtectedRoute>} />
        <Route path="/admin" element={<ProtectedRoute><SuperAdminPage /></ProtectedRoute>} />
        <Route path="/admin/verificaciones" element={<ProtectedRoute><AdminVerificationPage /></ProtectedRoute>} />
        <Route path="/admin/ingresos" element={<ProtectedRoute><AdminRevenuePage /></ProtectedRoute>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
