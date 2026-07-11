import { useEffect, useMemo, useRef, useState } from 'react'
import './style.css'

const GOOGLE_SHEETS_API_URL = import.meta.env.VITE_GOOGLE_SHEETS_API_URL?.trim()

const files = import.meta.glob('./legacy/*.html', { eager: true, query: '?raw', import: 'default' })

const pageNames = Object.fromEntries(
  Object.entries(files).map(([path, html]) => [path.split('/').pop().replace('.html', ''), html]),
)

const gallerySvgTemplates = {
  ceremony: `<svg viewBox="0 0 24 24" fill="none" stroke="var(--primary)" stroke-width="1.5"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg>`,
  team: `<svg viewBox="0 0 24 24" fill="none" stroke="var(--primary)" stroke-width="1.5"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  toss: `<svg viewBox="0 0 24 24" fill="none" stroke="var(--primary)" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><path d="M12 6v6m0 0v6m0-6h6m-6 0H6"/></svg>`,
  action: `<svg viewBox="0 0 24 24" fill="none" stroke="var(--primary)" stroke-width="1.5"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><path d="M8 21h8M12 17v4"/></svg>`,
  fans: `<svg viewBox="0 0 24 24" fill="none" stroke="var(--primary)" stroke-width="1.5"><path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/></svg>`,
  boundary: `<svg viewBox="0 0 24 24" fill="none" stroke="var(--primary)" stroke-width="1.5"><circle cx="12" cy="12" r="8"/><path d="M12 2v20M2 12h20"/></svg>`,
  catch: `<svg viewBox="0 0 24 24" fill="none" stroke="var(--primary)" stroke-width="1.5"><path d="M18 11h-2.58l2.51-2.51A1 1 0 0 0 16.5 7L12 11.5 7.5 7a1 1 0 0 0-1.42 1.42L8.59 11H6a3 3 0 0 0-3 3v1a4 4 0 0 0 4 4h10a4 4 0 0 0 4-4v-1a3 3 0 0 0-3-3z"/></svg>`,
  wicket: `<svg viewBox="0 0 24 24" fill="none" stroke="var(--primary)" stroke-width="1.5"><path d="M6 3v18M12 3v18M18 3v18M3 6h18"/></svg>`,
  player: `<svg viewBox="0 0 24 24" fill="none" stroke="var(--primary)" stroke-width="1.5"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  highlights: `<svg viewBox="0 0 24 24" fill="none" stroke="var(--primary)" stroke-width="1.5"><path d="M23 7l-7 5 7 5V7zM1 5h14v14H1V5z"/></svg>`,
  final: `<svg viewBox="0 0 24 24" fill="none" stroke="var(--primary)" stroke-width="1.5"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.45 1-1 1H4v2h16v-2h-5c-.55 0-1-.45-1-1v-2.34c3.38-.45 6-3.34 6-6.83V5H4v2.83c0 3.49 2.62 6.38 6 6.83z"/></svg>`,
}

function getPageFromHash() {
  const page = window.location.hash.replace('#', '') || 'index'
  return pageNames[page] ? page : 'index'
}

function preparePage(html) {
  const styles = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)]
    .map((match) => match[1])
    .join('\n')

  const body = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? html

  const prepared = body
    .replace(/href="([a-z]+)\.html"/gi, 'href="#$1"')
    .replace(
      /<div class="gallery-card"\s+onclick="openLightbox\('([^']*)',\s*'([^']*)'\)"/gi,
      '<div class="gallery-card" data-lightbox-caption="$1" data-lightbox-type="$2"',
    )
    .replace(/onclick="sortTable\((\d+)\)"/gi, ' data-sort-col="$1"')
    .replace(/onclick="filterTeams\('([^']*)'\)"/gi, ' data-filter-dept="$1"')
    .replace(/onclick="filterMatches\('([^']*)'\)"/gi, ' data-filter-stage="$1"')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/\s(?:onclick|onsubmit|oninput)="[^"]*"/gi, '')

  return styles ? `<style>${styles}</style>${prepared}` : prepared
}

