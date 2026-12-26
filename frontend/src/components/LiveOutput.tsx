import { useEffect, useRef } from 'react'
import { agentLabel } from '../lib/agents'
import { Card } from './ui'

/** The tail of what the working agent's model is writing right now. */
export default function LiveOutput({ node, text }: { node: string | null; text: string }) {
  const ref = useRef<HTMLPreElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight
  }, [text])

  return (
    <Card
      title="Live output"
      action={<span className="font-mono text-xs text-accent">{agentLabel(node)}</span>}
    >
      <pre
        ref={ref}
        className="max-h-56 overflow-y-auto whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-soft"
      >
        {text}
        <span className="ml-0.5 inline-block h-3 w-1.5 animate-pulse bg-accent/70 align-middle" aria-hidden />
      </pre>
    </Card>
  )
}
