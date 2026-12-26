import { worlds, segment, journey } from './worlds.mjs'
import { create, step, cuts, routeId, clamp, trailStart } from './race.mjs'
import { makeView, burstEvents } from './view.mjs'
import { skins } from './paint.mjs'
import { wheel } from './tilt.mjs'
import { match, project } from './match.mjs'
import { platforms } from './platforms.mjs'
import { lineUp, packSize } from './ballot.mjs'
import { sound } from './music.mjs'

const feed = parent !== window
let platform = null
try {
  if (feed) platform = parent.xdGame?.connect?.(window, { api: 2 })
} catch {}
const send = (type, data = {}) => {
  if (feed) parent.postMessage({ __g: 1, type, ...data }, '*')
}
const $ = (s) => document.querySelector(s)
const t = (key, data) => window.xdI18n.t('ui.' + key, data)
const n = (value) => window.xdI18n.fmtNum(value)
const fmt = (ms) => (ms / 1000).toFixed(2)
const day = () => Math.floor((Date.now() + 28800000) / 86400000)
const needs = [0, 1, 3, 6, 9, 13, 18, 25, 33, 45, 60, 84]
const canvas = $('#track'),
  sheet = $('#sheet'),
  overlay = $('#overlay')
const audio = sound(platform),
  display = platform?.shell.display
const safe = { top: 0, bottom: 0, right: 0 }
let ai = feed,
  running = !feed,
  ready = false,
  muted = false,
  visit,
  view,
  contextLost = false
let quality = 0,
  interval = 0,
  last = 0,
  lag = 0,
  slow = 0,
  stable = 0,
  adaptive = 0,
  dirty = true
let g,
  mode = 0,
  cup = 0,
  stage = 0,
  score = 0,
  side = 0,
  date = day(),
  phase = 'start',
  transition = 0,
  reveal = 0
let inherited = 0,
  midHeat = false,
  partial = false,
  unranked = false,
  level,
  board,
  watcher,
  targets = [],
  entry = null,
  sessionId = 0
let guideTime = 0,
  noticeTime = 0,
  checkpoint = null,
  trialId = 0,
  path = '',
  splits = [],
  previous = [],
  record = false,
  menu = '',
  menuArg
let drag = null,
  keys = new Set(),
  jump = 0,
  boost = false,
  activityAt = 0,
  roundStats
const profile = {
  best: 0,
  skin: 0,
  stars: {},
  times: {},
  ghosts: {},
  splits: {},
  cups: 0,
  wins: [],
  daily: 0,
  date: 0,
  silent: false,
  rounds: 0,
}
const key = 'orbit.v2'
function storage() {
  return feed ? platform?.shell.storage : localStorage
}
try {
  const current = storage()?.getItem(key)
  if (current) Object.assign(profile, JSON.parse(current))
  else {
    // Preserve unlocks and practice checkpoints. Short-course times,
    // ghosts and scores stay in their own record book.
    const old = JSON.parse(storage()?.getItem('orbit.v1') || '{}')
    for (const field of ['cups', 'wins', 'stars', 'skin', 'silent', 'rounds', 'continue'])
      if (old[field] != null) profile[field] = old[field]
    if (old.best) profile.legacy = old.best
  }
} catch {}
function save() {
  if (ai) return
  try {
    storage()?.setItem(key, JSON.stringify(profile))
  } catch {}
}
const starCount = () => Object.values(profile.stars).reduce((a, b) => a + b, 0)
const mirrorCuts = [48, 18, 6, 1]
const field = () => (mode === 2 ? mirrorCuts : cuts)
const goal = () => (mode === 3 ? packSize : mode === 1 ? 1 : field()[stage + 1])
const heatCount = () => (mode === 2 ? 3 : 6)
const raceName = () =>
  mode === 3 ? t('sprint') : mode === 1 ? t('trial') : mode === 2 ? t('daily') : t('tour')
