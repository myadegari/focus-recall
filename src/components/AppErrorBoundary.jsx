import { useApp } from '../store'
import { Button } from '../ui'
import ErrorBoundary from './ErrorBoundary'

// Top-level catch: used around the whole app so a render error shows a calm
// message instead of a blank window. The saved data is untouched.
export default function AppErrorBoundary({ children }) {
  const { tr } = useApp()
  return (
    <ErrorBoundary
      fallback={(error, reset) => (
        <div className="flex min-h-screen items-center justify-center bg-background p-6">
          <div role="alert" className="w-full max-w-md rounded-[16px] border border-border bg-card p-6 shadow-field">
            <h1 className="text-[1.0625rem] font-semibold">{tr('appErrorTitle')}</h1>
            <p className="mt-2 text-[0.8125rem] leading-relaxed text-muted-foreground">{tr('appErrorBody')}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" onClick={reset}>{tr('tryAgain')}</Button>
              <Button size="sm" variant="outline" onClick={() => window.location.reload()}>{tr('reload')}</Button>
            </div>
          </div>
        </div>
      )}
    >
      {children}
    </ErrorBoundary>
  )
}
