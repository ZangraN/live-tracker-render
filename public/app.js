const addMatchBtn = document.getElementById('add-match-btn');
const sofascoreInput = document.getElementById('sofascore-url');
const accordionContainer = document.getElementById('accordion-container');
const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
const lineupAudio = new Audio('https://assets.mixkit.co/active_storage/sfx/2557/2557-preview.mp3');
const muteBtn = document.getElementById('mute-btn');
const volumeSlider = document.getElementById('volume-slider');

let matches = [];
let isMuted = false;

// RENDER: Using local Express proxy
const proxyBase = '/proxy?url=';

const currentTimeEl = document.getElementById('current-time');

function updateBelarusTime() {
    const now = new Date();
    const options = {
        timeZone: 'Europe/Minsk',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
    };
    const formatter = new Intl.DateTimeFormat('ru-RU', options);
    currentTimeEl.textContent = formatter.format(now);
}

updateBelarusTime();
setInterval(updateBelarusTime, 1000);

muteBtn.addEventListener('click', () => {
    isMuted = !isMuted;
    muteBtn.textContent = isMuted ? '🔇' : '🔊';
    audio.muted = isMuted;
    lineupAudio.muted = isMuted;
});

volumeSlider.addEventListener('input', (e) => {
    audio.volume = e.target.value;
    lineupAudio.volume = e.target.value;
});

window.addEventListener('DOMContentLoaded', () => {
    const saved = localStorage.getItem('tracked_matches');
    if (saved) {
        try {
            const urls = JSON.parse(saved);
            urls.forEach(u => addMatch(u));
        } catch (e) { }
    }
});

addMatchBtn.addEventListener('click', () => {
    const url = sofascoreInput.value.trim();
    if (!url) return;
    if (!url.includes('sofascore.com')) {
        alert('Please enter a valid Sofascore URL');
        return;
    }
    addMatch(url);
    sofascoreInput.value = '';
});

function addMatch(url) {
    let matchId = null;
    try {
        const idMatch = url.match(/id:(\d+)/);
        if (idMatch) matchId = idMatch[1];
    } catch (e) { console.error("Error parsing URL", e); }

    if (!matchId) {
        alert("Could not extract Match ID from URL. Please use the full URL ending with #id:12345");
        return;
    }

    if (matches.find(m => m.id === matchId)) {
        alert("Match already added!");
        return;
    }

    const match = {
        id: matchId,
        url: url,
        data: null,
        incidents: [],
        element: null,
        events: [],
        intervalId: null
    };

    const matchEl = document.createElement('div');
    matchEl.className = 'match-item';
    matchEl.dataset.id = matchId;
    match.lineupAvailable = false;

    matchEl.innerHTML = `
        <div class="match-header" onclick="toggleMatch('${matchId}', event)">
            <div class="match-info-group">
                <span class="match-number">#${matches.length + 1}</span>
                <span class="drag-handle" title="Drag to reorder">☰</span>
                <span class="teams">Loading...</span>
            </div>
            <div class="score-container">
                <div class="match-time-container">
                    <span class="match-time"></span>
                </div>
                <span class="score">- : -</span>
                <div class="new-event-indicator"></div>
                <div class="actions">
                    <button class="btn-icon btn-lineup disabled" onclick="downloadLineups('${matchId}', event)" title="Lineups not available" disabled>
                        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                    </button>
                    <button class="btn-delete" onclick="deleteMatch('${matchId}', event)" title="Remove Match">✕</button>
                </div>
            </div>
        </div>
        <div class="match-content">
            <div class="match-stats"></div>
            <ul class="event-list"></ul>
        </div>
    `;

    addDragListeners(matchEl);
    accordionContainer.appendChild(matchEl);
    match.element = matchEl;
    matches.push(match);
    updateMatchNumbers();
    saveMatches();

    fetchAndUpdateData(match);
    match.intervalId = setInterval(() => {
        fetchAndUpdateData(match);
        checkLineupAvailability(match);
    }, 30000);

    checkLineupAvailability(match);
    setInterval(() => updateMatchTime(match), 1000);
}

window.downloadLineups = async (id, event) => {
    if (event) event.stopPropagation();
    const btn = event.currentTarget;
    const originalContent = btn.innerHTML;
    try {
        btn.innerHTML = '...';
        const lineupsUrl = `https://api.sofascore.com/api/v1/event/${id}/lineups`;
        const res = await fetch(proxyBase + encodeURIComponent(lineupsUrl));
        if (!res.ok) throw new Error("Failed to fetch lineups");
        const data = await res.json();
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        a.download = `match-${id}-lineups.json`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        btn.innerHTML = `✓`;
        setTimeout(() => btn.innerHTML = originalContent, 2000);
    } catch (e) {
        console.error("Lineup download error", e);
        alert("Could not download lineups");
        btn.innerHTML = originalContent;
    }
};

