import { useCallback, useEffect, useRef, useState } from 'react'

export default function App() {
  const [stage, setStage] = useState('locked') // locked | gift | album
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [items, setItems] = useState([])
  const [to, setTo] = useState('')
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)

  const playerRef = useRef(null)
  const readyRef = useRef(false)
  const itemsRef = useRef([])
  const indexRef = useRef(0)
  const touchX = useRef(null)

  const goTo = useCallback((i) => {
    const list = itemsRef.current
    if (!list.length) return
    const next = (i + list.length) % list.length
    indexRef.current = next
    setIndex(next)
    const t = list[next]
    if (readyRef.current && playerRef.current) {
      playerRef.current.loadVideoById({
        videoId: t.youtubeId,
        startSeconds: t.start || 0,
      })
    }
  }, [])

  useEffect(() => {
    if (stage === 'locked' || playerRef.current) return

    const create = () => {
      playerRef.current = new window.YT.Player('yt-player', {
        height: '1',
        width: '1',
        playerVars: {
          playsinline: 1,
          controls: 0,
          disablekb: 1,
          rel: 0,
          origin: window.location.origin,
        },
        events: {
          onReady: () => {
            readyRef.current = true
          },
          onStateChange: (e) => {
            const S = window.YT.PlayerState
            if (e.data === S.PLAYING) setPlaying(true)
            else if (e.data === S.PAUSED) setPlaying(false)
            else if (e.data === S.ENDED) {
              setPlaying(false)
              goTo(indexRef.current + 1)
            }
          },
        },
      })
    }

    if (window.YT && window.YT.Player) {
      create()
    } else {
      window.onYouTubeIframeAPIReady = create
      if (!document.getElementById('yt-api')) {
        const s = document.createElement('script')
        s.id = 'yt-api'
        s.src = 'https://www.youtube.com/iframe_api'
        document.head.appendChild(s)
      }
    }
  }, [stage, goTo])

  async function unlock(e) {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const r = await fetch('/api/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      })

      const text = await r.text()
      let data = null
      try {
        data = text ? JSON.parse(text) : null
      } catch {
        data = null
      }

      if (!r.ok || !data) {
        if (r.status === 404 || !text) {
          throw new Error(
            `No se encontró /api/unlock (HTTP ${r.status}). Usa "vercel dev" y abre localhost:3000.`
          )
        }
        throw new Error(
          (data && data.error) || `Error del servidor (HTTP ${r.status})`
        )
      }

      itemsRef.current = data.items
      setItems(data.items)
      setTo(data.to)
      setStage('gift')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  function openGift() {
    setStage('album')
    goTo(0) // dentro del toque del usuario: desbloquea el audio
  }

  function toggle() {
    const p = playerRef.current
    if (!p || !readyRef.current) return
    const st = p.getPlayerState()
    if (st === 1) p.pauseVideo()
    else if (st === 2) p.playVideo()
    else goTo(indexRef.current)
  }

  function onTouchEnd(e) {
    if (touchX.current === null) return
    const dx = e.changedTouches[0].clientX - touchX.current
    touchX.current = null
    if (Math.abs(dx) > 50) goTo(indexRef.current + (dx < 0 ? 1 : -1))
  }

  const cur = items[index]

  return (
    <>
      <div className="yt-wrap">
        <div id="yt-player" />
      </div>

      {stage === 'locked' && (
        <div className="screen card">
          <div className="lock">🔒</div>
          <h1>Acceso privado</h1>
          <p className="muted">Ingresa el PIN para continuar</p>
          <form onSubmit={unlock} className="pin-form">
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={8}
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="••••"
              className="pin"
              autoFocus
            />
            <button className="primary" disabled={loading || !pin}>
              {loading ? 'Verificando…' : 'Entrar'}
            </button>
          </form>
          {error && <p className="error">{error}</p>}
        </div>
      )}

      {stage === 'gift' && (
        <div className="screen">
          <div className="gift">🎁</div>
          <h1>{to}</h1>
          <p className="muted">Tengo algo preparado para ti</p>
          <button className="primary" onClick={openGift}>
            Abrir regalo
          </button>
          <p className="hint">Sube el volumen 🔊</p>
        </div>
      )}

      {stage === 'album' && cur && (
        <div className="screen">
          <p className="counter">
            {index + 1} / {items.length}
          </p>

          <div
            className="stage"
            key={cur.id}
            onClick={toggle}
            onTouchStart={(e) => {
              touchX.current = e.touches[0].clientX
            }}
            onTouchEnd={onTouchEnd}
          >
            <div className={`vinyl ${playing ? 'out' : ''}`}>
              <div className={`disc ${playing ? 'spin' : ''}`}>
                <div
                  className="label"
                  style={{ backgroundImage: `url(${cur.photo})` }}
                />
              </div>
            </div>
            <div
              className="cover"
              style={{ backgroundImage: `url(${cur.photo})` }}
            />
          </div>

          <h2 className="title">{cur.title}</h2>
          <p className="song">♪ {cur.song}</p>
          <p className="dedication">{cur.dedication}</p>

          <div className="controls">
            <button className="ctrl" onClick={() => goTo(index - 1)}>
              ⏮
            </button>
            <button className="ctrl main" onClick={toggle}>
              {playing ? '⏸' : '▶'}
            </button>
            <button className="ctrl" onClick={() => goTo(index + 1)}>
              ⏭
            </button>
          </div>

          <div className="dots">
            {items.map((it, i) => (
              <button
                key={it.id}
                className={`dot ${i === index ? 'active' : ''}`}
                onClick={() => goTo(i)}
                aria-label={`Ir a ${i + 1}`}
              />
            ))}
          </div>
        </div>
      )}
    </>
  )
}