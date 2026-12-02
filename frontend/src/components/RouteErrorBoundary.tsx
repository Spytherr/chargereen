import { Component, type ReactNode } from 'react'
import { AlertBanner, Button } from './ui'

interface RouteErrorBoundaryProps {
  children: ReactNode
  resetKey: string
}

interface RouteErrorBoundaryState {
  error: Error | null
}

function isChunkLoadError(error: Error | null): boolean {
  if (!error) return false
  const text = `${error.name} ${error.message}`.toLowerCase()
  return (
    text.includes('chunkloaderror') ||
    text.includes('loading chunk') ||
    text.includes('dynamically imported module') ||
    text.includes('importing a module script failed')
  )
}

export class RouteErrorBoundary extends Component<
  RouteErrorBoundaryProps,
  RouteErrorBoundaryState
> {
  state: RouteErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): RouteErrorBoundaryState {
    return { error }
  }

  componentDidUpdate(prevProps: RouteErrorBoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error !== null) {
      this.setState({ error: null })
    }
  }

  private handleReset = () => {
    this.setState({ error: null })
  }

  private handleReload = () => {
    window.location.reload()
  }

  render() {
    if (!this.state.error) {
      return this.props.children
    }

    const chunkFailure = isChunkLoadError(this.state.error)

    return (
      <div className="mx-auto w-full max-w-2xl py-8">
        <AlertBanner
          variant="danger"
          title={chunkFailure ? 'This view could not be loaded' : 'Something went wrong'}
          message={
            chunkFailure
              ? 'Your connection may have dropped or a newer version of Chargereen was deployed. Reload the page to fetch the latest view.'
              : 'An unexpected error interrupted this page. You can try again or reload the page.'
          }
          onRetry={this.handleReset}
        >
          <div className="pt-2">
            <Button variant="primary" size="sm" onClick={this.handleReload}>
              Reload page
            </Button>
          </div>
        </AlertBanner>
      </div>
    )
  }
}
