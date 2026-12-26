import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { EmptyState } from '../components/ui'
import { useDocumentTitle } from '../hooks/misc'

export default function NotFound() {
  useDocumentTitle('Not found')
  return (
    <div className="glass mx-auto max-w-md animate-fade-up">
      <EmptyState
        icon={Compass}
        title="This page doesn’t exist"
        action={
          <Link to="/" className="font-mono text-sm text-accent hover:text-accent-hi">
            ← back to a new build
          </Link>
        }
      >
        Check the address, or start from the build form.
      </EmptyState>
    </div>
  )
}