const layoutName = () => (g.road.scenic ? t('scenic') : t('route' + g.road.layout))
const displayTitle = () => t('world' + g.road.biome) + ' · ' + layoutName()
// Target speeds in m/s. The time for gold scales with course length.
const targetsForGold = [
  33, 33, 34, 33, 32.5, 33, 33, 32, 32, 32.5, 32, 31.5, 34, 33, 32.5, 34, 33, 33, 32.5, 32, 32, 32.5, 31, 33,
  32.5, 32.5, 33, 33.5, 33, 32.5, 33, 32.5, 33, 31, 32.5, 32, 35.5, 32, 33, 34, 35.5, 33, 32, 33.5, 34, 33,
  32.5, 33.5, 33, 31.5, 33.5, 32.5, 33, 33,
]
const goldTime = () => Math.round((g.road.length * 1000) / targetsForGold[g.road.id])
function medal(ms) {
  return 1 + Number(ms <= goldTime() * 1.14) + Number(ms <= goldTime())
}
function pack(r) {
  const q = Math.round(r.s * 10)
  return String.fromCharCode(
    48 + (q >> 6),
    48 + (q & 63),
    48 + clamp(Math.round((r.x + 7) * 8), 0, 112),
    48 + Math.round(r.y * 20),
  )
}
function echo() {
  const text = profile.ghosts[trialId],
    idx = g.time * 8,
    k = Math.floor(idx) * 4
  if (!text || k + 7 >= text.length) return
  const val = (i) => text.charCodeAt(i) - 48
  const read = (i) => [(64 * val(i) + val(i + 1)) / 10, val(i + 2) / 8 - 7, val(i + 3) / 20]
  const b = read(k + 4)
  return read(k).map((x, i) => x + (b[i] - x) * (idx % 1))
}
function clearInput() {
  drag = null
  keys.clear()
  jump = 0
  boost = false
}
function clearBoard() {
  watcher?.stop()
  watcher = null
  targets = []
  entry = null
  board = null
  sessionId++
}
function audioGate() {
  const on =
    running &&
    !muted &&
    !profile.silent &&
    !document.hidden &&
    (!menu || menu === 'result' || menu === 'vote') &&
    !contextLost
  audio.active(on)
  if (on) audio.wake()
}
function syncDisplay(state) {
  quality = Math.max(0, ['full', 'balanced', 'reduced', 'minimal'].indexOf(state?.quality))
  const hz = quality === 0 && !state?.maxHz && !ai ? 0 : state?.targetFps
  interval = hz ? 1000 / hz : 0
  resize()
}
function resize() {
  view?.resize(Math.max(quality, adaptive))
  dirty = true
}
function activity() {
  if (!ai && performance.now() - activityAt > 240) {
    activityAt = performance.now()
    send('activity')
  }
}
function liveScore() {
  if (mode === 3) return 0
  if (mode === 1 || phase === 'end' || phase === 'gate') return score
  return score + g.p.rings * 125 + g.p.coins * 50
}
function snapshot() {
  const ended = phase === 'end'
  return {
    score: liveScore(),
    best: profile.best,
    personalScore: ai ? 0 : Math.max(0, liveScore() - inherited),
    round: stage + 1,
    over: ended,
    label:
      t('world' + g.road.stops[segment(g.road.stops, g.p.s)].id) +
      ' · ' +
      layoutName() +
      ' · ' +
      (mode === 1 ? fmt(g.time * 1000) + ' s' : '#' + g.rank + ' · ' + t('top', { n: goal() })),
    audio: audio.state(),
    inPlay: !ai && !menu && phase === 'race',
    resultVisible: ended && ['vote', 'finish', 'result'].includes(menu),
  }
}
function beat(type = 'state') {
  if (!ready) return
  send(type, snapshot())
}
function notify(msg, duration = 0.88) {
  $('#notice').textContent = msg
  noticeTime = duration
}
function syncText() {
  document.title = window.xdI18n.t('_meta.title')
  $('#pause').ariaLabel = t('pause')
  $('#boost span').textContent = t('boost')
  if (menu) show(menu, menuArg)
  $('#quick').textContent = t('sprint')
  dirty = true
}
function soundEvent(event) {
  audio.play(event, g.road.stops[g.p.section].id)
  if (burstEvents.has(event)) {
    view.burst(g, event)
    if (!ai && event !== 'flow') platform?.shell.haptic?.impact(event === 'crash' ? 'medium' : 'light')
  }
  if (['halo', 'ice', 'wind'].includes(event)) notify(t(event), 0.63)
}
function loadHeat() {
  const id = mode === 1 ? trialId : mode === 2 ? (date * 13 + stage * 7) % 36 : routeId(cup, stage, side)
  const count = mode === 1 ? 1 : field()[stage]
  g = create(id, count, mode === 2 ? date : stage + 17, cup, mode === 2)
  if (mode === 0 && stage > 0) g.p.charge = side ? 0.5 : 1
  if (mode === 1) {
    path = pack(g.p)
    splits = []
    previous = profile.splits[trialId] || []
  }
  setupHeat()
}
function setupHeat() {
  view.build(g, mode === 0 && stage < 5)
  const markers = $('#line')
  for (const marker of markers.querySelectorAll('em')) marker.remove()
  for (const stop of g.road.stops.slice(1)) {
    const marker = node('em', '', markers)
    marker.style.left = (stop.start / g.road.length) * 100 + '%'
    marker.style.background = worlds[stop.id].light
  }
  phase = ai ? 'race' : 'start'
  $('#flash').style.opacity = 0
  reveal = 0
  midHeat = false
  guideTime = 0
  noticeTime = 0
  lag = 0
  dirty = true
  clearInput()
  $('#notice').textContent = ''
}
function reset(next = 0, id = 0, resume = null) {
  leaveRoom()
  summary = ''
  level?.end({ outcome: 'restart' })
  level = null
  clearBoard()
  mode = next
  cup = mode === 0 ? id : mode === 2 ? 2 : 0
  trialId = mode === 1 ? id : 0
  inherited = 0
  partial = false
  stage = resume?.stage || 0
  side = resume?.side || 0
  score = resume?.score || 0
  date = day()
  unranked = !!resume
  roundStats = resume?.stats || { rings: 0, boosts: 0, time: 0 }
  checkpoint = null
  if (!ai && mode === 0 && !resume && profile.continue) {
    delete profile.continue
    save()
  }
  hide()
  loadHeat()
  beat()
}
function openBoard() {
  if (board || mode !== 0 || unranked || !platform) return
  board = platform.session.beginBoard('tour')
  watchRivals()
}
function watchRivals() {
  if (!board || !running || watcher || ai || phase === 'end') return
  const sid = sessionId
  watcher = platform.view.subscribe(
    'rivals',
    { board: 'tour', period: 'week', scope: 'friends', value: score, limit: 5 },
    (result) => {
      if (sid === sessionId) targets = result.items || []
    },
  )
}
function begin() {
  if (ai || !running || menu || phase === 'end' || phase === 'gate') return false
  activity()
  if (phase === 'start') {
    phase = 'race'
    guideTime = stage ? 0 : 4.4
    openBoard()
    if (!midHeat)
      level = platform?.session.begin({
        board: false,
        level: g.road.id + 1,
        mode: mode + 1,
        replay: !!profile.stars[g.road.id],
      })
    audioGate()
    beat()
  }
  return true
}
function finishHeat() {
  const r = g.p,
    id = g.road.id,
    ms = Math.round(r.finish * 1000)
  const qualified = g.rank <= goal(),
    lastHeat = stage === heatCount() - 1
  const stars =
    mode === 1 ? medal(ms) : !qualified ? 0 : g.rank === 1 ? 3 : g.rank <= Math.ceil(goal() / 2) ? 2 : 1
  const count = starCount()
  const bonus = Math.round((1000 * (field()[stage] - g.rank + 1)) / field()[stage])
  side = Number(r.x >= 0)
  score +=
    mode === 1
      ? Math.round((g.road.length * 100000) / ms)
      : bonus +
        (qualified ? 1000 : 0) +
        (mode === 0 && side && !lastHeat ? 250 : 0) +
        r.rings * 125 +
        r.coins * 50 +
        cup * 100
  roundStats.rings += r.rings
  roundStats.boosts += r.surge
  roundStats.time += ms
  if (!midHeat) {
    profile.stars[id] = Math.max(stars, profile.stars[id] || 0)
    if (r.rings >= 2) level?.event('twin')
    if (mode === 0 && qualified) {
      level?.event('through')
      if (g.rank === 1 && !r.hits) level?.event('clean')
      if (lastHeat && !unranked && !partial) level?.event('crown')
    }
    if (mode === 2 && lastHeat && qualified && !partial) level?.event('mirror')
    if (mode === 1 && stars === 3) level?.event('gold')
  }
  level?.end(qualified ? { outcome: 'win', stars } : { outcome: 'fail', reason: 'short' })
  level = null
  if (mode === 0 && qualified && stage === 2 && cup === profile.cups && cup < 5) {
    profile.cups++
    roundStats.newCup = true
  }
  if (needs.some((k) => k > count && k <= starCount())) roundStats.newSkin = true
  clearInput()
  if (mode !== 1 && qualified && !lastHeat) {
    phase = 'gate'
    transition = 1.52
    view.burst(g, 'finish')
    $('#flash').style.setProperty('--tint', mode === 0 && side ? '#ffbd32' : '#42e8ed')
    if (mode === 0) {
      profile.continue = { cup, stage: stage + 1, score, side, stats: { ...roundStats } }
    }
    save()
    audio.play('win')
    notify(t('qualified', { n: g.rank }), 1.5)
    beat()
    return
  }
  phase = 'end'
  audio.play(qualified ? 'win' : 'out')
  if (mode === 1) {
    splits.push(ms)
    record = !profile.times[id] || ms < profile.times[id]
    if (record) {
      profile.times[id] = ms
      profile.ghosts[id] = path
      profile.splits[id] = splits
    }
  } else if (mode === 0) {
    delete profile.continue
    if (qualified && !profile.wins.includes(cup)) profile.wins.push(cup)
    if (!unranked) {
      profile.best = Math.max(profile.best, score - inherited)
      profile.rounds++
      const sid = sessionId
      board
        ?.settle(score, { reveal: profile.rounds >= 2 })
        .then((result) => {
          if (result && sid === sessionId && (menu === 'result' || menu === 'vote')) {
            entry = result
            show(menu)
          }
        })
        .catch(() => {})
    }
  } else {
    profile.daily = Math.max(score, profile.date === date ? profile.daily : 0)
    profile.date = date
  }
  watcher?.stop()
  watcher = null
  targets = []
  save()
  send('round', { score, visit })
  if (mode === 0) {
    summary = (qualified ? t('crown') : t('out')) + ' · ' + t('pts', { n: n(score) })
    findRoom()
  } else show('result')
  beat()
}
let room,
  builtRound,
  summary = '',
  arena,
  padTargets,
  selectedPad = -1,
  tiltError = false