window.toggleMatch = (id, event) => {
    if (event && (event.target.closest('.btn-delete') || event.target.closest('.btn-icon') || event.target.closest('.drag-handle'))) return;
    const match = matches.find(m => m.id === id);
    if (!match) return;
    const content = match.element.querySelector('.match-content');
    const indicator = match.element.querySelector('.new-event-indicator');
    content.classList.toggle('open');
    if (content.classList.contains('open')) {
        indicator.classList.remove('visible');
    }
};

window.deleteMatch = (id, event) => {
    event.stopPropagation();
    if (!confirm("Remove this match?")) return;
    const index = matches.findIndex(m => m.id === id);
    if (index > -1) {
        const match = matches[index];
        clearInterval(match.intervalId);
        match.element.remove();
        matches.splice(index, 1);
        updateMatchNumbers();
        saveMatches();
    }
};

let dragSrcEl = null;
function addDragListeners(item) {
    const header = item.querySelector('.match-header');
    header.addEventListener('mousedown', () => item.setAttribute('draggable', 'true'));
    header.addEventListener('mouseup', () => item.setAttribute('draggable', 'false'));
    item.addEventListener('dragstart', (e) => {
        dragSrcEl = item;
        e.dataTransfer.effectAllowed = 'move';
        item.classList.add('dragging');
    });
    item.addEventListener('dragover', (e) => {
        if (e.preventDefault) e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        return false;
    });
    item.addEventListener('dragenter', (e) => item.classList.add('over'));
    item.addEventListener('dragleave', (e) => item.classList.remove('over'));
    item.addEventListener('drop', (e) => {
        if (e.stopPropagation) e.stopPropagation();
        const destItem = e.target.closest('.match-item');
        if (dragSrcEl !== destItem && destItem) {
            const container = document.getElementById('accordion-container');
            const children = Array.from(container.children);
            const srcIndex = children.indexOf(dragSrcEl);
            const destIndex = children.indexOf(destItem);
            if (srcIndex < diffDestIndex) container.insertBefore(dragSrcEl, destItem.nextSibling);
            else container.insertBefore(dragSrcEl, destItem);
            updateMatchNumbers();
        }
        return false;
    });
    item.addEventListener('dragend', (e) => {
        item.classList.remove('dragging');
        item.classList.remove('over');
        document.querySelectorAll('.match-item').forEach(el => el.classList.remove('over'));
        item.setAttribute('draggable', 'false');
    });
}

async function fetchAndUpdateData(match) {
    try {
        const eventApiUrl = `https://api.sofascore.com/api/v1/event/${match.id}`;
        const incidentsApiUrl = `https://api.sofascore.com/api/v1/event/${match.id}/incidents`;
        const statsApiUrl = `https://api.sofascore.com/api/v1/event/${match.id}/statistics`;

        const [eventRes, incidentsRes, statsRes] = await Promise.all([
            fetch(proxyBase + encodeURIComponent(eventApiUrl)),
            fetch(proxyBase + encodeURIComponent(incidentsApiUrl)).catch(e => null),
            fetch(proxyBase + encodeURIComponent(statsApiUrl)).catch(e => null)
        ]);

        if (!eventRes.ok) {
            const errorText = await eventRes.text().catch(() => "No error body");
            throw new Error(`API Fetch failed: ${eventRes.status} - ${errorText.substring(0, 100)}`);
        }

        const eventData = await eventRes.json();
        const incidentsData = (incidentsRes && incidentsRes.ok) ? await incidentsRes.json() : { incidents: [] };
        let statsData = null;
        if (statsRes && statsRes.ok) statsData = await statsRes.json();

        match.data = eventData;
        updateMatchUI(match, eventData, incidentsData, statsData);
    } catch (e) {
        console.error("Fetch error", e);
        if (match.element) {
            const teamEl = match.element.querySelector('.teams');
            if (teamEl) teamEl.textContent = `Error: ${e.message}`;
        }
    }
}

