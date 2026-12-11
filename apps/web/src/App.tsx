import { Routes, Route } from "react-router"
import { NotFoundPage } from "./pages/NotFoundPage.tsx"
import { SetupWizard } from "./pages/SetupWizard.tsx"
import { InterviewRoom } from "./pages/InterviewRoom.tsx"

export function App() {
  return (
    <Routes>
      <Route path="/" element={<NotFoundPage />} />
      <Route path="/interview/new" element={<SetupWizard />} />
      <Route path="/interview/:id" element={<InterviewRoom />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