const tilt = wheel(platform?.shell.device, () => {
  if (ai || !running || menu || document.hidden) return
  if (phase === 'start') begin()
  if (phase === 'race') activity()
})
function restoreTilt() {
  if (profile.tilt && !ai && running && !document.hidden && !tilt.enabled) tilt.start()
}
function tiltOption() {
  if (!tilt.supported) return
  const row = node('div', '', sheet, 'steering')
  const toggle = button(
    t(tilt.enabled ? 'tiltOn' : 'tiltOff'),
    async () => {
      toggle.disabled = true
      if (tilt.enabled) tilt.stop()
      else if (!(await tilt.start())) {
        tiltError = true
        if (menu === 'pause') show('pause')
        return
      }
      profile.tilt = tilt.enabled
      tiltError = false
      save()
      if (menu === 'pause') show('pause')
    },
    '',
    row,
  )
  toggle.setAttribute('aria-pressed', String(tilt.enabled))
  if (tilt.enabled)
    button(
      t('center'),
      () => {
        tilt.center()
        help.textContent = t('centered')
      },
      '',
      row,
    )
  const help = node('small', t(tiltError ? 'tiltDenied' : 'tiltGuide'), row)
}
function axisValue() {
  return (
    Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft')) ||
    tilt.axis
  )
}
function leaveRoom() {
  room?.close()
  room = null
  builtRound = 0
  padTargets = null
}
function localizeRace() {
  // If the SDK cannot recover, preserve the road and all marble positions.
  for (const r of g.racers) {
    r.next = g.road.events.findIndex((e) => e.s > r.s)
    if (r.next < 0) r.next = g.road.events.length
    r.think = 0
  }
  leaveRoom()
  notify(t('local'), 2)
}
function returnToTour() {
  const saved = profile.continue
  reset(0, saved?.cup || 0, saved)
}
function cancelLobby() {
  leaveRoom()
  if (mode === 3) returnToTour()
  else show(phase === 'end' ? 'result' : 'pause')
}
function findRoom(offline = false) {
  if (ai || !running) return
  leaveRoom()
  const api = offline
    ? null
    : window.xdPreview?.realtime || (platform?.capabilities.has('realtime') && platform.shell.realtime)
  room = match(
    api,
    {
      input(driving) {
        return {
          skin: profile.skin,
          axis: axisValue(),
          target: drag?.target ?? null,
          jump: driving && jump > 0,
          boost: driving && boost,
          away: driving && (!!menu || document.hidden || contextLost),
        }
      },
      consume() {
        jump = 0
        boost = false
      },
      update: roomFrame,
      fallback() {
        if (ai) {
          leaveRoom()
          return
        }
        if (!running) {
          cancelLobby()
          return
        }
        if (mode === 3 && phase === 'race' && !g.p.finish) localizeRace()
        else findRoom(true)
      },
    },
    g.road.id,
  )
  show('vote')
}
function renderVote() {
  arena ??= platforms(view, () => {
    audio.play('land')
    platform?.shell.haptic?.impact('light')
  })
  node('div', summary, sheet, 'previous')
  node('div', t('vote'), sheet, 'pad-hint')
  node('span', '', sheet, 'timer')
  const leave = button('‹', cancelLobby, 'leave')
  leave.ariaLabel = t(mode === 3 ? 'tour' : phase === 'end' ? 'stay' : 'back')
  if (mode === 0 && phase === 'end' && entry)
    button(
      entry.label,
      () => {
        cancelLobby()
        platform?.shell.open('hub', { tab: 'boards', board: 'tour', ...entry })
      },
      'board-link',
    )
  padTargets = null
}
function jumpTo(k) {
  if (!padTargets || room?.state?.phase !== 'vote' || k === selectedPad) return
  audio.play('jump')
  activity()
  room.vote(k)
}
function paintVotes(s, choice) {
  const locked = s.phase === 'grid'
  const worlds = s.maps.map((id) => (id >= trailStart ? id - trailStart : Math.floor(id / 6)))
  const names = worlds.map((id) => t('world' + id))
  if (!padTargets) {
    padTargets = s.maps.map((id, k) => {
      const target = button('', () => jumpTo(k), 'platform')
      target.ariaLabel = names[k] + ' · ' + t(id >= trailStart ? 'scenic' : 'route' + (id % 6))
      return target
    })
    arena.start(padTargets)
  }
  selectedPad = locked ? s.stands[room.seat] : choice
  arena.update(s, room.seat, choice, worlds, names)
  const hint = $('.pad-hint')
  const label = locked ? t('winner', { name: names[s.winner] }) : t(selectedPad < 0 ? 'vote' : 'switchPad')
  if (hint.textContent !== label) hint.textContent = label
  const timer = $('.timer'),
    seconds = String(Math.ceil(s.ms / 1000))
  if (timer.textContent !== seconds) timer.textContent = seconds
  for (const [i, target] of padTargets.entries()) {
    target.setAttribute('aria-pressed', String(selectedPad === i))
    target.disabled = locked
  }
}
function roomFrame(s, seat, choice) {
  if (s.phase === 'vote') {
    if (menu !== 'vote') {
      if (mode === 3 && !g.p.finish) {
        summary = t('timeout')
        level?.end({ outcome: 'fail', reason: 'timeout' })
        level = null
      }
      phase = 'end'
      if (s.players.length === 1 && room.online) {
        findRoom()
        return
      }
      show('vote')
    }
    paintVotes(s, choice)
    return
  }
  if (builtRound !== s.round) {
    builtRound = s.round
    level?.end({ outcome: 'exit' })
    level = null
    clearBoard()
    mode = 3
    stage = score = inherited = 0
    partial = unranked = true
    g = create(s.maps[s.winner], packSize, s.round, 2)
    g.p = g.racers[seat]
    lineUp(g)
    for (const r of g.racers) r.skin = s.skins[r.i]
    audio.portal(g.road.biome)
    setupHeat()
    phase = 'grid'
    if (s.balls) project(g, room, 0, soundEvent)
  }
  if (s.phase === 'grid') {
    $('.board-link')?.remove()
    if (menu !== 'vote') show('vote')
    paintVotes(s, choice)
    return
  }
  if (phase === 'grid') {
    summary = ''
    phase = 'race'
    hide()
    level = platform?.session.begin({ board: false, level: g.road.id + 1, mode: 4 })
    notify(displayTitle(), 1.1)
    activity()
  }
  if (menu === 'finish') finishList(s)
  if (menu === 'pause' && s.balls?.[seat]?.[11]) {
    project(g, room, 0, soundEvent)
    sprintFinish()
  }
}
function finishList(s) {
  $('.timer').textContent = t('nextVote', { n: Math.ceil(s.ms / 1000) })
  const order = s.balls
    .map((b, i) => ({ s: b[0], time: b[11], i }))
    .sort((a, b) => (a.time && b.time ? a.time - b.time : a.time ? -1 : b.time ? 1 : b.s - a.s))
  const list = $('.places')
  const start = clamp(order.findIndex((r) => r.i === g.p.i) - 3, 0, order.length - 8)
  for (const [idx, r] of order.slice(start, start + 8).entries()) {
    const j = start + idx
    const row = list.children[idx] || node('div', '', list)
    row.classList.toggle('me', r.i === g.p.i)
    const who = r.i === g.p.i ? t('you') : '  '
    row.style.setProperty('--marble', skins[s.skins[r.i]])
    const label =
      '#' +
      (j + 1) +
      '   ' +
      who +
      '     ' +
      (r.time ? fmt(r.time * 1000) + ' s' : Math.ceil(g.road.length - r.s) + ' m')
    if (row.textContent !== label) row.textContent = label
  }
}
function sprintFinish() {
  phase = 'end'
  level?.end(g.rank === 1 ? { outcome: 'win' } : { outcome: 'fail', reason: 'short' })
  level = null
  summary = '#' + g.rank + ' / ' + packSize + '   ·   ' + fmt(g.p.finish * 1000) + ' s'
  audio.play(g.rank <= 3 ? 'win' : 'out')
  send('round', { score: 0, visit })
  if (!room?.online) findRoom()
  else show('finish')
}