function updateMatchUI(match, eventData, incidentsData, statsData) {
    if (!document.body.contains(match.element)) return;

    if (!eventData || !eventData.event) {
        console.error("Invalid data structure:", eventData);
        const header = match.element.querySelector('.match-header');
        header.querySelector('.teams').textContent = `Format Error: ${JSON.stringify(eventData).substring(0, 50)}...`;
        return;
    }

    const event = eventData.event;
    const incidents = incidentsData.incidents || [];
    const homeTeam = event.homeTeam ? event.homeTeam.name : "Unknown Home";
    const awayTeam = event.awayTeam ? event.awayTeam.name : "Unknown Away";
    const homeScore = (event.homeScore && event.homeScore.current !== undefined) ? event.homeScore.current : 0;
    const awayScore = (event.awayScore && event.awayScore.current !== undefined) ? event.awayScore.current : 0;
    const status = event.status ? event.status.description : "No status";

    const header = match.element.querySelector('.match-header');
    header.querySelector('.teams').textContent = `${homeTeam} - ${awayTeam} (${status})`;
    header.querySelector('.score').textContent = `${homeScore} - ${awayScore}`;

    if (statsData) renderStatistics(match, statsData);

    const importantTypes = ['goal', 'card', 'substitution', 'penalty', 'var', 'varDecision', 'missedPenalty'];
    const filteredIncidents = incidents.filter(inc =>
        importantTypes.includes(inc.incidentType) || (inc.incidentType === 'card' && inc.class === 'red')
    );

    const oldIds = new Set(match.events.map(e => e.id));
    const processedIncidents = filteredIncidents.map(inc => {
        let type = inc.incidentType;
        let time = inc.time + "'";
        if (inc.addedTime) time += `+${inc.addedTime}`;
        const isHome = inc.isHome;
        const sideClass = isHome ? 'home' : 'away';

        const getName = (p) => {
            if (!p) return null;
            const name = p.shortName || p.name || p.slug || 'Unknown';
            if (p.slug && p.id) return `<a href="https://www.sofascore.com/player/${p.slug}/${p.id}" target="_blank" class="player-link">${name}</a>`;
            return name;
        };

        const formatCamelCase = (str) => {
            if (!str) return '';
            return str.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase());
        };

        let title = '';
        let details = '';

        if (type === 'goal') {
            title = 'Goal';
            const scorer = getName(inc.player);
            if (inc.incidentClass === 'ownGoal' || inc.isOwnGoal) title = 'Own Goal';
            if (inc.fromPenalty) title = 'Penalty Goal';
            details = scorer ? `${scorer} (${inc.homeScore} - ${inc.awayScore})` : `(${inc.homeScore} - ${inc.awayScore})`;
        } else if (type === 'card') {
            title = `${inc.cardType || 'Card'}`;
            details = getName(inc.player) || '';
        } else if (type === 'substitution') {
            title = 'Substitution';
            const pIn = getName(inc.playerIn);
            const pOut = getName(inc.playerOut);
            details = (pIn && pOut) ? `In: ${pIn} <br> Out: ${pOut}` : "Player On/Off";
        } else if (type === 'penalty') {
            title = 'Penalty Awarded';
            details = getName(inc.player) || '';
        } else if (type === 'missedPenalty') {
            title = 'Missed Penalty';
            details = getName(inc.player) || '';
        } else if (type === 'var' || type === 'varDecision') {
            title = 'VAR';
            const info = inc.text || formatCamelCase(inc.incidentClass) || 'Review';
            const player = getName(inc.player);
            details = player ? `${info}<br>${player}` : info;
        }

        return { id: inc.id, time, type: capitalize(type), title, details, class: `${type} ${sideClass}` };
    });

    if (processedIncidents.length !== match.events.length) {
        const oldSize = match.events.length;
        match.events = [...processedIncidents];
        renderEvents(match, processedIncidents);
        if (oldSize > 0) notifyNewEvent(match);
    }
}

function renderEvents(match, events) {
    const list = match.element.querySelector('.event-list');
    list.innerHTML = '';
    events.forEach(evt => {
        const li = document.createElement('li');
        li.className = `event-item ${evt.class}`;
        li.innerHTML = `
            <div class="event-top">
                <span class="event-time">${evt.time}</span>
                <span class="event-title">${evt.title}</span>
            </div>
            <div class="event-details">${evt.details}</div>
        `;
        list.appendChild(li);
    });
}

function notifyNewEvent(match) {
    const indicator = match.element.querySelector('.new-event-indicator');
    const content = match.element.querySelector('.match-content');
    audio.play().catch(e => { });
    if (!content.classList.contains('open')) indicator.classList.add('visible');
}

function capitalize(str) {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
}

