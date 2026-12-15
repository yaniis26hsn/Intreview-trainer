import React from "react"
import { useNavigate } from "react-router"
import { DemoGate } from "../components/ui/demo-gate.tsx"

export function DemoGatePage() {
  const navigate = useNavigate()

  return (
    <DemoGate
      demoQuestionsUsed={3}
      demoInterviewsUsed={1}
      onConnect={() => navigate("/providers")}
    />
  )
}

export default DemoGatePage
