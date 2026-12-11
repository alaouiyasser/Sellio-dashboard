import { redirect } from 'next/navigation'

// The old presentation page is replaced by the quiz /demarrer (before the account) and the delivery step.
export default function WelcomePage() {
  redirect('/dashboard')
}