function renderStatistics(match, statsData) {
    const container = match.element.querySelector('.match-stats');
    if (!container || !statsData || !statsData.statistics) return;
    const allStats = statsData.statistics.find(s => s.period === 'ALL');
    if (!allStats) return;
    const desiredStats = ["Ball possession", "Total shots", "Shots on target", "Shots off target", "Blocked shots", "Corner kicks", "Offsides", "Fouls"];
    let foundStats = [];
    allStats.groups.forEach(g => {
        g.statisticsItems.forEach(item => {
            if (desiredStats.includes(item.name)) foundStats.push(item);
        });
    });
    foundStats.sort((a, b) => desiredStats.indexOf(a.name) - desiredStats.indexOf(b.name));
    if (foundStats.length === 0) return;
    let html = '';
    foundStats.forEach(stat => {
        let label = stat.name === "Corner kicks" ? "Corners" : stat.name;
        html += `
            <div class="stat-row">
                <span class="stat-value home">${stat.home}</span>
                <span class="stat-label">${label}</span>
                <span class="stat-value away">${stat.away}</span>
            </div>
        `;
    });
    container.innerHTML = html;
}

window.toggleViewMode = function () {
    const container = document.getElementById('accordion-container');
    const btn = document.getElementById('view-toggle-btn');
    container.classList.toggle('grid-view');
    const gridIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg>`;
    const listIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>`;
    if (container.classList.contains('grid-view')) {
        btn.innerHTML = listIcon;
        btn.title = "Switch to List View";
    } else {
        btn.innerHTML = gridIcon;
        btn.title = "Switch to Grid View";
    }
};

window.openBatchModal = () => document.getElementById('batch-modal').style.display = "block";
window.closeBatchModal = () => document.getElementById('batch-modal').style.display = "none";
window.onclick = (event) => {
    const modal = document.getElementById('batch-modal');
    if (event.target == modal) modal.style.display = "none";
};

window.processBatchImport = () => {
    const input = document.getElementById('batch-input');
    const urls = input.value.split('\n').map(u => u.trim()).filter(u => u);
    urls.forEach(url => addMatch(url));
    closeBatchModal();
    input.value = "";
};

function updateMatchNumbers() {
    document.querySelectorAll('.match-item').forEach((item, index) => {
        const numEl = item.querySelector('.match-number');
        if (numEl) numEl.textContent = `#${index + 1}`;
    });
}

function saveMatches() {
    localStorage.setItem('tracked_matches', JSON.stringify(matches.map(m => m.url)));
}

window.clearAllMatches = () => {
    if (!confirm("Clear ALL matches?")) return;
    matches.forEach(m => {
        clearInterval(m.intervalId);
        if (m.element) m.element.remove();
    });
    matches = [];
    saveMatches();
};

async function checkLineupAvailability(match) {
    if (match.lineupAvailable) return;
    try {
        const lineupsUrl = `https://api.sofascore.com/api/v1/event/${match.id}/lineups`;
        const res = await fetch(proxyBase + encodeURIComponent(lineupsUrl));
        if (res.ok) {
            const data = await res.json();
            if (data.confirmed) {
                match.lineupAvailable = true;
                const btn = match.element.querySelector('.btn-lineup');
                if (btn) {
                    btn.disabled = false;
                    btn.classList.remove('disabled');
                    btn.title = "Download Lineups JSON";
                    btn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#22c55e" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`;
                }
                lineupAudio.play().catch(e => { });
            }
        }
    } catch (e) { }
}

function updateMatchTime(match) {
    if (!match.data || !match.element) return;
    const event = match.data.event;
    if (!event) return;
    const timeEl = match.element.querySelector('.match-time');
    if (timeEl) timeEl.textContent = getMatchTime(event);
}

function getMatchTime(event) {
    const status = event.status.type;
    const description = event.status.description;
    if (status === 'finished') return "FT";
    if (status === 'notstarted') return "";
    if (description === 'Halftime') return "HT";
    if (status === 'inprogress') {
        const startTimestamp = event.time.currentPeriodStartTimestamp;
        if (!startTimestamp) return description;
        const now = Math.floor(Date.now() / 1000);
        const diffSeconds = now - startTimestamp;
        let baseMinutes = 0;
        if (description.includes('2nd') || event.status.code === 7) baseMinutes = 45;
        if (description.includes('Extra') && description.includes('1st')) baseMinutes = 90;
        if (description.includes('Extra') && description.includes('2nd')) baseMinutes = 105;
        const totalSeconds = (baseMinutes * 60) + diffSeconds;
        const m = Math.floor(totalSeconds / 60);
        const s = totalSeconds % 60;
        return `${m}:${s.toString().padStart(2, '0')}`;
    }
    return description;
}