function hide() {
  overlay.hidden = true
  menu = ''
  clearInput()
  audioGate()
  dirty = true
  last = performance.now()
  if (phase === 'race') level?.resume()
  beat()
}
function node(tag, text, parent = sheet, cls = '') {
  const el = document.createElement(tag)
  if (cls) el.className = cls
  el.textContent = text
  parent.append(el)
  return el
}
function button(label, fn, cls = '', parent = sheet) {
  const el = node('button', label, parent, cls)
  // Releasing a racing touch can generate a click on a newly drawn
  // result button. Keyboard and assistive clicks have detail zero.
  let pressed = false
  el.onpointerdown = () => {
    pressed = true
  }
  el.onpointercancel = () => {
    pressed = false
  }
  el.onclick = (event) => {
    if (event.detail && !pressed) return
    pressed = false
    activity()
    fn()
  }
  return el
}
// Compare each sector to the same sector of the player's saved run.
function splitTable() {
  const grid = node('div', '', sheet, 'sectors')
  grid.setAttribute('aria-label', t('splits'))
  for (const [i, stop] of g.road.stops.entries()) {
    const active = phase !== 'end' && i === segment(g.road.stops, g.p.s)
    const cell = node('div', '', grid, active ? 'active' : '')
    node('span', g.road.scenic ? t('leg' + i) : t('world' + stop.id), cell)
    const duration = (times) => times[i] - (times[i - 1] || 0)
    node('b', splits[i] ? fmt(duration(splits)) + ' s' : '—', cell)
    if (previous[i] && splits[i]) {
      const delta = duration(splits) - duration(previous)
      node('small', (delta > 0 ? '+' : '') + fmt(delta), cell, delta > 0 ? 'behind' : 'ahead')
    }
  }
}
function show(page, arg) {
  if (ai) return
  if (!menu && phase === 'race') level?.pause()
  menu = page
  menuArg = arg
  $('#stream').classList.remove('on')
  $('#hud').hidden = $('#pointer').hidden = true
  overlay.classList.toggle('weighing', page === 'vote')
  overlay.hidden = false
  clearInput()
  audioGate()
  sheet.replaceChildren()
  sheet.scrollTop = 0
  const back = () => show(phase === 'end' ? 'result' : 'pause')
  const retry = () => reset(mode, mode === 1 ? trialId : cup)
  const primary = (label, fn) => button(label, fn, 'primary')
  function options() {
    const grid = node('div', '', sheet, 'grid')
    for (const name of ['select', 'trial', 'garage', 'help']) button(t(name), () => show(name), '', grid)
  }
  if (page === 'vote') {
    renderVote()
  } else if (page === 'finish') {
    node('h1', summary)
    node('p', t('nextVote', { n: Math.ceil(room.state.ms / 1000) }), sheet, 'timer')
    node('div', '', sheet, 'places')
    finishList(room.state)
    primary(t('tour'), returnToTour)
  } else if (page === 'pause' && mode === 3) {
    node('h1', displayTitle())
    if (room?.online) node('p', t('autopilot'))
    primary(t('continue'), hide)
    tiltOption()
    button(t('tour'), returnToTour)
  } else if (page === 'result') {
    const won = g.rank <= goal()
    node('p', raceName() + '  /  ' + displayTitle())
    node('h1', mode === 1 ? t(record ? 'pb' : 'time') : t(!won ? 'out' : mode === 2 ? 'dailyWin' : 'crown'))
    if (mode === 1) {
      const ms = Math.round(g.p.finish * 1000)
      node('h2', fmt(ms) + ' s   ' + '★'.repeat(medal(ms)))
      node('p', t('record', { n: fmt(profile.times[trialId]) }) + ' · ' + t('gold', { n: fmt(goldTime()) }))
      splitTable()
    } else {
      node('h2', t('pts', { n: n(score) }))
      if (!won) node('p', t('rank', { n: g.rank, cut: goal() }))
      node(
        'p',
        t('roundStats', { rings: roundStats.rings, boosts: roundStats.boosts, time: fmt(roundStats.time) }),
      )
      if (roundStats.newCup) node('b', t('cupNew'))
      if (roundStats.newSkin) node('b', t('newSkin') + '  ✦')
    }
    primary(t('again'), retry)
    if (mode === 0) button(t('sprint'), () => findRoom(), 'match')
    if (mode === 1) {
      const next = g.road.scenic
        ? trailStart + ((trialId - trailStart + 1) % worlds.length)
        : (trialId + 1) % trailStart
      button(t('next') + '  ›', () => reset(1, next))
    }
    options()
    if (entry)
      button(entry.label, () => platform?.shell.open('hub', { tab: 'boards', board: 'tour', ...entry }))
  } else if (page === 'pause') {
    node('h1', displayTitle())
    if (g.road.scenic) {
      node('p', t('line' + g.road.biome) + ' · ' + t('gold', { n: fmt(goldTime()) }))
      splitTable()
    } else {
      const places = node('div', '', sheet, 'journey')
      for (const [i, zone] of g.road.stops.entries()) {
        const stop = node('div', '', places, i === segment(g.road.stops, g.p.s) ? 'here' : '')
        stop.style.backgroundImage = 'url(views/' + zone.id + '.webp)'
        node('span', t('world' + zone.id), stop)
      }
      if (mode !== 1) {
        node('p', raceName() + ' · ' + t('best', { n: n(profile.best) }))
        if (profile.legacy) node('small', t('legacy', { n: n(profile.legacy) }))
      } else node('p', t('gold', { n: fmt(goldTime()) }))
    }
    primary(t('continue'), hide)
    button(
      t('sprint'),
      () => {
        summary = ''
        findRoom()
      },
      'match',
    )
    tiltOption()
    button(t('restart'), retry)
    options()
    if (!feed)
      button(t(profile.silent ? 'mute' : 'sound'), () => {
        profile.silent = !profile.silent
        save()
        show('pause')
      })
  } else if (page === 'select') {
    node('h1', t('tour'))
    node('p', t('cupOpen'))
    const grid = node('div', '', sheet, 'grid')
    for (let i = 0; i < 6; i++) {
      const el = button(
        (profile.wins.includes(i) ? '♛ ' : '') + t('cup', { n: i + 1 }),
        () => reset(0, i),
        '',
        grid,
      )
      node('b', i > profile.cups ? t('locked') : t('route' + i), el)
      el.disabled = i > profile.cups
    }
    primary(t('daily'), () => reset(2))
    node('p', t('mirror', { date: new Date(day() * 86400000).toISOString().slice(0, 10) }))
    if (profile.date === day()) node('b', t('dailyTip', { n: n(profile.daily) }))
  } else if (page === 'trial' || page === 'scenic') {
    const head = node('div', '', sheet, 'trial-head')
    button('‹', back, '', head).setAttribute('aria-label', t('back'))
    node('h1', t('trial'), head)
    const tabs = node('div', '', sheet, 'grid tabs')
    for (const [id, label] of [
      ['trial', 'circuit'],
      ['scenic', 'scenic'],
    ]) {
      const tab = button(t(label), () => show(id), '', tabs)
      tab.setAttribute('aria-pressed', String(page === id))
    }
    const scenic = page === 'scenic'
    node('p', t(scenic ? 'scenicTip' : 'trialTip'))
    const grid = node('div', '', sheet, scenic ? 'grid scenic' : 'grid')
    if (scenic) {
      for (let j = 0; j < worlds.length; j++) {
        const id = trailStart + j
        const el = button(t('world' + j), () => reset(1, id), 'postcard', grid)
        el.style.backgroundImage = 'linear-gradient(#03132b05 18%,#040e2aea),url(views/' + j + '.webp)'
        node('small', t('line' + j), el)
        if (profile.times[id])
          node('b', '★'.repeat(profile.stars[id]) + ' ' + fmt(profile.times[id]) + ' s', el)
      }
    } else
      for (let j = 0; j < 6; j++) {
        const el = button(t('world' + j), () => show('tracks', j), 'postcard', grid)
        el.style.backgroundImage = 'linear-gradient(#03132b11,#040e2acc),url(views/' + j + '.webp)'
        node(
          'b',
          '★ ' +
            Array.from({ length: 6 }, (_, k) => profile.stars[j * 6 + k] || 0).reduce((x, y) => x + y, 0) +
            '/18',
          el,
        )
      }
  } else if (page === 'tracks') {
    node('h1', t('world' + arg))
    const grid = node('div', '', sheet, 'grid routes')
    for (let i = 0; i < 6; i++) {
      const id = arg * 6 + i
      const el = button('', () => reset(1, id), '', grid)
      const text = node('span', t('route' + i), el, 'route-name')
      node('b', profile.times[id] ? fmt(profile.times[id]) + ' s' : '—', text)
      if (profile.stars[id]) node('small', '★'.repeat(profile.stars[id]), text)
      for (const world of journey(arg, i).slice(1)) {
        const place = node('span', '', el, 'stop')
        place.style.backgroundImage = 'url(views/' + world + '.webp)'
        node('span', t('world' + world), place)
      }
    }
  } else if (page === 'garage') {
    node('h1', t('garage') + ' · ★ ' + starCount())
    node('p', t('galleryTip'))
    const grid = node('div', '', sheet, 'grid ball')
    for (let i = 0; i < skins.length; i++) {
      const el = button(
        '',
        () => {
          profile.skin = i
          save()
          dirty = true
          show('garage')
        },
        i === profile.skin ? 'selected' : '',
        grid,
      )
      node('span', '', el, 'swatch').style.setProperty('--dye', skins[i])
      el.disabled = starCount() < needs[i]
      node('span', t('skin' + i), el)
      node('b', el.disabled ? '★ ' + needs[i] : i === profile.skin ? t('equipped') : '✓', el)
    }
  } else {
    node('h1', t('help'))
    for (const k of ['controls', 'keys', 'hint', 'portalTip', 'terrainTip', 'rampTip', 'roadTip', 'gateTip'])
      node('p', t(k))
  }
  if (!['pause', 'vote', 'finish', 'result'].includes(page))
    button(t('back'), page === 'tracks' ? () => show('trial') : back)
  beat()
}
function tap() {
  if (begin()) jump = 0.16
}
canvas.addEventListener('pointerdown', (e) => {
  if (drag || e.button !== 0 || !begin()) return
  canvas.setPointerCapture(e.pointerId)
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: g.time, target: g.p.x, moved: false }
})
canvas.addEventListener('pointermove', (e) => {
  if (drag?.id !== e.pointerId) return
  activity()
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y
  if (Math.abs(dx) > 5 || Math.abs(dy) > 7) drag.moved = true
  drag.target = clamp(drag.target + (dx * 14) / Math.min(410, innerWidth * 0.68), -6.25, 6.25)
  drag.x = e.clientX
  if (dy < -28) {
    jump = 0.16
    drag.y = e.clientY
  }
})
function release(e) {
  if (drag?.id !== e.pointerId) return
  if (e.type === 'pointerup' && !drag.moved && g.time - drag.t < 0.3) tap()
  drag = null
}
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
  canvas.addEventListener(type, release)
