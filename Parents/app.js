// =========================================================================
// 1. SUPABASE CONNECTION ("BasketballComm" schema)
// =========================================================================
const SUPABASE_URL = 'https://apgfskdxexlyyavmhdlg.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_rvwuan8wg1tyegGFSt2jMA_E1CJaM5L';

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  db: { schema: 'BasketballComm' }
});

// =========================================================================
// 2. APPLICATION STATE & FORMATTERS
// =========================================================================
const state = {
  team: {
    team_name: 'Winter 2026 Basketball Team Info',
    division_label: '3rd–4th Grade',
    coach_name: 'Dan Schuler',
    coach_role: 'Head Coach',
    coach_email: 'Schuler314@gmail.com',
    coach_phone: '(864) 293-0732',
    league_contact_name: 'Tripp Melton',
    league_contact_role: 'League Information',
    league_venue: 'Holly Springs Baptist Church',
    league_address: '251 Hannon Rd, Inman, SC 29349',
    league_phone: '(864) 473-9953',
    league_email: 'trippmelton55@gmail.com',
    ball_size: '28.5"',
    hoop_height: "10'"
  },
  news: [],
  events: [],
  activities: [],
  rules: [],
  activeView: 'home',
  schedType: 'all',
  schedTime: 'upcoming',
  actCategory: 'All'
};

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toast.classList.remove('show'), 2600);
}

function formatDisplayDate(isoStr) {
  if (!isoStr) return '';
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return '';
  return `${MONTHS_SHORT[dt.getMonth()]} ${dt.getDate()}, ${dt.getFullYear()}`;
}

function formatEventDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return `${DAYS_SHORT[dt.getDay()]}, ${MONTHS_SHORT[dt.getMonth()]} ${d}, ${y}`;
}

