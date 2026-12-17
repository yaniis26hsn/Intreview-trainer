import { Routes, Route } from "react-router"
import { NotFoundPage } from "./pages/NotFoundPage.tsx"
import { SetupWizard } from "./pages/SetupWizard.tsx"
import { InterviewRoom } from "./pages/InterviewRoom.tsx"
import { ReportPage } from "./pages/ReportPage.tsx"
import { ProvidersPage } from "./pages/ProvidersPage.tsx"
import { HistoryPage } from "./pages/HistoryPage.tsx"
import { DashboardPage } from "./pages/DashboardPage.tsx"
import { SettingsPage } from "./pages/SettingsPage.tsx"
import { DemoGatePage } from "./pages/DemoGatePage.tsx"
import { CvPage } from "./pages/CvPage.tsx"

export function App() {
  return (
    <Routes>
      <Route path="/" element={<NotFoundPage />} />
      <Route path="/interview/new" element={<SetupWizard />} />
      <Route path="/interview/:id" element={<InterviewRoom />} />
      <Route path="/interview/:id/report" element={<ReportPage />} />
      <Route path="/history" element={<HistoryPage />} />
      <Route path="/dashboard" element={<DashboardPage />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="/demo-gate" element={<DemoGatePage />} />
      <Route path="/cv" element={<CvPage />} />
      <Route path="/providers" element={<ProvidersPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
