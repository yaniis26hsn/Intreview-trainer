import { Routes, Route } from "react-router"
import { NotFoundPage } from "./pages/NotFoundPage.tsx"
import { SetupWizard } from "./pages/SetupWizard.tsx"
import { InterviewRoom } from "./pages/InterviewRoom.tsx"
import { ReportPage } from "./pages/ReportPage.tsx"

export function App() {
  return (
    <Routes>
      <Route path="/" element={<NotFoundPage />} />
      <Route path="/interview/new" element={<SetupWizard />} />
      <Route path="/interview/:id" element={<InterviewRoom />} />
      <Route path="/interview/:id/report" element={<ReportPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
