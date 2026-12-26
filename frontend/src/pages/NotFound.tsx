import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { EmptyState } from '../components/ui'
import { buttonClass } from '../lib/button'
import { useDocumentTitle } from '../hooks/misc'

export default function NotFound() {
  useDocumentTitle('Not found')
  return (
    <div className="mx-auto max-w-lg px-5 pt-[16vh]">
      <div className="card animate-fade-in">
        <EmptyState
          icon={Compass}
          title="This page doesn’t exist"
          action={
            <Link to="/" className={buttonClass('secondary')}>
              Start a new build
            </Link>
          }
        >
          Check the address, or head back to the build form.
        </EmptyState>
      </div>
    </div>
  )
}