function getSquadForTeam(captainName) {
  return [
    `${captainName} (C) 🏏`,
    'Rahul Sen (VC) 🎯',
    'Aarav Patel 🏏',
    'Ishaan Verma 🎯',
    'Vivaan Shah 🧤',
    'Aditya Nair 🏏',
    'Arjun Mehta 🏏',
    'Sai Reddy 🎯',
    'Reyansh Deshmukh 🎯',
    'Vihaan Joshi 🏏',
    'Dhruv Malhotra 🎯',
  ]
}

async function getRegisteredTeams() {
  if (!GOOGLE_SHEETS_API_URL) {
    throw new Error('Google Sheets API URL is not configured.')
  }

  const response = await fetch('http://localhost:5000/api/teams')
  if (!response.ok) throw new Error('Could not load registered teams.')

  const result = await response.json()
  if (!result.success) throw new Error(result.message || 'Could not load registered teams.')
  return result.teams || []
}

async function saveRegisteredTeam(team) {
  if (!GOOGLE_SHEETS_API_URL) {
    throw new Error('Google Sheets API URL is not configured.')
  }

 const response = await fetch('http://localhost:5000/api/teams', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json'
  },
  body: JSON.stringify(team),
})
  if (!response.ok) throw new Error('Could not save the registration.')

  const result = await response.json()
  if (!result.success) throw new Error(result.message || 'Could not save the registration.')
}

function loadRegisteredTeams(root, registeredTeams) {
  const grid = root.querySelector('.team-grid')
  if (!grid) return

  grid.querySelectorAll('.team-card[data-registered]').forEach((card) => card.remove())

  registeredTeams.forEach((team, index) => {
    const card = document.createElement('div')
    card.className = 'team-card'
    card.setAttribute('data-dept', team.department.toLowerCase())
    card.setAttribute('data-registered', 'true')
    card.__teamData = {
      ...team,
      roster: Array.isArray(team.roster) ? team.roster : String(team.roster || '').split('\n').filter(Boolean),
    }

    const initials = team.department.substring(0, 2).toUpperCase()
    card.innerHTML = `
      <svg viewBox="0 0 100 100" class="team-logo-svg">
        <circle cx="50" cy="50" r="45" fill="rgba(0, 230, 118, 0.08)" stroke="var(--primary)" stroke-width="3"/>
        <text x="50" y="57" font-size="22" font-family="Outfit" text-anchor="middle" fill="white" font-weight="bold">${initials}-${index + 17}</text>
      </svg>
      <h3>${team.teamName}</h3>
      <p><strong>Captain:</strong> ${team.captainName}</p>
      <p>Department: ${team.department}</p>
    `
    grid.appendChild(card)
  })
}

function updateNavActiveState(root, page) {
  root.querySelectorAll('nav a').forEach((link) => {
    const href = link.getAttribute('href')?.replace('#', '') || ''
    link.classList.toggle('active', href === page)
  })
}