$('#boost').onpointerdown = (e) => {
  e.preventDefault()
  if (begin()) boost = true
}
$('#quick').onclick = () => {
  activity()
  if (!ai && mode === 0 && !menu) findRoom()
}
$('#tilt').onclick = async () => {
  if (ai || !running) return
  activity()
  if (tilt.enabled) tilt.stop()
  else if (!(await tilt.start())) {
    tiltError = true
    show('pause')
    return
  }
  profile.tilt = tilt.enabled
  tiltError = false
  save()
  if (tilt.enabled) begin()
  notify(t(tilt.enabled ? 'tiltGuide' : 'tiltOff'), 1.6)
  dirty = true
}
$('#pause').onclick = () => {
  if (!ai && phase !== 'gate') show('pause')
}
addEventListener('keydown', (e) => {
  if (
    feed &&
    (['PageUp', 'PageDown', 'Escape'].includes(e.key) || (ai && ['ArrowUp', 'ArrowDown'].includes(e.key)))
  ) {
    e.preventDefault()
    send('key', { key: e.key })
    return
  }
  if (ai || !ready) return
  if (menu === 'vote' && !e.repeat) {
    const index = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code)
    const dir = ['ArrowLeft', 'KeyA'].includes(e.code) ? -1 : ['ArrowRight', 'KeyD'].includes(e.code) ? 1 : 0
    if (index >= 0 || dir || e.code === 'ArrowUp') {
      e.preventDefault()
      jumpTo(
        index >= 0 ? index : e.code === 'ArrowUp' ? 1 : ((selectedPad < 0 ? 1 : selectedPad) + dir + 3) % 3,
      )
      return
    }
  }
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (menu === 'vote' || menu === 'finish') return
    if (!e.repeat && phase !== 'gate' && phase !== 'end') menu ? hide() : show('pause')
    return
  }
  if (menu) return
  if (
    ![
      'ArrowLeft',
      'ArrowRight',
      'ArrowUp',
      'KeyA',
      'KeyD',
      'KeyW',
      'Space',
      'ShiftLeft',
      'ShiftRight',
      'ArrowDown',
      'KeyS',
    ].includes(e.code)
  )
    return
  e.preventDefault()
  if (e.repeat || !begin()) return
  keys.add(e.code)
  if (['ArrowUp', 'KeyW', 'Space'].includes(e.code)) jump = 0.16
  if (['ShiftLeft', 'ShiftRight', 'ArrowDown', 'KeyS'].includes(e.code)) boost = true
})
addEventListener('keyup', (e) => keys.delete(e.code))
for (const event of ['dragstart', 'selectstart', 'contextmenu', 'gesturestart'])
  addEventListener(event, (e) => e.preventDefault())
