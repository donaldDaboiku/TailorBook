import { useEffect, useRef, useState, type PointerEvent } from 'react'

type Point = [number, number]
export type Handwriting = { strokes: Point[][]; height: number }

const WIDTH = 800
const MAX_HEIGHT = 2000
const ERASER = 24

export const blankHandwriting: Handwriting = { strokes: [], height: 1000 }

function paint(canvas: HTMLCanvasElement, strokes: Point[][]): void {
  const context = canvas.getContext('2d')
  if (!context) {
    return
  }

  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.strokeStyle = '#111'
  context.lineWidth = 4
  context.lineCap = 'round'
  context.lineJoin = 'round'

  for (const stroke of strokes) {
    context.beginPath()
    context.moveTo(...stroke[0])
    for (const point of stroke) {
      context.lineTo(...point)
    }
    context.stroke()
  }
}

export async function handwritingFile(page: Handwriting): Promise<File> {
  const lowest = Math.max(...page.strokes.flat().map(([, y]) => y))
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = Math.min(page.height, Math.ceil(lowest) + 40)
  paint(canvas, page.strokes)

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/png')
  })

  if (!blob) {
    throw new Error('Could not prepare the writing. Try again.')
  }

  return new File([blob], 'writing.png', { type: 'image/png' })
}

export default function HandwritingPad({
  value,
  onChange,
}: {
  value: Handwriting
  onChange: (next: Handwriting) => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pointer = useRef<number | null>(null)
  const penSeen = useRef(false)
  const working = useRef<Point[][]>(value.strokes)
  const [erasing, setErasing] = useState(false)
  const [past, setPast] = useState<Point[][][]>([])
  const [future, setFuture] = useState<Point[][][]>([])

  useEffect(() => {
    working.current = value.strokes
    if (canvasRef.current) {
      paint(canvasRef.current, value.strokes)
    }
  }, [value])

  function commit(strokes: Point[][]) {
    setPast((rows) => [...rows, value.strokes])
    setFuture([])
    onChange({ ...value, strokes })
  }

  function pointAt(event: PointerEvent<HTMLCanvasElement>): Point {
    const box = event.currentTarget.getBoundingClientRect()
    return [
      Math.round(((event.clientX - box.left) / box.width) * WIDTH),
      Math.round(((event.clientY - box.top) / box.height) * value.height),
    ]
  }

  function apply(event: PointerEvent<HTMLCanvasElement>, starting: boolean) {
    const point = pointAt(event)

    if (erasing) {
      working.current = working.current.filter(
        (stroke) =>
          !stroke.some(
            ([x, y]) => Math.hypot(x - point[0], y - point[1]) < ERASER,
          ),
      )
    } else if (starting) {
      working.current = [...working.current, [point]]
    } else {
      const last = working.current[working.current.length - 1]
      working.current = [...working.current.slice(0, -1), [...last, point]]
    }

    paint(event.currentTarget, working.current)
  }

  function onDown(event: PointerEvent<HTMLCanvasElement>) {
    if (event.pointerType === 'pen') {
      penSeen.current = true
    }
    // One pointer at a time, and once a pen is used a resting palm is ignored.
    if (
      pointer.current !== null ||
      (penSeen.current && event.pointerType === 'touch')
    ) {
      return
    }

    pointer.current = event.pointerId
    event.currentTarget.setPointerCapture(event.pointerId)
    apply(event, true)
  }

  function onMove(event: PointerEvent<HTMLCanvasElement>) {
    if (pointer.current === event.pointerId) {
      apply(event, false)
    }
  }

  function onUp(event: PointerEvent<HTMLCanvasElement>) {
    if (pointer.current !== event.pointerId) {
      return
    }

    pointer.current = null
    if (working.current !== value.strokes) {
      commit(working.current)
    }
  }

  function undo() {
    const previous = past[past.length - 1]
    setPast(past.slice(0, -1))
    setFuture([value.strokes, ...future])
    onChange({ ...value, strokes: previous })
  }

  function redo() {
    setPast([...past, value.strokes])
    setFuture(future.slice(1))
    onChange({ ...value, strokes: future[0] })
  }

  return (
    <div className="writing-pad">
      <div className="admin-nav" role="group" aria-label="Writing tools">
        <button
          type="button"
          aria-pressed={!erasing}
          onClick={() => setErasing(false)}
        >
          Pen
        </button>
        <button
          type="button"
          aria-pressed={erasing}
          onClick={() => setErasing(true)}
        >
          Eraser
        </button>
        <button type="button" disabled={past.length === 0} onClick={undo}>
          Undo
        </button>
        <button type="button" disabled={future.length === 0} onClick={redo}>
          Redo
        </button>
        <button
          type="button"
          disabled={value.strokes.length === 0}
          onClick={() => {
            if (window.confirm('Clear all the writing?')) {
              commit([])
            }
          }}
        >
          Clear
        </button>
      </div>
      <canvas
        ref={canvasRef}
        width={WIDTH}
        height={value.height}
        aria-label="Writing area. Use Type if you cannot write on the screen."
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      />
      {value.height < MAX_HEIGHT && (
        <button
          type="button"
          className="secondary"
          onClick={() => onChange({ ...value, height: value.height + 500 })}
        >
          Add more space
        </button>
      )}
    </div>
  )
}