export default function App() {
  const [page, setPage] = useState(getPageFromHash)
  const sortDirectionRef = useRef({})
  const markup = useMemo(() => preparePage(pageNames[page]), [page])

  useEffect(() => {
    const onHashChange = () => setPage(getPageFromHash())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  useEffect(() => {
    const root = document.getElementById('legacy-page')
    if (!root) return

    let cancelled = false

    updateNavActiveState(root, page)

    if (page === 'teams') {
      getRegisteredTeams()
        .then((teams) => {
          if (!cancelled) loadRegisteredTeams(root, teams)
        })
        .catch((error) => console.error(error))
    }

    let countdownTimer
    if (page === 'index') {
      const countdownDate = new Date('July 12, 2026 10:00:00').getTime()
      countdownTimer = window.setInterval(() => {
        const now = Date.now()
        const distance = countdownDate - now
        const daysEl = root.querySelector('#days')
        const hoursEl = root.querySelector('#hours')
        const minutesEl = root.querySelector('#minutes')
        const secondsEl = root.querySelector('#seconds')
        const container = root.querySelector('.countdown-container')

        if (!daysEl || !hoursEl || !minutesEl || !secondsEl) return

        if (distance < 0) {
          window.clearInterval(countdownTimer)
          if (container) {
            container.innerHTML =
              "<h3 style='color: var(--primary); font-family: var(--font-heading); font-size: 1.5rem; margin-top: 15px;'>🏆 The Tournament is Now Live!</h3>"
          }
          return
        }

        const days = Math.floor(distance / (1000 * 60 * 60 * 24))
        const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60))
        const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60))
        const seconds = Math.floor((distance % (1000 * 60)) / 1000)

        daysEl.textContent = days.toString().padStart(2, '0')
        hoursEl.textContent = hours.toString().padStart(2, '0')
        minutesEl.textContent = minutes.toString().padStart(2, '0')
        secondsEl.textContent = seconds.toString().padStart(2, '0')
      }, 1000)
    }

    const filterItems = (selector, attribute, value, activeButton) => {
      root.querySelectorAll('.filter-btn').forEach((button) => button.classList.remove('active'))
      activeButton?.classList.add('active')
      root.querySelectorAll(selector).forEach((item) => {
        item.style.display = value === 'all' || item.getAttribute(attribute) === value ? 'block' : 'none'
      })
    }

    const showSquadDrawer = (teamName, captainName, roster) => {
      const drawer = root.querySelector('#squadDrawer')
      if (!drawer) return

      root.querySelector('#drawerTeamName').textContent = teamName
      root.querySelector('#drawerCaptain').textContent = `Captain: ${captainName}`

      const listContainer = root.querySelector('#drawerRosterList')
      listContainer.innerHTML = roster.map((player) => `<li>${player}</li>`).join('')
      drawer.classList.add('active')
    }

    const sortTable = (colIndex) => {
      const table = root.querySelector('#pointsTable')
      if (!table) return

      const tbody = table.querySelector('tbody')
      const rows = Array.from(tbody.querySelectorAll('tr'))
      const currentDir = sortDirectionRef.current[colIndex] || 'desc'
      const nextDir = currentDir === 'desc' ? 'asc' : 'desc'
      sortDirectionRef.current[colIndex] = nextDir

      rows.sort((a, b) => {
        let valA = a.cells[colIndex].textContent.trim().replace(/🥇|🥈|🥉/g, '').trim()
        let valB = b.cells[colIndex].textContent.trim().replace(/🥇|🥈|🥉/g, '').trim()
        const numA = parseFloat(valA)
        const numB = parseFloat(valB)

        if (!Number.isNaN(numA) && !Number.isNaN(numB)) {
          return nextDir === 'desc' ? numB - numA : numA - numB
        }

        return nextDir === 'desc' ? valB.localeCompare(valA) : valA.localeCompare(valB)
      })

      tbody.innerHTML = ''
      rows.forEach((row) => tbody.appendChild(row))
    }

    const openLightbox = (caption, type) => {
      const lightbox = root.querySelector('#lightbox')
      if (!lightbox) return

      root.querySelector('#lightbox-graphic').innerHTML = gallerySvgTemplates[type] || gallerySvgTemplates.action
      root.querySelector('#lightbox-caption').textContent = caption
      lightbox.classList.add('active')
    }

    const onClick = (event) => {
      const filterButton = event.target.closest('.filter-btn')
      if (filterButton) {
        const dept = filterButton.getAttribute('data-filter-dept')
        const stage = filterButton.getAttribute('data-filter-stage')

        if (page === 'teams' && dept) {
          filterItems('.team-card', 'data-dept', dept, filterButton)
        } else if (page === 'fixtures' && stage) {
          filterItems('.fixture', 'data-stage', stage, filterButton)
        } else {
          const label = filterButton.textContent.trim().toLowerCase()
          if (page === 'teams') {
            const value = label.includes('all')
              ? 'all'
              : label.includes('computer')
                ? 'computer'
                : label.includes('chemical')
                  ? 'chemical'
                  : label.includes('aids')
                    ? 'aids'
                    : label.includes('extc')
                      ? 'extc'
                      : label === 'it'
                        ? 'it'
                        : 'all'
            filterItems('.team-card', 'data-dept', value, filterButton)
          }
          if (page === 'fixtures') {
            const value = label.includes('all') ? 'all' : label.includes('league') ? 'league' : label.includes('playoff') ? 'playoff' : 'all'
            filterItems('.fixture', 'data-stage', value, filterButton)
          }
        }
      }

      const sortHeader = event.target.closest('[data-sort-col]')
      if (page === 'points' && sortHeader) {
        sortTable(Number(sortHeader.getAttribute('data-sort-col')))
      }

      const galleryCard = event.target.closest('.gallery-card')
      if (page === 'gallery' && galleryCard) {
        openLightbox(
          galleryCard.getAttribute('data-lightbox-caption') || 'Gallery',
          galleryCard.getAttribute('data-lightbox-type') || 'action',
        )
      }

      const teamCard = event.target.closest('.team-card')
      if (page === 'teams' && teamCard && !event.target.closest('.filter-btn')) {
        const teamName = teamCard.querySelector('h3')?.textContent || 'Team'
        const captainParagraph = teamCard.querySelector('p')
        const captain = captainParagraph?.textContent.replace('Captain:', '').trim() || 'Captain'

        const roster = teamCard.__teamData?.roster || getSquadForTeam(captain)
        showSquadDrawer(teamName, captain, roster)
      }

      if (event.target.closest('.close-btn') || event.target.classList.contains('lightbox')) {
        event.target.closest('.lightbox')?.classList.remove('active')
      }

      if (page === 'register' && event.target.closest('#successOverlay .btn')) {
        root.querySelector('#successOverlay')?.classList.remove('active')
        window.location.hash = '#index'
      }
    }

    const onInput = (event) => {
      if (event.target.id !== 'teamSearch') return
      const query = event.target.value.toUpperCase()
      root.querySelectorAll('#pointsTable tbody tr').forEach((row) => {
        const teamCell = row.cells[1]
        if (!teamCell) return
        row.style.display = teamCell.textContent.toUpperCase().includes(query) ? '' : 'none'
      })
    }

    const onSubmit = async (event) => {
      if (event.target.id !== 'registrationForm') return
      event.preventDefault()

      root.querySelectorAll('.form-error').forEach((error) => {
        error.style.display = 'none'
      })

      const value = (id) => root.querySelector(`#${id}`)?.value.trim() || ''
      const teamName = value('teamName')
      const department = value('department')
      const captainName = value('captainName')
      const contactNumber = value('contactNumber')
      const emailAddress = value('emailAddress')
      const players = value('roster').split('\n').filter((player) => player.trim())

      let isValid = true
      const showError = (id) => {
        const error = root.querySelector(`#error-${id}`)
        if (error) error.style.display = 'block'
        isValid = false
      }

      if (!teamName) showError('teamName')
      if (!department) showError('department')
      if (!captainName) showError('captainName')
      if (!/^[0-9+() -]{10,15}$/.test(contactNumber)) showError('contactNumber')
      if (!/^\S+@\S+\.\S+$/.test(emailAddress)) showError('emailAddress')
      if (players.length < 11) {
        const rosterError = root.querySelector('#error-roster')
        if (rosterError) {
          rosterError.textContent = `Roster must contain at least 11 players. Current: ${players.length} player(s).`
          rosterError.style.display = 'block'
        }
        isValid = false
      }

      if (!isValid) return

      const team = {
        teamName,
        department,
        captainName,
        contactNumber,
        emailAddress,
        roster: players,
      }

      const submitButton = event.target.querySelector('button[type="submit"]');
      if(submitButton){submitButton.disabled=true;submitButton.textContent='Registering...';}
      try {
        const existing=await getRegisteredTeams();
        if(existing.some(t=>String(t.teamName).trim().toLowerCase()===teamName.toLowerCase())) throw new Error('A team with this name is already registered.');
        await saveRegisteredTeam(team)
      } catch (error) {
        console.error(error)
        window.alert(`Registration could not be saved: ${error.message}`)
        if(submitButton){submitButton.disabled=false;submitButton.textContent='Register';}
        return
      }
      if(submitButton){submitButton.disabled=false;submitButton.textContent='Register';}

      const successOverlay = root.querySelector('#successOverlay')
      const successMessage = root.querySelector('#successMessage')
      if (successMessage) {
        successMessage.textContent = `Your team "${teamName}" representing ${department} Department has been successfully registered.`
      }
      successOverlay?.classList.add('active')
      event.target.reset()
    }

    root.addEventListener('click', onClick)
    root.addEventListener('input', onInput)
    root.addEventListener('submit', onSubmit)

    return () => {
      cancelled = true
      window.clearInterval(countdownTimer)
      root.removeEventListener('click', onClick)
      root.removeEventListener('input', onInput)
      root.removeEventListener('submit', onSubmit)
    }
  }, [page])

  return <div id="legacy-page" dangerouslySetInnerHTML={{ __html: markup }} />
}
