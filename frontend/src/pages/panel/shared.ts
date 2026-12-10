import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { apiGet } from '../../api'
import { listQueryString, type ListParams } from '../../queryClient'
import type { Page } from '../../types/api/pagination'

export const PAGE_SIZE = 20 // matches PanelPagination on the backend

/**
 * A paged, searchable panel list: the search box text, the page, and the query for that page of `path`.
 * `listParams` is the current page's params, for updating its cached rows.
 */
export function usePanelList<Row>(path: string, queryKey: (params: ListParams) => readonly unknown[]) {
  const [search, setSearch] = useState('')
  const searchQuery = useDebounced(search.trim())
  const [page, setPage] = useState(1)
  const listParams = { page, search: searchQuery }
  const listQuery = useQuery({
    queryKey: queryKey(listParams),
    queryFn: () => apiGet<Page<Row>>(`${path}?${listQueryString(listParams)}`),
    // Keep the current page on screen while the next one loads
    placeholderData: keepPreviousData,
  })
  // A new search starts from the first page
  const changeSearch = (text: string) => {
    setSearch(text)
    setPage(1)
  }
  return { search, searchQuery, changeSearch, page, setPage, listParams, listQuery }
}

// The image slots and upload limits; they match the server
export const IMAGE_SLOTS = [0, 1, 2, 3] as const
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']

export function slotLabel(order: number) {
  return order === 0 ? 'Main image' : `Gallery ${order}`
}

/** Checks a picked file the way the server will, so most mistakes show before anything is uploaded. */
export function imageProblem(file: File) {
  if (!IMAGE_TYPES.includes(file.type)) return 'Use a JPEG, PNG or WebP image.'
  if (file.size > MAX_IMAGE_BYTES) return 'The image must be 5 MB or smaller.'
  return null
}

// The API sends ISO datetimes in UTC; everything below shows them in the viewer's time zone
const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
const dateTimeFormat = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

export const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone

export function formatDate(iso: string) {
  return dateFormat.format(new Date(iso))
}

export function formatDateTime(iso: string) {
  return dateTimeFormat.format(new Date(iso))
}

export function formatRange(start: string, end: string | null) {
  if (!end) return formatDateTime(start)
  const sameDay = new Date(start).toDateString() === new Date(end).toDateString()
  // Same day: show the date once, then only the end time
  return `${formatDateTime(start)} – ${sameDay ? timeFormat.format(new Date(end)) : formatDateTime(end)}`
}

const dayTimeFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

// Like formatTimes, but a later end day leaves out the year, to fit a narrow cell (the start date shows it)
export function formatTimesShort(start: string, end: string | null) {
  const from = timeFormat.format(new Date(start))
  if (!end) return from
  const sameDay = new Date(start).toDateString() === new Date(end).toDateString()
  return `${from} – ${(sameDay ? timeFormat : dayTimeFormat).format(new Date(end))}`
}

// For when the date is already shown: times only, plus the end date when it ends on a later day
export function formatTimes(start: string, end: string | null) {
  const from = timeFormat.format(new Date(start))
  if (!end) return from
  const sameDay = new Date(start).toDateString() === new Date(end).toDateString()
  return `${from} – ${sameDay ? timeFormat.format(new Date(end)) : formatDateTime(end)}`
}

export function formatDuration(minutes: number) {
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  const mins = minutes % 60
  const parts = [days && plural(days, 'day'), hours && `${hours} h`, mins && `${mins} min`]
  return parts.filter(Boolean).join(' ') || '0 min'
}

// <input type="datetime-local"> holds local wall time with no zone ("2026-10-10T18:00")
export function toLocalInput(iso: string) {
  const date = new Date(iso)
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

// ...and the API wants an absolute time, so send it as UTC ISO
export function fromLocalInput(value: string) {
  return value ? new Date(value).toISOString() : null
}

export function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

export function useDebounced<T>(value: T, delay = 250) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timeoutId = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timeoutId)
  }, [value, delay])
  return debounced
}