addEventListener('blur', clearInput)
function configureMode(next, resume) {
  if (!ready) {
    ai = next
    checkpoint = resume ? profile.continue : null
    return
  }
  if (next !== ai || resume) {
    if (next) {
      save()
      level?.end({ outcome: 'exit' })
      level = null
      ai = true
      reset()
    } else {
      ai = false
      if (resume) {
        const at = profile.continue
        reset(0, at?.cup || 0, at)
      } else {
        inherited = liveScore()
        midHeat = g.time > 0
        if (midHeat) partial = true
        phase = 'start'
        clearInput()
        guideTime = 0
      }
    }
    syncDisplay(display?.read())
    audioGate()
    beat()
  }
}
addEventListener('message', (e) => {
  const m = e.data
  if (!feed || e.source !== parent || m?.__h !== 1) return
  if (m.safe) {
    for (const k of ['top', 'bottom', 'right']) {
      safe[k] = m.safe[k] || 0
      $('#safe').style[k] = safe[k] + 'px'
    }
    dirty = true
  }
  switch (m.type) {
    case 'init':
      muted = !!m.muted
      configureMode(m.mode !== 'human', m.resume)
      beat('ready')
      break
    case 'mode':
      configureMode(m.mode !== 'human', false)
      break
    case 'run':
      running = !!m.on
      visit = m.visit ?? visit
      last = performance.now()
      if (!running) {
        tilt.stop()
        if (room) {
          if (mode === 3 && phase === 'race') localizeRace()
          else cancelLobby()
        }
        clearInput()
        targets = []
        watcher?.stop()
        watcher = null
      } else watchRivals()
      audioGate()
      break
    case 'mute':
      muted = !!m.muted
      audioGate()
      break
    case 'unlock':
      audioGate()
      break
    case 'input':
      if (ready && m.ev?.type === 'tap') tap()
      break
    case 'leaderboards.invalidated':
      entry = null
      targets = []
      if (menu === 'result') show('result')
      break
  }
  if (ai || !running) tilt.stop()
  else if (['init', 'run', 'mode'].includes(m.type)) restoreTilt()
})
function focusChange() {
  if (document.hidden) tilt.stop()
  else restoreTilt()
  clearInput()
  last = performance.now()
  dirty = true
  if (document.hidden && !ai && phase === 'race' && !menu) show('pause')
  audioGate()
}
document.addEventListener('visibilitychange', focusChange)
addEventListener('pageshow', focusChange)
addEventListener('pagehide', () => {
  save()
  tilt.stop()
  if (room) {
    if (mode === 3 && phase === 'race') localizeRace()
    else cancelLobby()
  }
  audio.active(false)
})
addEventListener('resize', resize)
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault()
  contextLost = true
  audioGate()
})
canvas.addEventListener('webglcontextrestored', () => {
  contextLost = false
  last = performance.now()
  resize()
  audioGate()
})

