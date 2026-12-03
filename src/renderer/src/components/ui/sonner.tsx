import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon
} from 'lucide-react'
import { Toaster as Sonner, type ToasterProps } from 'sonner'
import { useAppStore } from '@/store'
import { ToastStatusIcon } from './toast-status-icon'

// Why: Sonner injects unlayered CSS (plus overrides in main.css), which beats Tailwind's
// layered utilities, so conflicting properties need !important.
// toast.custom toasts share these classNames but render data-styled="false", so the card
// classes are gated on data-styled to leave ActionToast and friends untouched.
const TOAST_CLASS_NAMES: NonNullable<ToasterProps['toastOptions']>['classNames'] = {
  toast:
    'data-[styled=true]:!flex-nowrap data-[styled=true]:!items-center data-[styled=true]:!gap-3 data-[styled=true]:!rounded-lg data-[styled=true]:!p-3 data-[styled=true]:!text-sm data-[styled=true]:!shadow-lg data-[styled=true]:focus-visible:ring-2 data-[styled=true]:focus-visible:ring-ring',
  icon: '!mt-0 !size-8 !justify-center',
  content: '!gap-0.5',
  description: '!text-xs !text-muted-foreground',
  actionButton:
    '!m-0 !h-8 !rounded-full !bg-primary !px-3.5 !text-[13px] !font-medium !text-primary-foreground transition-colors hover:!bg-primary/90 focus-visible:!ring-2 focus-visible:ring-ring',
  cancelButton:
    '!m-0 !-mr-2 !h-8 !rounded-full !bg-transparent !px-3.5 !text-[13px] !font-medium transition-colors hover:!bg-foreground/[0.07] hover:!text-foreground focus-visible:!ring-2 focus-visible:ring-ring',
  closeButton:
    '!static !order-last !-mt-1 !-mr-1 !size-6 !self-start !rounded-full !border-0 !bg-transparent !text-muted-foreground hover:!bg-foreground/[0.07] hover:!text-foreground focus-visible:!ring-2 focus-visible:ring-ring'
}

const Toaster = ({ toastOptions, style, ...props }: ToasterProps) => {
  const theme = useAppStore((s) => s.settings?.theme) || 'system'

  return (
    <Sonner
      theme={theme as ToasterProps['theme']}
      position="bottom-right"
      // Why: Orca has persistent bottom chrome, so bottom-right toasts need
      // breathing room above the status bar instead of sitting on its edge.
      // mobileOffset keeps that clearance below Sonner's 600px breakpoint
      // (narrow/resized windows and the web client), which otherwise reverts
      // to Sonner's default 16px and lets toasts crowd the status bar again.
      offset={{ bottom: 'calc(2.5rem + env(safe-area-inset-bottom, 0px))' }}
      mobileOffset={{ bottom: 'calc(2.5rem + env(safe-area-inset-bottom, 0px))' }}
      className="toaster group"
      icons={{
        success: (
          <ToastStatusIcon tone="success">
            <CircleCheckIcon className="size-4" />
          </ToastStatusIcon>
        ),
        info: (
          <ToastStatusIcon tone="info">
            <InfoIcon className="size-4" />
          </ToastStatusIcon>
        ),
        warning: (
          <ToastStatusIcon tone="attention">
            <TriangleAlertIcon className="size-4" />
          </ToastStatusIcon>
        ),
        error: (
          <ToastStatusIcon tone="danger">
            <OctagonXIcon className="size-4" />
          </ToastStatusIcon>
        ),
        loading: (
          <ToastStatusIcon tone="muted">
            <Loader2Icon className="size-4 animate-spin" />
          </ToastStatusIcon>
        )
      }}
      toastOptions={{
        ...toastOptions,
        classNames: { ...TOAST_CLASS_NAMES, ...toastOptions?.classNames }
      }}
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
          '--border-radius': 'var(--radius)',
          '--width': 'min(26rem, calc(100vw - 2rem))',
          // Why: zero Sonner's direction-aware nudges so icon, buttons and the in-card close
          // button sit on the flex gap instead.
          '--toast-icon-margin-start': '0px',
          '--toast-icon-margin-end': '0px',
          '--toast-svg-margin-start': '0px',
          '--toast-svg-margin-end': '0px',
          '--toast-button-margin-start': '0px',
          '--toast-button-margin-end': '0px',
          '--toast-close-button-transform': 'none',
          ...style
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
