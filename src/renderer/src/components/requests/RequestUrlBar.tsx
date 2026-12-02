// Method, URL, Send and Save, with the tab menu for cURL and .http export.
import type React from 'react'
import { Clipboard, ClipboardPaste, FileDown, Loader2, MoreHorizontal, Save } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { HTTP_METHODS, type HttpMethod } from '../../../../shared/requests-types'
import { RequestVariableInput } from './RequestVariableInput'

const URL_PLACEHOLDER = 'https://example.com/api'

type Props = {
  method: HttpMethod
  urlText: string
  sending: boolean
  dirty: boolean
  canSave: boolean
  onMethodChange: (method: HttpMethod) => void
  onUrlChange: (urlText: string) => void
  onSend: () => void
  onCancel: () => void
  onSave: () => void
  onCopyCurl: () => void
  onPasteCurl: () => void
  onExportHttp: () => void
  environmentPicker: React.ReactNode
}

export function RequestUrlBar(props: Props): React.JSX.Element {
  const { method, urlText, sending, dirty, canSave } = props
  return (
    // Why: narrow tabs move the environment and actions to a toolbar above a full-width URL row.
    <div className="@container/url-bar">
      <div className="flex flex-col gap-2 @min-[44rem]/url-bar:flex-row @min-[44rem]/url-bar:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Select
            value={method}
            onValueChange={(value) => props.onMethodChange(value as HttpMethod)}
          >
            <SelectTrigger
              size="sm"
              className="w-28 font-mono text-xs"
              aria-label={translate('auto.components.requests.RequestUrlBar.method', 'Method')}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {HTTP_METHODS.map((option) => (
                <SelectItem key={option} value={option} className="font-mono text-xs">
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <RequestVariableInput
            value={urlText}
            onChange={props.onUrlChange}
            onEnter={props.onSend}
            placeholder={URL_PLACEHOLDER}
            ariaLabel={translate('auto.components.requests.RequestUrlBar.url', 'URL')}
            className="h-8 flex-1 rounded-full bg-foreground/[0.05] focus-within:ring-2 focus-within:ring-ring"
            textClassName="px-3.5 font-mono text-xs"
          />
          {sending ? (
            <Button size="sm" variant="secondary" onClick={props.onCancel}>
              <Loader2 className="animate-spin" />
              {translate('auto.components.requests.RequestUrlBar.cancel', 'Cancel')}
            </Button>
          ) : (
            <Button size="sm" onClick={props.onSend} disabled={!urlText.trim()}>
              {translate('auto.components.requests.RequestUrlBar.send', 'Send')}
            </Button>
          )}
        </div>
        <div className="order-first flex shrink-0 items-center gap-1 @min-[44rem]/url-bar:order-none">
          {props.environmentPicker}
          <div className="ml-auto flex items-center gap-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  onClick={props.onSave}
                  disabled={!canSave || !dirty}
                  aria-label={translate(
                    'auto.components.requests.RequestUrlBar.save',
                    'Save request'
                  )}
                >
                  <Save />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {translate('auto.components.requests.RequestUrlBar.save', 'Save request')}
              </TooltipContent>
            </Tooltip>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={translate(
                    'auto.components.requests.RequestUrlBar.more',
                    'More actions'
                  )}
                >
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={props.onCopyCurl} disabled={!urlText.trim()}>
                  <Clipboard />
                  {translate('auto.components.requests.RequestUrlBar.copyCurl', 'Copy as cURL')}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={props.onPasteCurl}>
                  <ClipboardPaste />
                  {translate('auto.components.requests.RequestUrlBar.pasteCurl', 'Paste cURL')}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={props.onExportHttp} disabled={!urlText.trim()}>
                  <FileDown />
                  {translate(
                    'auto.components.requests.RequestUrlBar.exportHttp',
                    'Export as .http file'
                  )}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>
    </div>
  )
}