function draw(dt = 0) {
  const p = g.p
  const cut = g.rank > goal() ? g.racers.map((r) => r.s).sort((a, b) => b - a)[goal() - 1] : undefined
  const pt = view.draw(g, ai ? 0 : profile.skin, dt, mode === 1 ? echo() : null, safe, cut)
  const put = (sel, text) => {
    const el = $(sel)
    if (el.textContent !== text) el.textContent = text
  }
  $('#hud').hidden = $('#pointer').hidden = !!menu
  if (menu) return
  // Close around the rolling marble, then open at its next grid position.
  if (phase === 'gate' || reveal > 0) {
    const ring = $('#flash')
    const opening = phase === 'gate' ? clamp((transition - 0.035) / 0.49, 0, 1) : 1 - reveal / 0.29
    ring.style.opacity = clamp((1 - opening) * 7, 0, 1)
    ring.style.setProperty('--x', pt[0] + 'px')
    ring.style.setProperty('--y', pt[1] + 'px')
    ring.style.setProperty('--r', Math.max(0.01, opening * opening * 106) + 'vmax')
  }
  $('#pointer').hidden = phase === 'gate' || reveal > 0.17
  const markY = pt[1] - innerHeight * (innerWidth / innerHeight > 0.98 ? 0.101 : 0.063)
  $('#pointer').style.transform = 'translate(' + pt[0] + 'px,' + markY + 'px)'
  put('#rank', mode === 1 ? '◷' : String(g.rank))
  put('#field', mode === 1 ? '' : ' /' + g.racers.length)
  put(
    '#cut',
    mode === 3
      ? t('sprint')
      : mode === 1
        ? fmt(g.time * 1000)
        : cut > p.s + 0.5
          ? '−' + Math.ceil(cut - p.s) + ' m'
          : goal() === 1
            ? t('winCut')
            : t('top', { n: goal() }),
  )
  $('#place').classList.toggle('risk', g.rank > goal())
  const section = segment(g.road.stops, p.s)
  const world = g.road.stops[section].id
  put(
    '#title',
    t('world' + world) +
      (g.road.scenic
        ? '  ' + (section + 1) + '/3'
        : mode === 1 || mode === 3
          ? ''
          : '  ' + (stage + 1) + '/' + heatCount()),
  )
  if ($('#middle').dataset.world !== String(world)) {
    $('#middle').dataset.world = world
    $('#progress').style.background = 'linear-gradient(90deg,#2be0d1,' + worlds[world].light + ')'
  }
  const comparison =
    mode === 1 && section > 0 && previous[section - 1] && g.time * 1000 - splits[section - 1] < 2600
  const delta = comparison ? splits[section - 1] - previous[section - 1] : 0
  $('#score').classList.toggle('ahead', Boolean(comparison) && delta <= 0)
  $('#score').classList.toggle('behind', delta > 0)
  put(
    '#score',
    mode === 3
      ? room?.reconnecting
        ? t('reconnecting')
        : p.slip
          ? t('slip') + '  ››'
          : fmt(g.time * 1000) + ' s'
      : mode === 1
        ? comparison
          ? '◷  ' + (delta > 0 ? '+' : '') + fmt(delta) + ' s'
          : t('gold', { n: fmt(goldTime()) })
        : unranked
          ? t('checkpoint')
          : p.slip
            ? t('slip') + '  ››'
            : t('pts', { n: n(liveScore()) }),
  )
  $('#progress').style.transform = 'scaleX(' + clamp(p.s / g.road.length, 0, 1) + ')'
  const next = targets.find((item) => item.value > liveScore())
  put('#target', next ? t('friend', { name: next.label, n: n(next.value) }) : '')
  put('#speed b', String(Math.round(p.v * 3.6)))
  $('#tank').classList.toggle('charging', p.flow)
  $('#speed').classList.toggle('charging', p.flow)
  $('#tank i').style.transform = 'scaleX(' + p.charge + ')'
  $('#boost').classList.toggle('empty', p.charge < 0.5 || p.boost > 0)
  $('#quick').hidden = ai || phase !== 'start' || mode !== 0
  $('#tilt').hidden = ai || phase === 'gate' || !tilt.supported
  $('#tilt').setAttribute('aria-label', t(tilt.enabled ? 'tiltOn' : 'tiltOff'))
  $('#tilt').setAttribute('aria-pressed', String(tilt.enabled))
  $('#tilt i').style.transform = 'rotate(' + tilt.axis * 34 + 'deg)'
  $('#pause').style.visibility = ai || phase === 'gate' ? 'hidden' : 'visible'
  $('#finger').hidden = !ai
  if (ai) $('#finger').style.left = (0.5 + p.lane * 0.046) * 100 + '%'
  const showingFork = mode === 0 && stage < 5 && g.road.length - p.s < 72 && phase === 'race'
  $('#fork').hidden = !showingFork
  if (showingFork) {
    put('#fork span', '‹ ' + t('route' + cup) + '  ϟ')
    put('#fork span+span', t('route' + ((cup + 1) % 6)) + ' +250 ›')
  }
  $('#stream').classList.toggle('on', p.boost > 0 && phase === 'race' && !menu)
  if (!noticeTime || showingFork) put('#notice', '')
  const kb = matchMedia('(pointer:fine)').matches && innerWidth >= 660
  const tip =
    noticeTime || showingFork
      ? ''
      : phase === 'start'
        ? unranked
          ? t('resume', { n: stage + 1 })
          : t(kb ? 'keys' : 'controls')
        : ai || guideTime > 2
          ? t(kb ? 'keys' : 'controls')
          : guideTime > 0
            ? t('hint')
            : ''
  $('footer').hidden = ai
  $('#guide').classList.toggle('high', pt[1] + innerHeight * 0.078 > innerHeight - safe.bottom - 119)
  put('#guide', ai ? '' : tip)
  if (ai) $('#finger').style.bottom = '35%'
  display?.frame()
}
function tick(dt) {
  noticeTime = Math.max(0, noticeTime - dt)
  if (phase === 'gate') {
    transition -= dt
    g.time += dt
    g.p.roll += dt * 22
    g.p.s += dt * 11
    g.p.y = Math.max(0, g.p.y - dt * 7)
    if (transition <= 0) {
      stage++
      loadHeat()
      reveal = 0.29
      begin()
      notify(displayTitle(), 1.12)
    }
    return
  }
  if (phase !== 'race') return
  if (reveal > 0) {
    reveal = Math.max(0, reveal - dt)
    if (!reveal) $('#flash').style.opacity = 0
  }
  guideTime = Math.max(0, guideTime - dt)
  const axis = ai ? 0 : axisValue()
  const before = segment(g.road.stops, g.p.s)
  step(
    g,
    ai ? null : { axis: drag ? undefined : axis, target: drag?.target, jump: jump > 0, boost },
    dt,
    soundEvent,
  )
  const after = segment(g.road.stops, g.p.s)
  if (after !== before) {
    if (mode === 1) splits.push(Math.round(g.time * 1000))
    audio.portal(g.road.stops[after].id)
    if (!ai) platform?.shell.haptic?.impact('light')
  }
  jump = g.p.y > 0 ? 0 : jump - dt
  boost = false
  if (ai) {
    if (g.time >= 29.65 || liveScore() >= 1600 || g.p.finish) reset()
    return
  }
  if (mode === 1 && Math.floor(g.time * 8) >= path.length / 4) path += pack(g.p)
  if (g.p.finish) mode === 3 ? sprintFinish() : finishHeat()
}
function frame(now) {
  requestAnimationFrame(frame)
  if (!ready || !running || document.hidden || contextLost) return
  if (!dirty && now - last < interval - 0.6) return
  const elapsed = Math.max(0, now - last)
  last = now
  if (menu === 'vote' && padTargets) {
    arena.draw(Math.min(elapsed / 1000, 0.1), safe, room.delay)
    display?.frame()
    dirty = false
    return
  }
  if (!dirty && (menu || phase === 'start')) return
  if (!menu && phase === 'race' && elapsed > 0) {
    const late = elapsed > Math.max(26, interval * 1.35)
    slow = clamp(slow + (late ? (elapsed > 95 ? 6 : 1) : -0.45), 0, 22)
    stable = late ? 0 : stable + elapsed
    if (slow >= 21 && Math.max(quality, adaptive) < 3) {
      adaptive = Math.min(3, Math.max(quality, adaptive) + (elapsed > 95 ? 2 : 1))
      slow = 0
      resize()
    } else if (adaptive > 0 && stable > 7000) {
      adaptive--
      stable = 0
      resize()
    }
  }
  const dt = Math.min(elapsed / 1000, 0.12)
  if (!menu) {
    if ((drag || keys.size) && phase === 'race') activity()
    if (mode === 3 && room?.online && phase === 'race') {
      noticeTime = Math.max(0, noticeTime - dt)
      if (project(g, room, dt, soundEvent)) audio.portal(g.road.stops[g.p.section].id)
      if (g.p.finish) sprintFinish()
    } else {
      lag += dt
      while (lag >= 1 / 120) {
        lag -= 1 / 120
        tick(1 / 120)
      }
    }
    if (phase === 'race') audio.tick(g)
  }
  draw(dt)
  dirty = false
}
function start() {
  if (ready) return
  view = makeView(canvas)
  syncDisplay(display?.read())
  display?.onChange(syncDisplay)
  const at = ai ? null : (checkpoint ?? (!feed ? profile.continue : null))
  reset(0, at?.cup || 0, at)
  syncText()
  draw()
  ready = true
  last = performance.now()
  beat('ready')
  // Menu and race state must still reach the host while graphics work
  // (including another game's warm-up) is holding up animation frames.
  if (feed)
    setInterval(() => {
      if (running && !document.hidden) beat()
    }, 480)
  requestAnimationFrame(frame)
}
window.xdI18n.onLocaleChange(() => (ready ? syncText() : start()))
window.xdI18n.ready.then(start, () => {})