function formatTime12(timeStr) {
  if (!timeStr) return '';
  const [hStr, mStr] = timeStr.split(':');
  let h = parseInt(hStr, 10);
  const m = mStr || '00';
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m} ${ampm}`;
}

function getEventEndDateObj(ev) {
  const [y, m, d] = ev.event_date.split('-').map(Number);
  const endParts = (ev.end_time || ev.start_time || '23:59').split(':').map(Number);
  return new Date(y, m - 1, d, endParts[0] || 23, endParts[1] || 59, 0);
}

function buildMapsUrl(address) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

function digitsOnly(phone) {
  return String(phone || '').replace(/\D/g, '');
}

// =========================================================================
// 3. DAY / NIGHT THEME TOGGLE (EXPLICIT OVERRIDE FOR MOBILE BROWSERS)
// =========================================================================
function syncThemeUI(theme) {
  const icon = document.getElementById('themeIcon');
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (icon) icon.textContent = theme === 'dark' ? '☀️' : '🌙';
  if (metaTheme) metaTheme.setAttribute('content', theme === 'dark' ? '#080d19' : '#0f172a');
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') || 'light';
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('bb_parent_theme', next);
  syncThemeUI(next);
  showToast(next === 'dark' ? 'Night mode on' : 'Day mode on');
}

// =========================================================================
// 4. VIEW NAVIGATION (BOTTOM TABS + DESKTOP TABS + QUICK TILES)
// =========================================================================
function switchView(viewName) {
  if (!viewName) return;
  const alreadyActive = state.activeView === viewName;
  state.activeView = viewName;

  document.querySelectorAll('.app-view').forEach(sec => {
    sec.classList.toggle('active', sec.id === `view-${viewName}`);
  });

  document.querySelectorAll('.bottom-tab, .nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === viewName);
  });

  window.scrollTo({ top: 0, behavior: alreadyActive ? 'smooth' : 'auto' });
}

// =========================================================================
// 5. LOAD LIVE DATA FROM SUPABASE (WITH LOCAL JSON FALLBACK)
// =========================================================================
async function loadData() {
  try {
    const [teamRes, newsRes, eventsRes, actRes, rulesRes] = await Promise.all([
      db.from('team_info').select('*').eq('id', 1).maybeSingle(),
      db.from('coach_news').select('*').order('created_at', { ascending: false }),
      db.from('events').select('*').order('event_date', { ascending: true }).order('start_time', { ascending: true }),
      db.from('activities')
        .select('*')
        .eq('is_published', true)
        .order('published_at', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false }),
      db.from('rules_guide').select('*').order('sort_order', { ascending: true })
    ]);

    if (teamRes.error && newsRes.error && eventsRes.error) {
      throw new Error('Supabase unreachable');
    }

    if (teamRes.data) state.team = { ...state.team, ...teamRes.data };
    state.news = newsRes.data || [];
    state.events = eventsRes.data || [];
    state.activities = actRes.data || [];
    state.rules = rulesRes.data || [];
  } catch (err) {
    console.warn('Falling back to ./data.json:', err);
    try {
      const res = await fetch('./data.json');
      if (res.ok) {
        const fallback = await res.json();
        if (fallback.team_info) state.team = { ...state.team, ...fallback.team_info };
        state.news = fallback.coach_news || [];
        state.events = fallback.events || [];
        state.activities = (fallback.activities || []).filter(a => a.is_published);
        state.rules = fallback.rules_guide || [];
      }
    } catch (_) {
      // Keep defaults if offline
    }
  }

  renderAll();
}

// =========================================================================
// 6. RENDER FUNCTIONS
// =========================================================================
function renderAll() {
  renderHeaderAndCounts();
  renderHome();
  renderSchedule();
  renderActivities();
  renderRules();
  renderContacts();
}

function renderHeaderAndCounts() {
  document.getElementById('teamTitle').textContent = state.team.team_name;
  document.getElementById('teamDivision').textContent = `${state.team.division_label} Division`;
  document.getElementById('desktopActCount').textContent = state.activities.length;
  document.getElementById('mobileActCount').textContent = state.activities.length;
  document.getElementById('ruleBallSize').textContent = state.team.ball_size || '28.5"';
  document.getElementById('ruleHoopHeight').textContent = state.team.hoop_height || "10'";
}

// --- VIEW 1: HOME (LATEST NEWS + NEXT UP + PAST COACH NEWS) ---
function renderHome() {
  // Latest News Hero
  const latest = state.news[0];
  if (latest) {
    document.getElementById('latestNewsDate').textContent = formatDisplayDate(latest.created_at);
    document.getElementById('latestNewsBody').textContent = latest.body;
  } else {
    document.getElementById('latestNewsDate').textContent = 'Season Info';
    document.getElementById('latestNewsBody').textContent =
      'Welcome to the team page! Check the Schedule tab for upcoming games and practices.';
  }

  // Next Up (Only the next 1 Game + next 1 Practice so Past News stays visible above the fold)
  const now = new Date();
  const upcoming = state.events.filter(ev => getEventEndDateObj(ev) >= now);
  const nextGame = upcoming.find(ev => ev.event_type === 'game');
  const nextPractice = upcoming.find(ev => ev.event_type === 'practice');
  const nextItems = [nextGame, nextPractice]
    .filter(Boolean)
    .sort((a, b) => (a.event_date + a.start_time).localeCompare(b.event_date + b.start_time));

  const nextContainer = document.getElementById('nextUpContainer');
  if (nextItems.length === 0) {
    nextContainer.innerHTML = `<div class="empty-box">No upcoming games or practices on the calendar right now.</div>`;
  } else {
    nextContainer.innerHTML = nextItems.map(ev => {
      const isGame = ev.event_type === 'game';
      const title = isGame
        ? `Game${ev.opponent ? ' vs. ' + escapeHtml(ev.opponent) : ''} (${escapeHtml(ev.court_or_venue)})`
        : `Practice • ${escapeHtml(ev.court_or_venue)}`;

      return `
        <div class="next-up-item ${isGame ? '' : 'is-practice'}">
          <div class="next-up-top">
            <span class="badge ${isGame ? 'badge-game' : 'badge-practice'}">
              ${isGame ? 'Next Game' : 'Next Practice'}
            </span>
          </div>
          <div class="next-up-title">${title}</div>
          <div class="next-up-meta">
            ${escapeHtml(formatEventDate(ev.event_date))} • ${escapeHtml(formatTime12(ev.start_time))} – ${escapeHtml(formatTime12(ev.end_time))}
          </div>
          <div class="next-up-actions">
            <a href="${buildMapsUrl(ev.address)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">
              Directions &nearr;
            </a>
            <button type="button" class="btn btn-outline btn-sm" data-ics-id="${escapeHtml(ev.id)}">
              + Calendar
            </button>
          </div>
        </div>
      `;
    }).join('');
  }

  // Past Coach News Stack
  const pastNews = state.news.slice(1);
  document.getElementById('pastNewsCount').textContent =
    pastNews.length > 0 ? `${pastNews.length} previous` : '';

  const pastContainer = document.getElementById('pastNewsList');
  if (pastNews.length === 0) {
    pastContainer.innerHTML = `<div class="empty-box">No earlier announcements yet.</div>`;
  } else {
    pastContainer.innerHTML = pastNews.map(item => `
      <article class="past-news-item">
        <div class="past-news-date">${escapeHtml(formatDisplayDate(item.created_at))}</div>
        <div class="past-news-text">${escapeHtml(item.body)}</div>
      </article>
    `).join('');
  }
}

// --- VIEW 2: SCHEDULE ---
function renderSchedule() {
  const now = new Date();
  const list = document.getElementById('scheduleList');

  const filtered = state.events.filter(ev => {
    if (state.schedType !== 'all' && ev.event_type !== state.schedType) return false;
    const isUpcoming = getEventEndDateObj(ev) >= now;
    return state.schedTime === 'upcoming' ? isUpcoming : !isUpcoming;
  });

  if (state.schedTime === 'past') {
    filtered.reverse();
  }

  if (filtered.length === 0) {
    list.innerHTML = `<div class="empty-box">No ${state.schedTime} ${state.schedType === 'all' ? 'events' : state.schedType + 's'} found.</div>`;
    return;
  }

  list.innerHTML = filtered.map(ev => {
    const isGame = ev.event_type === 'game';
    const title = isGame
      ? `Game${ev.opponent ? ' vs. ' + escapeHtml(ev.opponent) : ''} (${escapeHtml(ev.court_or_venue)})`
      : `Practice • ${escapeHtml(ev.court_or_venue)}`;

    return `
      <article class="event-card ${isGame ? 'game' : 'practice'}">
        <div class="event-card-top">
          <span class="badge ${isGame ? 'badge-game' : 'badge-practice'}">${isGame ? 'Game' : 'Practice'}</span>
        </div>
        <h3 class="event-title">${title}</h3>
        <div class="event-datetime">
          ${escapeHtml(formatEventDate(ev.event_date))} • ${escapeHtml(formatTime12(ev.start_time))} – ${escapeHtml(formatTime12(ev.end_time))}
        </div>
        <div class="muted-caption">${escapeHtml(ev.address)}</div>
        <div class="event-actions">
          <a href="${buildMapsUrl(ev.address)}" target="_blank" rel="noopener noreferrer" class="btn btn-blue btn-sm">
            Google Maps &nearr;
          </a>
          <button type="button" class="btn btn-outline btn-sm" data-ics-id="${escapeHtml(ev.id)}">
            + Add to Calendar
          </button>
        </div>
      </article>
    `;
  }).join('');
}

// --- VIEW 3: 5-10 MINUTE ACTIVITIES ---
function renderActivities() {
  const categories = ['All', ...new Set(state.activities.map(a => a.category).filter(Boolean))];
  if (!categories.includes(state.actCategory)) state.actCategory = 'All';

  document.getElementById('activityCategoryFilters').innerHTML = categories.map(cat => `
    <button
      type="button"
      class="filter-chip ${state.actCategory === cat ? 'active' : ''}"
      data-act-cat="${escapeHtml(cat)}"
    >
      ${escapeHtml(cat)}
    </button>
  `).join('');

  const filtered = state.actCategory === 'All'
    ? state.activities
    : state.activities.filter(a => a.category === state.actCategory);

  const grid = document.getElementById('activitiesList');
  if (filtered.length === 0) {
    grid.innerHTML = `<div class="empty-box" style="grid-column: 1 / -1;">No activities posted in this category yet.</div>`;
    return;
  }

  const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;
  const nowMs = Date.now();

  grid.innerHTML = filtered.map(act => {
    const pubDate = act.published_at ? new Date(act.published_at) : null;
    const isRecent = pubDate && !Number.isNaN(pubDate.getTime()) && (nowMs - pubDate.getTime()) < fourteenDaysMs;
    const steps = Array.isArray(act.steps) ? act.steps : [];

    return `
      <article class="drill-card">
        <div class="drill-meta-row">
          <div style="display: flex; flex-wrap: wrap; gap: 6px; align-items: center;">
            <span class="badge badge-practice">${escapeHtml(act.category)}</span>
            ${isRecent ? `<span class="badge badge-new">New</span>` : ''}
          </div>
          <span class="muted-caption">
            ${pubDate ? `Added ${escapeHtml(formatDisplayDate(act.published_at))}` : escapeHtml(act.duration_label)}
          </span>
        </div>

        <h3 class="drill-title">${escapeHtml(act.title)}</h3>
        <p class="drill-summary">${escapeHtml(act.summary)}</p>
        <div class="drill-equip">Equipment: ${escapeHtml(act.equipment)} • ${escapeHtml(act.duration_label)}</div>

        ${steps.length > 0 ? `
          <details class="drill-details">
            <summary>Tap for Step-by-Step Instructions (${steps.length} steps) &#9662;</summary>
            <ol class="drill-steps">
              ${steps.map(s => `<li>${escapeHtml(s)}</li>`).join('')}
            </ol>
            ${act.coaching_cue ? `
              <div class="coach-cue-box">
                <strong>Coach Cue:</strong> ${escapeHtml(act.coaching_cue)}
              </div>
            ` : ''}
          </details>
        ` : ''}

        ${act.youtube_url ? `
          <a href="${escapeHtml(act.youtube_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm" style="margin-top: auto;">
            Watch Short Demo Video &nearr;
          </a>
        ` : ''}
      </article>
    `;
  }).join('');
}

// --- VIEW 4: RULES ---
function renderRules() {
  const list = document.getElementById('rulesList');
  if (state.rules.length === 0) {
    list.innerHTML = `<div class="empty-box">Rule guide details will be posted soon.</div>`;
    return;
  }

  list.innerHTML = state.rules.map(rule => {
    const bullets = Array.isArray(rule.bullets) ? rule.bullets : [];
    return `
      <article class="rule-card">
        <div class="event-card-top" style="margin-bottom: 6px;">
          <h3 class="event-title">${escapeHtml(rule.title)}</h3>
          ${rule.badge_text ? `<span class="badge badge-game">${escapeHtml(rule.badge_text)}</span>` : ''}
        </div>
        <p class="drill-summary">${escapeHtml(rule.summary)}</p>
        ${bullets.length > 0 ? `
          <ul class="rule-bullets">
            ${bullets.map(b => `<li>${escapeHtml(b)}</li>`).join('')}
          </ul>
        ` : ''}
      </article>
    `;
  }).join('');
}

// --- VIEW 5: CONTACTS ---
function renderContacts() {
  const t = state.team;
  const coachDigits = digitsOnly(t.coach_phone);
  const leagueDigits = digitsOnly(t.league_phone);

  document.getElementById('contactsList').innerHTML = `
    <article class="contact-card">
      <div>
        <div class="contact-role">${escapeHtml(t.coach_role || 'Head Coach')}</div>
        <div class="contact-name">${escapeHtml(t.coach_name)}</div>
        <div class="muted-caption">${escapeHtml(t.coach_phone)} • ${escapeHtml(t.coach_email)}</div>
      </div>
      <div class="contact-actions">
        <a href="tel:${coachDigits}" class="btn btn-primary btn-sm">Call Coach</a>
        <a href="sms:${coachDigits}" class="btn btn-outline btn-sm">Text Coach</a>
        <a href="mailto:${escapeHtml(t.coach_email)}" class="btn btn-outline btn-sm">Email</a>
      </div>
    </article>

    <article class="contact-card">
      <div>
        <div class="contact-role">${escapeHtml(t.league_contact_role || 'League Information')}</div>
        <div class="contact-name">${escapeHtml(t.league_contact_name)}</div>
        <div class="muted-caption">${escapeHtml(t.league_phone)} • ${escapeHtml(t.league_email)}</div>
      </div>
      <div class="contact-actions">
        <a href="tel:${leagueDigits}" class="btn btn-blue btn-sm">Call League</a>
        <a href="mailto:${escapeHtml(t.league_email)}" class="btn btn-outline btn-sm">Email</a>
      </div>
    </article>

    <article class="contact-card">
      <div>
        <div class="contact-role">Home Gym &amp; Practice Court</div>
        <div class="contact-name">${escapeHtml(t.league_venue)}</div>
        <div class="muted-caption">${escapeHtml(t.league_address)}</div>
      </div>
      <div class="contact-actions">
        <a href="${buildMapsUrl(t.league_address)}" target="_blank" rel="noopener noreferrer" class="btn btn-blue btn-sm">
          Open in Google Maps &nearr;
        </a>
      </div>
    </article>
  `;
}

// =========================================================================
// 7. CALENDAR (.ICS) EXPORT
// =========================================================================
function toIcsTimestamp(dateStr, timeStr) {
  const cleanDate = dateStr.replace(/-/g, '');
  const parts = (timeStr || '17:00').split(':');
  const hh = (parts[0] || '17').padStart(2, '0');
  const mm = (parts[1] || '00').padStart(2, '0');
  return `${cleanDate}T${hh}${mm}00`;
}

function downloadIcs(eventsArray, filename) {
  if (!eventsArray || eventsArray.length === 0) {
    showToast('No events to export');
    return;
  }

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Winter 2026 Basketball//Team Schedule//EN',
    'CALSCALE:GREGORIAN'
  ];

  eventsArray.forEach(ev => {
    const isGame = ev.event_type === 'game';
    const summary = isGame
      ? `Basketball Game${ev.opponent ? ' vs ' + ev.opponent : ''} (${ev.court_or_venue})`
      : `Basketball Practice (${ev.court_or_venue})`;

    lines.push(
      'BEGIN:VEVENT',
      `UID:bb-2026-${ev.id}@schuler314.github.io`,
      `DTSTART:${toIcsTimestamp(ev.event_date, ev.start_time)}`,
      `DTEND:${toIcsTimestamp(ev.event_date, ev.end_time)}`,
      `SUMMARY:${summary}`,
      `LOCATION:${ev.address || state.team.league_address}`,
      'END:VEVENT'
    );
  });

  lines.push('END:VCALENDAR');

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  showToast('Calendar file downloaded!');
}

// =========================================================================
// 8. SHARE MODAL & EVENT LISTENERS
// =========================================================================
function openShareModal() {
  const shareUrl = window.location.href.split('#')[0];
  document.getElementById('shareUrlInput').value = shareUrl;
  document.getElementById('qrImage').src =
    `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(shareUrl)}`;
  document.getElementById('shareModal').classList.add('open');
}

document.getElementById('themeToggleBtn').addEventListener('click', toggleTheme);
document.getElementById('openShareBtn').addEventListener('click', openShareModal);
document.getElementById('closeShareBtn').addEventListener('click', () => {
  document.getElementById('shareModal').classList.remove('open');
});

document.getElementById('shareModal').addEventListener('click', (e) => {
  if (e.target.id === 'shareModal') {
    document.getElementById('shareModal').classList.remove('open');
  }
});

document.getElementById('copyUrlBtn').addEventListener('click', async () => {
  const url = document.getElementById('shareUrlInput').value;
  try {
    await navigator.clipboard.writeText(url);
    showToast('Link copied to clipboard!');
  } catch (_) {
    document.getElementById('shareUrlInput').select();
    document.execCommand('copy');
    showToast('Link copied!');
  }
});

document.getElementById('exportAllIcsBtn').addEventListener('click', () => {
  const now = new Date();
  const upcoming = state.events.filter(ev => getEventEndDateObj(ev) >= now);
  downloadIcs(upcoming.length > 0 ? upcoming : state.events, 'winter-2026-basketball.ics');
});

document.addEventListener('click', (e) => {
  // Navigation tabs & quick tiles
  const viewTrigger = e.target.closest('[data-view]');
  if (viewTrigger) {
    switchView(viewTrigger.dataset.view);
    return;
  }

  // Schedule type filter
  const typeBtn = e.target.closest('[data-sched-type]');
  if (typeBtn) {
    state.schedType = typeBtn.dataset.schedType;
    typeBtn.parentElement.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
    typeBtn.classList.add('active');
    renderSchedule();
    return;
  }

  // Schedule timeframe filter
  const timeBtn = e.target.closest('[data-sched-time]');
  if (timeBtn) {
    state.schedTime = timeBtn.dataset.schedTime;
    timeBtn.parentElement.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
    timeBtn.classList.add('active');
    renderSchedule();
    return;
  }

  // Activity category chip
  const catBtn = e.target.closest('[data-act-cat]');
  if (catBtn) {
    state.actCategory = catBtn.dataset.actCat;
    renderActivities();
    return;
  }

  // Single event .ics download
  const icsBtn = e.target.closest('[data-ics-id]');
  if (icsBtn) {
    const ev = state.events.find(item => String(item.id) === String(icsBtn.dataset.icsId));
    if (ev) downloadIcs([ev], `${ev.event_type}-${ev.event_date}.ics`);
  }
});

// Initialize theme icon & load Supabase data
syncThemeUI(document.documentElement.getAttribute('data-theme') || 'light');
loadData();
