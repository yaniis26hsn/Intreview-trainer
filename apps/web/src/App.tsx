import { Routes, Route } from "react-router"
import { NotFoundPage } from "./pages/NotFoundPage.tsx"

export function App() {
  return (
    <Routes>
      <Route path="/" element={<NotFoundPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
