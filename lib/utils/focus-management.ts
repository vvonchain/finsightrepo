export function trapFocus(container: HTMLElement): () => void {
  const focusableElements = container.querySelectorAll<HTMLElement>(
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]):not([disabled])'
  )
  
  const firstElement = focusableElements[0]
  const lastElement = focusableElements[focusableElements.length - 1]
  
  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Tab') {
      if (e.shiftKey && document.activeElement === firstElement) {
        e.preventDefault()
        lastElement?.focus()
      } else if (!e.shiftKey && document.activeElement === lastElement) {
        e.preventDefault()
        firstElement?.focus()
      }
    }
  }
  
  container.addEventListener('keydown', handleKeyDown)
  
  return () => container.removeEventListener('keydown', handleKeyDown)
}

export function focusFirst(container: HTMLElement): void {
  const firstFocusable = container.querySelector<HTMLElement>(
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]):not([disabled])'
  )
  firstFocusable?.focus()
}

export function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const elements = container.querySelectorAll<HTMLElement>(
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]):not([disabled])'
  )
  return Array.from(elements)
}

export function moveFocus(elements: HTMLElement[], currentIndex: number, direction: 'next' | 'previous'): void {
  if (elements.length === 0) return
  
  let nextIndex: number
  if (direction === 'next') {
    nextIndex = (currentIndex + 1) % elements.length
  } else {
    nextIndex = (currentIndex - 1 + elements.length) % elements.length
  }
  
  elements[nextIndex]?.focus()
}
