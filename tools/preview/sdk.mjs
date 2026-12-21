// Browser-only host stand-in for documentation. Never bundled into the plugin.
import { Children, cloneElement, createContext, createElement as h, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react'

export function atom(value) {
  const listeners = new Set()
  const listen = fn => { listeners.add(fn); return () => listeners.delete(fn) }
  return {
    get: () => value,
    set(next) { if (!Object.is(value, next)) { value = next; for (const fn of listeners) fn(next) } },
    listen,
    subscribe(fn) { fn(value); return listen(fn) }
  }
}
export const useValue = a => useSyncExternalStore(a.listen, a.get)
export const gatewayActivationEpoch = () => 1
export const useGatewayActivationEpoch = gatewayActivationEpoch
export const host = {
  state: { focusedSessionOwner: atom({ connectionId: 'demo-machine', profile: 'default' }) },
  navigate: path => { location.hash = path }
}
export const ROUTES_AREA = 'routes'
export const SIDEBAR_NAV_AREA = 'sidebar'
export const PALETTE_AREA = 'palette'
export const queryClient = { invalidateQueries: async () => {} }
export function useQuery(opts) {
  const key = JSON.stringify(opts.queryKey)
  const optsRef = useRef(opts)
  optsRef.current = opts
  const [result, set] = useState(null)
  useEffect(() => {
    let live = true
    if (opts.enabled !== false) Promise.resolve().then(() => optsRef.current.queryFn()).then(
      data => live && set({ key, data, error: null }), error => live && set({ key, error })
    )
    return () => { live = false }
  }, [key, opts.enabled])
  return result?.key === key ? { ...result, isLoading: false, isFetching: false } : { isLoading: true, isFetching: true }
}

export const Button = ({ children, size = '', variant = '', className = '', ...props }) =>
  h('button', { type: 'button', ...props, className: `mock-btn ${size.startsWith('icon-') ? 'mock-icon' : ''} mock-${variant} ${className}` }, children)
export const Codicon = ({ name, style, className = '', spinning: _spinning, size, ...props }) =>
  h('i', { 'aria-hidden': true, ...props, className: `codicon codicon-${name} ${className}`, style: { ...style, ...(size ? { fontSize: size } : {}) } })
export const Tip = ({ label, children }) => children?.props
  ? cloneElement(children, { title: children.props.title ?? (typeof label === 'string' ? label : undefined) })
  : children
export const SearchField = ({ onChange, ...props }) => h('input', { ...props, type: 'search', onChange: e => onChange(e.target.value) })
export const CopyButton = ({ label }) => h(Button, { 'aria-label': label }, h(Codicon, { name: 'copy' }))
export const SegmentedControl = ({ options, value, onChange, className = '' }) => h('div', { className: `mock-seg ${className}` },
  ...options.map(({ id, label }) => h(Button, { key: id, onClick: () => onChange(id), 'aria-pressed': id === value }, label)))
export const Switch = ({ checked, onCheckedChange, disabled, 'aria-label': label }) => h('button', {
  type: 'button', className: 'mock-switch', role: 'switch', 'aria-label': label, 'aria-checked': checked,
  disabled, onClick: () => onCheckedChange(!checked)
})
export const SelectTrigger = () => null
export const SelectValue = () => null
export const SelectContent = () => null
export const SelectItem = () => null
export function Select({ value, onValueChange, children }) {
  const items = Children.toArray(children)
  const trigger = items.find(el => el.type === SelectTrigger)
  const options = Children.toArray(items.find(el => el.type === SelectContent)?.props.children)
  return h('select', { value, 'aria-label': trigger?.props['aria-label'], onChange: e => onValueChange(e.target.value) },
    ...options.map(o => h('option', { key: o.props.value, value: o.props.value }, o.props.children)))
}
const PopoverState = createContext(null)
export function Popover({ children }) {
  const [open, setOpen] = useState(false)
  return h(PopoverState.Provider, { value: { open, setOpen } }, h('div', { className: 'mock-pop' }, children))
}
export function PopoverTrigger({ children, title }) {
  const { open, setOpen } = useContext(PopoverState)
  return cloneElement(children, { title, 'aria-expanded': open, onClick: () => setOpen(!open) })
}
export function PopoverContent({ children, className }) {
  const { open } = useContext(PopoverState)
  return open ? h('div', { className: `mock-pop-content ${className ?? ''}`, role: 'region', 'aria-label': 'Card view settings' }, children) : null
}
export const EmptyState = ({ title, description }) => h('section', { className: 'mock-empty' }, h('h2', null, title), h('p', null, description))
export const ErrorState = EmptyState
export const Loader = () => h('p', { className: 'mock-empty' }, 'Loading graph…')
